-- =====================================================================
-- Of Course — 50_auth_hardening.sql
-- AUT TƏHLÜKƏSİZLİYİ (Faza 1.3):
--   1) verify_turnstile anon-a açılır — qeydiyyat ANON sessiyada baş
--      verir; 13-də yalnız authenticated-a grant idi (real boşluq)
--   2) log_client_security_event — klient tərəfdən CAPTCHA xətaları /
--      brute-force şübhələri security_events-a yazılır (tip yoxlaması
--      və dəqiqəlik limit ilə məhdud)
--   3) security_events event_type CHECK — 42 superset + 2 yeni auth tipi
-- Qeyd: GoTrue səviyyəsində email/OTP rate-limit Supabase platforması
-- tərəfindən idarə olunur (dashboard) — kod bazası tərəfindən dəyişmir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) verify_turnstile — anon-a grant (qeydiyyat flow-u anon-dur)
-- ---------------------------------------------------------------------
revoke execute on function public.verify_turnstile(text) from public;
grant execute on function public.verify_turnstile(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) event_type CHECK — 42 listinin strict superset-i (2 yeni auth tipi)
-- ---------------------------------------------------------------------
alter table public.security_events
  drop constraint if exists security_events_event_type_check;
alter table public.security_events
  add constraint security_events_event_type_check check (event_type = ANY (ARRAY[
    'login_failed','login_success','registration_failed','registration_success',
    'password_reset_requested','lesson_request_blocked','unauthorized_room_access',
    'lesson_complete_failed','duplicate_complete_attempt','credit_transfer_blocked',
    'insufficient_credits','unauthorized_profile_update','unauthorized_admin_action',
    'trust_level_change_blocked','captcha_failed','captcha_bypass_attempt',
    'rate_limit_exceeded','suspended_user_action','phone_otp_failed',
    'phone_verification_blocked','unauthorized_phone_access',
    'malicious_file_blocked','feedback_moderation_action',
    'content_moderation_action','avatar_moderation_action',
    'name_remediated','name_rejected',
    'login_rate_limited','login_suspicious_activity'
  ]));

-- ---------------------------------------------------------------------
-- 3) log_client_security_event — məhdud tip dəsti
--    * yalnız seçilmiş tiplər qəbul olunur
--    * dəqiqədə maksimum 10 hadisə (hər tip üçün) — DB yükü qorunur
-- ---------------------------------------------------------------------
create or replace function public.log_client_security_event(
  p_event_type text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_allowed text[] := array[
    'captcha_failed',
    'captcha_bypass_attempt',
    'login_rate_limited',
    'login_suspicious_activity'
  ];
  v_recent int;
begin
  if not (p_event_type = any(v_allowed)) then
    return false;
  end if;

  select count(*) into v_recent
    from public.security_events
   where event_type = p_event_type
     and created_at > now() - interval '1 minute';

  if v_recent >= 10 then
    return false;
  end if;

  insert into public.security_events (event_type, details, user_id, severity)
  values (p_event_type,
          jsonb_build_object('source', 'client'),
          auth.uid(),
          'warning');

  return true;
end;
$function$;

grant execute on function public.log_client_security_event(text) to anon, authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   set local role anon;
--   select public.log_client_security_event('captcha_failed');   -- true
--   select public.log_client_security_event('hacker');           -- false
-- =====================================================================
