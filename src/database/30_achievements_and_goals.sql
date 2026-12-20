-- =====================================================================
-- Of Course — 30_achievements_and_goals.sql
-- Nailiyyət (badge) sistemi + Şəxsi təlim məqsədləri.
--
-- Dəyərlər YALNIZ etibarlı DB qeydlərindən hesablanır:
--   - keçirilmiş dərslər   → lesson_requests (status='completed')
--   - öyrənilmiş dərslər  → lesson_requests.requester_id = user
--   - öyrədilmiş dərslər  → lesson_requests.teacher_id = user
--   - əlavə olunan bacarıqlar → user_skills
--   - müsbət rəylər       → reviews (teacher_id = user, rating)
--
-- Təhlükəsizlik:
--   - user_achievements-ə birbaşa INSERT yalnız RPC vasitəsilə (REVOKE)
--   - nailiyyət şərtləri SERVER tərəfdə hesablanır — frontend manipulyasiyası mümkün deyil
--   - idempotent: təkrar çağırış təkrar mükafat vermir (unique constraint)
--
-- Bu miqrasiya 01–29-dan SONRA işlədilir. 17_notifications.sql tələb edir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) achievements kataloqu (server tərəfində idarə olunur)
-- ---------------------------------------------------------------------
create table if not exists public.achievements (
  code          text primary key,
  title_key     text not null,          -- i18n açarı: achievements.<code>.title
  desc_key      text not null,          -- i18n açarı: achievements.<code>.desc
  icon          text not null,          -- emoji/simvol adı (frontend render edir)
  category      text not null check (category in ('lessons','teaching','skills','community')),
  threshold     integer not null default 1, -- "X dərs / Y bacarıq" həddi (progress üçün)
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2) user_achievements (kazanilmiş nailiyyətlər)
-- ---------------------------------------------------------------------
create table if not exists public.user_achievements (
  id                bigint generated always as identity primary key,
  user_id           uuid   not null references public.profiles(id) on delete cascade,
  achievement_code  text   not null references public.achievements(code) on delete cascade,
  earned_at         timestamptz not null default now(),
  unique (user_id, achievement_code)
);

create index if not exists idx_user_achievements_user_earned
  on public.user_achievements (user_id, earned_at desc);

-- ---------------------------------------------------------------------
-- 3) RLS + icazələr
--    SELECT: hamı görə bilər (profil üzərində ictimai badge-lər)
--    INSERT: yalnız RPC (SECURITY DEFINER) — istifadəçi özünə badge verə bilməz
-- ---------------------------------------------------------------------
alter table public.achievements        enable row level security;
alter table public.user_achievements   enable row level security;

drop policy if exists "achievements_select_all" on public.achievements;
create policy "achievements_select_all" on public.achievements
  for select to authenticated using (is_active);

drop policy if exists "user_achievements_select_all" on public.user_achievements;
create policy "user_achievements_select_all" on public.user_achievements
  for select to authenticated using (true);

revoke all on public.user_achievements from anon, authenticated;
grant select on public.user_achievements to authenticated;
-- INSERT/UPDATE/DELETE icazəsi YOXDUR — yalnız RPC

revoke all on public.achievements from anon, authenticated;
grant select on public.achievements to authenticated;
-- kataloq dəyişikliyi yalnız SQL editor (superuser) vasitəsilə

-- ---------------------------------------------------------------------
-- 4) notifications tiplərinə achievement_earned / goal_completed əlavə et
--    (17-ci miqrasiyadakı CHECK məhdudiyyətini genişləndirir)
-- ---------------------------------------------------------------------
alter table public.notifications
  drop constraint if exists notifications_type_check;

-- Qeyd: production-da 18-ci miqrasiya (skill təklifləri) bildiriş tiplərinə
-- skill_proposal_new / skill_proposal_approved / skill_proposal_rejected
-- əlavə edib. Yeni CHECK onları SAXLAYIR (strict superset) — əks halda
-- mövcud sətirlər pozulardı və notify_skill_proposal() sınırdı.
alter table public.notifications
  add constraint notifications_type_check check (type in (
    'lesson_request', 'lesson_accepted', 'lesson_rejected', 'lesson_cancelled',
    'lesson_started', 'participant_joined',
    'lesson_reminder_24h', 'lesson_reminder_1h', 'lesson_reminder_10min',
    'skill_proposal_new', 'skill_proposal_approved', 'skill_proposal_rejected',
    'achievement_earned',
    'goal_completed'
  ));

-- ---------------------------------------------------------------------
-- 5) Kataloq seed — 8 nailiyyət
-- ---------------------------------------------------------------------
insert into public.achievements (code, title_key, desc_key, icon, category, threshold)
values
  ('first_lesson',      'achievements.firstLesson.title',      'achievements.firstLesson.desc',      '🎓', 'lessons',    1),
  ('active_learner_5',  'achievements.activeLearner5.title',    'achievements.activeLearner5.desc',   '📚', 'lessons',    5),
  ('consistent_learner_10', 'achievements.consistentLearner10.title', 'achievements.consistentLearner10.desc', '🧠', 'lessons', 10),
  ('first_teacher',     'achievements.firstTeacher.title',      'achievements.firstTeacher.desc',     '🧑‍🏫', 'teaching', 1),
  ('knowledge_sharer_5','achievements.knowledgeSharer5.title',  'achievements.knowledgeSharer5.desc', '💡', 'teaching', 5),
  ('skill_explorer_3',  'achievements.skillExplorer3.title',    'achievements.skillExplorer3.desc',   '🧭', 'skills',    3),
  ('community_contributor', 'achievements.communityContributor.title', 'achievements.communityContributor.desc', '⭐', 'community', 1),
  ('diligent_teacher_10','achievements.diligentTeacher10.title','achievements.diligentTeacher10.desc','🏅', 'teaching', 10)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------
-- 6) refresh_my_achievements() — CARI istifadəçinin nailiyyətlərini
--    real qeydlərdən hesablayır və YENİ kazanilmişləri yaradır.
--    İdempotentdir; yalnız auth.uid() üçün işləyir.
-- ---------------------------------------------------------------------
create or replace function public.refresh_my_achievements()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user            uuid := auth.uid();
  v_lessons_done    integer;
  v_teaching_done   integer;
  v_skills_count    integer;
  v_good_reviews    integer;
  v_awarded         jsonb := '[]'::jsonb;
  r                 record;
  already boolean;
begin
  if v_user is null then
    raise exception 'Giriş tələb olunur';
  end if;

  -- Real sərf qeydləri (kredit yox, dərs statusu əsas)
  select count(*) into v_lessons_done
    from public.lesson_requests
   where requester_id = v_user and status = 'completed';

  select count(*) into v_teaching_done
    from public.lesson_requests
   where teacher_id = v_user and status = 'completed';

  select count(*) into v_skills_count
    from public.user_skills
   where user_id = v_user;

  -- Müsbət rəylər: 4-5 ulduz
  select count(*) into v_good_reviews
    from public.reviews
   where teacher_id = v_user and rating >= 4;

  for r in
    select code, threshold from public.achievements where is_active
  loop
    -- Şərtlər SERVER tərəfdə — frontend yönləndirilə bilməz
    if not (
      (r.code = 'first_lesson'           and v_lessons_done  >= 1) or
      (r.code = 'active_learner_5'       and v_lessons_done  >= 5) or
      (r.code = 'consistent_learner_10'  and v_lessons_done  >= 10) or
      (r.code = 'first_teacher'          and v_teaching_done >= 1) or
      (r.code = 'knowledge_sharer_5'     and v_teaching_done >= 5) or
      (r.code = 'diligent_teacher_10'    and v_teaching_done >= 10) or
      (r.code = 'skill_explorer_3'       and v_skills_count  >= 3) or
      (r.code = 'community_contributor'  and v_good_reviews  >= 2)
    ) then
      continue;
    end if;

    select exists(
      select 1 from public.user_achievements
       where user_id = v_user and achievement_code = r.code
    ) into already;

    if not already then
      insert into public.user_achievements (user_id, achievement_code)
      values (v_user, r.code);

      v_awarded := v_awarded || to_jsonb(r.code);

      -- İstifadəçiyə bildiriş (NotificationBell-də görünür)
      insert into public.notifications (user_id, type)
      values (v_user, 'achievement_earned');
    end if;
  end loop;

  return jsonb_build_object('awarded', v_awarded);
end;
$function$;

revoke execute on function public.refresh_my_achievements() from public, anon;
grant execute on function public.refresh_my_achievements() to authenticated;

-- ---------------------------------------------------------------------
-- 7) get_achievement_progress(p_user_id) — kataloq + cari progress +
--    kazanilmiş tarixlər. Profil/ictimai profil göstərişi üçün.
-- ---------------------------------------------------------------------
create or replace function public.get_achievement_progress(p_user_id uuid)
returns table(
  code text,
  title_key text,
  desc_key text,
  icon text,
  category text,
  threshold integer,
  current integer,
  earned_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_lessons_done  integer;
  v_teaching_done integer;
  v_skills_count  integer;
  v_good_reviews  integer;
  v_this          uuid := auth.uid();
begin
  if v_this is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select count(*) into v_lessons_done
    from public.lesson_requests
   where requester_id = p_user_id and status = 'completed';

  select count(*) into v_teaching_done
    from public.lesson_requests
   where teacher_id = p_user_id and status = 'completed';

  select count(*) into v_skills_count
    from public.user_skills where user_id = p_user_id;

  select count(*) into v_good_reviews
    from public.reviews where teacher_id = p_user_id and rating >= 4;

  return query
  select a.code, a.title_key, a.desc_key, a.icon, a.category, a.threshold,
    case a.code
      when 'first_lesson'          then least(v_lessons_done,  1)
      when 'active_learner_5'      then least(v_lessons_done,  5)
      when 'consistent_learner_10' then least(v_lessons_done, 10)
      when 'first_teacher'         then least(v_teaching_done, 1)
      when 'knowledge_sharer_5'    then least(v_teaching_done, 5)
      when 'diligent_teacher_10'   then least(v_teaching_done, 10)
      when 'skill_explorer_3'      then least(v_skills_count, 3)
      when 'community_contributor' then least(v_good_reviews, 2)
      else 0
    end,
    ua.earned_at
  from public.achievements a
  left join public.user_achievements ua
    on ua.achievement_code = a.code and ua.user_id = p_user_id
  where a.is_active
  order by (ua.earned_at is null), a.threshold, a.code;
end;
$function$;

revoke execute on function public.get_achievement_progress(uuid) from public, anon;
grant execute on function public.get_achievement_progress(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 8) learning_goals cədvəli — şəxsi təlim məqsədləri
-- ---------------------------------------------------------------------
create table if not exists public.learning_goals (
  id              bigint generated always as identity primary key,
  user_id         uuid   not null references public.profiles(id) on delete cascade,
  title           text   not null check (length(trim(title)) between 3 and 120),
  description     text,
  target_date     date,
  target_lessons  integer not null default 1 check (target_lessons between 1 and 100),
  created_at      timestamptz not null default now(),
  completed_at    timestamptz
);

create index if not exists idx_learning_goals_user_created
  on public.learning_goals (user_id, created_at desc);

alter table public.learning_goals enable row level security;

drop policy if exists "goals_select_own" on public.learning_goals;
create policy "goals_select_own" on public.learning_goals
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "goals_insert_own" on public.learning_goals;
create policy "goals_insert_own" on public.learning_goals
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "goals_update_own" on public.learning_goals;
create policy "goals_update_own" on public.learning_goals
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "goals_delete_own" on public.learning_goals;
create policy "goals_delete_own" on public.learning_goals
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.learning_goals from anon, authenticated;
grant select, insert, update, delete on public.learning_goals to authenticated;

-- ---------------------------------------------------------------------
-- 9) get_my_goals() — məqsədlər + REAL dərs qeydlərindən progress.
--    Progress = məqsəd yaradılandan bəri tamamlanmış dərslərin sayı.
--    (manual progress yoxdur — frontend yalnız göstərir)
-- ---------------------------------------------------------------------
create or replace function public.get_my_goals()
returns table(
  id bigint,
  title text,
  description text,
  target_date date,
  target_lessons integer,
  created_at timestamptz,
  completed_at timestamptz,
  lessons_done integer
)
language plpgsql
security definer
set search_path to ''
as $function$
declare v_this uuid := auth.uid();
begin
  if v_this is null then
    raise exception 'Giriş tələb olunur';
  end if;

  return query
  select g.id, g.title, g.description, g.target_date, g.target_lessons,
         g.created_at, g.completed_at,
         (
           select count(*)::integer
             from public.lesson_requests lr
            where lr.requester_id = v_this
              and lr.status = 'completed'
              and lr.completed_at >= g.created_at
         ) as lessons_done
    from public.learning_goals g
   where g.user_id = v_this
   order by (g.completed_at is null) desc, g.created_at desc;
end;
$function$;

revoke execute on function public.get_my_goals() from public, anon;
grant execute on function public.get_my_goals() to authenticated;

-- ---------------------------------------------------------------------
-- 10) complete_my_goal(p_goal_id) / reopen_my_goal — yalnız owner,
--     yalnız RLS ilə doğrulanmış öz məqsədi (RPC birbaşa update edir;
--     RLS update_own yalnız öz sətrinə icazə verir)
-- ---------------------------------------------------------------------
create or replace function public.set_my_goal_done(p_goal_id bigint, p_done boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_rows integer;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  update public.learning_goals
     set completed_at = case when p_done then now() else null end
   where id = p_goal_id and user_id = auth.uid();

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Məqsəd tapılmadı və ya icazəniz yoxdur';
  end if;

  if p_done then
    insert into public.notifications (user_id, type)
    values (auth.uid(), 'goal_completed');
  end if;
end;
$function$;

revoke execute on function public.set_my_goal_done(bigint, boolean) from public, anon;
grant execute on function public.set_my_goal_done(bigint, boolean) to authenticated;

commit;

-- =====================================================================
-- TEST SSENARİLƏRİ (migration icra edildikdən sonra, SQL Editor-də):
-- 1. refresh_my_achievements() təkrar çağırış → awarded həmişə '[]' (idempotent)
-- 2. user_achievements-ə birbaşa INSERT (RLS+GRANT) → icazəsiz
-- 3. get_achievement_progress(başqa-user) → yalnız oxu (progress real qeydlərdən)
-- 4. goals: başqa istifadəçinin məqsədini update → 0 row (RLS)
-- 5. get_my_goals() → lessons_done yalnız completed_at >= created_at sayır
-- =====================================================================
