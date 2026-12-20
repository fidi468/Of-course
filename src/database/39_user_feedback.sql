-- =====================================================================
-- Of Course — 39_user_feedback.sql
-- İstifadəçi rəyləri — platforma haqqında rəy bölməsi (Feature 8).
--
-- DİQQƏT: bu, dərs/müəllim rəyləri (reviews, migration 03/12/20) deyil —
-- tamamilə AYRI struktur. Mövcud reviews cədvəlinə toxunulmur.
--
-- Komponentlər:
--   1. user_feedback cədvəli: id, user_id, rating (1-5), comment,
--      status (published/hidden), created_at, updated_at
--      + UNIQUE(user_id): eyni istifadəçi təkrar-təkrar rəy yazıb
--        spam edə BİLMƏZ (öz rəyini redaktə/silə bilir)
--   2. RLS: qeydiyyatsız yalnız PUBLISHED rəyləri görür; müəllif özünü
--      görür/redaktə/silir; rating aralığı DB CHECK + INSERT policy ilə
--      server tərəfdə qorunur; status-u klient dəyişə bilməz
--   3. profiles: anon üçün YALNIZ ictimai sütunlar (id, full_name,
--      avatar_url) — ana səhifədə rəy kartları üçün (məxfi məlumat yox)
--   4. feedback_reports — rəyi şikayət etmək (reporter başına unikal)
--   5. RPC-lər: get_feedback_stats (public), admin moderasiyası
--      (admin_set_feedback_status + audit), admin siyahıları
--
-- Səbir prinsipləri:
--   - Rəylər YALNIZ autentifikasiya olunmuş hesablardan qəbul olunur
--   - Saxta "verified" etiketi GÖSTƏRİLMİR (yalnız ad + ulduzlar)
--   - Nümunə/uydurma rəy YOXDUR — boş vəziyyət mesajı var (frontend)
--   - Adminin hər moderasiya əməliyyatı security_events-ə yazılır
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) user_feedback
-- ---------------------------------------------------------------------
create table if not exists public.user_feedback (
  id            bigint generated always as identity primary key,
  user_id       uuid   not null unique references public.profiles(id) on delete cascade,
  rating        integer not null check (rating between 1 and 5),
  comment       text   check (comment is null or length(comment) <= 1000),
  status        text   not null default 'published'
                  check (status in ('published', 'hidden')),
  hidden_reason text,
  hidden_by     uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists user_feedback_status_created_idx
  on public.user_feedback (status, created_at desc);

-- updated_at avtomatik yenilənsin
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists user_feedback_touch on public.user_feedback;
create trigger user_feedback_touch
  before update on public.user_feedback
  for each row execute function public.touch_updated_at();

alter table public.user_feedback enable row level security;

-- SELECT — anon: yalnız yayımlanmışlar (ana səhifə rəy kartları)
drop policy if exists "feedback_select_public" on public.user_feedback;
create policy "feedback_select_public" on public.user_feedback
  for select to anon
  using (status = 'published');

-- SELECT — authenticated: yayımlanmışlar + öz rəyi (gizlədilibs səbəbini görür)
drop policy if exists "feedback_select_own_or_public" on public.user_feedback;
create policy "feedback_select_own_or_public" on public.user_feedback
  for select to authenticated
  using (status = 'published' or user_id = auth.uid());

-- INSERT: yalnız ÖZ adına, yalnız yayımlanmış statusla, 1-5 bal
drop policy if exists "feedback_insert_own" on public.user_feedback;
create policy "feedback_insert_own" on public.user_feedback
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'published'
    and rating between 1 and 5
  );

-- UPDATE: yalnız öz rəyinin mətni/balı (sütun-grant ilə status dəyişilməz)
drop policy if exists "feedback_update_own" on public.user_feedback;
create policy "feedback_update_own" on public.user_feedback
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- DELETE: öz rəyi
drop policy if exists "feedback_delete_own" on public.user_feedback;
create policy "feedback_delete_own" on public.user_feedback
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.user_feedback from anon, authenticated;
grant select on public.user_feedback to anon, authenticated;
-- müəllif yalnız bu sütunları dəyişə bilər (status/hidden_* YOX)
grant insert (user_id, rating, comment) on public.user_feedback to authenticated;
grant update (rating, comment) on public.user_feedback to authenticated;
grant delete on public.user_feedback to authenticated;

-- ---------------------------------------------------------------------
-- 2) profiles — anon üçün yalnız ictimai sütunlar
--    (ana səhifə rəy kartlarında ad + avatar; email/telefon/balans YOX)
-- ---------------------------------------------------------------------
grant select (id, full_name, avatar_url) on public.profiles to anon;

drop policy if exists "profiles_select_public_anon" on public.profiles;
create policy "profiles_select_public_anon" on public.profiles
  for select to anon
  using (true);

-- ---------------------------------------------------------------------
-- 3) feedback_reports — rəyi şikayət etmək
-- ---------------------------------------------------------------------
create table if not exists public.feedback_reports (
  id          bigint generated always as identity primary key,
  feedback_id bigint not null references public.user_feedback(id) on delete cascade,
  reporter_id uuid   not null references public.profiles(id) on delete cascade,
  reason      text   not null check (reason in
                ('spam', 'fake', 'harassment', 'inappropriate', 'off_topic', 'other')),
  description text   check (description is null or length(description) <= 500),
  status      text   not null default 'pending'
                check (status in ('pending', 'resolved', 'dismissed')),
  created_at  timestamptz not null default now(),
  unique (feedback_id, reporter_id)
);

create index if not exists feedback_reports_status_idx
  on public.feedback_reports (status, created_at desc);

alter table public.feedback_reports enable row level security;

drop policy if exists "feedback_reports_insert_own" on public.feedback_reports;
create policy "feedback_reports_insert_own" on public.feedback_reports
  for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and status = 'pending'
    -- yalnız görə biləcəyi (yayımlanmış) rəyi şikayət edə bilər
    and exists (
      select 1 from public.user_feedback uf
       where uf.id = feedback_id and uf.status = 'published'
    )
  );

drop policy if exists "feedback_reports_select_own_or_admin" on public.feedback_reports;
create policy "feedback_reports_select_own_or_admin" on public.feedback_reports
  for select to authenticated
  using (
    reporter_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

revoke all on public.feedback_reports from anon, authenticated;
grant select, insert on public.feedback_reports to authenticated;

-- ---------------------------------------------------------------------
-- 4) get_feedback_stats — ümumi orta bal + ulduz başına say
--    Yalnız YAYIMLANMIŞ rəylərdən; PII daşımır; anon üçün açıq.
-- ---------------------------------------------------------------------
create or replace function public.get_feedback_stats()
returns table (avg_rating numeric, total bigint, per_star jsonb)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    round(avg(rating)::numeric, 2),
    count(*)::bigint,
    jsonb_build_object(
      '1', count(*) filter (where rating = 1),
      '2', count(*) filter (where rating = 2),
      '3', count(*) filter (where rating = 3),
      '4', count(*) filter (where rating = 4),
      '5', count(*) filter (where rating = 5)
    )
  from public.user_feedback
  where status = 'published';
$function$;

revoke execute on function public.get_feedback_stats() from public;
grant execute on function public.get_feedback_stats() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) admin_set_feedback_status — rəyi gizlət/yayımla (səbəb ilə)
--    Hər əməliyyat security_events-ə yazılır (audit).
-- ---------------------------------------------------------------------
create or replace function public.admin_set_feedback_status(
  p_feedback_id bigint,
  p_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_status not in ('published', 'hidden') then
    raise exception 'Etibarsız status';
  end if;

  if p_status = 'hidden' and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Gizlətmək üçün səbəb tələb olunur';
  end if;

  update public.user_feedback
     set status        = p_status,
         hidden_reason = case when p_status = 'hidden'
                              then left(trim(coalesce(p_reason, '')), 500)
                              else null end,
         hidden_by     = case when p_status = 'hidden' then auth.uid() else null end,
         updated_at    = now()
   where id = p_feedback_id;

  if not found then
    raise exception 'Rəy tapılmadı';
  end if;

  -- audit: adminin moderasiya əməliyyatı
  insert into public.security_events (event_type, user_id, resource_type, resource_id, details, severity)
  values (
    'feedback_moderation_action',
    auth.uid(),
    'user_feedback',
    p_feedback_id::text,
    jsonb_build_object(
      'action', p_status,
      'reason', left(trim(coalesce(p_reason, '')), 500)
    ),
    'info'
  );
end;
$function$;

-- ---------------------------------------------------------------------
-- 6) admin_get_feedback — admin siyahısı (status filtri, rəy sahibi adı,
--    şikayət sayı ilə). Yalnız admin.
-- ---------------------------------------------------------------------
create or replace function public.admin_get_feedback(
  p_status text default null
)
returns table (
  id bigint,
  user_id uuid,
  author_name text,
  rating integer,
  comment text,
  status text,
  hidden_reason text,
  created_at timestamptz,
  updated_at timestamptz,
  report_count bigint
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  return query
    select
      uf.id,
      uf.user_id,
      pr.full_name,
      uf.rating,
      uf.comment,
      uf.status,
      uf.hidden_reason,
      uf.created_at,
      uf.updated_at,
      coalesce(
        (select count(*) from public.feedback_reports fr
          where fr.feedback_id = uf.id and fr.status = 'pending'),
        0
      )
      from public.user_feedback uf
      join public.profiles pr on pr.id = uf.user_id
     where p_status is null or uf.status = p_status
     order by (case when p_status is null then uf.status end), uf.updated_at desc
     limit 200;
end;
$function$;

-- ---------------------------------------------------------------------
-- 7) admin_resolve_feedback_report — şikayəti bağla (resolved/dismissed)
-- ---------------------------------------------------------------------
create or replace function public.admin_resolve_feedback_report(
  p_report_id bigint,
  p_status text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Etibarsız status';
  end if;

  update public.feedback_reports
     set status = p_status
   where id = p_report_id;

  if not found then
    raise exception 'Şikayət tapılmadı';
  end if;
end;
$function$;

revoke execute on function public.admin_set_feedback_status(bigint, text, text) from public, anon;
revoke execute on function public.admin_get_feedback(text) from public, anon;
revoke execute on function public.admin_resolve_feedback_report(bigint, text) from public, anon;
grant execute on function public.admin_set_feedback_status(bigint, text, text) to authenticated;
grant execute on function public.admin_get_feedback(text) to authenticated;
grant execute on function public.admin_resolve_feedback_report(bigint, text) to authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   select * from pg_policies where tablename in ('user_feedback','feedback_reports');
--   select * from get_feedback_stats();
--   -- non-admin cəhdi: 'Yalnız admin' xətası gözlənilir
--   select admin_set_feedback_status(1, 'hidden', 'test');
-- =====================================================================
