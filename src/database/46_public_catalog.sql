-- =====================================================================
-- Of Course — 46_public_catalog.sql
-- QONAQLAR ÜÇÜN AÇIQ BACARIQLAR KATALOQU (/skills və /profile/:id)
-- ---------------------------------------------------------------------
-- Məqsəd: qeydiyyatsız ziyarətçi /skills səhifəsində bacarıqları,
-- müəllim kartlarını və axtarış-filtr sistemini görə bilsin (conversion).
-- YALNIZ OXUMA — heç bir yazı/anon əməliyyat açılmır:
--   * dərs sorğusu, mesaj, booking → hələ də authenticated (09/40)
--   * özəl sahələr (email, telefon, kredit balansı) anon-a VERİLMİR
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) skills — kateqoriya/ad oxuması (kataloq + filtrlər üçün)
-- ---------------------------------------------------------------------
drop policy if exists "skills_select_anon" on public.skills;
create policy "skills_select_anon"
  on public.skills for select to anon using (true);
grant select on public.skills to anon;

-- ---------------------------------------------------------------------
-- 2) user_skills — kataloq kartları (Öyrədə bilərəm / Öyrənmək istəyirəm)
--    Qonaq yalnız OXUYUR; insert/update/delete authenticated-də qalır.
--    (description istifadəçinin ÖZÜ tərəfindən yayımlanmış məzmundur)
-- ---------------------------------------------------------------------
drop policy if exists "user_skills_select_anon" on public.user_skills;
create policy "user_skills_select_anon"
  on public.user_skills for select to anon using (true);
grant select (id, user_id, skill_id, type, level, description, experience, is_active, created_at)
  on public.user_skills to anon;

-- ---------------------------------------------------------------------
-- 3) profiles — anon sütun grant-ları genişləndirilir:
--    id, full_name, avatar_url (39-da var) + bio, university
--    (açıq müəllim kartı/profili üçün lazımdır; kredit/email/telefon YOX)
-- ---------------------------------------------------------------------
-- trust_level (təsdiq nişanı) + created_at ("üzv ola o gündən") — public sahələr
grant select (id, full_name, avatar_url, bio, university, trust_level, created_at)
  on public.profiles to anon;

-- ---------------------------------------------------------------------
-- 4) get_teacher_public_stats — müəllim kartındakı reytinq/saat sayı
--    (funksiya SECURITY DEFINER + yalnız oxuma; anon-a açılır)
-- ---------------------------------------------------------------------
revoke all on function public.get_teacher_public_stats(uuid) from anon;
grant execute on function public.get_teacher_public_stats(uuid) to anon;

-- ---------------------------------------------------------------------
-- 5) teacher_portfolios — açıq profildə sertifikat/portfolio linkləri
-- ---------------------------------------------------------------------
drop policy if exists "portfolios_select_anon" on public.teacher_portfolios;
create policy "portfolios_select_anon"
  on public.teacher_portfolios for select to anon using (true);
grant select (id, user_id, title, kind, url, description, issued_at, created_at)
  on public.teacher_portfolios to anon;

-- ---------------------------------------------------------------------
-- 6) reviews — dərs rəyləri: qonaq yalnız MODERASİYADAN KEÇMİŞ (approved)
--    rəyləri görə bilər (müəllim profilindəki reytinq kartı üçün).
--    pending/rejected anon üçün qapalı qalır (42 policy-ləri toxunulmaz).
-- ---------------------------------------------------------------------
drop policy if exists "reviews_select_anon" on public.reviews;
create policy "reviews_select_anon"
  on public.reviews for select to anon
  using (moderation_status = 'approved');
grant select (id, lesson_request_id, reviewer_id, teacher_id, rating,
              comment, skill_id, created_at, moderation_status)
  on public.reviews to anon;

-- ---------------------------------------------------------------------
-- Doğrulama (SQL editor):
--   set local role anon;
--   select count(*) from public.user_skills where type='teach';  -- 0 xəta
--   select full_name, bio from public.profiles limit 1;          -- işləyir
--   select * from public.reviews limit 1;                        -- yalnız approved
--   insert into public.user_skills ...                            -- RƏDD (RLS)
-- =====================================================================

commit;
