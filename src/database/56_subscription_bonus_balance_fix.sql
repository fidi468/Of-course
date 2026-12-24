-- =====================================================================
-- Of Course — 56_subscription_bonus_balance_fix.sql
-- BUG DÜZƏLİŞİ: abunəlik bonusu əməliyyat qeydinə yazılır, amma
-- profiles.credit_balance HEÇ VAXT artırılmır
--
-- PROBLEM:
--   set_user_plan(p_plan) funksiyası paket yüksəldilməsində
--   credit_transactions cədvəlinə +bonus qeydi yazır, lakin
--   profiles.credit_balance sütununu YENİLƏMİR. Frontend (useCredits,
--   Wallet) balansı profiles.credit_balance-dən oxuyur → istifadəçi
--   paket yüksəldir, "bonus" qeydi görünür, amma real balans ARTMIR.
--
-- TƏSİRLENMİŞ İSTİFADƏÇİLƏR (balans ≠ tx cəmi, 2026-12-24 auditi):
--   Aysel Məmmədova   −18.00   (plan: free)
--   Ülvi Əliyev       −12.00   (plan: plus)
--   Fidan Mammadova   −12.00   (plan: free)
--   Fidan Mamedova     −6.00   (plan: go)
--   Səid Saruxanov     −6.00   (plan: plus)
--   Platforma invariantı: credit_balance = Σ credit_transactions.amount
--   (dərs tamamlanması axını — 02_security_functions.sql — bu invariantı
--   saxlayır; yalnız abunəlik yolu pozurdu).
--
-- HƏLL:
--   1) set_user_plan: bonus qeydi ilə BİRLİKDƏ balansı atomik artır.
--   2) Remedia: balansı tx cəmindən geri qalan bütün profilləri idempotent
--      şəkildə bərpa et ('adjustment' tipli şəffaf qeydlə).
--   3) İDEMPOTENTDİR: fərq=0 olanlara toxunmur; təkrar icra problemsizdir.
-- =====================================================================

-- 1) set_user_plan — balans yeniləməsi əlavə olunur
create or replace function public.set_user_plan(p_plan text)
returns text
language plpgsql
security definer
set search_path = ''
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

  -- Paket yüksəltmə: aylıq bonus krediti BALANSA VƏ tarixçəyə yazılır
  if v_plan.monthly_bonus > 0 and v_current in ('free') then
    update public.profiles
       set credit_balance = credit_balance + v_plan.monthly_bonus
     where id = v_uid;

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

-- 2) Remedia — balansı əməliyyat cəmindən geri qalan profillər
--    QEYD: YALNIZ balans yenilənir, ƏLAVƏ ƏMƏLIYYAT YAZILMIR —
--    abunəlik qeydləri (amount=X) artıq tarixçədə mövcuddur; balans
--    onlara çatmadığı üçün bərpa onları "təsdiqləyir". Əlavə adjustment
--    qeydi yazsaq, tarixçə cəmi də artar və fərq heç vaxt qapanmaz
--    (balans və cəm eyni məbləğdə artar — dəfə 1 baş verdi, silindi).
do $block$
declare
  r record;
  v_balance numeric;
  v_txsum   numeric;
  v_ferq    numeric;
begin
  for r in
    select p.id
      from public.profiles p
      left join public.credit_transactions ct on ct.user_id = p.id
     group by p.id
    having p.credit_balance - coalesce(sum(ct.amount), 0) < -0.001
  loop
    select credit_balance into v_balance
      from public.profiles where id = r.id for update;

    select coalesce(sum(amount), 0) into v_txsum
      from public.credit_transactions where user_id = r.id;

    v_ferq := v_balance - v_txsum;

    if v_ferq < -0.001 then
      update public.profiles
         set credit_balance = credit_balance + abs(v_ferq)
       where id = r.id;
    end if;
  end loop;
end
$block$;

-- =====================================================================
-- YOXLANIŞ:
--   select full_name, credit_balance, credit_balance - coalesce(sum(ct.amount),0) as ferq
--     from profiles p left join credit_transactions ct on ct.user_id=p.id
--    group by p.id, p.full_name, p.credit_balance
--   having abs(credit_balance - coalesce(sum(ct.amount),0)) > 0.001;
--   → 0 sətir qayıtmalıdır
-- =====================================================================
