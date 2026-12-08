-- ============================================================
-- 29_calendar_and_profile.sql
--
-- Məqsəd:
--   1) Canlı teqvim: müəllimin müsaitliyi (user_availability) və
--      dərs sorğuları (lesson_requests) Supabase Realtime yayımına
--      əlavə olunur — müəllim dəyişiklik edəndə tələbənin teqvimi
--      dərhal yenilənir (səhifə yenilənmədən).
--   2) Açıq profil üçün təhlükəsiz RPC-lər:
--      - get_teacher_busy_slots: müəllimin MƏŞĞUL saat aralıqları
--        (yalnız vaxt + müddət + status; şəxsi məlumat YOXDUR —
--        mesaj/ad/alıcı göstərilmir). lesson_requests RLS iştirakçı
--        məhdudiyyətini zəiflətmədən planlaşdırma üçün minimal açılış.
--      - get_teacher_public_stats: tamamlanmış dərs sayı + reytinq
--        (reytinglər artıq açıq reviews cədvəlindəndir).
--
-- Təhlükəsizlik qeydləri:
--   - RLS heç bir cədvəldə zəiflədilmir; mövcud siyasətlər toxunulmazdır.
--   - RPC-lər SECURITY DEFINER, STABLE, yalnız OXUMA; yalnız
--     authenticated roluna icazə verilir (anon qadağan).
--   - search_path sabitlənib (funksiya hijacking qorunması).
-- ============================================================

-- ------------------------------------------------------------
-- 1) Realtime yayıma cədvəllər əlavə et (idempotent)
-- ------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'user_availability'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_availability;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'lesson_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.lesson_requests;
  END IF;
END
$$;

-- ------------------------------------------------------------
-- 2) Müəllimin məşğul (busy) saat aralıqları — açıq profil teqvimi üçün
--    Yalnız gələcək/vaxtı verilmiş pəncərədəki pending/accepted dərslərin
--    scheduled_at + duration + status qaytarılır.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_teacher_busy_slots(
  p_teacher_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
RETURNS TABLE (
  scheduled_at timestamptz,
  duration_hours integer,
  status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lr.scheduled_at, lr.duration_hours, lr.status
  FROM public.lesson_requests lr
  WHERE lr.teacher_id = p_teacher_id
    AND lr.status IN ('pending', 'accepted')
    AND lr.scheduled_at IS NOT NULL
    AND lr.scheduled_at >= p_from
    AND lr.scheduled_at < p_to;
$$;

-- Yalnız daxil olmuş istifadəçilər çağıra bilər (anon qadağadır)
REVOKE ALL ON FUNCTION public.get_teacher_busy_slots(uuid, timestamptz, timestamptz)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_teacher_busy_slots(uuid, timestamptz, timestamptz)
  TO authenticated;

-- ------------------------------------------------------------
-- 3) Müəllimin açıq statistikası — profil başlığı üçün
--    (tamamlanmış dərs sayı, orta reytinq, rəy sayı)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_teacher_public_stats(
  p_teacher_id uuid
)
RETURNS TABLE (
  completed_lessons bigint,
  avg_rating numeric,
  reviews_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT COUNT(*)::bigint
       FROM public.lesson_requests lr
      WHERE lr.teacher_id = p_teacher_id
        AND lr.status = 'completed'),
    (SELECT ROUND(AVG(r.rating)::numeric, 1)
       FROM public.reviews r
      WHERE r.teacher_id = p_teacher_id),
    (SELECT COUNT(*)::bigint
       FROM public.reviews r
      WHERE r.teacher_id = p_teacher_id);
$$;

REVOKE ALL ON FUNCTION public.get_teacher_public_stats(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_teacher_public_stats(uuid)
  TO authenticated;
