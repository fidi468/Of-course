-- =====================================================================
-- Of Course — 40_disable_phone_gates.sql
--
-- TELEFON OTP-LƏRİN MÜVƏQQƏTİ LƏĞVİ (istifadəçi təlimatı:
-- "telefon otpni ləğv et hələlik").
--
-- Səbəb: SMS provayderi (Twilio/Vonage/MessageBird) heç bir açarsız
-- konfiqurasiya olunmayıb → istifadəçilər nömrəni təsdiqləyə BİLMİR,
-- amma miqrasiya 35-in qapıları dərs və kredit əməliyyatlarını
-- bloklayır → sayt praktiki olaraq işləmir.
--
-- Bu miqrasiya YALNIZ qapıları açır:
--   1. lesson_requests INSERT RLS — telefon tələfi çıxarılır,
--      e-poçt təsdiqi (09) və dayandırılma yoxlaması QALIR
--   2. respond_to_request — telefon yoxlaması çıxarılır (09 versiyası)
--   3. set_user_plan — telefon yoxlaması çıxarılır (22 versiyası)
--
-- SAXBURULMUR (geri qaytarmaq asan olsun deyə):
--   - user_phones cədvəli və bütün məlumatları
--   - phone_is_verified() və save_verified_phone() funksiyaları
--   - admin baxış RPC-ləri və sensitive_access_log (miqrasiya 36)
--   - security_events hadisə növləri
--
-- Yenidən aktivləşdirmək üçün: miqrasiya 35-in 4a/4b/4c bölmələrini
-- təkrar işlət + frontend-də telefon UI-ni geri qaytar
-- (git revert bu commit-lərin hər ikisini bir anda bərpa edir).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) lesson_requests INSERT — 09 versiyasına qaytarılır
--    (e-poçt təsdiqi + dayandırılmama; telefon yoxlaması YOXDUR)
-- ---------------------------------------------------------------------
drop policy if exists "requests_insert_own_verified_phone" on public.lesson_requests;
drop policy if exists "requests_insert_own_verified" on public.lesson_requests;

create policy "requests_insert_own_verified" on public.lesson_requests
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.email_is_confirmed(auth.uid())
    and not exists (
      select 1 from public.profiles
       where id = auth.uid()
         and is_suspended = true
         and (suspended_until is null or suspended_until > now())
    )
  );

-- ---------------------------------------------------------------------
-- 2) respond_to_request — telefon tələfi çıxarılır (09 versiyası)
-- ---------------------------------------------------------------------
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

  -- Email təsdiqlənmə yoxlaması (migration 09 — qalır)
  select (email_confirmed_at is not null) into teacher_verified
    from auth.users where id = auth.uid();

  if not coalesce(teacher_verified, false) then
    raise exception 'E-poçt təsdiqlənməyib';
  end if;

  update public.lesson_requests
     set status = case when p_accept then 'accepted' else 'rejected' end
   where id = p_request_id;
end;
$function$;

revoke execute on function public.respond_to_request(bigint, boolean) from public, anon;
grant execute on function public.respond_to_request(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 3) set_user_plan — telefon tələfi çıxarılır (22 versiyası)
-- ---------------------------------------------------------------------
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

  -- Paket yüksəltmə: aylıq bonus krediti əməliyyat tarixçəsinə yaz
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

revoke execute on function public.set_user_plan(text) from public, anon;
grant execute on function public.set_user_plan(text) to authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   select policyname from pg_policies where tablename = 'lesson_requests';
--   select pg_get_functiondef(oid) from pg_proc where proname = 'respond_to_request';
--   select count(*) from user_phones;  -- məlumatlar qalır
-- =====================================================================
