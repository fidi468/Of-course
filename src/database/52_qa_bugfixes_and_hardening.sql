-- =====================================================================
-- Of Course — 52_qa_bugfixes_and_hardening.sql
-- QA AUDİT DÜZƏLİŞLƏRİ VƏ BAZA SƏRTLƏŞDİRMƏSİ:
--   1) bilo_faq orfoqrafik düzəliş ("uyğulaşdırılmış" -> "fərdiləşdirilmiş")
--   2) Ana səhifə üçün seçilmiş keyfiyyətli rəylərin işarələnməsi +
--      mövzudan kənar/test rəylərinin gizlədilməsi
--   3) touch_updated_at() funksiyasında sabit search_path (Advisor 0011)
--   4) Admin və yalnız-authenticated SECURITY DEFINER RPC-lərdən anon/PUBLIC
--      EXECUTE icazəsinin geri alınması (Advisor 0028)
-- =====================================================================

begin;

-- 1) Bilo dinamik FAQ orfoqrafik düzəliş
update public.bilo_faq
   set question = 'Bilonun fərdiləşdirilmiş tövsiyələrini necə söndürə bilərəm?'
 where id = 1
   and question like '%uyğulaşdırılmış%';

-- 2) Mövzudan kənar / qısa test rəylərini ictimai siyahıdan gizlət
update public.user_feedback
   set status = 'hidden',
       hidden_reason = coalesce(hidden_reason, 'Mövzudan kənar və ya test məzmunu')
 where id in (40, 41)
   and status = 'published'
   and comment in ('Salam yazanda xristianliq elesede olsun', 'still here btw');

-- Hələ heç bir seçilmiş (featured) rəy yoxdursa, 3 real 5-ulduzlu rəyi seçilmiş et
do $$
begin
  if not exists (select 1 from public.user_feedback where is_featured = true) then
    update public.user_feedback
       set is_featured = true,
           featured_at = coalesce(featured_at, now())
     where id in (24, 23, 12)
       and status = 'published'
       and moderation_status = 'approved';
  end if;
end $$;

-- 3) Mutable search_path düzəlişi
alter function public.touch_updated_at() set search_path = '';

-- 4) Admin və yalnız-authenticated RPC-lərdən PUBLIC/anon icazəsini ləğv et
revoke execute on function public.admin_get_feedback(text, text) from public, anon;
grant  execute on function public.admin_get_feedback(text, text) to authenticated;

revoke execute on function public.admin_toggle_feedback_featured(bigint, boolean) from public, anon;
grant  execute on function public.admin_toggle_feedback_featured(bigint, boolean) to authenticated;

revoke execute on function public.claim_referral(text) from public, anon;
grant  execute on function public.claim_referral(text) to authenticated;

revoke execute on function public.claim_starting_credits() from public, anon;
grant  execute on function public.claim_starting_credits() to authenticated;

revoke execute on function public.get_user_plan_key() from public, anon;
grant  execute on function public.get_user_plan_key() to authenticated;

revoke execute on function public.get_user_skill_limit() from public, anon;
grant  execute on function public.get_user_skill_limit() to authenticated;

revoke execute on function public.request_account_deletion() from public, anon;
grant  execute on function public.request_account_deletion() to authenticated;

commit;
