-- =====================================================================
-- Of Course — 32_reports_upgrade.sql
-- Şikayət sisteminin təkmilləşdirilməsi:
--   1) report_notes — DAXİLİ admin qeydləri (istifadəçi GÖRƏ BİLMƏZ)
--   2) get_reports_admin(p_status, p_category) — server-side filtrlər
--   3) get_report_details_admin(p_report_id) — detal + qeydlər
--   4) update_report_status — status keçidləri + daxili qeyd + audit log
--
-- Təhlükəsizlik:
--   - Adi istifadəçinin user_reports üzərində UPDATE icazəsi YOXDUR
--     (06-cı miqrasiyadan bəri yalnız SELECT/INSERT) → öz şikayətinin
--     statusunu dəyişə bilməz. Bu migration həmin icazələri DƏYİŞMİR.
--   - report_notes RLS: yalnız admin (is_admin)
--   - Hər status dəyişikliyi security_events-ə audit qeydi yazır
--   - submit_report rate limiti (5/saat) 06-cı miqrasiyada mövcuddur
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) report_notes — daxili moderasiya qeydləri
-- ---------------------------------------------------------------------
create table if not exists public.report_notes (
  id          bigint generated always as identity primary key,
  report_id   bigint not null references public.user_reports(id) on delete cascade,
  admin_id    uuid   not null references public.profiles(id),
  note        text   not null check (length(trim(note)) > 0),
  created_at  timestamptz not null default now()
);

create index if not exists idx_report_notes_report_created
  on public.report_notes (report_id, created_at);

alter table public.report_notes enable row level security;

drop policy if exists "report_notes_admin_only" on public.report_notes;
create policy "report_notes_admin_only" on public.report_notes
  for select to authenticated
  using (
    exists (select 1 from public.profiles p
             where p.id = auth.uid() and p.is_admin = true)
  );

drop policy if exists "report_notes_insert_admin" on public.report_notes;
create policy "report_notes_insert_admin" on public.report_notes
  for insert to authenticated
  with check (
    admin_id = auth.uid()
    and exists (select 1 from public.profiles p
                 where p.id = auth.uid() and p.is_admin = true)
  );

revoke all on public.report_notes from anon, authenticated;
grant select, insert on public.report_notes to authenticated;

-- ---------------------------------------------------------------------
-- 2) get_reports_admin(p_status, p_category)
--    Status: null → hamısı; 'pending'|'reviewing'|'resolved'|'dismissed'
--    Kateqoriya: null → hamısı; user_reports.reason dəyərləri
-- ---------------------------------------------------------------------
create or replace function public.get_reports_admin(
  p_status   text default null,
  p_category text default null
)
returns table(
  id bigint,
  reporter_name text,
  reported_name text,
  reported_id uuid,
  reason text,
  description text,
  status text,
  created_at timestamptz,
  resolved_at timestamptz,
  resolution_note text,
  notes_count integer
)
language plpgsql
security definer
set search_path to ''
as $function$
declare v_is_admin boolean;
begin
  select is_admin into v_is_admin from public.profiles where id = auth.uid();
  if not coalesce(v_is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_status is not null
     and p_status not in ('pending','reviewing','resolved','dismissed') then
    raise exception 'Yanlış status';
  end if;

  return query
  select r.id,
         pr.full_name,  -- reporter
         pd.full_name,  -- reported
         r.reported_id,
         r.reason,
         r.description,
         r.status,
         r.created_at,
         (select max(rn.created_at) from public.report_notes rn where rn.report_id = r.id),
         r.resolution_note,
         (select count(*)::integer from public.report_notes rn where rn.report_id = r.id)
    from public.user_reports r
    join public.profiles pr on pr.id = r.reporter_id
    join public.profiles pd on pd.id = r.reported_id
   where (p_status is null or r.status = p_status)
     and (p_category is null or r.reason = p_category)
   order by (r.status = 'pending') desc, r.created_at desc
   limit 200;
end;
$function$;

revoke execute on function public.get_reports_admin(text, text) from public, anon;
grant execute on function public.get_reports_admin(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3) get_report_details_admin(p_report_id) — detal + daxili qeydlər
-- ---------------------------------------------------------------------
create or replace function public.get_report_details_admin(p_report_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_is_admin boolean;
  v_report   record;
begin
  select is_admin into v_is_admin from public.profiles where id = auth.uid();
  if not coalesce(v_is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  select * into v_report from public.user_reports where id = p_report_id;
  if not found then
    raise exception 'Şikayət tapılmadı';
  end if;

  return jsonb_build_object(
    'id', v_report.id,
    'reporterId', v_report.reporter_id,
    'reporterName', (select full_name from public.profiles where id = v_report.reporter_id),
    'reportedId', v_report.reported_id,
    'reportedName', (select full_name from public.profiles where id = v_report.reported_id),
    'reason', v_report.reason,
    'description', v_report.description,
    'status', v_report.status,
    'createdAt', v_report.created_at,
    'resolvedBy', v_report.resolved_by,
    'resolutionNote', v_report.resolution_note,
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', n.id, 'adminName',
               (select full_name from public.profiles where id = n.admin_id),
               'note', n.note, 'createdAt', n.created_at
             ) order by n.created_at desc)
        from public.report_notes n
       where n.report_id = p_report_id
    ), '[]'::jsonb)
  );
end;
$function$;

revoke execute on function public.get_report_details_admin(bigint) from public, anon;
grant execute on function public.get_report_details_admin(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 4) update_report_status — admin status keçidi + daxili qeyd + audit
--    Keçidlər: pending → reviewing → resolved|dismissed
--    Geri qayıdış yoxdur (resolved/dismissed → başqa status gedə bilməz)
-- ---------------------------------------------------------------------
create or replace function public.update_report_status(
  p_report_id bigint,
  p_status    text,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_is_admin boolean;
  r public.user_reports;
begin
  select is_admin into v_is_admin from public.profiles where id = auth.uid();
  if not coalesce(v_is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_status not in ('pending','reviewing','resolved','dismissed') then
    raise exception 'Yanlış status';
  end if;

  select * into r from public.user_reports where id = p_report_id for update;
  if not found then
    raise exception 'Şikayət tapılmadı';
  end if;

  -- Keçid qaydaları: tamamlandıqdan sonra geri dönüş yoxdur
  if r.status in ('resolved','dismissed') and p_status <> r.status then
    raise exception 'Bu şikayət artıq yekunlaşdırılıb';
  end if;

  update public.user_reports
     set status = p_status,
         resolved_by = case when p_status in ('resolved','dismissed')
                            then auth.uid() else resolved_by end,
         resolution_note = case when p_status in ('resolved','dismissed')
                                then coalesce(p_admin_note, resolution_note)
                                else resolution_note end
   where id = p_report_id;

  -- Daxili admin qeydi (istifadəçiyə görünmür)
  if p_admin_note is not null and length(trim(p_admin_note)) > 0 then
    insert into public.report_notes (report_id, admin_id, note)
    values (p_report_id, auth.uid(), trim(p_admin_note));
  end if;

  -- Audit qeydi — hansı admin, nə vaxt, nə etdi
  insert into public.security_events (event_type, user_id, resource_type, resource_id, severity, details)
  values ('unauthorized_admin_action', auth.uid(), 'report', p_report_id::text, 'info',
          jsonb_build_object('action','report_status_change',
                             'from', r.status, 'to', p_status));
end;
$function$;

revoke execute on function public.update_report_status(bigint, text, text) from public, anon;
grant execute on function public.update_report_status(bigint, text, text) to authenticated;

commit;

-- =====================================================================
-- TEST SSENARİLƏRİ:
-- 1. Adi istifadəçi get_reports_admin → 'Yalnız admin' xətası
-- 2. Adi istifadəçi user_reports UPDATE → GRANT yoxdur (RLS+GRANT)
-- 3. report_notes SELECT adi istifadəçi üçün → RLS boş nəticə
-- 4. update_report_status('resolved') → status dəyişir + audit qeydi düşür
-- 5. resolved → reviewing cəhdi → 'artıq yekunlaşdırılıb' xətası
-- 6. get_reports_admin('pending', null) → yalnız gözləyənlər
-- 7. get_reports_admin(null, 'spam') → yalnız spam kateqoriyası
-- =====================================================================
