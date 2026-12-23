-- =====================================================================
-- Of Course — 49_account_deletion.sql
-- HESAB SİLMƏ (Faza 14.7): istifadəçi profilindən öz hesabını silə bilər.
--   1) Bütün şəxsi məzmun cədvəllərdən silinir
--   2) Profil anonymize olunur ('Silinmiş istifadəçi') — dərs tarixçəsi
--      və kredit əməliyyatlarının bütövlüyü qorunur (maliyyə audit)
--   3) auth.users sətri silinməyə çalışılır (kaskad profilə toxunur);
--      hüquq yoxdursa profil anonymize qalır + istifadəçi çıxış edir
-- Dərs/kredit tarixçəsi (lesson_requests, credit_transactions) silinMİR —
-- qarşı tərəfin balans və tarixçə bütövlüyü üçün.
-- =====================================================================

begin;

create or replace function public.request_account_deletion()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid;
  v_auth_deleted boolean := false;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Giriş tələb olunur';
  end if;

  -- 1) Şəxsi məzmun — sil
  delete from public.user_skills          where user_id = v_uid;
  delete from public.user_availability    where user_id = v_uid;
  delete from public.user_availability_dates where user_id = v_uid;
  delete from public.teacher_portfolios   where user_id = v_uid;
  delete from public.learning_goals       where user_id = v_uid;
  delete from public.user_achievements    where user_id = v_uid;
  delete from public.notifications        where user_id = v_uid;
  delete from public.user_phones          where user_id = v_uid;
  delete from public.user_legal_consents  where user_id = v_uid;
  delete from public.document_consents    where user_id = v_uid;
  delete from public.cookie_consents      where user_id = v_uid;
  delete from public.classroom_acknowledgments where user_id = v_uid;
  delete from public.bilo_questions       where user_id = v_uid;
  delete from public.avatar_moderations   where user_id = v_uid;
  delete from public.skill_proposals      where proposed_by = v_uid;
  delete from public.reviews              where reviewer_id = v_uid;
  delete from public.user_feedback        where user_id = v_uid;
  delete from public.feedback_reports     where reporter_id = v_uid;
  delete from public.user_reports         where reporter_id = v_uid;

  -- Dərs mesajları — anonymize (sorğunun özü qalır: qarşı tərəf tarixçəsi)
  update public.lesson_requests
     set message = null
   where requester_id = v_uid or teacher_id = v_uid;

  -- 2) Profil anonymize
  update public.profiles
     set full_name   = 'Silinmiş istifadəçi',
         bio         = null,
         avatar_url  = null,
         university  = null,
         is_suspended = false,
         suspended_until = null,
         suspended_reason = null
   where id = v_uid;

  -- 3) auth.users sətrini silməyə çalış (varsa FK cascade profilə də toxunur)
  begin
    delete from auth.users where id = v_uid;
    v_auth_deleted := true;
  exception when others then
    v_auth_deleted := false; -- hüquq yoxdur — profil anonymize qalır
  end;

  return v_auth_deleted;
end;
$function$;

grant execute on function public.request_account_deletion() to authenticated;

commit;

-- =====================================================================
-- Doğrulama (test istifadəçisi ilə):
--   set local role authenticated;
--   select set_config('request.jwt.claims',
--     json_build_object('sub','<TEST_USER_UUID>','role','authenticated')::text, true);
--   select public.request_account_deletion();
-- =====================================================================
