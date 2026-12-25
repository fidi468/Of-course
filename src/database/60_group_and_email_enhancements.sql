-- =====================================================================
-- Of Course — 60_group_and_email_enhancements.sql
-- QRUP DƏRSLƏRİ VƏ AĞILLI E-POÇT BİLDİRİŞLƏRİ — TAMAMLAMA VƏ TƏHLÜKƏSİZLİK
--
-- Əhatə olunan təkmilləşdirmələr:
--   1) Ortaq dərs modeli: lesson_requests.lesson_type ('individual' | 'group')
--      və group_lessons.lesson_type ('group') + max_participants >= min_participants.
--   2) Tələbə iştirak təsdiqi (group_participants.student_confirmed_at +
--      confirm_group_participation RPC) və texniki problem bildirişi
--      (group_lessons.technical_issue_note + report_group_issue RPC).
--   3) Qrup rəyləri: reviews.group_lesson_id + submit_group_review RPC
--      (yalnız tamamlanmış dərsdə 'attended' tələbə 1-5 ulduz rəy yaza bilir;
--      mövcud məzmun moderasiyası avtomatik işləyir).
--   4) Gözləmə / Maraq siyahısı (Spec #7): maraq qeydiyyatı rezervasiyadan
--      ayrıdır, kredit kəsmir; kifayət qədər maraq toplandıqda və ya yer
--      açıldıqda maraqlanan tələbələrə bildiriş gedir, onlar öz qeydiyyatını
--      təsdiqləyir; maksimum tutum heç vaxt aşılmır.
--   5) Təkrar planlaşdırma (Spec #6C): tələb olunan minimum iştirakçı sayı
--      yeni vaxtı qəbul etdikdə (bütün aktiv qeydiyyatçılar cavab verdikdən
--      sonra) yeni cədvəl təsdiqlənir, rədd edənlər cəriməsiz çıxarılır,
--      xatırlatma bayraqları sıfırlanır.
--   6) İştirak işarələmə çevikliyi: in_progress zamanı müəllim səhvən
--      işarələdiyi 'attended'/'absent' statusunu tamamlamadan öncə düzəldə bilir.
--   7) Granulyar qrup e-poçt tərcihləri (group_rescheduling_notifications,
--      group_cancellation_notifications), fərdi dərs tamamlanma e-poçtu,
--      ləğv səbəbi və yeni vaxt məlumatının e-poçt payload-ına ötürülməsi,
--      təkrarlanan qrup hadisələri üçün dəqiq idempotency_key.
--   8) RLS və Supabase Security Advisor sərtləşdirməsi:
--      - group_lesson_cards view: security_invoker = true + təhlükəsiz say
--        funksiyası (security_definer_view ERROR aradan qalxır; materials_url,
--        prerequisites, lesson_type əlavə olunur; müəllim öz draft dərsini görür).
--      - group_participants RLS: yalnız dərsin müəllimi və qrupun səlahiyyətli
--        iştirakçıları görə bilir (kənar şəxslərə qrup üzvləri açılmır).
--      - Bütün SECURITY DEFINER RPC-lərdən PUBLIC və anon icra hüququ geri alınır;
--        search_path xəbərdarlıqları bağlanır.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Ortaq lesson_type sahəsi + tutum constraint düzəlişi + yeni sütunlar
-- ---------------------------------------------------------------------
alter table public.lesson_requests
  add column if not exists lesson_type text not null default 'individual'
    check (lesson_type in ('individual', 'group'));

alter table public.group_lessons
  add column if not exists lesson_type text not null default 'group'
    check (lesson_type in ('group')),
  add column if not exists technical_issue_note text;

-- min == max (məs. min 3, max 3) icazəli olmalıdır
alter table public.group_lessons
  drop constraint if exists group_lessons_check;
alter table public.group_lessons
  drop constraint if exists group_lessons_max_gte_min_chk;
alter table public.group_lessons
  add constraint group_lessons_max_gte_min_chk
  check (max_participants >= min_participants);

alter table public.group_participants
  add column if not exists student_confirmed_at timestamptz;

-- Granulyar qrup bildiriş tərcihləri (Spec #11)
alter table public.notification_preferences
  add column if not exists group_rescheduling_notifications boolean not null default true,
  add column if not exists group_cancellation_notifications boolean not null default true;

-- notifications type CHECK — maraq siyahısı həddi bildirişi daxil
alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type = ANY (ARRAY[
    'lesson_request','lesson_accepted','lesson_rejected','lesson_cancelled',
    'lesson_started','participant_joined','lesson_reminder_24h','lesson_reminder_1h',
    'lesson_reminder_10min','skill_proposal_new','skill_proposal_approved',
    'skill_proposal_rejected','achievement_earned','goal_completed',
    'bilo_question_new','bilo_question_answered','referral_bonus','starting_credits',
    'group_participant_joined','group_participant_left','group_reached_min',
    'group_confirmed','group_waiting','group_cancelled','group_reschedule_proposed',
    'group_reschedule_applied','group_reminder_24h','group_reminder_1h',
    'group_seat_available','group_interest_ready','group_completed','group_deadline_warning'
  ]));

-- ---------------------------------------------------------------------
-- 2) Qrup rəyləri üçün public.reviews genişlənməsi (mövcud rəyləri pozmadan)
-- ---------------------------------------------------------------------
alter table public.reviews
  alter column lesson_request_id drop not null;

alter table public.reviews
  add column if not exists group_lesson_id uuid references public.group_lessons(id) on delete cascade;

alter table public.reviews
  drop constraint if exists reviews_target_xor_chk;
alter table public.reviews
  add constraint reviews_target_xor_chk
  check ((lesson_request_id is not null) <> (group_lesson_id is not null));

create unique index if not exists reviews_group_reviewer_uidx
  on public.reviews (group_lesson_id, reviewer_id)
  where group_lesson_id is not null;

-- RLS: birbaşa INSERT həm tamamlanmış fərdi dərsi, həm də tamamlanmış+attended qrup dərsini yoxlayır
drop policy if exists "reviews_insert_own" on public.reviews;
drop policy if exists "reviews_insert_own_completed" on public.reviews;
create policy "reviews_insert_own_completed" on public.reviews
  for insert to authenticated
  with check (
    reviewer_id = auth.uid()
    and teacher_id <> reviewer_id
    and (
      (
        lesson_request_id is not null
        and exists (
          select 1 from public.lesson_requests lr
           where lr.id = reviews.lesson_request_id
             and lr.status = 'completed'
             and (lr.requester_id = auth.uid() or lr.teacher_id = auth.uid())
        )
      )
      or (
        group_lesson_id is not null
        and exists (
          select 1 from public.group_lessons g
            join public.group_participants gp on gp.group_lesson_id = g.id
           where g.id = reviews.group_lesson_id
             and g.teacher_id = reviews.teacher_id
             and g.status = 'completed'
             and gp.user_id = auth.uid()
             and gp.status = 'attended'
        )
      )
    )
  );

commit;

begin;

-- ---------------------------------------------------------------------
-- 3) Security Advisor düzəlişləri: search_path + təhlükəsiz say helper-i
--    + RLS gizliliyi + security_invoker VIEW
-- ---------------------------------------------------------------------
create or replace function public.group_status_transition_allowed(
  p_from text, p_to text
) returns boolean
language sql immutable
set search_path = ''
as $fn$
  select (p_from, p_to) in (
    ('draft','open'), ('draft','cancelled'),
    ('open','confirmed'), ('open','waiting_for_participants'),
    ('open','cancelled'), ('open','draft'),
    ('waiting_for_participants','open'),
    ('waiting_for_participants','confirmed'),
    ('waiting_for_participants','cancelled'),
    ('waiting_for_participants','waiting_for_participants'),
    ('confirmed','in_progress'), ('confirmed','cancelled'),
    ('in_progress','completed'), ('in_progress','cancelled')
  );
$fn$;

create or replace function public.touch_group_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;

-- RLS rekursiyasız qrup üzvlüyü yoxlaması (yalnız daxili RLS üçün)
create or replace function public.is_group_authorized_member(
  p_group_id uuid,
  p_user_id  uuid
) returns boolean
language sql stable security definer
set search_path = ''
as $fn$
  select p_user_id is not null and (
    exists (
      select 1 from public.group_lessons g
       where g.id = p_group_id and g.teacher_id = p_user_id
    )
    or exists (
      select 1 from public.group_participants gp
       where gp.group_lesson_id = p_group_id
         and gp.user_id = p_user_id
         and gp.status in ('registered','attended','absent')
    )
  );
$fn$;

-- Özəl qrup iştirakçı siyahısını yalnız qrupun müəllimi və iştirakçıları görür (Spec #20)
drop policy if exists "gpart_select_visible" on public.group_participants;
create policy "gpart_select_visible" on public.group_participants
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_group_authorized_member(group_lesson_id, auth.uid())
  );

-- Kəşf kartları üçün yalnız rəqəmsal sayları qaytaran təhlükəsiz funksiya (PII YOXDUR)
create or replace function public.group_card_counts(
  p_group_id uuid,
  out participant_count int,
  out waitlist_count int
)
language sql stable security definer
set search_path = ''
as $fn$
  select
    coalesce((
      select count(*) from public.group_participants gp
       where gp.group_lesson_id = p_group_id
         and gp.status in ('registered', 'attended')
    ), 0)::int,
    coalesce((
      select count(*) from public.group_waitlist w
       where w.group_lesson_id = p_group_id
    ), 0)::int;
$fn$;

-- group_lesson_cards: security_invoker = true (Security Advisor ERROR bağlanır!)
drop view if exists public.group_lesson_cards cascade;

create view public.group_lesson_cards
with (security_invoker = true)
as
select
  g.id,
  g.lesson_type,
  g.teacher_id,
  p.full_name          as teacher_name,
  p.avatar_url         as teacher_avatar,
  g.title,
  g.description,
  g.category,
  g.skill_name,
  g.difficulty,
  g.language,
  g.duration_hours,
  g.scheduled_at,
  g.registration_deadline,
  g.min_participants,
  g.max_participants,
  g.credit_cost,
  g.status,
  g.materials_url,
  g.prerequisites,
  g.proposed_scheduled_at,
  g.cancel_reason,
  g.technical_issue_note,
  g.created_at,
  c.participant_count,
  c.waitlist_count
from public.group_lessons g
join public.profiles p on p.id = g.teacher_id
cross join lateral public.group_card_counts(g.id) c
where g.status <> 'draft' or g.teacher_id = auth.uid();

grant select on public.group_lesson_cards to anon, authenticated;
grant execute on function public.group_card_counts(uuid) to anon, authenticated;
grant execute on function public.is_group_authorized_member(uuid, uuid) to authenticated;

commit;

begin;

-- ---------------------------------------------------------------------
-- 4) E-poçt növbəsi və bildiriş yeniləmələri
-- ---------------------------------------------------------------------
create or replace function public.ensure_notification_prefs(p_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.notification_preferences (user_id) values (p_user_id)
  on conflict (user_id) do nothing;
end;
$fn$;

create or replace function public.enqueue_notification_email(
  p_user_id         uuid,
  p_event_type      text,
  p_payload         jsonb default '{}'::jsonb,
  p_idempotency_key text default null,
  p_scheduled_at    timestamptz default now()
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_enabled  boolean;
  v_pref     boolean;
  v_email    text;
  v_lang     text;
  v_payload  jsonb := coalesce(p_payload, '{}'::jsonb);
  v_key      text;
begin
  begin
    select coalesce(email_notifications_enabled, true) into v_enabled
      from public.notification_preferences where user_id = p_user_id;
    if v_enabled is null then v_enabled := true; end if;
    if not v_enabled then return; end if;

    v_pref := case
      when p_event_type = 'lesson_request' then (select lesson_request_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_accepted' then (select lesson_confirmation_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_rejected' then (select lesson_request_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_cancelled' then (select lesson_cancellation_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('lesson_rescheduled') then (select lesson_rescheduling_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('lesson_reminder_24h','lesson_reminder_1h') then (select lesson_reminder_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'lesson_completed' then (select lesson_completion_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_participant_joined','group_participant_left','group_reached_min')
        then (select group_participant_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_confirmed','group_waiting')
        then (select group_confirmation_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_reminder_24h','group_reminder_1h')
        then (select group_reminder_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_reschedule_proposed','group_reschedule_applied')
        then (select coalesce(group_rescheduling_notifications, true) and coalesce(lesson_rescheduling_notifications, true)
                from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'group_cancelled'
        then (select coalesce(group_cancellation_notifications, true) and coalesce(lesson_cancellation_notifications, true)
                from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'group_completed'
        then (select lesson_completion_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type in ('group_seat_available','group_interest_ready')
        then (select waitlist_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'credit_transaction'
        then (select credit_notifications from public.notification_preferences where user_id = p_user_id)
      when p_event_type = 'new_message'
        then (select message_notifications from public.notification_preferences where user_id = p_user_id)
      else true
    end;
    if coalesce(v_pref, true) = false then return; end if;

    select u.email into v_email from auth.users u where u.id = p_user_id;
    if v_email is null then return; end if;

    select coalesce(preferred_language, 'az') into v_lang
      from public.profiles where id = p_user_id;

    v_payload := v_payload || jsonb_build_object('lang', coalesce(v_lang, 'az'));

    v_key := coalesce(
      p_idempotency_key,
      p_event_type || ':' || p_user_id || ':' ||
      coalesce(v_payload->>'context_id', extract(epoch from now())::bigint::text)
    );

    insert into public.notification_queue
      (user_id, event_type, recipient_email, lang, payload, scheduled_at, idempotency_key)
    values
      (p_user_id, p_event_type, v_email, coalesce(v_lang, 'az'), v_payload,
       coalesce(p_scheduled_at, now()), v_key)
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  exception when others then
    null;
  end;
end;
$fn$;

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
  v_suffix text := '';
  v_uniq_users uuid[];
begin
  if p_user_ids is null or array_length(p_user_ids, 1) is null then
    return;
  end if;

  select array_agg(distinct x) into v_uniq_users
    from unnest(p_user_ids) as x
   where x is not null;

  -- In-app bildirişlər
  begin
    insert into public.notifications (user_id, type)
    select x, p_type from unnest(v_uniq_users) as x
    on conflict do nothing;
  exception when check_violation then
    null;
  end;

  -- E-poçt növbəsi (tam kontekst: cancel_reason, proposed_scheduled_at daxil)
  begin
    select g2.title, g2.scheduled_at, g2.proposed_scheduled_at,
           g2.reschedule_proposed_at, g2.cancel_reason,
           g2.skill_name, g2.teacher_id, g2.status,
           (select count(*) from public.group_participants gp
             where gp.group_lesson_id = g2.id and gp.status = 'registered') as reg_cnt,
           (select count(*) from public.group_waitlist gw
             where gw.group_lesson_id = g2.id) as wl_cnt
      into g
      from public.group_lessons g2
     where g2.id = p_group_id;

    -- Təkrarlanan hadisələr üçün diskriminator (2-ci iştirakçı və ya 2-ci reschedule itməsin)
    if p_type in ('group_participant_joined','group_participant_left') then
      v_suffix := ':n' || coalesce(g.reg_cnt, 0)::text || ':' || extract(epoch from date_trunc('minute', now()))::bigint::text;
    elsif p_type = 'group_reschedule_proposed' then
      v_suffix := ':ts' || coalesce(extract(epoch from g.reschedule_proposed_at)::bigint::text, '0');
    elsif p_type = 'group_reschedule_applied' then
      v_suffix := ':ap' || coalesce(extract(epoch from g.scheduled_at)::bigint::text, '0');
    elsif p_type in ('group_seat_available','group_interest_ready') then
      v_suffix := ':w' || coalesce(g.reg_cnt, 0)::text || '_' || coalesce(g.wl_cnt, 0)::text;
    end if;

    foreach u in array v_uniq_users loop
      perform public.enqueue_notification_email(
        u,
        p_type,
        jsonb_build_object(
          'context_id', p_group_id::text,
          'group_id', p_group_id::text,
          'title', coalesce(g.title, ''),
          'scheduled_at', g.scheduled_at,
          'proposed_scheduled_at', g.proposed_scheduled_at,
          'cancel_reason', coalesce(g.cancel_reason, ''),
          'skill_name', coalesce(g.skill_name, ''),
          'url', '/groups/' || p_group_id::text
        ),
        p_type || ':' || u || ':' || p_group_id::text || v_suffix
      );
    end loop;
  exception when others then
    null;
  end;
end;
$fn$;

-- Fərdi dərs lifecycle + tamamlanma e-poçtu
create or replace function public.notify_request_change()
returns trigger
language plpgsql security definer set search_path = ''
as $function$
declare
  v_payload jsonb;
begin
  v_payload := jsonb_build_object(
    'lesson_request_id', new.id,
    'url', '/sessions'
  );

  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.teacher_id, new.id, new.requester_id, 'lesson_request');

    perform public.enqueue_notification_email(new.teacher_id, 'lesson_request',
      jsonb_build_object('lesson_request_id', new.id, 'url', '/requests', 'context_id', new.id::text),
      'lesson_request:' || new.teacher_id || ':' || new.id::text);
    return new;
  end if;

  if old.lesson_started_at is null and new.lesson_started_at is not null then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.requester_id, new.id, null, 'lesson_started'),
           (new.teacher_id,   new.id, null, 'lesson_started');
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'accepted' then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.requester_id, new.id, new.teacher_id, 'lesson_accepted');

    perform public.enqueue_notification_email(new.requester_id, 'lesson_accepted',
      v_payload || jsonb_build_object('context_id', new.id::text, 'scheduled_at', new.scheduled_at),
      'lesson_accepted:' || new.requester_id || ':' || new.id::text);

  elsif new.status = 'rejected' then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.requester_id, new.id, new.teacher_id, 'lesson_rejected');

    perform public.enqueue_notification_email(new.requester_id, 'lesson_rejected',
      v_payload || jsonb_build_object('context_id', new.id::text),
      'lesson_rejected:' || new.requester_id || ':' || new.id::text);

  elsif new.status = 'completed' and old.status <> 'completed' then
    perform public.enqueue_notification_email(new.requester_id, 'lesson_completed',
      v_payload || jsonb_build_object('context_id', new.id::text),
      'lesson_completed:' || new.requester_id || ':' || new.id::text);
    perform public.enqueue_notification_email(new.teacher_id, 'lesson_completed',
      v_payload || jsonb_build_object('context_id', new.id::text),
      'lesson_completed:' || new.teacher_id || ':' || new.id::text);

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
-- 5) Qrup qeydiyyatı, çıxış, maraq/gözləmə siyahısı, təkrar planlaşdırma,
--    iştirak təsdiqi, texniki problem və qrup rəyi RPC-ləri
-- ---------------------------------------------------------------------
create or replace function public.join_group_lesson(p_group_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  g          public.group_lessons%rowtype;
  v_uid      uuid := auth.uid();
  v_count    int;
  v_conflict boolean;
  v_balance  numeric;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Qrup dərsi tapılmadı'; end if;

  if g.teacher_id = v_uid then raise exception 'OWN_LESSON'; end if;
  if g.status not in ('open','waiting_for_participants','confirmed') then
    raise exception 'NOT_OPEN';
  end if;
  if g.status = 'open' and now() > g.registration_deadline then
    raise exception 'DEADLINE_PASSED';
  end if;
  if now() >= g.scheduled_at then
    raise exception 'DEADLINE_PASSED';
  end if;

  if exists (select 1 from public.group_participants
              where group_lesson_id = p_group_id and user_id = v_uid
                and status <> 'withdrawn') then
    raise exception 'ALREADY_REGISTERED';
  end if;

  select count(*) into v_count from public.group_participants
   where group_lesson_id = p_group_id and status = 'registered';
  if v_count >= g.max_participants then raise exception 'GROUP_FULL'; end if;

  -- Yalnız balans yetərliliyi yoxlanır — KREDİT KƏSİLMİR!
  select credit_balance into v_balance from public.profiles where id = v_uid;
  if coalesce(v_balance, 0) < g.credit_cost then raise exception 'INSUFFICIENT_CREDITS'; end if;

  -- Vaxt toqquşması: həm tələbə, həm müəllim rolunda olan təsdiqlənmiş dərslər
  select exists(
    select 1 from public.group_participants gp
      join public.group_lessons g2 on g2.id = gp.group_lesson_id
     where gp.user_id = v_uid and gp.status = 'registered'
       and g2.id <> p_group_id
       and g2.status in ('confirmed','in_progress')
       and g2.scheduled_at < g.scheduled_at + (g.duration_hours || ' hours')::interval
       and g2.scheduled_at + (g2.duration_hours || ' hours')::interval > g.scheduled_at
  ) or exists(
    select 1 from public.group_lessons gt
     where gt.teacher_id = v_uid
       and gt.status in ('confirmed','in_progress')
       and gt.scheduled_at < g.scheduled_at + (g.duration_hours || ' hours')::interval
       and gt.scheduled_at + (gt.duration_hours || ' hours')::interval > g.scheduled_at
  ) or exists(
    select 1 from public.lesson_requests lr
     where (lr.requester_id = v_uid or lr.teacher_id = v_uid)
       and lr.status = 'accepted'
       and lr.scheduled_at is not null
       and lr.scheduled_at < g.scheduled_at + (g.duration_hours || ' hours')::interval
       and lr.scheduled_at + (lr.duration_hours || ' hours')::interval > g.scheduled_at
  ) into v_conflict;
  if v_conflict then raise exception 'SCHEDULE_CONFLICT'; end if;

  -- Maraq/gözləmə siyahısında idisə, oradan təmizlə (artıq faktiki qeydiyyatdır)
  delete from public.group_waitlist
   where group_lesson_id = p_group_id and user_id = v_uid;

  insert into public.group_participants (group_lesson_id, user_id)
  values (p_group_id, v_uid)
  on conflict (group_lesson_id, user_id)
    do update set status = 'registered', registered_at = now(),
                  withdrawn_at = null, reschedule_response = null;

  perform public.group_notify(array[g.teacher_id], 'group_participant_joined', p_group_id);

  v_count := v_count + 1;
  if v_count = g.min_participants then
    perform public.group_notify(array[g.teacher_id], 'group_reached_min', p_group_id);
  end if;

  return jsonb_build_object(
    'ok', true,
    'participants', v_count,
    'min', g.min_participants,
    'max', g.max_participants
  );
end;
$fn$;

-- Çıxış: cərimə YOXDUR; gözləmə siyahısındakılara bildiriş göndərilir ki,
-- özləri qeydiyyatı təsdiqləsinlər (Spec #7: maraq ≠ avtomatik rezervasiya)
create or replace function public.leave_group_lesson(p_group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  g public.group_lessons%rowtype;
  v_waiters uuid[];
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.status not in ('open','waiting_for_participants','confirmed') then
    raise exception 'LEAVE_NOT_ALLOWED';
  end if;

  update public.group_participants
     set status = 'withdrawn', withdrawn_at = now()
   where group_lesson_id = p_group_id and user_id = v_uid
     and status = 'registered';
  if not found then raise exception 'Qeydiyyatınız yoxdur'; end if;

  perform public.group_notify(array[g.teacher_id], 'group_participant_left', p_group_id);

  -- Gözləmə siyahısındakı tələbələrə boş yer bildirişi (avtomatik məcburi yazma yoxdur)
  if g.status in ('open','waiting_for_participants','confirmed') and now() < g.scheduled_at then
    select coalesce(array_agg(w.user_id), '{}') into v_waiters
      from public.group_waitlist w
     where w.group_lesson_id = p_group_id;

    if array_length(v_waiters, 1) > 0 then
      update public.group_waitlist
         set notified_at = now()
       where group_lesson_id = p_group_id;
      perform public.group_notify(v_waiters, 'group_seat_available', p_group_id);
    end if;
  end if;
end;
$fn$;

-- Maraq / Gözləmə siyahısına qoşulma (Spec #7: kredit kəsmir, rezervasiyadan ayrıdır;
-- kifayət qədər maraq yığılanda maraqlananlara bildiriş gedir)
drop function if exists public.join_group_waitlist(uuid);
create or replace function public.join_group_waitlist(p_group_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid     uuid := auth.uid();
  g         public.group_lessons%rowtype;
  v_reg_cnt int;
  v_wl_cnt  int;
  v_waiters uuid[];
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id = v_uid then raise exception 'OWN_LESSON'; end if;
  if g.status not in ('open','waiting_for_participants','confirmed') then
    raise exception 'NOT_OPEN';
  end if;
  if exists (select 1 from public.group_participants
              where group_lesson_id = p_group_id and user_id = v_uid
                and status = 'registered') then
    raise exception 'ALREADY_REGISTERED';
  end if;

  insert into public.group_waitlist (group_lesson_id, user_id)
  values (p_group_id, v_uid)
  on conflict (group_lesson_id, user_id) do nothing;

  select count(*) into v_reg_cnt from public.group_participants
   where group_lesson_id = p_group_id and status = 'registered';
  select count(*) into v_wl_cnt from public.group_waitlist
   where group_lesson_id = p_group_id;

  -- Kifayət qədər maraq toplandıqda (qeydiyyatlı + maraqlanan >= min) və yer açıqdırsa
  if v_reg_cnt < g.max_participants and (v_reg_cnt + v_wl_cnt) >= g.min_participants then
    select coalesce(array_agg(user_id), '{}') into v_waiters
      from public.group_waitlist
     where group_lesson_id = p_group_id and notified_at is null;

    if array_length(v_waiters, 1) > 0 then
      update public.group_waitlist
         set notified_at = now()
       where group_lesson_id = p_group_id and user_id = any(v_waiters);
      perform public.group_notify(v_waiters || array[g.teacher_id], 'group_interest_ready', p_group_id);
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'registered', v_reg_cnt,
    'interested', v_wl_cnt,
    'min', g.min_participants,
    'max', g.max_participants
  );
end;
$fn$;

-- Müəllim dərsi təsdiqləyir (open və ya waiting_for_participants statusunda min dolubsa)
create or replace function public.confirm_group_lesson(p_group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
  v_users uuid[];
begin
  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id <> auth.uid() then raise exception 'Yalnız müəllim təsdiq edə bilər'; end if;
  if g.status not in ('open','waiting_for_participants') then
    raise exception 'Yalnız open və ya waiting statusda təsdiq olunur';
  end if;

  if (select count(*) from public.group_participants
       where group_lesson_id = p_group_id and status = 'registered') < g.min_participants then
    raise exception 'MIN_NOT_REACHED';
  end if;

  perform set_config('app.bypass_group_guard', 'on', true);
  update public.group_lessons set status = 'confirmed' where id = p_group_id;

  select array_agg(user_id) into v_users
    from public.group_participants
   where group_lesson_id = p_group_id and status = 'registered';
  perform public.group_notify(coalesce(v_users, '{}') || array[g.teacher_id],
                              'group_confirmed', p_group_id);
end;
$fn$;

-- Təkrar planlaşdırmaya cavab (Spec #6C: tələb olunan iştirakçılar qəbul etdikdə təsdiqlənir)
create or replace function public.respond_group_reschedule(
  p_group_id uuid,
  p_accept   boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  g              public.group_lessons%rowtype;
  v_uid          uuid := auth.uid();
  v_total        int;
  v_yes          int;
  v_pending      int;
  v_applied      boolean := false;
  v_users        uuid[];
  v_new_deadline timestamptz;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.proposed_scheduled_at is null then raise exception 'NO_PROPOSAL'; end if;
  if not exists (select 1 from public.group_participants
                  where group_lesson_id = p_group_id and user_id = v_uid
                    and status = 'registered') then
    raise exception 'NOT_REGISTERED';
  end if;

  update public.group_participants
     set reschedule_response = case when p_accept then 'accept' else 'decline' end
   where group_lesson_id = p_group_id and user_id = v_uid
     and status = 'registered';

  select
    count(*),
    count(*) filter (where reschedule_response = 'accept'),
    count(*) filter (where reschedule_response is null)
  into v_total, v_yes, v_pending
  from public.group_participants
  where group_lesson_id = p_group_id and status = 'registered';

  -- Bütün qeydiyyatlılar cavab verdikdə və qəbul edənlər minimum həddə çatdıqda
  -- (və ya waiting_for_participants-da bütün mövcud qeydiyyatçılar yekdilliklə qəbul etdikdə)
  if v_total > 0 and v_pending = 0
     and (v_yes >= g.min_participants or (g.status = 'waiting_for_participants' and v_yes = v_total)) then

    -- Rədd edənlər heç bir kredit cəriməsi olmadan çıxarılır
    update public.group_participants
       set status = 'withdrawn',
           withdrawn_at = now()
     where group_lesson_id = p_group_id
       and status = 'registered'
       and reschedule_response = 'decline';

    update public.group_participants
       set reschedule_response = null
     where group_lesson_id = p_group_id
       and status = 'registered';

    v_new_deadline := g.proposed_scheduled_at
                      - (public.group_setting('registration_deadline_hours', 24) || ' hours')::interval;
    perform set_config('app.bypass_group_guard', 'on', true);
    update public.group_lessons
       set scheduled_at           = g.proposed_scheduled_at,
           registration_deadline  = greatest(v_new_deadline, now() + interval '30 minutes'),
           proposed_scheduled_at  = null,
           reschedule_proposed_at = null,
           reminder_24h_sent      = false,
           reminder_1h_sent       = false,
           status = case
             when v_yes >= g.min_participants then 'confirmed'
             else 'open'
           end
     where id = p_group_id;

    v_applied := true;
    select coalesce(array_agg(user_id), '{}') into v_users
      from public.group_participants
     where group_lesson_id = p_group_id and status = 'registered';
    perform public.group_notify(v_users || array[g.teacher_id], 'group_reschedule_applied', p_group_id);
  end if;

  return jsonb_build_object(
    'accepted', v_yes,
    'total', v_total,
    'pending', v_pending,
    'applied', v_applied
  );
end;
$fn$;

-- Müəllim in_progress zamanı iştirak işarəsini qoya və ya düzəldə bilər (tamamlamadan əvvəl)
create or replace function public.mark_group_attendance(
  p_group_id uuid,
  p_user_id  uuid,
  p_present  boolean
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
begin
  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id <> auth.uid() then raise exception 'Yalnız müəllim'; end if;
  if g.status <> 'in_progress' or g.settlement_done then
    raise exception 'ATTENDANCE_ONLY_IN_PROGRESS';
  end if;

  update public.group_participants
     set status = case when p_present then 'attended' else 'absent' end,
         attendance_marked_at = now()
   where group_lesson_id = p_group_id
     and user_id = p_user_id
     and status in ('registered','attended','absent');
  if not found then raise exception 'QEYDIYYAT_TAPILMADI'; end if;
end;
$fn$;

-- Tələbə öz iştirakını təsdiqləyir (Spec #9)
create or replace function public.confirm_group_participation(p_group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  g public.group_lessons%rowtype;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.status not in ('in_progress','completed') then
    raise exception 'CONFIRM_NOT_READY';
  end if;

  update public.group_participants
     set student_confirmed_at = coalesce(student_confirmed_at, now())
   where group_lesson_id = p_group_id
     and user_id = v_uid
     and status in ('registered','attended');
  if not found then raise exception 'NOT_PARTICIPANT'; end if;
end;
$fn$;

-- Müəllim və ya tələbə qrup dərsində texniki problem bildirir (Spec #9)
create or replace function public.report_group_issue(
  p_group_id    uuid,
  p_description text
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  g public.group_lessons%rowtype;
  v_clean text := left(btrim(coalesce(p_description, '')), 500);
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;
  if length(v_clean) < 5 then raise exception 'ISSUE_TOO_SHORT'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;

  if not public.is_group_authorized_member(p_group_id, v_uid) then
    raise exception 'FORBIDDEN';
  end if;

  if g.teacher_id = v_uid then
    perform set_config('app.bypass_group_guard', 'on', true);
    update public.group_lessons
       set technical_issue_note = v_clean
     where id = p_group_id;
  end if;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values
    ('group_technical_issue', v_uid, 'group_lesson', p_group_id::text,
     jsonb_build_object('description', v_clean, 'role',
       case when g.teacher_id = v_uid then 'teacher' else 'student' end),
     'warning');
end;
$fn$;

-- Tamamlanmış qrup dərsindən sonra tələbə rəy göndərir (Spec #9)
create or replace function public.submit_group_review(
  p_group_id uuid,
  p_rating   int,
  p_comment  text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  g public.group_lessons%rowtype;
  v_clean text := nullif(btrim(coalesce(p_comment, '')), '');
  v_mod_status text;
  v_mod_reason text;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'INVALID_RATING';
  end if;

  select * into g from public.group_lessons where id = p_group_id;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.status <> 'completed' then raise exception 'LESSON_NOT_COMPLETED'; end if;
  if g.teacher_id = v_uid then raise exception 'OWN_LESSON'; end if;

  if not exists (
    select 1 from public.group_participants
     where group_lesson_id = p_group_id
       and user_id = v_uid
       and status = 'attended'
  ) then
    raise exception 'ONLY_ATTENDED_CAN_REVIEW';
  end if;

  insert into public.reviews (
    lesson_request_id, group_lesson_id, reviewer_id, teacher_id, rating, comment
  ) values (
    null, p_group_id, v_uid, g.teacher_id, p_rating, v_clean
  )
  on conflict (group_lesson_id, reviewer_id) where group_lesson_id is not null
  do update set
    rating = excluded.rating,
    comment = excluded.comment
  returning moderation_status, moderation_reason
  into v_mod_status, v_mod_reason;

  return jsonb_build_object(
    'ok', true,
    'moderation_status', coalesce(v_mod_status, 'approved'),
    'moderation_reason', v_mod_reason
  );
end;
$fn$;

-- ---------------------------------------------------------------------
-- 6) İcra hüquqlarının sərtləşdirilməsi (anon SECURITY DEFINER xəbərdarlıqları)
-- ---------------------------------------------------------------------
revoke all on function public.group_setting(text, numeric) from public, anon, authenticated;
revoke all on function public.group_notify(uuid[], text, uuid) from public, anon, authenticated;
revoke all on function public.is_group_authorized_member(uuid, uuid) from public, anon;
revoke all on function public.group_card_counts(uuid) from public;
grant execute on function public.group_card_counts(uuid) to anon, authenticated;
grant execute on function public.is_group_authorized_member(uuid, uuid) to authenticated;

revoke all on function public.create_group_lesson(text,text,text,text,text,text,numeric,timestamptz,int,int,numeric,text,text,boolean) from public, anon;
revoke all on function public.update_group_lesson(uuid,text,text,text,text,text,text) from public, anon;
revoke all on function public.publish_group_lesson(uuid) from public, anon;
revoke all on function public.join_group_lesson(uuid) from public, anon;
revoke all on function public.leave_group_lesson(uuid) from public, anon;
revoke all on function public.join_group_waitlist(uuid) from public, anon;
revoke all on function public.leave_group_waitlist(uuid) from public, anon;
revoke all on function public.confirm_group_lesson(uuid) from public, anon;
revoke all on function public.cancel_group_lesson(uuid,text) from public, anon;
revoke all on function public.propose_group_reschedule(uuid,timestamptz) from public, anon;
revoke all on function public.respond_group_reschedule(uuid,boolean) from public, anon;
revoke all on function public.mark_group_attendance(uuid,uuid,boolean) from public, anon;
revoke all on function public.complete_group_lesson(uuid) from public, anon;
revoke all on function public.get_group_room(uuid) from public, anon;
revoke all on function public.confirm_group_participation(uuid) from public, anon;
revoke all on function public.report_group_issue(uuid,text) from public, anon;
revoke all on function public.submit_group_review(uuid,int,text) from public, anon;
revoke all on function public.ensure_notification_prefs(uuid) from public, anon;

-- Daxili trigger funksiyalarından anon icrasını bağla
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.notify_request_change() from public, anon, authenticated;

grant execute on function public.create_group_lesson(text,text,text,text,text,text,numeric,timestamptz,int,int,numeric,text,text,boolean) to authenticated;
grant execute on function public.update_group_lesson(uuid,text,text,text,text,text,text) to authenticated;
grant execute on function public.publish_group_lesson(uuid) to authenticated;
grant execute on function public.join_group_lesson(uuid) to authenticated;
grant execute on function public.leave_group_lesson(uuid) to authenticated;
grant execute on function public.join_group_waitlist(uuid) to authenticated;
grant execute on function public.leave_group_waitlist(uuid) to authenticated;
grant execute on function public.confirm_group_lesson(uuid) to authenticated;
grant execute on function public.cancel_group_lesson(uuid,text) to authenticated;
grant execute on function public.propose_group_reschedule(uuid,timestamptz) to authenticated;
grant execute on function public.respond_group_reschedule(uuid,boolean) to authenticated;
grant execute on function public.mark_group_attendance(uuid,uuid,boolean) to authenticated;
grant execute on function public.complete_group_lesson(uuid) to authenticated;
grant execute on function public.get_group_room(uuid) to authenticated;
grant execute on function public.confirm_group_participation(uuid) to authenticated;
grant execute on function public.report_group_issue(uuid,text) to authenticated;
grant execute on function public.submit_group_review(uuid,int,text) to authenticated;
grant execute on function public.ensure_notification_prefs(uuid) to authenticated;

commit;
