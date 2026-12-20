-- =====================================================================
-- Of Course — 36_admin_phone_access.sql
-- Admin üçün telefon nömrəsinə SƏLAHİYYƏTLİ çıxış (Feature 2).
--
-- Prinsiplər:
--   - Telefon nömrəsini yalnız səlahiyyətli admin görə bilər
--     (RLS: user_phones-də admin SELECT polisası var, migration 35)
--   - Ancaq konkret SƏBƏBLƏ təhlükəsizlik insidenti / şikayət araşdırması
--     / əsaslandırılmış əlaqə ehtiyacı olduqda baxılır
--   - HƏR baxış audit jurnalında saxlanılır (kim, kimə, nə vaxt, nə üçün)
--   - Admin səlahiyyəti SERVER TƏRƏFDƏ yoxlanılır (RPC daxilində)
--   - Non-admin cəhdi də jurnala düşür (unauthorized_phone_access)
--
-- ADAPTİV: user_phones (35) mövcud olmalıdır — 35-dən SONRA işlədilir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) sensitive_access_log — adminin məxfi məlumat baxış jurnalı
-- ---------------------------------------------------------------------
create table if not exists public.sensitive_access_log (
  id              bigint generated always as identity primary key,
  admin_id        uuid   not null references public.profiles(id) on delete cascade,
  target_user_id  uuid   not null references public.profiles(id) on delete cascade,
  access_type     text   not null default 'phone_view'
                    check (access_type in ('phone_view', 'phone_view_attempt')),
  reason          text   not null check (reason in
                    ('security_incident', 'complaint_investigation', 'contact_need')),
  note            text   check (note is null or length(note) <= 500),
  created_at      timestamptz not null default now()
);

create index if not exists sensitive_access_log_admin_idx
  on public.sensitive_access_log (admin_id, created_at desc);
create index if not exists sensitive_access_log_target_idx
  on public.sensitive_access_log (target_user_id, created_at desc);

alter table public.sensitive_access_log enable row level security;

-- SELECT: yalnız admin (bütün qeydlər — adminlər bir-birini yoxlayır)
drop policy if exists "sensitive_access_log_select_admin" on public.sensitive_access_log;
create policy "sensitive_access_log_select_admin" on public.sensitive_access_log
  for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_admin = true
  ));

-- INSERT/UPDATE/DELETE polisaları YOXDUR — yalnız RPC (SECURITY DEFINER).

revoke all on public.sensitive_access_log from anon, authenticated;
grant select on public.sensitive_access_log to authenticated;

-- ---------------------------------------------------------------------
-- 2) admin_view_user_phone — səlahiyyətli baxış + audit yazısı
--    Qaytarır: təsdiqlənmiş nömrə və ya NULL (nömrə yoxdursa).
--    Hər halda (uğurlu/uğursuz) baxış cəhdi jurnala yazılır.
-- ---------------------------------------------------------------------
create or replace function public.admin_view_user_phone(
  p_target_user_id uuid,
  p_reason text,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
  v_phone text;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  -- SERVER TƏRƏFLİ admin yoxlaması (frontend is_admin-i asan dəyişilir)
  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    -- Qeyd RAISE-dən əvvəl yazılır: PL/pgSQL-də raise bütün function işini
    -- ROLLBACK edir — audit insert-i itirirdi. Buna görə non-admin yolunda
    -- xəta YOX, NULL qaytarırıq: cəhd jurnalda QALIR, nömrə AÇILMIR.
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('unauthorized_phone_access', auth.uid(), 'user_phone', p_target_user_id::text, 'critical');
    return null;
  end if;

  if p_reason not in ('security_incident', 'complaint_investigation', 'contact_need') then
    raise exception 'Etibarsız baxış səbəbi';
  end if;

  select up.phone into v_phone
    from public.user_phones up
   where up.user_id = p_target_user_id;

  -- Audit yazısı: uğurlu baxış və ya cəhd — HƏR İKİSİ jurnala düşür
  insert into public.sensitive_access_log (admin_id, target_user_id, access_type, reason, note)
  values (
    auth.uid(),
    p_target_user_id,
    case when v_phone is null then 'phone_view_attempt' else 'phone_view' end,
    p_reason,
    case when length(coalesce(p_note, '')) > 500 then left(p_note, 500) else p_note end
  );

  return v_phone;
end;
$function$;

-- ---------------------------------------------------------------------
-- 3) get_sensitive_access_log — admin panelində jurnalın oxunması
-- ---------------------------------------------------------------------
create or replace function public.get_sensitive_access_log(
  p_limit integer default 50
)
returns table (
  id bigint,
  admin_id uuid,
  admin_name text,
  target_user_id uuid,
  target_name text,
  access_type text,
  reason text,
  note text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  return query
    select
      sal.id,
      sal.admin_id,
      pa.full_name,
      sal.target_user_id,
      pt.full_name,
      sal.access_type,
      sal.reason,
      sal.note,
      sal.created_at
      from public.sensitive_access_log sal
      join public.profiles pa on pa.id = sal.admin_id
      join public.profiles pt on pt.id = sal.target_user_id
     order by sal.created_at desc
     limit least(coalesce(p_limit, 50), 200);
end;
$function$;

revoke execute on function public.admin_view_user_phone(uuid, text, text) from public, anon;
revoke execute on function public.get_sensitive_access_log(integer) from public, anon;
grant execute on function public.admin_view_user_phone(uuid, text, text) to authenticated;
grant execute on function public.get_sensitive_access_log(integer) to authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   select * from pg_policies where tablename = 'sensitive_access_log';
--   -- non-admin cəhdi (42501 / 'Yalnız admin' gözlənilir):
--   select admin_view_user_phone('<hər hansı uuid>', 'security_incident');
--   select * from sensitive_access_log order by created_at desc limit 5;
-- =====================================================================
