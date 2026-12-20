-- =====================================================================
-- Of Course — 34_report_admin_fixes.sql
-- E2E sınaq (real JWT + PostgREST, production) nəticəsində aşkarlanan
-- iki PL/pgSQL ad qeyri-müəyyənliyi (SQLSTATE 42702) düzəldilir:
--
--   1) submit_report (06-dan): `select is_suspended into is_suspended`
--      — eyni adlı TABLE SÜTUNU və plpgsql DƏYİŞƏNİ toqquşurdu.
--      NƏTİCƏ: istifadəçi şikayəti production-da HEÇ VAXT işləməyib
--      (user_reports cədvəli tam boş idi — heç kim şikayət göndərə bilməyib).
--   2) get_reports_admin (32-dən): `where id = auth.uid()` —
--      RETURNS TABLE(id bigint, ...) OUT-dəyişəni `id` ilə toqquşurdu.
--
-- Davranış dəyişikliyi YOXDUR — yalnız adların ixtisaslaşdırılması
-- (alias/dəyişən adı). Məntiq, icazələr və məlumat modeli eyni qalır.
-- Bu miqrasiya 06 və 32-dən SONRA işlədilir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) submit_report — idempotent əvəzetmə (ad qarışıqlığı düzəlişi ilə)
-- ---------------------------------------------------------------------
create or replace function public.submit_report(
  p_reported_id uuid,
  p_reason text,
  p_description text default null
)
returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare
  new_id bigint;
  v_is_suspended boolean;   -- 06-da `is_suspended` adlı dəyişən sütunla toqquşurdu
  v_recent_count integer;
begin
  -- Özünü şikayət etməyin qarşısını al
  if p_reported_id = auth.uid() then
    raise exception 'Özünüzü şikayət edə bilməzsiniz';
  end if;

  -- Dayandırılmış istifadəçilər şikayət edə bilməz
  select pr.is_suspended into v_is_suspended
    from public.profiles pr
   where pr.id = auth.uid();
  if coalesce(v_is_suspended, false) then
    raise exception 'Hesabınız dayandırılıb';
  end if;

  -- Rate limit: son 1 saatda 5-dən çox şikayət olmaz
  select count(*) into v_recent_count
    from public.rate_limit_log rl
   where rl.user_id = auth.uid()
     and rl.action = 'report'
     and rl.created_at > now() - interval '1 hour';

  if v_recent_count >= 5 then
    raise exception 'Çoxlu şikayət göndərdiniz — bir saat sonra cəhd edin';
  end if;

  -- Rate limit log
  insert into public.rate_limit_log (user_id, action)
  values (auth.uid(), 'report');

  -- Şikayət yarat
  insert into public.user_reports (reporter_id, reported_id, reason, description)
  values (auth.uid(), p_reported_id, p_reason, p_description)
  returning id into new_id;

  return new_id;
end;
$function$;

revoke execute on function public.submit_report(uuid, text, text) from public, anon;
grant execute on function public.submit_report(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2) get_reports_admin — `where id` → `where pr.id` (OUT `id` toqquşması)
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
  -- DÜZƏLİŞ: alias ilə ixtisaslaşdırma — `where id` OUT-dəyişəni ilə
  -- toqquşurdu (42702: column reference "id" is ambiguous)
  select pr.is_admin into v_is_admin
    from public.profiles pr
   where pr.id = auth.uid();
  if not coalesce(v_is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_status is not null
     and p_status not in ('pending','reviewing','resolved','dismissed') then
    raise exception 'Yanlış status';
  end if;

  return query
    select r.id,
           pr2.full_name,  -- reporter
           pd.full_name,   -- reported
           r.reported_id,
           r.reason,
           r.description,
           r.status,
           r.created_at,
           (select max(rn.created_at) from public.report_notes rn where rn.report_id = r.id),
           r.resolution_note,
           (select count(*)::integer from public.report_notes rn where rn.report_id = r.id)
    from public.user_reports r
    join public.profiles pr2 on pr2.id = r.reporter_id
    join public.profiles pd on pd.id = r.reported_id
   where (p_status is null or r.status = p_status)
     and (p_category is null or r.reason = p_category)
   order by (r.status = 'pending') desc, r.created_at desc
   limit 200;
end;
$function$;

revoke execute on function public.get_reports_admin(text, text) from public, anon;
grant execute on function public.get_reports_admin(text, text) to authenticated;

commit;

-- =====================================================================
-- TEST SSENARİLƏRİ (E2E, real JWT ilə):
-- 1. submit_report(başqa istifadəçi, 'spam', 'test') → bigint id qayıdır
--    (əvvəl 42702 "is_suspended ambiguous" xətası verirdi)
-- 2. get_reports_admin('pending') adi istifadəçi → 'Yalnız admin'
--    (əvvəl 42702 "id ambiguous" xətası verirdi)
-- 3. get_reports_admin('pending') admin → siyahı + şikayət görünür
-- 4. Rate limit: 6-cı şikayət 1 saat içində → 'Çoxlu şikayət...' xətası
-- 5. Özünü şikayət → 'Özünüzü şikayət edə bilməzsiniz'
-- =====================================================================
