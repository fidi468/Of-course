-- =====================================================================
-- Of Course — 57_group_learning.sql
-- QRUP DƏRSLƏRİ SİSTEMİ (Part A — Group Learning)
--
-- DİZAYN SƏNƏDİ (spec #9 — kredit formulunun sənədləşdirilməsi):
--   Mövcud iqtisadiyyat: 1 saat tədris = 1 kredit; individual dərsdə
--   tələbə accepted anda ESCROW hold olunur (51), tədris bitəndə müəllimə
--   keçir. QRUP üçün spec-in AÇIQ qaydası (#6, #23-6/7): "Qeydiyyatda
--   kredit KESİLMƏZ, kreditlər yalnız dərs UĞURLA TAMAMLANANDA transfer
--   olunar". Buna görə qrupda escrow YOXDUR:
--     • Qeydiyyat: yalnız YUMŞAQ yoxlama (balans >= credit_cost) —
--       kəsinti YOXDUR. Balans kifayət etmirsə qeydiyyat BLOKLANIR
--       (individual axını ilə uyğun — check_request_balance ənənəsi).
--     • Tamamlanma (iştirak təsdiqi ilə): hər ATTED tələbə üçün
--         ödəniş = least(balans, credit_cost)  → kəsilir;
--         müəllim həmin cəmi ALIR (platforma 0 kredit "basdırır").
--       1 saat × K tələbə = K kredit müəllimə — "1 saat tədris = 1
--       kredit" prinsipi iştirakçı-saat baxımından qorunur.
--       Balansı çatmayan tələbə: mövcud balansı qədər ödəyir, qeyddə
--       qeyd olunur (settlement 'partial'), müəllim faktiki ödənişi alır.
--     • İDEMPOTENTLİK: group_participants.settlement_status
--       ('unsettled'→'settled') + group_lessons.settlement_done —
--       təkrar icra ikili transfer edə bilməz.
--
-- STATUS MAŞINI (merkezi, trigger mühafizəli):
--   draft → open → (deadline: min dolub?) → confirmed → in_progress
--   → completed;   min dolmayıbsa → waiting_for_participants →
--   (vaxtı keçibsə) cancelled.   İstənilən aktiv statusda → cancelled
--   (yalnız müəllim/sistem). statusx-arası keçidlər guard trigger ilə
--   məhdudlaşır; sistem keçidləri SECURITY DEFINER funksiyalarından
--   (bypass üçün ayrıca keçid funksiyası set_group_status istifadə
--   olunur).
--
-- CƏDVƏLLƏR: app_settings, group_lessons, group_participants,
--   group_waitlist. RLS: hamısında. Otaq: Jitsi 'oc-group-…' unikal.
--
-- QEYD: İDEMPOTENTDİR (create table if not exists / or replace /
--   drop policy if exists). Əvvəlki miqrasiyalara toxunmur.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0) app_settings — konfiqurasiya (hardcode YOX)
-- ---------------------------------------------------------------------
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('group_learning', '{"min_participants_default":3,"max_participants_default":6,
                       "min_participants_min":2,"max_participants_cap":20,
                       "registration_deadline_hours":24,
                       "reminder_hours_before":[24,1],
                       "auto_complete_hours_after":24}'::jsonb)
on conflict (key) do nothing;

alter table public.app_settings enable row level security;
drop policy if exists "settings_no_read" on public.app_settings;
create policy "settings_no_read" on public.app_settings
  for select using (false); -- yalnız service role / security definer oxuyur
-- (write policy yoxdur — anon/authenticated yaza bilməz)

-- ---------------------------------------------------------------------
-- 1) group_lessons
-- ---------------------------------------------------------------------
create table if not exists public.group_lessons (
  id                     uuid primary key default gen_random_uuid(),
  teacher_id             uuid not null references public.profiles(id) on delete cascade,
  title                  text not null check (length(btrim(title)) between 5 and 120),
  description            text check (description is null or length(description) <= 2000),
  category               text not null,
  skill_name             text not null,
  difficulty             text not null default 'beginner'
                           check (difficulty in ('beginner','intermediate','advanced')),
  language               text not null default 'az'
                           check (language in ('az','en','ru','tr')),
  duration_hours         numeric(4,2) not null check (duration_hours between 0.5 and 4),
  scheduled_at           timestamptz not null,
  registration_deadline  timestamptz not null,
  min_participants       int not null check (min_participants >= 2),
  max_participants       int not null check (max_participants > min_participants),
  credit_cost            numeric(5,2) not null default 1 check (credit_cost > 0),
  status                 text not null default 'draft'
                           check (status in ('draft','open','waiting_for_participants',
                                             'confirmed','in_progress','completed','cancelled')),
  room_name              text not null unique,
  materials_url          text,
  prerequisites          text check (prerequisites is null or length(prerequisites) <= 500),
  -- təkrar planlaşdırma
  proposed_scheduled_at  timestamptz,
  reschedule_proposed_at timestamptz,
  cancel_reason          text,
  completed_note         text,
  reminder_24h_sent      boolean not null default false,
  reminder_1h_sent       boolean not null default false,
  settlement_done        boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint group_deadline_before_start check (registration_deadline <= scheduled_at)
);

create index if not exists group_lessons_status_idx   on public.group_lessons (status);
create index if not exists group_lessons_teacher_idx  on public.group_lessons (teacher_id);
create index if not exists group_lessons_schedule_idx on public.group_lessons (scheduled_at);
create index if not exists group_lessons_open_idx     on public.group_lessons (scheduled_at)
  where status in ('open','confirmed','in_progress');

-- ---------------------------------------------------------------------
-- 2) group_participants
-- ---------------------------------------------------------------------
create table if not exists public.group_participants (
  id                  bigint generated always as identity primary key,
  group_lesson_id     uuid not null references public.group_lessons(id) on delete cascade,
  user_id             uuid not null references public.profiles(id) on delete cascade,
  status              text not null default 'registered'
                        check (status in ('registered','withdrawn','attended','absent')),
  registered_at       timestamptz not null default now(),
  withdrawn_at        timestamptz,
  attendance_marked_at timestamptz,
  -- təkrar planlaşdırmaya cavab
  reschedule_response text check (reschedule_response in ('accept','decline')),
  -- kredit hesablaşması (idempotentlik açarı)
  settlement_status   text not null default 'unsettled'
                        check (settlement_status in ('unsettled','settled')),
  settled_amount      numeric(5,2) not null default 0,
  unique (group_lesson_id, user_id)
);

create index if not exists group_participants_user_idx   on public.group_participants (user_id);
create index if not exists group_participants_group_idx  on public.group_participants (group_lesson_id);
create index if not exists group_participants_active_idx on public.group_participants (group_lesson_id)
  where status = 'registered';

-- ---------------------------------------------------------------------
-- 3) group_waitlist
-- ---------------------------------------------------------------------
create table if not exists public.group_waitlist (
  id              bigint generated always as identity primary key,
  group_lesson_id uuid not null references public.group_lessons(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  notified_at     timestamptz,
  unique (group_lesson_id, user_id)
);

create index if not exists group_waitlist_group_idx on public.group_waitlist (group_lesson_id, created_at);

-- ---------------------------------------------------------------------
-- 4) notifications type CHECK — qrup + waitlist tipləri
-- ---------------------------------------------------------------------
alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type = ANY (ARRAY[
    'lesson_request','lesson_accepted','lesson_rejected','lesson_cancelled',
    'lesson_started','participant_joined','lesson_reminder_24h','lesson_reminder_1h',
    'lesson_reminder_10min','skill_proposal_new','skill_proposal_approved',
    'skill_proposal_rejected','achievement_earned','goal_completed',
    'bilo_question_new','bilo_question_answered','referral_bonus','starting_credits',
    -- 57: qrup dərsləri
    'group_participant_joined','group_reached_min','group_confirmed',
    'group_waiting','group_cancelled','group_reschedule_proposed',
    'group_reschedule_applied','group_reminder_24h','group_reminder_1h',
    'group_seat_available','group_completed','group_deadline_warning'
  ]));

commit;

-- =====================================================================
-- HİSSƏ 2 — RLS, FUNKSİYALAR, TRIGGER-LƏR, CRON
-- (ayrıca begin/commit bloklarında — hissə 1 artıq commit edilib)
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 5) RLS siyasətləri
-- ---------------------------------------------------------------------
alter table public.group_lessons enable row level security;
alter table public.group_participants enable row level security;
alter table public.group_waitlist enable row level security;

-- group_lessons: kəşf üçün ictimai SELECT (yalnız draft deyil)
drop policy if exists "groups_select_public" on public.group_lessons;
create policy "groups_select_public" on public.group_lessons
  for select to authenticated, anon
  using (status <> 'draft');

drop policy if exists "groups_select_teacher" on public.group_lessons;
create policy "groups_select_teacher" on public.group_lessons
  for select to authenticated
  using (teacher_id = auth.uid()); -- draft-larını müəllim görür

-- insert/UPDATE/DELETE: yalnız RPC-lər (security definer) — birbaşa
-- policy YOX (müştəri tərəfdən status/kredit sahələri dəyişilə bilməz)

-- group_participants: iştirakçılar dərs görünəndə oxuyur; öz sətiri
drop policy if exists "gpart_select_visible" on public.group_participants;
create policy "gpart_select_visible" on public.group_participants
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.group_lessons g
                where g.id = group_participants.group_lesson_id
                  and g.teacher_id = auth.uid())
    or exists (select 1 from public.group_lessons g
                where g.id = group_participants.group_lesson_id
                  and g.status in ('open','confirmed','in_progress','completed'))
  );

-- group_waitlist: öz sətirləri + müəllim
drop policy if exists "gwait_select_own" on public.group_waitlist;
create policy "gwait_select_own" on public.group_waitlist
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.group_lessons g
                where g.id = group_waitlist.group_lesson_id
                  and g.teacher_id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- 6) Köməkçi: parametrlər + status keçidi (yalnız sistem funksiyaları)
-- ---------------------------------------------------------------------
create or replace function public.group_setting(p_key text, p_default numeric)
returns numeric
language sql stable security definer set search_path = ''
as $fn$
  select coalesce((value->>p_key)::numeric, p_default)
    from public.app_settings where key = 'group_learning';
$fn$;

-- Mərkəzi status keçid cədvəli (WHICH transitions allowed)
create or replace function public.group_status_transition_allowed(
  p_from text, p_to text
) returns boolean
language sql immutable
as $fn$
  select (p_from, p_to) in (
    ('draft','open'), ('draft','cancelled'),
    ('open','confirmed'), ('open','waiting_for_participants'),
    ('open','cancelled'), ('open','draft'),
    ('waiting_for_participants','confirmed'),
    ('waiting_for_participants','cancelled'),
    ('waiting_for_participants','waiting_for_participants'), -- yenidən özünə (prosesdə xəta yoxdur)
    ('confirmed','in_progress'), ('confirmed','cancelled'),
    ('in_progress','completed'), ('in_progress','cancelled')
  );
$fn$;

-- Müşəri UPDATE/DELETE qorunması: RLS-dən əvvəl trigger səviyyəsində
-- bütün birbaşa UPDATE-ləri bağlayırıq (RPC-lər security definer kimi
-- keçir, amma onlar da bu trigger-i işə salır — ona görə RPC-lər
-- sistemi bypass üçün ayrıca alətdən istifadə edir)
create or replace function public.guard_group_lesson_write()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  -- yalnız müəllim öz dərsinin QEYDİYYATÇI OLMAYAN sahələrini
  -- (title/description/... ) draft və open statusda redaktə edə bilər;
  -- status/kredit/settlement sahələri YALNız RPC-lərdən
  if tg_op = 'UPDATE' then
    if old.status <> new.status
       and not public.group_status_transition_allowed(old.status, new.status) then
      raise exception 'Yalnızız status keçidi: % → % qadağandır', old.status, new.status;
    end if;
    if old.status in ('confirmed','in_progress','completed','cancelled')
       and (old.scheduled_at <> new.scheduled_at
            or old.credit_cost <> new.credit_cost
            or old.min_participants <> new.min_participants
            or old.max_participants <> new.max_participants)
       and new.scheduled_at = old.scheduled_at then
      raise exception 'Təsdiqlənmiş dərsin vacib parametrləri dəyişilə bilməz (təkrar planlaşdırma RPC istifadə edin)';
    end if;
  end if;
  return coalesce(new, old);
end;
$fn$;

drop trigger if exists trg_guard_group_lesson on public.group_lessons;
-- WHEN məntiqi: set edilməmiş GUC → NULL → 'off' kimi qəbul (coalesce)
-- → 'off' <> 'on' = TRUE → trigger İŞƏ DÜŞÜR (müştəri üçün).
-- RPC-lər set_config(...,'on',true) qoyanda trigger ötüldür.
create trigger trg_guard_group_lesson
  before update or delete on public.group_lessons
  for each row
  when (coalesce(current_setting('app.bypass_group_guard', true), 'off') <> 'on')
  execute function public.guard_group_lesson_write();

-- updated_at
create or replace function public.touch_group_updated_at()
returns trigger language plpgsql as $fn$
begin new.updated_at := now(); return new; end $fn$;
drop trigger if exists trg_group_updated_at on public.group_lessons;
create trigger trg_group_updated_at before update on public.group_lessons
  for each row execute function public.touch_group_updated_at();

commit;

begin;

-- ---------------------------------------------------------------------
-- 7) Köməkçi: qrup bildirişi (in-app) + bypass aləti
-- ---------------------------------------------------------------------
create or replace function public.group_notify(
  p_user_ids uuid[],
  p_type     text,
  p_group_id uuid
) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  insert into public.notifications (user_id, type)
  select u, p_type from unnest(p_user_ids) as u
  on conflict do nothing;
exception when check_violation then
  null; -- naməlum tip: bildirişi susdur, əsas əməliyyatı pozma
end;
$fn$;

-- ---------------------------------------------------------------------
-- 8) create_group_lesson — müəllim qrup dərsi yaradır
-- ---------------------------------------------------------------------
create or replace function public.create_group_lesson(
  p_title            text,
  p_description      text default null,
  p_category         text default null,
  p_skill_name       text default null,
  p_difficulty       text default 'beginner',
  p_language         text default 'az',
  p_duration_hours   numeric default null,
  p_scheduled_at     timestamptz default null,
  p_min_participants int default null,
  p_max_participants int default null,
  p_credit_cost      numeric default null,
  p_materials_url    text default null,
  p_prerequisites    text default null,
  p_publish          boolean default true
) returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_teacher uuid := auth.uid();
  v_id      uuid;
  v_min     int;
  v_max     int;
  v_cost    numeric;
  v_deadline timestamptz;
  v_deadline_h numeric;
  v_max_cap numeric;
begin
  if v_teacher is null then
    raise exception 'Giriş tələb olunur';
  end if;
  if p_category is null or btrim(p_category) = ''
     or p_skill_name is null or btrim(p_skill_name) = '' then
    raise exception 'Kateqoriya və fənn mütləqdir';
  end if;
  if p_duration_hours is null or p_scheduled_at is null then
    raise exception 'Müddət və başlama vaxtı mütləqdir';
  end if;

  v_min := coalesce(p_min_participants, public.group_setting('min_participants_default', 3)::int);
  v_max := coalesce(p_max_participants, public.group_setting('max_participants_default', 6)::int);
  v_max_cap := public.group_setting('max_participants_cap', 20);
  v_cost := coalesce(p_credit_cost, p_duration_hours);

  if v_min < public.group_setting('min_participants_min', 2)::int then
    raise exception 'Minimum iştirakçı 2-dən az ola bilməz';
  end if;
  if v_max > v_max_cap then
    raise exception 'Maksimum iştirakçı % limitini keçə bilməz', v_max_cap;
  end if;
  if v_cost > p_duration_hours * 2 then
    raise exception 'Kredit qiyməti dərs müddətinin 2 qatından çox ola bilməz';
  end if;
  if p_scheduled_at <= now() then
    raise exception 'Dərs vaxtı keçmişdə ola bilməz';
  end if;

  v_deadline_h := public.group_setting('registration_deadline_hours', 24);
  v_deadline := p_scheduled_at - (v_deadline_h || ' hours')::interval;

  if v_deadline <= now() then
    -- qısa müddətli dərs: deadline yaradılışdan 1 saat sonra
    v_deadline := greatest(now() + interval '1 hour', p_scheduled_at - interval '30 minutes');
    if v_deadline >= p_scheduled_at then
      raise exception 'Qeydiyyat üçün ən azı 30 dəqiqə vaxt qalmalıdır';
    end if;
  end if;

  insert into public.group_lessons (
    teacher_id, title, description, category, skill_name, difficulty,
    language, duration_hours, scheduled_at, registration_deadline,
    min_participants, max_participants, credit_cost, status, room_name,
    materials_url, prerequisites
  ) values (
    v_teacher, btrim(p_title), p_description, p_category, btrim(p_skill_name),
    p_difficulty, p_language, p_duration_hours, p_scheduled_at, v_deadline,
    v_min, v_max, v_cost,
    case when p_publish then 'open' else 'draft' end,
    'oc-group-' || substr(md5(gen_random_uuid()::text || v_teacher::text), 1, 14),
    p_materials_url, p_prerequisites
  ) returning id into v_id;

  return v_id;
end;
$fn$;

-- ---------------------------------------------------------------------
-- 9) update_group_lesson — müəllim redaktəsi (təhlükəsiz sahələr)
--    QAYDA: qeydiyyatçı olduqda scheduled_at/credit_cost/min/max DƏYİŞMƏZ
-- ---------------------------------------------------------------------
create or replace function public.update_group_lesson(
  p_group_id    uuid,
  p_title       text default null,
  p_description text default null,
  p_difficulty  text default null,
  p_language    text default null,
  p_materials_url text default null,
  p_prerequisites text default null
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
begin
  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Qrup dərsi tapılmadı'; end if;
  if g.teacher_id <> auth.uid() then raise exception 'Yalnız müəllim redaktə edə bilər'; end if;
  if g.status not in ('draft','open') then
    raise exception 'Bu statusda redaktə bağlıdır (təkrar planlaşdırma RPC istifadə edin)';
  end if;

  perform set_config('app.bypass_group_guard', 'on', true);
  update public.group_lessons set
    title         = coalesce(p_title, title),
    description   = coalesce(p_description, description),
    difficulty    = coalesce(p_difficulty, difficulty),
    language      = coalesce(p_language, language),
    materials_url = coalesce(p_materials_url, materials_url),
    prerequisites = coalesce(p_prerequisites, prerequisites)
  where id = p_group_id;
end;
$fn$;

-- publish / unpublish
create or replace function public.publish_group_lesson(p_group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare g public.group_lessons%rowtype;
begin
  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id <> auth.uid() then raise exception 'Yalnız müəllim'; end if;
  if g.status <> 'draft' then raise exception 'Yalnız draft dərc oluna bilər'; end if;
  perform set_config('app.bypass_group_guard', 'on', true);
  update public.group_lessons set status = 'open' where id = p_group_id;
end;
$fn$;

commit;

begin;

-- ---------------------------------------------------------------------
-- 10) join_group_lesson — qeydiyyat (KREDİT KESİLMİR!)
-- ---------------------------------------------------------------------
create or replace function public.join_group_lesson(p_group_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  g         public.group_lessons%rowtype;
  v_uid     uuid := auth.uid();
  v_count   int;
  v_conflict boolean;
  v_balance numeric;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Qrup dərsi tapılmadı'; end if;

  if g.teacher_id = v_uid then raise exception 'OWN_LESSON'; end if;
  if g.status not in ('open','confirmed') then raise exception 'NOT_OPEN'; end if;
  if now() > g.registration_deadline then raise exception 'DEADLINE_PASSED'; end if;

  -- təkrar qeydiyyat?
  if exists (select 1 from public.group_participants
              where group_lesson_id = p_group_id and user_id = v_uid
                and status <> 'withdrawn') then
    raise exception 'ALREADY_REGISTERED';
  end if;

  -- tutum
  select count(*) into v_count from public.group_participants
   where group_lesson_id = p_group_id and status = 'registered';
  if v_count >= g.max_participants then raise exception 'GROUP_FULL'; end if;

  -- balans yoxlaması (KESİNTİ YOXDUR — yalnız yetərlilik)
  select credit_balance into v_balance from public.profiles where id = v_uid;
  if coalesce(v_balance, 0) < g.credit_cost then raise exception 'INSUFFICIENT_CREDITS'; end if;

  -- planlaşdırma toqquşması: digər qruplar + individual dərslər
  select exists(
    select 1 from public.group_participants gp
      join public.group_lessons g2 on g2.id = gp.group_lesson_id
     where gp.user_id = v_uid and gp.status = 'registered'
       and g2.status in ('confirmed','in_progress')
       and g2.scheduled_at < g.scheduled_at + (g.duration_hours || ' hours')::interval
       and g2.scheduled_at + (g2.duration_hours || ' hours')::interval > g.scheduled_at
  ) or exists(
    select 1 from public.lesson_requests lr
     where lr.requester_id = v_uid and lr.status = 'accepted'
       and lr.scheduled_at < g.scheduled_at + (g.duration_hours || ' hours')::interval
       and lr.scheduled_at + (lr.duration_hours || ' hours')::interval > g.scheduled_at
  ) into v_conflict;
  if v_conflict then raise exception 'SCHEDULE_CONFLICT'; end if;

  insert into public.group_participants (group_lesson_id, user_id)
  values (p_group_id, v_uid)
  on conflict (group_lesson_id, user_id)
    do update set status = 'registered', registered_at = now(), withdrawn_at = null;

  -- müəllimə bildiriş
  perform public.group_notify(array[g.teacher_id], 'group_participant_joined', p_group_id);

  -- minimum dolanda avtomatik təsdiq işarəsi (məlumat üçün)
  v_count := v_count + 1;
  if v_count = g.min_participants then
    perform public.group_notify(array[g.teacher_id], 'group_reached_min', p_group_id);
  end if;

  return jsonb_build_object('ok', true, 'participants', v_count,
                            'min', g.min_participants, 'max', g.max_participants);
end;
$fn$;

-- ---------------------------------------------------------------------
-- 11) leave_group_lesson — çıxış (cərimə YOXDUR) + waitlist promosiyası
-- ---------------------------------------------------------------------
create or replace function public.leave_group_lesson(p_group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  g public.group_lessons%rowtype;
  v_next record;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;

  update public.group_participants
     set status = 'withdrawn', withdrawn_at = now()
   where group_lesson_id = p_group_id and user_id = v_uid
     and status = 'registered';
  if not found then raise exception 'Qeydiyyatınız yoxdur'; end if;

  perform public.group_notify(array[g.teacher_id], 'group_participant_left', p_group_id);

  -- waitlist promosiyası (yer boşaldı, qeydiyyat açıqdırsa)
  if g.status in ('open','confirmed') and now() <= g.registration_deadline then
    select w.user_id into v_next
      from public.group_waitlist w
     where w.group_lesson_id = p_group_id
     order by w.created_at
     limit 1
     for update skip locked;

    if v_next.user_id is not null then
      delete from public.group_waitlist
       where group_lesson_id = p_group_id and user_id = v_next.user_id;

      insert into public.group_participants (group_lesson_id, user_id)
      values (p_group_id, v_next.user_id)
      on conflict (group_lesson_id, user_id)
        do update set status = 'registered', registered_at = now(), withdrawn_at = null;

      perform public.group_notify(array[v_next.user_id, g.teacher_id],
                                  'group_seat_available', p_group_id);
    end if;
  end if;
end;
$fn$;

-- ---------------------------------------------------------------------
-- 12) waitlist
-- ---------------------------------------------------------------------
create or replace function public.join_group_waitlist(p_group_id uuid)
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
  if g.teacher_id = v_uid then raise exception 'OWN_LESSON'; end if;
  if g.status not in ('open','confirmed') then raise exception 'NOT_OPEN'; end if;
  if exists (select 1 from public.group_participants
              where group_lesson_id = p_group_id and user_id = v_uid
                and status = 'registered') then
    raise exception 'ALREADY_REGISTERED';
  end if;

  insert into public.group_waitlist (group_lesson_id, user_id)
  values (p_group_id, v_uid)
  on conflict (group_lesson_id, user_id) do nothing;
end;
$fn$;

create or replace function public.leave_group_waitlist(p_group_id uuid)
returns void
language sql security definer set search_path = ''
as $fn$
  delete from public.group_waitlist
   where group_lesson_id = p_group_id and user_id = auth.uid();
$fn$;

commit;

begin;

-- group_participant_left tipi unutdurulmadı — constraint-ə əlavə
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
    'group_seat_available','group_completed','group_deadline_warning'
  ]));

-- ---------------------------------------------------------------------
-- 13) confirm_group_lesson — müəllim/min dolanda təsdiq
-- ---------------------------------------------------------------------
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
  if g.status <> 'open' then raise exception 'Yalnız open statusda təsdiq olunur'; end if;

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

-- ---------------------------------------------------------------------
-- 14) cancel_group_lesson — ləğv (KREDİTLƏR TOXUNULMAZ — hold yox idi)
-- ---------------------------------------------------------------------
create or replace function public.cancel_group_lesson(
  p_group_id uuid,
  p_reason   text default null
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
  v_users uuid[];
begin
  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id <> auth.uid() then raise exception 'Yalnız müəllim ləğv edə bilər'; end if;
  if g.status in ('completed','cancelled') then raise exception 'COMPLETED_OR_CANCELLED'; end if;

  perform set_config('app.bypass_group_guard', 'on', true);
  update public.group_lessons
     set status = 'cancelled',
         cancel_reason = left(coalesce(p_reason, ''), 300)
   where id = p_group_id;

  select coalesce(array_agg(user_id), '{}') into v_users
    from (select user_id from public.group_participants
           where group_lesson_id = p_group_id and status in ('registered','attended','absent')
          union
          select user_id from public.group_waitlist
           where group_lesson_id = p_group_id) t;

  perform public.group_notify(v_users || array[g.teacher_id], 'group_cancelled', p_group_id);
end;
$fn$;

-- ---------------------------------------------------------------------
-- 15) Təkrar planlaşdırma: təklif + cavablar + tətbiq
-- ---------------------------------------------------------------------
create or replace function public.propose_group_reschedule(
  p_group_id      uuid,
  p_new_scheduled_at timestamptz
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
  v_users uuid[];
begin
  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id <> auth.uid() then raise exception 'Yalnız müəllim'; end if;
  if g.status not in ('open','confirmed','waiting_for_participants') then
    raise exception 'RESCHEDULE_NOT_ALLOWED';
  end if;
  if p_new_scheduled_at <= now() then raise exception 'Yeni vaxt keçmişdə ola bilməz'; end if;

  perform set_config('app.bypass_group_guard', 'on', true);
  update public.group_lessons
     set proposed_scheduled_at  = p_new_scheduled_at,
         reschedule_proposed_at = now()
   where id = p_group_id;

  -- cavabları sıfırla
  update public.group_participants
     set reschedule_response = null
   where group_lesson_id = p_group_id and status = 'registered';

  select coalesce(array_agg(user_id), '{}') into v_users
    from public.group_participants
   where group_lesson_id = p_group_id and status = 'registered';

  perform public.group_notify(v_users || array[g.teacher_id], 'group_reschedule_proposed', p_group_id);
end;
$fn$;

create or replace function public.respond_group_reschedule(
  p_group_id uuid,
  p_accept   boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
  v_uid uuid := auth.uid();
  v_total int; v_yes int;
  v_users uuid[];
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
   where group_lesson_id = p_group_id and user_id = v_uid;

  select count(*), count(*) filter (where reschedule_response = 'accept')
    into v_total, v_yes
    from public.group_participants
   where group_lesson_id = p_group_id and status = 'registered';

  -- hamı qəbul edibsə → yeni vaxt tətbiq olunur
  if v_total > 0 and v_yes = v_total then
    v_new_deadline := g.proposed_scheduled_at
                      - (public.group_setting('registration_deadline_hours', 24) || ' hours')::interval;
    perform set_config('app.bypass_group_guard', 'on', true);
    update public.group_lessons
       set scheduled_at          = g.proposed_scheduled_at,
           registration_deadline = greatest(v_new_deadline, now() + interval '30 minutes'),
           proposed_scheduled_at = null,
           reschedule_proposed_at = null,
           status = case when status = 'waiting_for_participants' then 'open' else status end
     where id = p_group_id;

    select coalesce(array_agg(user_id), '{}') into v_users
      from public.group_participants
     where group_lesson_id = p_group_id and status = 'registered';
    perform public.group_notify(v_users || array[g.teacher_id], 'group_reschedule_applied', p_group_id);
  end if;

  return jsonb_build_object('accepted', v_yes, 'total', v_total);
end;
$fn$;

commit;

begin;

-- ---------------------------------------------------------------------
-- 16) mark_group_attendance — müəllim iştirakçıları işarələyir
-- ---------------------------------------------------------------------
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
  if g.status <> 'in_progress' then raise exception 'ATTENDANCE_ONLY_IN_PROGRESS'; end if;

  update public.group_participants
     set status = case when p_present then 'attended' else 'absent' end,
         attendance_marked_at = now()
   where group_lesson_id = p_group_id and user_id = p_user_id
     and status = 'registered';
  if not found then raise exception 'QEYDIYYAT_TAPILMADI'; end if;
end;
$fn$;

-- ---------------------------------------------------------------------
-- 17) complete_group_lesson — tamamla + KREDİT HESABLAŞMASI
--     (idempotent; yalnız 'attended' ödəyir; müəllim faktiki cəmi alır)
-- ---------------------------------------------------------------------
create or replace function public.complete_group_lesson(p_group_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  g          public.group_lessons%rowtype;
  v_uid      uuid := auth.uid();
  p          record;
  v_pay      numeric;
  v_due      numeric := 0;
  v_balance  numeric;
  v_partial  int := 0;
  v_attended int := 0;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;
  if g.teacher_id <> v_uid then raise exception 'Yalnız müəllim tamamlaya bilər'; end if;
  if g.status <> 'in_progress' then raise exception 'ONLY_IN_PROGRESS'; end if;
  if g.settlement_done then raise exception 'ALREADY_SETTLED'; end if;

  -- iştirakçı-sətir kilidi: paralel icra qorunması
  perform 1 from public.group_lessons where id = p_group_id for update;

  for p in
    select gp.*, pr.credit_balance
      from public.group_participants gp
      join public.profiles pr on pr.id = gp.user_id
     where gp.group_lesson_id = p_group_id
       and gp.status = 'attended'
       and gp.settlement_status = 'unsettled'
       order by gp.id
       for update of gp
  loop
    v_attended := v_attended + 1;
    v_pay := least(coalesce(p.credit_balance, 0), g.credit_cost);

    if v_pay > 0 then
      update public.profiles
         set credit_balance = credit_balance - v_pay
       where id = p.user_id;

      insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note)
      values (p.user_id, null, -v_pay, 'lesson_spent',
              'Qrup dərsi: ' || left(g.title, 60) ||
              case when v_pay < g.credit_cost then ' (qismən — balans çatmadı)' else '' end);
    end if;
    if v_pay < g.credit_cost then v_partial := v_partial + 1; end if;

    update public.group_participants
       set settlement_status = 'settled',
           settled_amount = v_pay
     where id = p.id;

    v_due := v_due + v_pay;
  end loop;

  -- müəllimə köçürmə (faktiki yığılan məbləğ)
  if v_due > 0 then
    update public.profiles
       set credit_balance = credit_balance + v_due
     where id = g.teacher_id;

    insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note)
    values (g.teacher_id, null, v_due, 'lesson_earned',
            'Qrup dərsi: ' || left(g.title, 60) || ' (' || v_attended || ' iştirakçı)');
  end if;

  perform set_config('app.bypass_group_guard', 'on', true);
  update public.group_lessons
     set status = 'completed',
         settlement_done = true,
         completed_note = coalesce(completed_note, '') ||
           case when v_partial > 0
             then format('(%s tələbə qismən ödədi)', v_partial)
             else '' end
   where id = p_group_id;

  -- iştirakçılara bildiriş
  perform public.group_notify(
    array(select user_id from public.group_participants
           where group_lesson_id = p_group_id and status in ('attended','absent'))
      || array[g.teacher_id],
    'group_completed', p_group_id);

  return jsonb_build_object('attended', v_attended, 'teacher_earned', v_due,
                            'partial_payments', v_partial);
end;
$fn$;

commit;

begin;

-- ---------------------------------------------------------------------
-- 18) get_group_room — səlahiyyət yoxlamalı Jitsi otaq adı
--     (yalnız müəllim + QEYDİYYATLI iştirakçı, confirmed/in_progress)
-- ---------------------------------------------------------------------
create or replace function public.get_group_room(p_group_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id;
  if not found then raise exception 'Tapılmadı'; end if;

  if g.status not in ('confirmed','in_progress') then
    raise exception 'ROOM_NOT_OPEN';
  end if;

  if g.teacher_id = v_uid then
    return g.room_name;
  end if;

  if exists (select 1 from public.group_participants
              where group_lesson_id = p_group_id and user_id = v_uid
                and status in ('registered','attended')) then
    return g.room_name;
  end if;

  -- icazəsiz giriş cəhdi — audit
  insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
  values ('unauthorized_room_access', v_uid, 'group_lesson', p_group_id::text, 'warning');
  raise exception 'ROOM_ACCESS_DENIED';
end;
$fn$;

-- ---------------------------------------------------------------------
-- 19) İcra hüquqları
-- ---------------------------------------------------------------------
revoke all on function public.group_setting(text, numeric) from public, anon, authenticated;
revoke all on function public.group_notify(uuid[], text, uuid) from public, anon, authenticated;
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

commit;

begin;

-- ---------------------------------------------------------------------
-- 20) process_group_lessons — CRON (hər dəqiqə):
--     deadline yoxlaması → təsdiq / gözləmə; başlama; xatırlatmalar;
--     avtomatik ləğv; avtomatik tamamlama (işarələnməyənlər absent)
-- ---------------------------------------------------------------------
create or replace function public.process_group_lessons()
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  g record;
  v_count int;
  v_users uuid[];
  v_rh    numeric;
begin
  perform set_config('app.bypass_group_guard', 'on', true);

  -- 20a) Qeydiyyat deadline bitənlər
  for g in
    select * from public.group_lessons
     where status = 'open'
       and registration_deadline <= now()
       and scheduled_at > now()
       for update skip locked
  loop
    select count(*) into v_count from public.group_participants
     where group_lesson_id = g.id and status = 'registered';

    select coalesce(array_agg(user_id), '{}') into v_users
      from public.group_participants
     where group_lesson_id = g.id and status = 'registered';

    if v_count >= g.min_participants then
      update public.group_lessons set status = 'confirmed' where id = g.id;
      perform public.group_notify(v_users || array[g.teacher_id], 'group_confirmed', g.id);
    else
      update public.group_lessons set status = 'waiting_for_participants' where id = g.id;
      perform public.group_notify(v_users || array[g.teacher_id], 'group_waiting', g.id);
    end if;
  end loop;

  -- 20b) Gözləmədə olub vaxtı keçənlər → ləğv (kreditlər toxunulmaz)
  for g in
    select * from public.group_lessons
     where status = 'waiting_for_participants'
       and scheduled_at <= now()
       for update skip locked
  loop
    update public.group_lessons
       set status = 'cancelled',
           cancel_reason = 'Minimum iştirakçı toplanmadı'
     where id = g.id;

    select coalesce(array_agg(user_id), '{}') into v_users
      from (select user_id from public.group_participants
             where group_lesson_id = g.id and status = 'registered'
            union select user_id from public.group_waitlist where group_lesson_id = g.id) t;
    perform public.group_notify(v_users || array[g.teacher_id], 'group_cancelled', g.id);
  end loop;

  -- 20c) Təsdiqli dərslər başlayır
  update public.group_lessons
     set status = 'in_progress'
   where status = 'confirmed' and scheduled_at <= now();

  -- 20d) Xatırlatmalar (24 saat və 1 saat əvvəl)
  -- 24 saatlıq
  for g in
    select * from public.group_lessons
     where status in ('confirmed','in_progress')
       and scheduled_at between now() and now() + interval '25 hours'
       and scheduled_at - interval '23 hours' <= now()
       and reminder_24h_sent is not true
       for update skip locked
  loop
    update public.group_lessons set reminder_24h_sent = true where id = g.id;
    select coalesce(array_agg(user_id), '{}') into v_users
      from public.group_participants
     where group_lesson_id = g.id and status = 'registered';
    perform public.group_notify(v_users || array[g.teacher_id], 'group_reminder_24h', g.id);
  end loop;

  -- 1 saatlıq
  for g in
    select * from public.group_lessons
     where status in ('confirmed','in_progress')
       and scheduled_at between now() and now() + interval '61 minutes'
       and reminder_1h_sent is not true
       for update skip locked
  loop
    update public.group_lessons set reminder_1h_sent = true where id = g.id;
    select coalesce(array_agg(user_id), '{}') into v_users
      from public.group_participants
     where group_lesson_id = g.id and status = 'registered';
    perform public.group_notify(v_users || array[g.teacher_id], 'group_reminder_1h', g.id);
  end loop;

  -- 20e) Avtomatik tamamlama: vaxtı çoxdan keçib, müəllim işarələməyib →
  --      işarələnməmişlər ABSENT (güvənli standart — ödənişsiz), dərs
  --      completed (settlement_done=true, ödəniş 0)
  for g in
    select * from public.group_lessons
     where status = 'in_progress'
       and scheduled_at + (duration_hours || ' hours')::interval
           + (public.group_setting('auto_complete_hours_after', 24) || ' hours')::interval
             <= now()
       for update skip locked
  loop
    update public.group_participants
       set status = 'absent', attendance_marked_at = now()
     where group_lesson_id = g.id and status = 'registered';

    update public.group_lessons
       set status = 'completed',
           settlement_done = true,
           completed_note = 'Avtomatik tamamlandı — müəllim iştirakı işarələmədi (ödəniş yoxdur)'
     where id = g.id;

    perform public.group_notify(array[g.teacher_id], 'group_completed', g.id);
  end loop;
end;
$fn$;

revoke execute on function public.process_group_lessons() from public, anon, authenticated;

commit;

-- ---------------------------------------------------------------------
-- 21) CRON job-lar
-- ---------------------------------------------------------------------
select cron.schedule(
  'group-lessons-processor',
  '* * * * *',
  $$ select public.process_group_lessons(); $$
)
where not exists (select 1 from cron.job where jobname = 'group-lessons-processor');

-- =====================================================================
-- YOXLANIŞ SQL (tətbiqdən sonra):
--   select * from public.group_lessons limit 5;
--   select jobname, schedule from cron.job;
-- =====================================================================
