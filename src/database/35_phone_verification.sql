-- =====================================================================
-- Of Course — 35_phone_verification.sql
-- Email + MƏCBURİ telefon təsdiqi (SMS OTP, Supabase Phone Auth).
--
-- ADDITIVE migration: mövcud cədvəllər silinmir, istifadəçi məlumatları
-- toxunulmur. Bütün fayl bir əməliyyatdadır — xəta çıxsa heç nə dəyişmir.
--
-- Komponentlər:
--   1. user_phones cədvəli — təsdiqlənmiş nömrə (E.164, yalnız +994),
--      istifadəçi başına unikal, nömrə başına unikal (paralel qeydiyyat
--      yarışında da unikallıq DB səviyyəsində qorunur)
--   2. phone_is_verified(uuid) helper — RLS/RPC-lərdə istifadə üçün
--      (email_is_confirmed pattern-i ilə eyni, migration 09)
--   3. save_verified_phone() RPC — telefonu YALNIZ auth.users-da
--      təsdiqlənmiş nömrədən köçürür; klient özbaşına "təsdiqlənmiş"
--      nömrə yaza bilmir (forgery qorunması)
--   4. Kredit/dərs əməliyyatları qapısı — RLS policy və RPC-lərdə
--      telefon təsdiqi tələbi (lesson_requests insert, respond_to_request,
--      set_user_plan). complete_lesson cron ilə işlədiyi üçün TOXUNMUR —
--      kredit köçürməsi yuxarı axında artıq qapılanır.
--   5. security_events üçün yeni hadisə növləri (SUPERSET — köhnə
--      dəyərlərin hamısı saxlanılır, migration 30-dakı dərsdən sonra)
--
-- Konfiqurasiya tələbi (kod tərəfindən deyil, dashboard-da):
--   Supabase Dashboard → Authentication → Providers → Phone:
--     - SMS provayder (Twilio / MessageBird / Vonage / Textlocal) + açarlar
--     - OTP expiry (tövsiyə: 60 saniyə) və resend limiti
--     - İstəyə bağlı: CAPTCHA (Supabase Auth settings) — SMS spamına qarşı
--   Ətraflı: docs/configuration-guide.md
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) user_phones — təsdiqlənmiş telefon nömrələri
--    Ayrıca "secure" struktur: profiles-də deyil, öz RLS-i var.
--    Yalnız sahibi və admin görə bilər (migration 36 audit RPC-i ilə).
-- ---------------------------------------------------------------------
create table if not exists public.user_phones (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid   not null references public.profiles(id) on delete cascade,
  phone       text   not null,
  verified_at timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- bir istifadəçi = bir təsdiqlənmiş nömrə
  unique (user_id),
  -- bir nömrə = bir hesab (paralel qeydiyyat yarışı daxil)
  unique (phone),
  -- Azərbaycan mobil operatorları: 50/51/55/70/77/99, E.164 format
  check (phone ~ '^\+994(50|51|55|70|77|99)[0-9]{7}$')
);

create index if not exists user_phones_user_idx
  on public.user_phones (user_id);

alter table public.user_phones enable row level security;

-- SELECT: yalnız sahibi və ya admin
drop policy if exists "user_phones_select_own_or_admin" on public.user_phones;
create policy "user_phones_select_own_or_admin" on public.user_phones
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

-- INSERT/UPDATE/DELETE polisaları QƏSDƏN YOXDUR:
-- klient birbaşa sətir yaza/dəyişə bilmir — yalnız save_verified_phone
-- RPC-i (SECURITY DEFINER) auth.users-dəki TƏSDİQLƏNMİŞ nömrəni köçürür.

revoke all on public.user_phones from anon, authenticated;
grant select on public.user_phones to authenticated;

-- ---------------------------------------------------------------------
-- 2) phone_is_verified — RLS və RPC-lərdə istifadə üçün helper
--    (email_is_confirmed pattern-i, migration 09)
-- ---------------------------------------------------------------------
create or replace function public.phone_is_verified(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.user_phones
     where user_id = p_user_id
  );
$function$;

revoke execute on function public.phone_is_verified(uuid) from public, anon;
grant execute on function public.phone_is_verified(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3) save_verified_phone — OTP təsdiqindən sonra çağırılır.
--    auth.users-dəki phone + phone_confirmed_at yalnız owner hüququ
--    (SECURITY DEFINER) ilə oxunur; klient heç bir özbaşına dəyər
--    göndərə bilmir. Nömrə başqa hesabdadısa — aydın xəta.
-- ---------------------------------------------------------------------
create or replace function public.save_verified_phone()
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid   uuid := auth.uid();
  v_phone text;
  v_conf  timestamptz;
begin
  if v_uid is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select u.phone, u.phone_confirmed_at
    into v_phone, v_conf
    from auth.users u
   where u.id = v_uid;

  if v_phone is null or v_conf is null then
    -- cəhdləri jurnala yaz (səlahiyyətsiz/erkən cəhd)
    insert into public.security_events (event_type, user_id, resource_type, severity)
    values ('phone_verification_blocked', v_uid, 'user_phone', 'warning');
    raise exception 'Telefon nömrəsi hələ təsdiqlənməyib';
  end if;

  if v_phone !~ '^\+994(50|51|55|70|77|99)[0-9]{7}$' then
    raise exception 'Telefon nömrəsi Azərbaycan (+994) formatına uyğun deyil';
  end if;

  if exists (
    select 1 from public.user_phones
     where phone = v_phone and user_id <> v_uid
  ) then
    raise exception 'Bu nömrə artıq başqa hesaba bağlıdır';
  end if;

  insert into public.user_phones (user_id, phone, verified_at)
  values (v_uid, v_phone, v_conf)
  on conflict (user_id) do update
    set phone       = excluded.phone,
        verified_at = excluded.verified_at,
        updated_at  = now();

  return v_phone;
end;
$function$;

revoke execute on function public.save_verified_phone() from public, anon;
grant execute on function public.save_verified_phone() to authenticated;

-- ---------------------------------------------------------------------
-- 4) KREDIT VƏ DƏRS ƏMƏLİYYATLARI QAPISI
--    Telefon təsdiqlənməyibsə icazə verilmir.
-- ---------------------------------------------------------------------

-- 4a) lesson_requests INSERT — yeni adla, telefon yoxlaması ilə
--     (migration 09-un davamı: email + telefon + dayandırılmama)
drop policy if exists "requests_insert_own_verified" on public.lesson_requests;
drop policy if exists "requests_insert_own_verified_phone" on public.lesson_requests;

create policy "requests_insert_own_verified_phone" on public.lesson_requests
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.email_is_confirmed(auth.uid())
    and public.phone_is_verified(auth.uid())
    and not exists (
      select 1 from public.profiles
       where id = auth.uid()
         and is_suspended = true
         and (suspended_until is null or suspended_until > now())
    )
  );

-- 4b) respond_to_request — müəllim tərəfi də təsdiqlənməlidir
create or replace function public.respond_to_request(p_request_id bigint, p_accept boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.lesson_requests;
  teacher_verified boolean;
begin
  select * into r from public.lesson_requests where id = p_request_id for update;
  if not found then raise exception 'Sorğu tapılmadı'; end if;
  if r.teacher_id <> auth.uid() then raise exception 'İcazə yoxdur'; end if;
  if r.status <> 'pending' then raise exception 'Sorğu artıq cavablandırılıb'; end if;

  -- Email təsdiqi (migration 09)
  select (email_confirmed_at is not null) into teacher_verified
    from auth.users where id = auth.uid();
  if not coalesce(teacher_verified, false) then
    raise exception 'E-poçt təsdiqlənməyib';
  end if;

  -- Telefon təsdiqi (migration 35)
  if not public.phone_is_verified(auth.uid()) then
    raise exception 'Telefon təsdiqlənməyib — dərs əməliyyatları üçün nömrənizi təsdiqləyin';
  end if;

  update public.lesson_requests
     set status = case when p_accept then 'accepted' else 'rejected' end
   where id = p_request_id;
end;
$function$;

-- 4c) set_user_plan — abunəlik = kredit əməliyyatı
create or replace function public.set_user_plan(p_plan text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_plan    public.subscription_plans;
  v_current text;
  v_uid     uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Giriş tələb olunur';
  end if;

  if not public.phone_is_verified(v_uid) then
    raise exception 'Telefon təsdiqlənməyib — kredit əməliyyatları üçün nömrənizi təsdiqləyin';
  end if;

  select * into v_plan from public.subscription_plans where key = p_plan;
  if v_plan.key is null then
    raise exception 'Naməlum paket: %', p_plan;
  end if;

  select plan into v_current from public.profiles where id = v_uid;
  if v_current = p_plan then
    return v_current;
  end if;

  update public.profiles
     set plan = v_plan.key
   where id = v_uid;

  if v_plan.monthly_bonus > 0 and v_current in ('free') then
    insert into public.credit_transactions (user_id, amount, type, note)
    values (
      v_uid,
      v_plan.monthly_bonus,
      'subscription',
      'Abunəlik bonusu — ' || v_plan.name
    );
  end if;

  return v_plan.key;
end;
$function$;

revoke execute on function public.respond_to_request(bigint, boolean) from public, anon;
grant execute on function public.respond_to_request(bigint, boolean) to authenticated;
revoke execute on function public.set_user_plan(text) from public, anon;
grant execute on function public.set_user_plan(text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) security_events — hadisə növlərinin SUPERSET genişləndirilməsi
--    (mövcud 18 dəyərin hamısı saxlanılır + 5 yeni)
-- ---------------------------------------------------------------------
do $block$
declare
  v_constraint text;
begin
  select conname into v_constraint
    from pg_constraint
   where conrelid = 'public.security_events'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ilike '%event_type%'
   limit 1;

  if v_constraint is not null then
    execute format('alter table public.security_events drop constraint %I', v_constraint);
  end if;
end
$block$;

alter table public.security_events
  add constraint security_events_event_type_check
  check (event_type in (
    -- Auth (migration 11)
    'login_failed', 'login_success', 'registration_failed',
    'registration_success', 'password_reset_requested',
    -- Lesson (migration 11)
    'lesson_request_blocked', 'unauthorized_room_access',
    'lesson_complete_failed', 'duplicate_complete_attempt',
    -- Credit (migration 11)
    'credit_transfer_blocked', 'insufficient_credits',
    -- Profile/admin (migration 11)
    'unauthorized_profile_update', 'unauthorized_admin_action',
    'trust_level_change_blocked',
    -- CAPTCHA (migration 11)
    'captcha_failed', 'captcha_bypass_attempt',
    -- Rate limit (migration 11)
    'rate_limit_exceeded',
    -- Suspension (migration 11)
    'suspended_user_action',
    -- NEW: telefon təsdiqi (migration 35)
    'phone_otp_failed', 'phone_verification_blocked',
    -- NEW: admin məxfi çıxış (migration 36)
    'unauthorized_phone_access',
    -- NEW: PDF yükləmə rəddi (migration 38)
    'malicious_file_blocked',
    -- NEW: rəy moderasiyası (migration 39)
    'feedback_moderation_action'
  ));

commit;

-- =====================================================================
-- Doğrulama:
--   select * from pg_policies where tablename in ('user_phones','lesson_requests');
--   select phone_is_verified(auth.uid());
--   select event_type, count(*) from security_events group by 1 limit 5;
-- =====================================================================
