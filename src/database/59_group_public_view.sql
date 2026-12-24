-- =====================================================================
-- Of Course — 59_group_public_view.sql
-- Qrup kəşfi üçün ictimai VIEW — qonaq (anon) istifadəçilər üçün
-- TƏHLÜKƏSİZ kart məlumatları: yalnız saylar və ictimai sahələr.
-- Şəxsi məlumat (room_name, e-poçt, iştirakçıların kimliyi) YOXDUR.
--
-- NİYƏ VIEW: group_participants cədvəlinin RLS siyasəti yalnız
-- authenticated üçündür (anon → 0 sətir) — amma kataloq kartında
-- iştirakçı SAYI qonaqlara da lazımdır. security_inviker=false olan
-- view sahib (postgres) hüquqları ilə işləyir və YALNIZ təhlükəsiz
-- sütunları ifşa edir.
-- =====================================================================

begin;

drop view if exists public.group_lesson_cards cascade;

create view public.group_lesson_cards as
select
  g.id,
  g.teacher_id,
  p.full_name          as teacher_name,
  p.avatar_url         as teacher_avatar,
  g.title,
  g.description,
  g.category,
  g.skill_name,
  g.difficulty,
  g.language,
  g.duration_hours,
  g.scheduled_at,
  g.registration_deadline,
  g.min_participants,
  g.max_participants,
  g.credit_cost,
  g.status,
  g.proposed_scheduled_at,
  g.cancel_reason,
  g.created_at,
  coalesce((
    select count(*) from public.group_participants gp
     where gp.group_lesson_id = g.id and gp.status = 'registered'
  ), 0)::int as participant_count,
  coalesce((
    select count(*) from public.group_waitlist w
     where w.group_lesson_id = g.id
  ), 0)::int as waitlist_count
from public.group_lessons g
join public.profiles p on p.id = g.teacher_id
where g.status <> 'draft';

-- PostgREST-də view default olaraq expose olunur; anon SELECT-i
-- açıq saxlayırıq (məlumat özü artıq təhlükəsizləşdirilib)
grant select on public.group_lesson_cards to anon, authenticated;

commit;
