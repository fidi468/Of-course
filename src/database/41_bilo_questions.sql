-- =====================================================================
-- Of Course — 30_bilo_questions.sql
-- BILO SUALLARI: İSTİFADƏÇİ SUALI → ADMIN CAVABI → HAZIR SUALLAR (FAQ)
--
-- ADDITIVE migration: mövcud cədvəllər, məlumatlar və cron job-lar
-- dəyişmir. Yalnız:
--   1. notifications.type CHECK-inə 2 yeni tip əlavə olunur:
--        bilo_question_new       → adminlərə "Bilo-ya yeni sual gəldi"
--        bilo_question_answered  → sual sahibinə "sualın cavablandırıldı"
--   2. bilo_questions cədvəli — Bilo-ya yazılan, əvvəlcədən hazır
--      olmayan suallar (qonaqlar da yaza bilər — user_id NULL)
--   3. bilo_faq cədvəli — admin cavablandırdıqdan sonra sualın
--      yerləşdiyi "hazır suallar" siyahısı (hamıya açıq)
--   4. RLS: sual sahibi yalnız öz sualını görür, admin hamısını;
--      FAQ hamıya açıq (yalnız is_active = true), yazma yalnız RPC ilə
--   5. notify_bilo_question() trigger:
--        INSERT bilo_questions  → bütün adminlərə bildiriş
--        status → 'answered'   → sual sahibinə bildiriş (giriş etmişsə)
--   6. answer_bilo_question(p_question_id, p_answer) RPC —
--      SECURITY DEFINER + is_admin yoxlaması:
--        cavabı yazır → bilo_faq-a yerləşdirir → faq_id bağlayır
--      Bildiriş trigger tərəfindən avtomatik yaradılır.
--
-- İDEMPOTENT: drop if exists / create if not exists / create or replace.
-- İşlədilmə: Supabase SQL Editor vəya Management API.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) notifications.type CHECK genişləndirilir (additive — köhnə tiplər qalır)
-- ---------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;

alter table public.notifications add constraint notifications_type_check
  check (type in (
    'lesson_request',
    'lesson_accepted',
    'lesson_rejected',
    'lesson_cancelled',
    'lesson_started',
    'participant_joined',
    'lesson_reminder_24h',
    'lesson_reminder_1h',
    'lesson_reminder_10min',
    'skill_proposal_new',
    'skill_proposal_approved',
    'skill_proposal_rejected',
    'achievement_earned',
    'goal_completed',
    'bilo_question_new',
    'bilo_question_answered'
  ));

-- ---------------------------------------------------------------------
-- 2) bilo_questions cədvəli — hazır olmayan suallar adminə düşür
--    user_id NULL = qonaq (giriş etmədən yazılıb)
-- ---------------------------------------------------------------------
create table if not exists public.bilo_questions (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles(id) on delete set null,
  question    text   not null check (length(trim(question)) between 3 and 500),
  lang        text   not null default 'az' check (lang in ('az','en','ru','tr')),
  answer      text,
  status      text   not null default 'pending'
              check (status in ('pending','answered')),
  answered_by uuid references public.profiles(id) on delete set null,
  answered_at timestamptz,
  faq_id      bigint,
  created_at  timestamptz not null default now()
);

create index if not exists bilo_questions_status_idx
  on public.bilo_questions (status, created_at asc);

create index if not exists bilo_questions_user_idx
  on public.bilo_questions (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3) bilo_faq cədvəli — cavablanmış sualların "hazır suallar" siyahısı
-- ---------------------------------------------------------------------
create table if not exists public.bilo_faq (
  id                 bigint generated always as identity primary key,
  question           text   not null check (length(trim(question)) between 3 and 500),
  answer             text   not null check (length(trim(answer)) between 1 and 2000),
  lang               text   not null default 'az' check (lang in ('az','en','ru','tr')),
  source_question_id bigint references public.bilo_questions(id) on delete set null,
  created_by         uuid references public.profiles(id) on delete set null,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now()
);

create index if not exists bilo_faq_active_idx
  on public.bilo_faq (is_active, lang, created_at desc);

-- ---------------------------------------------------------------------
-- 4) RLS — bilo_questions
-- ---------------------------------------------------------------------
alter table public.bilo_questions enable row level security;

-- Select: sual sahibi yalnız öz sualını, admin hamısını görür
drop policy if exists "bilo_questions_select" on public.bilo_questions;
create policy "bilo_questions_select" on public.bilo_questions
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

-- Insert (giriş etmiş): yalnız öz adına, status 'pending'
drop policy if exists "bilo_questions_insert_own" on public.bilo_questions;
create policy "bilo_questions_insert_own" on public.bilo_questions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
  );

-- Insert (qonaq): user_id NULL olmalıdır — anonim sual
drop policy if exists "bilo_questions_insert_guest" on public.bilo_questions;
create policy "bilo_questions_insert_guest" on public.bilo_questions
  for insert to anon
  with check (
    user_id is null
    and status = 'pending'
  );

-- Update/Delete policy YOXDUR — status yalnız SECURITY DEFINER RPC ilə dəyişir

-- ---------------------------------------------------------------------
-- 5) RLS — bilo_faq (hamıya açıq oxuma, yazma yalnız RPC ilə)
-- ---------------------------------------------------------------------
alter table public.bilo_faq enable row level security;

drop policy if exists "bilo_faq_select_public" on public.bilo_faq;
create policy "bilo_faq_select_public" on public.bilo_faq
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "bilo_faq_select_admin" on public.bilo_faq;
create policy "bilo_faq_select_admin" on public.bilo_faq
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin
    )
  );

-- ---------------------------------------------------------------------
-- 6) notify_bilo_question — trigger funksiyası (SECURITY DEFINER)
-- ---------------------------------------------------------------------
create or replace function public.notify_bilo_question()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin uuid;
begin
  -- 6a) Yeni sual → BÜTÜN adminlərə bildiriş (actor = sual sahibi, qonaqsa NULL)
  if tg_op = 'INSERT' then
    for v_admin in
      select id from public.profiles where is_admin = true
    loop
      insert into public.notifications (user_id, lesson_request_id, actor_id, type)
      values (v_admin, null, new.user_id, 'bilo_question_new');
    end loop;
    return new;
  end if;

  -- 6b) Status dəyişməyibsə — heç nə etmə
  if new.status is not distinct from old.status then
    return new;
  end if;

  -- 6c) Cavablandırıldı → SUAL SAHİBİNƏ bildiriş (yalnız giriş etmişsə)
  if new.status = 'answered' and new.user_id is not null then
    insert into public.notifications (user_id, lesson_request_id, actor_id, type)
    values (new.user_id, null, new.answered_by, 'bilo_question_answered');
  end if;

  return new;
end;
$function$;

drop trigger if exists bilo_question_notify on public.bilo_questions;
create trigger bilo_question_notify
  after insert or update of status on public.bilo_questions
  for each row execute function public.notify_bilo_question();

-- ---------------------------------------------------------------------
-- 7) answer_bilo_question — admin RPC: cavabla + FAQ-a yerləşdir
--    RLS-də bilo_questions/bilo_faq üzərində yazma policy-si YOXDUR —
--    status yalnız bu SECURITY DEFINER funksiya ilə dəyişir.
-- ---------------------------------------------------------------------
create or replace function public.answer_bilo_question(
  p_question_id bigint,
  p_answer      text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_q       public.bilo_questions;
  v_answer  text := btrim(coalesce(p_answer, ''));
  v_faq_id  bigint;
begin
  -- Yalnız admin çağıra bilər
  if not exists (
    select 1 from public.profiles
     where id = auth.uid() and is_admin = true
  ) then
    raise exception 'İcazə yoxdur: yalnız admin';
  end if;

  if length(v_answer) < 1 or length(v_answer) > 2000 then
    raise exception 'Cavab boş ola bilməz və 2000 simvolu keçə bilməz';
  end if;

  select * into v_q
    from public.bilo_questions
   where id = p_question_id
     and status = 'pending'
   for update;

  if not found then
    raise exception 'Sual tapılmadı və ya artıq cavablandırılıb';
  end if;

  -- Cavabı yaz (trigger avtomatik bildiriş yaradır)
  update public.bilo_questions
     set answer      = v_answer,
         status      = 'answered',
         answered_by = auth.uid(),
         answered_at = now()
   where id = p_question_id;

  -- Hazır suallar (FAQ) siyahısına yerləşdir
  insert into public.bilo_faq (question, answer, lang, source_question_id, created_by)
  values (v_q.question, v_answer, v_q.lang, p_question_id, auth.uid())
  returning id into v_faq_id;

  update public.bilo_questions
     set faq_id = v_faq_id
   where id = p_question_id;

  return true;
end;
$function$;

revoke execute on function public.answer_bilo_question(bigint, text) from public, anon;
grant execute on function public.answer_bilo_question(bigint, text) to authenticated;

-- PostgREST sxem keşi yenilə
notify pgrst, 'reload schema';
