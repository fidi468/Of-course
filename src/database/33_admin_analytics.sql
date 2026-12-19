-- =====================================================================
-- Of Course — 33_admin_analytics.sql
-- Admin analitikası — tarix aralığına görə tam hesabat (server-side).
--
-- Bir RPC çağırışı qayıdır:
--   kpis          → istifadəçilər, dərslər, kreditlər, tamamlanma nisbəti
--   userGrowth    → zaman seriyası (gün/həftə/ay bin)
--   lessonActivity → statuslara görə zaman seriyası
--   creditEconomy → qazanc/xərc zaman seriyası
--   popularSkills → ən çox təklif olunan + keçirilən + istənilən bacarıqlar
--
-- Binarlıq avtomatik: ≤92 gün → gün, ≤2 il → həftə, əks halda ay.
-- Bölgü UTC üzrə aparılır (Supabase server təqvimi); p_to inclusive-dır.
-- Bütün hesablamalar DB-də baş verir — frontend yalnız göstərir.
-- =====================================================================

begin;

create or replace function public.get_admin_analytics(
  p_from timestamptz default null,   -- null → 2020-01-01 (all time)
  p_to   timestamptz default null    -- null → now() + 1 gün (inclusive)
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_is_admin  boolean;
  v_from      timestamptz := coalesce(p_from, '2020-01-01'::timestamptz);
  v_to        timestamptz := coalesce(p_to, now() + interval '1 day');
  v_bin       text;                 -- 'day' | 'week' | 'month'
  v_span_days numeric;
begin
  select is_admin into v_is_admin from public.profiles where id = auth.uid();
  if not coalesce(v_is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if v_to < v_from then
    raise exception 'Bitiş tarixi başlanğıcdan əvvəl ola bilməz';
  end if;

  v_span_days := extract(epoch from (v_to - v_from)) / 86400.0;
  v_bin := case when v_span_days <= 92 then 'day'
                when v_span_days <= 730 then 'week'
                else 'month' end;

  return jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to, 'bin', v_bin),

    'kpis', jsonb_build_object(
      'totalUsers', (select count(*)::integer from public.profiles),
      'newUsers', (
        select count(*)::integer from public.profiles
         where created_at between v_from and v_to
      ),
      'activeUsers', (
        select count(distinct u)::integer from (
          select requester_id as u from public.lesson_requests
           where created_at between v_from and v_to
          union
          select teacher_id from public.lesson_requests
           where created_at between v_from and v_to
          union
          select user_id from public.credit_transactions
           where created_at between v_from and v_to
        ) act
      ),
      'completedLessons', (
        select count(*)::integer from public.lesson_requests
         where status = 'completed' and created_at between v_from and v_to
      ),
      'totalRequests', (
        select count(*)::integer from public.lesson_requests
         where created_at between v_from and v_to
      ),
      'creditsEarned', (
        select coalesce(sum(amount), 0)::integer from public.credit_transactions
         where amount > 0 and created_at between v_from and v_to
      ),
      'creditsSpent', (
        select coalesce(-sum(amount), 0)::integer from public.credit_transactions
         where amount < 0 and created_at between v_from and v_to
      ),
      'completionRate', (
        select coalesce(round(
          100.0 * count(*) filter (where status = 'completed') / nullif(count(*), 0), 1), 0
        )::numeric from public.lesson_requests
         where created_at between v_from and v_to
      )
    ),

    'userGrowth', coalesce((
      select jsonb_agg(jsonb_build_object(
               'bin', b.bin_key,
               'value', b.cnt
             ) order by b.bin_key)
        from (
          select to_char(date_trunc(v_bin, created_at), 'YYYY-MM-DD') as bin_key,
                 count(*)::integer as cnt
            from public.profiles
           where created_at between v_from and v_to
           group by 1
        ) b
    ), '[]'::jsonb),

    'lessonActivity', coalesce((
      select jsonb_agg(jsonb_build_object(
               'bin', b.bin_key,
               'completed', b.completed,
               'cancelled', b.cancelled,
               'pending', b.pending,
               'accepted', b.accepted
             ) order by b.bin_key)
        from (
          select to_char(date_trunc(v_bin, created_at), 'YYYY-MM-DD') as bin_key,
                 count(*) filter (where status = 'completed')::integer as completed,
                 count(*) filter (where status = 'cancelled')::integer as cancelled,
                 count(*) filter (where status = 'pending')::integer   as pending,
                 count(*) filter (where status = 'accepted')::integer  as accepted
            from public.lesson_requests
           where created_at between v_from and v_to
           group by 1
        ) b
    ), '[]'::jsonb),

    'creditEconomy', coalesce((
      select jsonb_agg(jsonb_build_object(
               'bin', b.bin_key,
               'earned', b.earned,
               'spent', b.spent
             ) order by b.bin_key)
        from (
          select to_char(date_trunc(v_bin, created_at), 'YYYY-MM-DD') as bin_key,
                 coalesce(sum(amount) filter (where amount > 0), 0)::integer as earned,
                 coalesce(-sum(amount) filter (where amount < 0), 0)::integer as spent
            from public.credit_transactions
           where created_at between v_from and v_to
           group by 1
        ) b
    ), '[]'::jsonb),

    'popularSkills', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', s.name,
               'category', s.category,
               'teachers', s.teachers,
               'lessonsTaught', s.lessons_taught,
               'requests', s.requests
             ) order by s.teachers desc, s.requests desc)
        from (
          select sk.name, sk.category,
                 (select count(*)::integer from public.user_skills us
                   where us.skill_id = sk.id and us.type = 'teach') as teachers,
                 (select count(*)::integer from public.lesson_requests lr
                   where lr.skill_id = sk.id and lr.status = 'completed') as lessons_taught,
                 (select count(*)::integer from public.lesson_requests lr
                   where lr.skill_id = sk.id) as requests
            from public.skills sk
           order by teachers desc, requests desc
           limit 8
        ) s
    ), '[]'::jsonb)
  );
end;
$function$;

revoke execute on function public.get_admin_analytics(timestamptz, timestamptz) from public, anon;
grant execute on function public.get_admin_analytics(timestamptz, timestamptz) to authenticated;

commit;

-- =====================================================================
-- TEST SSENARİLƏRİ:
-- 1. Adi istifadəçi → 'Yalnız admin' xətası
-- 2. p_to < p_from → validasiya xətası
-- 3. 'Last 7 days' → bin='day', 7 nöqtəyə qədər
-- 4. 'All time' → bin avtomatik 'month' (il ərzində)
-- 5. completionRate = completed/total*100 (rounded 1 ondalık)
-- 6. popularSkills teachers sıralaması doğru
-- 7. Tarix aralığı dəyişəndə KPI-lər dəyişir (2026-12-01..15 sınağı)
-- =====================================================================
