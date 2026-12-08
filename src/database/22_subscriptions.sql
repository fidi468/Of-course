-- =====================================================================
-- Of Course — 22_subscriptions.sql
-- İNKiŞAF PLANI III: Abunəlik və monetizasiya sistemi
--
-- Paketlər (İnkişaf Planı III cədvəli):
--   Freemium     (free) — 0 AZN,  qeydiyyatda +3 saat, 1 aktiv bacarıq
--   Premium      (go)   — 12 AZN, hər ay +6 saat,  2 aktiv bacarıq
--   Premium Plus (plus) — 20 AZN, hər ay +12 saat, 5 aktiv bacarıq
--
-- Həll:
--   1. user_skills.is_active — limitdən artıq bacarıqlar SİLİNMİR,
--      passivləşdirilir (plan III.2)
--   2. subscription_plans cədvəli — paketlərin qiymət/bonus/limit siyahısı
--   3. set_user_plan RPC — paketə keçid (demo rejimində ödəniş simulyasiyası)
--      + paket bonusu kredit əməliyyatı kimi yazılır
--   4. set_skill_active RPC — bacarığı aktivləşdirərkən limit yoxlanışı
--   5. enforce_active_skill_limit trigger — yeni bacarıq limiti aşarsa
--      avtomatik passivləşdirilir (plan III.1: təkrar bonus qarşısı və s.)
--
-- İşlədilmə: Supabase Dashboard → SQL Editor → yapıştır → Run.
-- Təkrar işlətmək təhlükəsizdir (IF NOT EXISTS / IF EXISTS).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) user_skills.is_active
-- ---------------------------------------------------------------------
alter table public.user_skills
  add column if not exists is_active boolean not null default true;

-- Köhnə sətirlər üçün də default aktiv
update public.user_skills set is_active = true where is_active is null;

-- ---------------------------------------------------------------------
-- 2) subscription_plans cədvəli
-- ---------------------------------------------------------------------
create table if not exists public.subscription_plans (
  key           text primary key check (key in ('free', 'go', 'plus', 'pro')),
  name          text not null,
  price_azn     integer not null default 0 check (price_azn >= 0),
  monthly_bonus integer not null default 0 check (monthly_bonus >= 0),
  skill_limit   integer not null default 1 check (skill_limit >= 1),
  description   text,
  sort_order    integer not null default 0
);

alter table public.subscription_plans enable row level security;

drop policy if exists "plans_select_all" on public.subscription_plans;
create policy "plans_select_all" on public.subscription_plans
  for select to authenticated using (true);

revoke all on public.subscription_plans from anon, authenticated;
grant select on public.subscription_plans to authenticated;

-- Paketləri yenilə (upsert — təkrar işlətmə təhlükəsiz)
insert into public.subscription_plans (key, name, price_azn, monthly_bonus, skill_limit, description, sort_order)
values
  ('free', 'Freemium',     0,  0,  1, 'Başlanğıc paket — qeydiyyatda +3 saat hədiyyə krediti', 1),
  ('go',   'Premium',      12, 6,  2, 'Hər ay +6 saat bonus kredit, 2 aktiv bacarıq',          2),
  ('plus', 'Premium Plus', 20, 12, 5, 'Hər ay +12 saat bonus kredit, 5 aktiv bacarıq',         3)
on conflict (key) do update
  set name          = excluded.name,
      price_azn     = excluded.price_azn,
      monthly_bonus = excluded.monthly_bonus,
      skill_limit   = excluded.skill_limit,
      description   = excluded.description,
      sort_order    = excluded.sort_order;

-- ---------------------------------------------------------------------
-- 3) İstifadəçinin cari paketi
-- ---------------------------------------------------------------------
create or replace function public.get_user_plan_key()
returns text
language sql
security definer
set search_path = ''
stable
as $function$
  select coalesce(
    (select p.plan from public.profiles p where p.id = auth.uid()),
    'free'
  );
$function$;

-- Paketin aktiv bacarıq limiti
create or replace function public.get_user_skill_limit()
returns integer
language sql
security definer
set search_path = ''
stable
as $function$
  select coalesce(
    (select sp.skill_limit
       from public.subscription_plans sp
      where sp.key = coalesce(
        (select p.plan from public.profiles p where p.id = auth.uid()),
        'free'
      )),
    1
  );
$function$;

-- ---------------------------------------------------------------------
-- 4) set_user_plan — paketə keçid / ləğv (Freemium-a qayıt)
--    Demo rejimində ödəniş simulyasiya olunur; real provayder ayrıca qoşulur
--    (İnkişaf Planı III.3 + X.2: ödənişlər server tərəfində təsdiqlənməlidir)
-- ---------------------------------------------------------------------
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

  -- Paket yüksəltmə: aylıq bonus krediti əməliyyat tarixçəsinə yaz
  -- (plan III.1: bonus dərslərdən qazanılandan ayrı tipli, tarixçədə qeyd olunur)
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

revoke all on function public.set_user_plan(text) from public, anon;
grant execute on function public.set_user_plan(text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) set_skill_active — bacarığı aktiv/passiv et (limit yoxlanışı ilə)
-- ---------------------------------------------------------------------
create or replace function public.set_skill_active(
  p_user_skill_id bigint,
  p_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row        public.user_skills;
  v_active_cnt integer;
  v_limit      integer;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select * into v_row
    from public.user_skills
   where id = p_user_skill_id
     and user_id = auth.uid();

  if v_row.id is null then
    raise exception 'Bacarıq tapılmadı';
  end if;

  if p_active and v_row.type = 'teach' then
    select count(*) into v_active_cnt
      from public.user_skills
     where user_id = auth.uid()
       and type = 'teach'
       and is_active = true
       and id <> v_row.id;

    v_limit := public.get_user_skill_limit();

    if v_active_cnt >= v_limit then
      raise exception
        'Paket limiti dolu (% aktiv bacarıq). Paketi yüksəldin və ya başqa bacarığı passivləşdirin.',
        v_limit;
    end if;
  end if;

  update public.user_skills
     set is_active = p_active
   where id = v_row.id;

  return p_active;
end;
$function$;

revoke all on function public.set_skill_active(bigint, boolean) from public, anon;
grant execute on function public.set_skill_active(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 6) enforce_active_skill_limit trigger — INSERT/UPDATE-də limit aşılırsa
--    yeni bacarıq avtomatik passivləşdirilir (silinmir!)
-- ---------------------------------------------------------------------
create or replace function public.enforce_active_skill_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_active_cnt integer;
  v_limit      integer;
begin
  if new.is_active = true and new.type = 'teach' then
    select count(*) into v_active_cnt
      from public.user_skills
     where user_id = new.user_id
       and type = 'teach'
       and is_active = true
       and id <> new.id;

    v_limit := coalesce(
      (select sp.skill_limit
         from public.subscription_plans sp
        where sp.key = coalesce(
          (select p.plan from public.profiles p where p.id = new.user_id),
          'free'
        )),
      1
    );

    if v_active_cnt >= v_limit then
      new.is_active := false;  -- passivləşdir, silmə (plan III.2)
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_enforce_active_skill_limit on public.user_skills;
create trigger trg_enforce_active_skill_limit
  before insert or update of type, is_active on public.user_skills
  for each row
  execute function public.enforce_active_skill_limit();

commit;
