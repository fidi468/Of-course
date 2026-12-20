-- =====================================================================
-- Of Course — 27_lesson_experience.sql
-- Ağıllı dərs idarəetməsi (Feature 1) — əskik qalan komponentlər:
--   1. lesson_materials — dərs materialları / qeydlər / ev tapşırıqları
--   2. user_availability — istifadəçinin müsait günləri və saatları
--   3. lesson_attendance.confirmed_at + iştirak təsdiqi RPC-ləri
--   4. check_booking_conflict — üst-üstə düşən dərs sorğusunun qarşısını
--      alan trigger (conflict prevention, DB səviyyəsində)
--
-- ADDITIVE migration: mövcud cədvəllərin mövcud sütun və siyasətlərinə
-- TOXUNMUR. Kredit iqtisadiyyatı dəyişmir — complete_lesson və
-- auto-complete cron işləməyə davam edir; iştirak təsdiqi YALNIZ
-- məlumat qeydidir, kredit köçürməsinə təsir etmir.
-- =====================================================================

begin;

-- =====================================================================
-- 1) LESSON MATERIALS — dərs materialları
--    Yalnız dərs iştirakçıları görə bilər (private lesson data).
-- =====================================================================
create table if not exists public.lesson_materials (
  id                bigint generated always as identity primary key,
  lesson_request_id bigint not null references public.lesson_requests(id) on delete cascade,
  author_id         uuid   not null references public.profiles(id) on delete cascade,
  kind              text   not null check (kind in ('note','link','homework','summary')),
  title             text   not null default '',
  content           text   not null default '',
  url               text,
  homework_done     boolean not null default false,
  created_at        timestamptz not null default now(),
  check (length(title) <= 200),
  check (length(content) <= 5000),
  check (url is null or length(url) <= 1000)
);

create index if not exists lesson_materials_request_idx
  on public.lesson_materials (lesson_request_id, created_at desc);

alter table public.lesson_materials enable row level security;

-- SELECT: yalnız dərs iştirakçıları
drop policy if exists "materials_select_participants" on public.lesson_materials;
create policy "materials_select_participants" on public.lesson_materials
  for select to authenticated
  using (exists (
    select 1 from public.lesson_requests lr
    where lr.id = lesson_materials.lesson_request_id
      and auth.uid() in (lr.requester_id, lr.teacher_id)
  ));

-- INSERT: yalnız iştirakçı, yalnız öz adına
drop policy if exists "materials_insert_participants" on public.lesson_materials;
create policy "materials_insert_participants" on public.lesson_materials
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.lesson_requests lr
      where lr.id = lesson_materials.lesson_request_id
        and auth.uid() in (lr.requester_id, lr.teacher_id)
    )
  );

-- UPDATE: yalnız müəllif öz sətrini redaktə edə bilər
-- (homework_done flip-i üçün ayrı RPC var — set_homework_done)
drop policy if exists "materials_update_author" on public.lesson_materials;
create policy "materials_update_author" on public.lesson_materials
  for update to authenticated
  using (author_id = auth.uid())
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.lesson_requests lr
      where lr.id = lesson_materials.lesson_request_id
        and auth.uid() in (lr.requester_id, lr.teacher_id)
    )
  );

-- DELETE: yalnız müəllif
drop policy if exists "materials_delete_author" on public.lesson_materials;
create policy "materials_delete_author" on public.lesson_materials
  for delete to authenticated
  using (author_id = auth.uid());

revoke all on public.lesson_materials from anon, authenticated;
grant select, insert on public.lesson_materials to authenticated;
-- client yalnız öz sətrinin məzmun sahələrini dəyişə bilər;
-- homework_done yalnız RPC ilə (sütun səviyyəli grant yoxdur)
grant update (title, content, url) on public.lesson_materials to authenticated;
grant delete on public.lesson_materials to authenticated;

-- set_homework_done — tələbə ev tapşırığını "tamamlandı" işarələyir.
-- SECURITY DEFINER: yalnız dərs iştirakçısı (requester) və yalnız
-- kind='homework' sətri üçün; təkrar çağırış idempotentdir.
create or replace function public.set_homework_done(p_material_id bigint, p_done boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  m public.lesson_materials;
  lr public.lesson_requests;
begin
  select * into m from public.lesson_materials where id = p_material_id;
  if not found then raise exception 'Material tapılmadı'; end if;

  if m.kind <> 'homework' then
    raise exception 'Bu material ev tapşırığı deyil';
  end if;

  select * into lr from public.lesson_requests where id = m.lesson_request_id;
  if auth.uid() is null or auth.uid() not in (lr.requester_id, lr.teacher_id) then
    raise exception 'İcazə yoxdur';
  end if;

  -- Yalnız öyrənən (sorğu sahibi) tapşırığı tamamlandı işarələyə bilər
  if auth.uid() <> lr.requester_id then
    raise exception 'Yalnız tələbə tapşırığı təsdiqləyə bilər';
  end if;

  update public.lesson_materials
     set homework_done = coalesce(p_done, not homework_done)
   where id = p_material_id;
end;
$function$;

revoke execute on function public.set_homework_done(bigint, boolean) from public, anon;
grant execute on function public.set_homework_done(bigint, boolean) to authenticated;

-- =====================================================================
-- 2) USER AVAILABILITY — müsaitlik (gün + saat aralığı)
--    weekday: 0=Bazar, 1=Bazar ertəsi, ..., 6=Şənbə (JS Date.getDay() uyğun)
-- =====================================================================
create table if not exists public.user_availability (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time   time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (user_id, weekday, start_time, end_time)
);

create index if not exists user_availability_user_idx
  on public.user_availability (user_id, weekday);

alter table public.user_availability enable row level security;

-- SELECT: hər authenticated istifadəçi görə bilər (planlaşdırma üçün lazımdır;
-- yalnız gün/saat aralığıdır, şəxsi məlumat deyil)
drop policy if exists "availability_select_authenticated" on public.user_availability;
create policy "availability_select_authenticated" on public.user_availability
  for select to authenticated
  using (true);

-- INSERT/UPDATE/DELETE: yalnız öz müsaitliyi
drop policy if exists "availability_insert_own" on public.user_availability;
create policy "availability_insert_own" on public.user_availability
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "availability_update_own" on public.user_availability;
create policy "availability_update_own" on public.user_availability
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "availability_delete_own" on public.user_availability;
create policy "availability_delete_own" on public.user_availability
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.user_availability from anon, authenticated;
grant select on public.user_availability to authenticated;
grant insert, update, delete on public.user_availability to authenticated;

-- =====================================================================
-- 3) ATTENDANCE CONFIRMATION — iştirak təsdiqi
--    Hər iştirakçı öz iştirakını təsdiqləyir; hər iki təsdiq DB-də saxlanılır.
--    Kredit mexanizminə TƏSİR ETMİR (mövcud avtomatik tamamlanma saxlanılır).
-- =====================================================================
alter table public.lesson_attendance
  add column if not exists confirmed_at timestamptz;

-- Qoşulmamış təsdiq sətri üçün (joined_at null) unikal indeks — dubl təsdiq yoxdur
create unique index if not exists lesson_attendance_confirm_unique_idx
  on public.lesson_attendance (lesson_request_id, user_id)
  where joined_at is null;

-- confirm_attendance — yalnız dərs iştirakçısı ÖZ təsdiqini verə bilər
create or replace function public.confirm_attendance(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  lr public.lesson_requests;
begin
  select * into lr from public.lesson_requests where id = p_request_id;
  if not found then raise exception 'Sorğu tapılmadı'; end if;

  if auth.uid() is null or auth.uid() not in (lr.requester_id, lr.teacher_id) then
    raise exception 'İcazə yoxdur — yalnız dərs iştirakçısı təsdiq verə bilər';
  end if;

  if lr.status not in ('accepted', 'completed') then
    raise exception 'Bu dərsin iştirakı təsdiqlənə bilməz';
  end if;

  -- Mövcud qoşulma sətri varsa onu təsdiqlə, yoxdursa təsdiq sətri yarat
  update public.lesson_attendance
     set confirmed_at = now()
   where lesson_request_id = p_request_id
     and user_id = auth.uid()
     and confirmed_at is null
     and joined_at is not null
     and id = (
       select la.id from public.lesson_attendance la
       where la.lesson_request_id = p_request_id
         and la.user_id = auth.uid()
         and la.joined_at is not null
       order by la.joined_at desc
       limit 1
     );

  if not found then
    insert into public.lesson_attendance (lesson_request_id, user_id, confirmed_at)
    values (p_request_id, auth.uid(), now())
    on conflict (lesson_request_id, user_id) where joined_at is null do nothing;
  end if;
end;
$function$;

revoke execute on function public.confirm_attendance(bigint) from public, anon;
grant execute on function public.confirm_attendance(bigint) to authenticated;

-- get_attendance_confirmations — hər iki tərəfin təsdiq vəziyyəti
-- (yalnız dərs iştirakçısı görə bilər)
create or replace function public.get_attendance_confirmations(p_request_id bigint)
returns table (user_id uuid, confirmed_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  lr public.lesson_requests;
begin
  select * into lr from public.lesson_requests where id = p_request_id;
  if not found then return; end if;

  if auth.uid() is null or auth.uid() not in (lr.requester_id, lr.teacher_id) then
    return;
  end if;

  return query
    select la.user_id, la.confirmed_at
      from public.lesson_attendance la
     where la.lesson_request_id = p_request_id
       and la.confirmed_at is not null
       and la.user_id in (lr.requester_id, lr.teacher_id);
end;
$function$;

revoke execute on function public.get_attendance_confirmations(bigint) from public, anon;
grant execute on function public.get_attendance_confirmations(bigint) to authenticated;

-- =====================================================================
-- 4) BOOKING CONFLICT PREVENTION — üst-üstə düşən dərslərin qarşısı
--    Eyni istifadəçi (tələbə və ya müəllim) eyni vaxt aralığında başqa
--    gözləmədə/qəbul edilmiş dərsi varsa, yeni sorğu insert-ə düşmür.
--    Yalnız scheduled_at doldurulmuş sorğulara tətbiq olunur.
-- =====================================================================
create or replace function public.check_booking_conflict()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  conflict_count integer;
  new_start timestamptz := new.scheduled_at;
  new_end   timestamptz := new.scheduled_at + make_interval(hours => new.duration_hours);
begin
  if new_start is null then
    return new; -- vaxt göstərilməyibsə yoxlama yoxdur
  end if;

  select count(*) into conflict_count
    from public.lesson_requests lr
   where lr.id <> coalesce(new.id, 0)   -- UPDATE halları üçün özünü sayma
     and lr.status in ('pending', 'accepted')
     and lr.scheduled_at is not null
     and (lr.requester_id = new.requester_id or lr.teacher_id = new.requester_id
          or lr.requester_id = new.teacher_id   or lr.teacher_id = new.teacher_id)
     and lr.scheduled_at < new_end
     and (lr.scheduled_at + make_interval(hours => lr.duration_hours)) > new_start;

  if conflict_count > 0 then
    raise exception 'BOOKING_CONFLICT: Bu vaxtda iştirakçılardan birinin başqa dərsi var';
  end if;

  return new;
end;
$function$;

drop trigger if exists lesson_request_conflict_check on public.lesson_requests;
create trigger lesson_request_conflict_check
  before insert on public.lesson_requests
  for each row execute function public.check_booking_conflict();

commit;

-- =====================================================================
-- Doğrulama:
--   select * from pg_policies where tablename in ('lesson_materials','user_availability');
--   select column_name from information_schema.columns
--    where table_name='lesson_attendance' and column_name='confirmed_at';
--   select tgname from pg_trigger where tgrelid='public.lesson_requests'::regclass;
-- =====================================================================
