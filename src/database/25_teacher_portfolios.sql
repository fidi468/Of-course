-- =====================================================================
-- Of Course — 25_teacher_portfolios.sql
-- İNKiŞAF PLANI II.2: Portfolio və sertifikatlar
--
-- İstifadəçi profilinə könüllü portfolio elementləri əlavə edir:
--   sertifikat, diplom, GitHub layihəsi, şəxsi portfolio, iş nümunəsi
--
-- Plan tələbləri:
--   • Sertifikat və diplomların könüllü əlavə edilməsi (məcburi DEYİL)
--   • GitHub layihələri, şəxsi portfolio və iş nümunələri
--   • Layihə və nailiyyətlərin paylaşılması
--   • Sertifikatın olmaması müəllim fəaliyyətinə mane olmamalıdır
--
-- Təhlükəsizlik (İnkişaf Planı X.2):
--   • RLS: hər kəs oxuyur (portfolio açıq təqdimatdır), yalnız sahibi
--     yazır/redaktə edir/silir
--   • URL yalnız http(s) formatında
--   • İstifadəçi başına maksimum 12 element (spam qorunması)
--
-- İşlədilmə: Supabase Dashboard → SQL Editor → yapıştır → Run.
-- Təkrar işlətmək təhlükəsizdir (IF NOT EXISTS / IF EXISTS).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Cədvəl
-- ---------------------------------------------------------------------
create table if not exists public.teacher_portfolios (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (length(btrim(title)) between 1 and 120),
  kind        text not null default 'project'
              check (kind in ('certificate', 'diploma', 'github', 'portfolio', 'project', 'other')),
  url         text check (url is null or url ~* '^https?://[^[:space:]]+$'),
  description text check (description is null or length(description) <= 600),
  issued_at   date,
  created_at  timestamptz not null default now()
);

create index if not exists teacher_portfolios_user_idx
  on public.teacher_portfolios (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2) RLS siyasətləri
-- ---------------------------------------------------------------------
alter table public.teacher_portfolios enable row level security;

drop policy if exists "portfolio_select_all" on public.teacher_portfolios;
create policy "portfolio_select_all" on public.teacher_portfolios
  for select to authenticated using (true);

drop policy if exists "portfolio_insert_own" on public.teacher_portfolios;
create policy "portfolio_insert_own" on public.teacher_portfolios
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "portfolio_update_own" on public.teacher_portfolios;
create policy "portfolio_update_own" on public.teacher_portfolios
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "portfolio_delete_own" on public.teacher_portfolios;
create policy "portfolio_delete_own" on public.teacher_portfolios
  for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 3) İcazələr — birbaşa yazmağa yalnız sahib (RLS ilə qorunur)
-- ---------------------------------------------------------------------
revoke all on public.teacher_portfolios from anon, authenticated;
grant select on public.teacher_portfolios to authenticated;
grant insert, update, delete on public.teacher_portfolios to authenticated;

-- ---------------------------------------------------------------------
-- 4) Limit trigger — istifadəçi başına maksimum 12 element
--    (plan X.2: saxta/spam məzmunun qarşısı)
-- ---------------------------------------------------------------------
create or replace function public.enforce_portfolio_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_cnt integer;
begin
  select count(*) into v_cnt
    from public.teacher_portfolios
   where user_id = new.user_id;

  if v_cnt >= 12 then
    raise exception 'Portfolio limiti dolu (maksimum 12 element). Köhnə elementlərdən birini silin.';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_enforce_portfolio_limit on public.teacher_portfolios;
create trigger trg_enforce_portfolio_limit
  before insert on public.teacher_portfolios
  for each row
  execute function public.enforce_portfolio_limit();

commit;
