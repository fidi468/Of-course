-- =====================================================================
-- Of Course — 24_admin_stats.sql
-- İNKiŞAF PLANI VIII.3: Admin paneli — kredit və statistika
--
-- get_platform_stats RPC (yalnız admin):
--   - İstifadəçi statistikası: cəmi, təsdiqlənmiş, dayandırılmış, son 30 gün
--   - Dərs statistikası: statuslar üzrə
--   - Kredit statistikası: cəmi buraxılmış, xərclənmiş, dövriyyədə
--   - Şikayət/təklif sayları
--   - Ən populyar bacarıqlar (top 5)
--   - Abunəlik paketlərinin bölgüsü
--   - Analitika hadisələri (top 5, son 30 gün)
--
-- İşlədilmə: Supabase Dashboard → SQL Editor → yapıştır → Run.
-- Təkrar işlətmək təhlükəsizdir.
-- =====================================================================

begin;

create or replace function public.get_platform_stats()
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $function$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean;
  result jsonb;
begin
  -- Yalnız admin üçün
  select coalesce(is_admin, false) into v_is_admin
    from public.profiles
   where id = v_uid;

  if v_is_admin is distinct from true then
    raise exception 'Bu funksiya yalnız admin üçündür';
  end if;

  select jsonb_build_object(
    -- İstifadəçilər
    'users_total', (select count(*) from public.profiles),
    'users_suspended', (select count(*) from public.profiles where coalesce(is_suspended, false)),
    'users_verified', (
      select count(*) from public.profiles
       where coalesce(trust_level, 'unverified') in ('verified', 'trusted')
    ),
    'signups_last_30d', (
      select count(*) from auth.users
       where created_at > now() - interval '30 days'
    ),

    -- Dərslər (İnkişaf Planı VI/VIII)
    'lessons_total', (select count(*) from public.lesson_requests),
    'lessons_pending', (select count(*) from public.lesson_requests where status = 'pending'),
    'lessons_accepted', (select count(*) from public.lesson_requests where status = 'accepted'),
    'lessons_completed', (select count(*) from public.lesson_requests where status = 'completed'),
    'lessons_cancelled', (select count(*) from public.lesson_requests where status in ('cancelled', 'rejected')),
    'lessons_pending_review', (select count(*) from public.lesson_requests where status = 'pending_review'),

    -- Kreditlər (İnkişaf Planı VII/VIII.3)
    'credits_granted', (select coalesce(sum(amount), 0) from public.credit_transactions where amount > 0),
    'credits_spent', (select coalesce(abs(sum(amount)), 0) from public.credit_transactions where amount < 0),
    'credits_in_circulation', (select coalesce(sum(credit_balance), 0) from public.profiles),

    -- Moderasiya
    'reports_open', (select count(*) from public.user_reports where status in ('pending', 'reviewing')),
    'proposals_pending', (select count(*) from public.skill_proposals where status = 'pending'),

    -- Abunəlik paketləri (İnkişaf Planı III)
    'plans_breakdown', (
      select coalesce(jsonb_object_agg(plan, cnt), '{}'::jsonb)
        from (select plan, count(*) as cnt from public.profiles group by plan) t
    ),

    -- Ən populyar bacarıqlar (aktiv öyrədən sayına görə top 5)
    'top_skills', (
      select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'category', s.category, 'teachers', t.cnt)), '[]'::jsonb)
        from (
          select us.skill_id, count(*) as cnt
            from public.user_skills us
           where us.type = 'teach' and coalesce(us.is_active, true)
           group by us.skill_id
           order by cnt desc
           limit 5
        ) t
        join public.skills s on s.id = t.skill_id
    ),

    -- Analitika: son 30 günün top hadisələri (İnkişaf Planı IX)
    'top_events_30d', (
      select coalesce(jsonb_agg(jsonb_build_object('event', event_name, 'count', cnt)), '[]'::jsonb)
        from (
          select event_name, count(*) as cnt
            from public.app_events
           where created_at > now() - interval '30 days'
           group by event_name
           order by cnt desc
           limit 5
        ) e
    ),

    'generated_at', to_char(now(), 'YYYY-MM-DD HH24:MI')
  )
  into result;

  return result;
end;
$function$;

revoke all on function public.get_platform_stats() from public, anon;
grant execute on function public.get_platform_stats() to authenticated;

commit;
