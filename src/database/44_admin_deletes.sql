-- =====================================================================
-- Of Course — 44_admin_deletes.sql
-- Admin paneli üçün SİLMƏ əməliyyatları:
--   1. admin_delete_bilo_question — Bilo sualını sil
--      (cavablandırılıbsa, ondan avtomatik yaranan FAQ qeydləri də)
--   2. admin_delete_feedback — istifadəçi rəyini sil (səbəb MÜTLƏQ)
--
-- Prinsiplər (Feature 8.4 / spec-ə uyğun):
--   - Admin səlahiyyəti SERVER TƏRƏFDƏ yoxlanılır (SECURITY DEFINER)
--   - Hər silmə audit jurnalına (security_events) yazılır
--   - Rəyin silinməsi üçün səbəb tələb olunur (min 3 simvol — gizlətmə
--     qaydası ilə uyğun)
--   - feedback_reports FK on delete cascade → şikayətlər avtomatik silinir
--   - bilo_faq.source_question_id FK on delete set null; amma RPC əvvəlcə
--     əlaqəli FAQ sətirlərini AÇIQ şəkildə silir (FAQ sualdan törəyib)
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) admin_delete_bilo_question
-- ---------------------------------------------------------------------
create or replace function public.admin_delete_bilo_question(
  p_question_id bigint
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin  boolean;
  v_status text;
  v_faq    bigint;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();
  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  select status into v_status from public.bilo_questions
    where id = p_question_id;
  if v_status is null then
    raise exception 'Sual tapılmadı';
  end if;

  -- sualdan avtomatik yaranan FAQ qeydləri (answer_bilo_question)
  delete from public.bilo_faq where source_question_id = p_question_id;
  get diagnostics v_faq = row_count;

  delete from public.bilo_questions where id = p_question_id;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values (
    'content_moderation_action',
    auth.uid(),
    'bilo_question',
    p_question_id::text,
    jsonb_build_object(
      'action', 'bilo_question_deleted',
      'question_status', v_status,
      'faq_rows_removed', v_faq
    ),
    'info'
  );
end;
$function$;

-- ---------------------------------------------------------------------
-- 2) admin_delete_feedback — rəyi KALICI sil (gizlətmə deyil)
-- ---------------------------------------------------------------------
create or replace function public.admin_delete_feedback(
  p_feedback_id bigint,
  p_reason      text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin   boolean;
  v_author  uuid;
  v_rating  integer;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();
  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Silmək üçün səbəb tələb olunur';
  end if;

  select user_id, rating into v_author, v_rating
    from public.user_feedback where id = p_feedback_id;
  if v_author is null then
    raise exception 'Rəy tapılmadı';
  end if;

  -- feedback_reports FK on delete cascade → şikayətlər birlikdə silinir
  delete from public.user_feedback where id = p_feedback_id;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values (
    'feedback_moderation_action',
    auth.uid(),
    'user_feedback',
    p_feedback_id::text,
    jsonb_build_object(
      'action', 'deleted',
      'reason', left(trim(coalesce(p_reason, '')), 500),
      'author_id', v_author,
      'rating', v_rating
    ),
    'warning'
  );
end;
$function$;

-- ---------------------------------------------------------------------
-- 3) Grants
-- ---------------------------------------------------------------------
revoke execute on function public.admin_delete_bilo_question(bigint) from public, anon;
revoke execute on function public.admin_delete_feedback(bigint, text) from public, anon;
grant execute on function public.admin_delete_bilo_question(bigint) to authenticated;
grant execute on function public.admin_delete_feedback(bigint, text) to authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   -- non-admin cəhdi: 'Yalnız admin' xətası gözlənilir
--   select public.admin_delete_bilo_question(1);
--   select public.admin_delete_feedback(1, 'test');
--   -- audit:
--   select * from public.security_events
--    where resource_type in ('bilo_question','user_feedback')
--    order by created_at desc limit 10;
-- =====================================================================
