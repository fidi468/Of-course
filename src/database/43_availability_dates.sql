-- =====================================================================
-- Of Course — 43_availability_dates.sql
-- TARİX ÜZRƏ MÜSAİTLİK — istifadəçi konkret tarixləri "müsait" və ya
-- "məşğul" kimi işarələyir (həftəlik user_availability-dən fərqli olaraq
-- konkret günlər üçün). Statuslar:
--   free → o gün əlavə müsaitdir (həftəlik slota baxmayaraq göstərilir)
--   busy → o gün tamamilə MƏŞĞULDUR (həftəlik slotlar bloklanır)
--
-- RLS: SELECT hər authenticated (planlaşdırma üçün); INSERT/UPDATE/
--      DELETE yalnız ÖZ sətirləri. Realtime publikasiyaya əlavə olunur.
-- İşlədilmə: Supabase Dashboard → SQL Editor. İdempotendir.
-- =====================================================================

begin;

create table if not exists public.user_availability_dates (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  avail_date date not null,
  status     text not null check (status in ('free','busy')),
  created_at timestamptz not null default now(),
  unique (user_id, avail_date)
);

create index if not exists user_availability_dates_user_idx
  on public.user_availability_dates (user_id, avail_date);

alter table public.user_availability_dates enable row level security;

-- SELECT: planlaşdırma üçün hər authenticated (yalnız tarix + status —
-- şəxsi məlumat deyil)
drop policy if exists "avail_dates_select_authenticated" on public.user_availability_dates;
create policy "avail_dates_select_authenticated" on public.user_availability_dates
  for select to authenticated
  using (true);

-- INSERT/UPDATE/DELETE: yalnız öz tarixləri
drop policy if exists "avail_dates_insert_own" on public.user_availability_dates;
create policy "avail_dates_insert_own" on public.user_availability_dates
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "avail_dates_update_own" on public.user_availability_dates;
create policy "avail_dates_update_own" on public.user_availability_dates
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "avail_dates_delete_own" on public.user_availability_dates;
create policy "avail_dates_delete_own" on public.user_availability_dates
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.user_availability_dates from anon, authenticated;
grant select on public.user_availability_dates to authenticated;
grant insert, update, delete on public.user_availability_dates to authenticated;

-- Realtime (user_availability ilə eyni pattern)
do $$
begin
  if exists (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) and not exists (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'user_availability_dates'
  ) then
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_availability_dates;
  end if;
end $$;

commit;
