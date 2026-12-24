-- =====================================================================
-- Of Course — 58_email_notifications.sql
-- AĞILLI E-POÇT BİLDİRİŞ SİSTEMİ (Part B — Smart Email Notifications)
--
-- ARXİTEKTURA:
--   hadisə → enqueue_notification_email() [tercihlər qapısı + idempotensiya]
--         → notification_queue (pending) → cron (pg_net) → Edge Function
--         'send-emails' → Resend API → sent/failed (+retry backoff)
--   Provayder DƏYİŞƏ BİLƏR: yalnız Edge Function daxilindəki
--   sendViaProvider() hissəsi dəyişir — bütün hadisə məntiqi DB-də qalır.
--
-- TERCİH QEYDİ (spec #12): master switch + hər hadisə növü ayrıca;
--   1 sətir/istifadəçi (unique); təhlükəsiz standartlar: əsas
--   transaksiya e-poçtları AÇIQ, marketing YOX (ümunumiyyətlə yoxdur).
--
-- KREDIT E-POÇTLARI — MƏRKƏZİ TRIGGER (yenilik):
--   credit_transactions AFTER INSERT → hər əməliyyat üçün (welcome,
--   abunəlik, referal, escrow hold/refund, lesson spent/earned, qrup
--   hesablaşması) eyni bir nöqtədən e-poçt sıraya düşür — gələcəkdə
--   yeni kredit axını avtomatik əhatə olunur.
--
-- QEYD: heç bir e-poçt göndərilməsi əsas axını pozmur — enqueue
--   daxilən səssiz xəta udur. Sıra işlənməsi cron+Edge ilə asinxrondur.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) profiles.preferred_language — e-poçt dili (default AZ)
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists preferred_language text not null default 'az'
    check (preferred_language in ('az','en','ru','tr'));

-- ---------------------------------------------------------------------
-- 2) notification_preferences
-- ---------------------------------------------------------------------
create table if not exists public.notification_preferences (
  id                              bigint generated always as identity primary key,
  user_id                         uuid not null unique references public.profiles(id) on delete cascade,
  email_notifications_enabled     boolean not null default true,
  lesson_request_notifications    boolean not null default true,
  lesson_confirmation_notifications boolean not null default true,
  lesson_reminder_notifications   boolean not null default true,
  lesson_cancellation_notifications boolean not null default true,
  lesson_rescheduling_notifications boolean not null default true,
  lesson_completion_notifications boolean not null default true,
  group_participant_notifications boolean not null default true,
  group_confirmation_notifications boolean not null default true,
  group_reminder_notifications    boolean not null default true,
  waitlist_notifications          boolean not null default true,
  credit_notifications            boolean not null default true,
  message_notifications           boolean not null default true,
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "nprefs_select_own" on public.notification_preferences;
create policy "nprefs_select_own" on public.notification_preferences
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "nprefs_update_own" on public.notification_preferences;
create policy "nprefs_update_own" on public.notification_preferences
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
-- insert yoxdur: sətir ensure_notification_prefs() RPC ilə yaradılır

drop trigger if exists trg_nprefs_touch on public.notification_preferences;
create trigger trg_nprefs_touch before update on public.notification_preferences
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 3) notification_queue
-- ---------------------------------------------------------------------
create table if not exists public.notification_queue (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  event_type      text not null,
  recipient_email text not null,
  lang            text not null default 'az',
  subject         text,
  payload         jsonb not null default '{}'::jsonb,
  status          text not null default 'pending'
                    check (status in ('pending','processing','sent','failed','cancelled')),
  attempts        int not null default 0,
  scheduled_at    timestamptz not null default now(),
  sent_at         timestamptz,
  error_message   text,
  idempotency_key text,
  created_at      timestamptz not null default now()
);

create unique index if not exists nq_idempotency_idx
  on public.notification_queue (idempotency_key)
  where idempotency_key is not null;
create index if not exists nq_pending_idx
  on public.notification_queue (scheduled_at)
  where status in ('pending','processing');
create index if not exists nq_user_idx
  on public.notification_queue (user_id, created_at desc);

alter table public.notification_queue enable row level security;
-- İstifadəçi ÖZ göndərilmiş e-poçt qeydlərini görə bilər (şəffaf)
drop policy if exists "nqueue_select_own" on public.notification_queue;
create policy "nqueue_select_own" on public.notification_queue
  for select to authenticated using (user_id = auth.uid());
-- yazma/yeniləmə YOX: yalnız service role / security definer

commit;

begin;

-- ---------------------------------------------------------------------
-- 4) ensure_notification_prefs — parametrlər sətirini lazy yaradır
-- ---------------------------------------------------------------------
create or replace function public.ensure_notification_prefs(p_user_id uuid)
returns void
language sql security definer set search_path = ''
as $fn$
  insert into public.notification_preferences (user_id) values (p_user_id)
  on conflict (user_id) do nothing;
$fn$;

-- ---------------------------------------------------------------------
-- 5) enqueue_notification_email — MƏRKƏZİ QAPI
--    Tercih qapısı + idempotensiya + səssiz xəta (əsas axın pozulmur)
-- ---------------------------------------------------------------------
create or replace function public.enqueue_notification_email(
  p_user_id        uuid,
  p_event_type     text,
  p_payload        jsonb default '{}'::jsonb,
  p_idempotency_key text default null,
  p_scheduled_at   timestamptz default now()
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_enabled  boolean;
  v_pref     boolean;
  v_email    text;
  v_lang     text;
  v_payload  jsonb := p_payload;
  v_key      text;
begin
  begin
    -- 5a) tercih qapısı (sətir yoxdursa standartlar = açıq)
    select coalesce(email_notifications_enabled, true) into v_enabled
      from public.notification_preferences where user_id = p_user_id;
    if v_enabled is null then v_enabled := true; end if;
    if not v_enabled then return; end if;

    -- 5b) hadisə → tercih sütunu
    v_pref := case
      when p_event_type = 'lesson_request' then (select lesson_request_notifications      from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_accepted' then (select lesson_confirmation_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_rejected' then (select lesson_request_notifications      from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_cancelled' then (select lesson_cancellation_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_reminder_24h' then (select lesson_reminder_notifications     from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_reminder_1h' then (select lesson_reminder_notifications     from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_completed' then (select lesson_completion_notifications   from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_participant_joined','group_participant_left','group_reached_min')
                                 then (select group_participant_notifications   from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_confirmed','group_waiting')
                                 then (select group_confirmation_notifications  from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_reminder_24h','group_reminder_1h')
                                 then (select group_reminder_notifications      from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_reschedule_proposed','group_reschedule_applied')
                                 then (select lesson_rescheduling_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'group_cancelled' then (select lesson_cancellation_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'group_completed' then (select lesson_completion_notifications   from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'group_seat_available' then (select waitlist_notifications           from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'credit_transaction' then (select credit_notifications              from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'new_message' then (select message_notifications             from public.notification_preferences where user_id = p_user_id)
      else true -- naməlum tip: təhlükəsizlik üçün göndər (transaksiya sayılır)
    end;
    if coalesce(v_pref, true) = false then return; end if;

    -- 5c) alıcı e-poçtu + dil
    select u.email into v_email from auth.users u where u.id = p_user_id;
    if v_email is null then return; end if;

    select coalesce(preferred_language, 'az') into v_lang
      from public.profiles where id = p_user_id;

    v_payload := v_payload || jsonb_build_object('lang', coalesce(v_lang, 'az'));

    v_key := coalesce(p_idempotency_key,
                      p_event_type || ':' || p_user_id || ':' ||
                      coalesce(v_payload->>'context_id', extract(epoch from now())::bigint::text));

    insert into public.notification_queue
      (user_id, event_type, recipient_email, lang, payload, scheduled_at, idempotency_key)
    values
      (p_user_id, p_event_type, v_email, coalesce(v_lang, 'az'), v_payload,
       coalesce(p_scheduled_at, now()), v_key)
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  exception when others then
    null; -- e-poçt sıraya düşməsə də əsas əməliyyat DAVAM ETMƏLİDİR
  end;
end;
$fn$;

-- ---------------------------------------------------------------------
-- 6) KREDIT MƏRKƏZİ TRIGGER — hər kredit əməliyyatından e-poçt
-- ---------------------------------------------------------------------
create or replace function public.credit_tx_email()
returns trigger
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_balance numeric;
begin
  select credit_balance into v_balance
    from public.profiles where id = new.user_id;

  perform public.enqueue_notification_email(
    new.user_id,
    'credit_transaction',
    jsonb_build_object(
      'amount', new.amount,
      'type', new.type,
      'note', new.note,
      'balance', coalesce(v_balance, 0)
    ),
    'credit:' || new.id
  );
  return new;
end;
$fn$;

drop trigger if exists trg_credit_tx_email on public.credit_transactions;
create trigger trg_credit_tx_email
  after insert on public.credit_transactions
  for each row execute function public.credit_tx_email();

commit;

begin;

-- ---------------------------------------------------------------------
-- 7) group_notify OR REPLACE — in-app + E-POÇT (bütün qrup hadisələri)
-- ---------------------------------------------------------------------
create or replace function public.group_notify(
  p_user_ids uuid[],
  p_type     text,
  p_group_id uuid
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g record;
  u uuid;
begin
  -- in-app bildirişlər (57 versiyası ilə eyni)
  begin
    insert into public.notifications (user_id, type)
    select x, p_type from unnest(p_user_ids) as x
    on conflict do nothing;
  exception when check_violation then
    null;
  end;

  -- e-poçtlar — qrup konteksti ilə
  begin
    select g2.title, g2.scheduled_at, g2.skill_name, g2.teacher_id, g2.status
      into g
      from public.group_lessons g2 where g2.id = p_group_id;

    foreach u in array p_user_ids loop
      perform public.enqueue_notification_email(
        u, p_type,
        jsonb_build_object(
          'context_id', p_group_id::text,
          'group_id', p_group_id::text,
          'title', coalesce(g.title, ''),
          'scheduled_at', g.scheduled_at,
          'skill_name', coalesce(g.skill_name, ''),
          'url', '/groups/' || p_group_id::text
        ),
        p_type || ':' || u || ':' || p_group_id::text
      );
    end loop;
  exception when others then
    null; -- e-poçt xətası bildiriş axınını pozmasın
  end;
end;
$fn$;

-- ---------------------------------------------------------------------
-- 8) notify_request_change OR REPLACE — dərs lifecycle + E-POÇT
--    (orijinal 17 versiyasının məntiqi + enqueue əlavələri)
-- ---------------------------------------------------------------------
create or replace function public.notify_request_change()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
declare
  v_payload jsonb;
begin
  v_payload := jsonb_build_object(
    'lesson_request_id', new.id,
    'url', '/requests'
  );

  -- Yeni dərs sorğusu → MÜƏLLİMƏ
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.teacher_id, new.id, new.requester_id, 'lesson_request');

    perform public.enqueue_notification_email(new.teacher_id, 'lesson_request',
      v_payload || jsonb_build_object('context_id', new.id::text),
      'lesson_request:' || new.teacher_id || ':' || new.id::text);
    return new;
  end if;

  -- Dərs başladı → hər iki tərəfə (yalnız in-app)
  if old.lesson_started_at is null and new.lesson_started_at is not null then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.requester_id, new.id, null, 'lesson_started'),
           (new.teacher_id,   new.id, null, 'lesson_started');
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  -- Qəbul edildi → TƏLƏBƏYƏ
  if new.status = 'accepted' then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.requester_id, new.id, new.teacher_id, 'lesson_accepted');

    perform public.enqueue_notification_email(new.requester_id, 'lesson_accepted',
      v_payload || jsonb_build_object('context_id', new.id::text, 'scheduled_at', new.scheduled_at),
      'lesson_accepted:' || new.requester_id || ':' || new.id::text);

  -- Rədd edildi → TƏLƏBƏYƏ
  elsif new.status = 'rejected' then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.requester_id, new.id, new.teacher_id, 'lesson_rejected');

    perform public.enqueue_notification_email(new.requester_id, 'lesson_rejected',
      v_payload || jsonb_build_object('context_id', new.id::text),
      'lesson_rejected:' || new.requester_id || ':' || new.id::text);

  -- Ləğv edildi → digər tərəfə
  elsif new.status = 'cancelled' and old.status in ('pending', 'accepted') then
    if auth.uid() = new.teacher_id then
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
      values (new.requester_id, new.id, new.teacher_id, 'lesson_cancelled');
      perform public.enqueue_notification_email(new.requester_id, 'lesson_cancelled',
        v_payload || jsonb_build_object('context_id', new.id::text),
        'lesson_cancelled:' || new.requester_id || ':' || new.id::text);
    elsif auth.uid() = new.requester_id then
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
      values (new.teacher_id, new.id, new.requester_id, 'lesson_cancelled');
      perform public.enqueue_notification_email(new.teacher_id, 'lesson_cancelled',
        v_payload || jsonb_build_object('context_id', new.id::text),
        'lesson_cancelled:' || new.teacher_id || ':' || new.id::text);
    else
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
      values (new.requester_id, new.id, null, 'lesson_cancelled'),
             (new.teacher_id,   new.id, null, 'lesson_cancelled');
      perform public.enqueue_notification_email(new.requester_id, 'lesson_cancelled',
        v_payload || jsonb_build_object('context_id', new.id::text),
        'lesson_cancelled:' || new.requester_id || ':' || new.id::text);
      perform public.enqueue_notification_email(new.teacher_id, 'lesson_cancelled',
        v_payload || jsonb_build_object('context_id', new.id::text),
        'lesson_cancelled:' || new.teacher_id || ':' || new.id::text);
    end if;
  end if;

  return new;
end;
$function$;

commit;

begin;

-- ---------------------------------------------------------------------
-- 9) send_lesson_reminders OR REPLACE — in-app + E-POÇT (24h, 1h)
--    (10 dəqiqəlik yalnız in-app qalır — e-poçt üçün çox qısa müddətdir)
-- ---------------------------------------------------------------------
create or replace function public.send_lesson_reminders()
returns integer
language plpgsql security definer set search_path = ''
as $function$
declare
  sent_count integer := 0;
  inserted   integer := 0;
  r record;
  v_payload jsonb;
begin
  for r in
    select lr.id,
           lr.requester_id,
           lr.teacher_id,
           lr.scheduled_at,
           extract(epoch from (lr.scheduled_at - now())) as seconds_left
      from public.lesson_requests lr
     where lr.status = 'accepted'
       and lr.scheduled_at is not null
       and lr.scheduled_at > now()
       and lr.scheduled_at <= now() + interval '24 hours'
     for update of lr
  loop
    v_payload := jsonb_build_object(
      'lesson_request_id', r.id,
      'scheduled_at', r.scheduled_at,
      'context_id', r.id::text,
      'url', '/lessons/' || r.id || '/room'
    );

    -- 24 saat xatırlatması — qalan vaxt (23h, 24h]
    if r.seconds_left <= 86400 and r.seconds_left > 82800 then
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
           values (r.requester_id, r.id, null, 'lesson_reminder_24h'),
                  (r.teacher_id,   r.id, null, 'lesson_reminder_24h')
      on conflict do nothing;
      get diagnostics inserted = row_count;
      sent_count := sent_count + inserted;

      perform public.enqueue_notification_email(r.requester_id, 'lesson_reminder_24h', v_payload,
        'lr24:' || r.requester_id || ':' || r.id::text);
      perform public.enqueue_notification_email(r.teacher_id, 'lesson_reminder_24h', v_payload,
        'lr24:' || r.teacher_id || ':' || r.id::text);
    end if;

    -- 1 saat xatırlatması — qalan vaxt (50min, 60min]
    if r.seconds_left <= 3600 and r.seconds_left > 3000 then
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
           values (r.requester_id, r.id, null, 'lesson_reminder_1h'),
                  (r.teacher_id,   r.id, null, 'lesson_reminder_1h')
      on conflict do nothing;
      get diagnostics inserted = row_count;
      sent_count := sent_count + inserted;

      perform public.enqueue_notification_email(r.requester_id, 'lesson_reminder_1h', v_payload,
        'lr1:' || r.requester_id || ':' || r.id::text);
      perform public.enqueue_notification_email(r.teacher_id, 'lesson_reminder_1h', v_payload,
        'lr1:' || r.teacher_id || ':' || r.id::text);
    end if;

    -- 10 dəqiqə xatırlatması — yalnız in-app
    if r.seconds_left <= 600 and r.seconds_left > 480 then
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
           values (r.requester_id, r.id, null, 'lesson_reminder_10min'),
                  (r.teacher_id,   r.id, null, 'lesson_reminder_10min')
      on conflict do nothing;
      get diagnostics inserted = row_count;
      sent_count := sent_count + inserted;
    end if;
  end loop;

  return sent_count;
end;
$function$;

-- ---------------------------------------------------------------------
-- 10) İcra hüquqları
-- ---------------------------------------------------------------------
revoke all on function public.enqueue_notification_email(uuid,text,jsonb,text,timestamptz)
  from public, anon, authenticated;
revoke all on function public.credit_tx_email() from public, anon, authenticated;
revoke all on function public.ensure_notification_prefs(uuid) from public, anon, authenticated;
-- istifadəçi öz parametrlərini yarada/yeniləyə bilsin:
grant execute on function public.ensure_notification_prefs(uuid) to authenticated;

commit;

-- ---------------------------------------------------------------------
-- 11) CRON — e-poçt növbəsinin işlənməsi (hər dəqiqə → Edge Function)
--     Autentifikasiya: vault-da 'supabase_service_key' sirri (58 tətbiqi
--     zamanı ayrıca qoyulur — MİQRASİYA FAYLINDA SİRRLƏR SAXLANMIR!)
-- ---------------------------------------------------------------------
select cron.schedule(
  'email-queue-processor',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://zahacxbgfvvljaapapmw.supabase.co/functions/v1/send-emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' ||
        coalesce((select decrypted_secret from vault.decrypted_secrets
                   where name = 'supabase_service_key'), '')
    ),
    body := jsonb_build_object('limit', 8)
  );
  $cron$
)
where not exists (select 1 from cron.job where jobname = 'email-queue-processor');

-- =====================================================================
-- TƏTBİQDƏN SONRA (ayrıca, sirr kimi):
--   1) select vault.create_secret('<service_key>', 'supabase_service_key');
--   2) Edge Function 'send-emails' deploy (Supabase Management API)
--   3) RESEND_API_KEY funksiya sirri (sahib tərəfindən — xarici konfiq)
-- YOXLANIŞ:
--   select status, count(*) from public.notification_queue group by 1;
--   select jobname from cron.job where jobname = 'email-queue-processor';
-- =====================================================================
