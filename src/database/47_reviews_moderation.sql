-- =====================================================================
-- Of Course — 47_reviews_moderation.sql
-- RƏY MODERASİYASI (Faza 9):
--   1) is_featured — admin "seçilmiş rəy" seçir; ana səhifə featured-first
--   2) min uzunluq — mətn VARSA minimum 15 simvol (client+DB iki təbəqə)
--   3) admin_get_feedback featured sütunu ilə yenilənir
-- Qorunan mövcud məntiq: rating/check constraint-lər, RLS, moderation
-- trigger-ləri (42), sütun-grant-lar — HEÇ BİRİ dəyişmir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) user_feedback.is_featured
-- ---------------------------------------------------------------------
alter table public.user_feedback
  add column if not exists is_featured boolean not null default false,
  add column if not exists featured_at  timestamptz,
  add column if not exists featured_by  uuid references public.profiles(id) on delete set null;

create index if not exists user_feedback_featured_idx
  on public.user_feedback (is_featured, created_at desc)
  where is_featured = true;

-- ---------------------------------------------------------------------
-- 2) admin_toggle_feedback_featured — admin seçir/götürür
--    Featured edərkən rəy avtomatik published + approved olmalıdır
--    (moderasiyadan keçməmiş rəy featured ola bilməz).
-- ---------------------------------------------------------------------
create or replace function public.admin_toggle_feedback_featured(
  p_feedback_id bigint,
  p_featured boolean
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
  v_status text;
  v_mod    text;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  select status, moderation_status into v_status, v_mod
    from public.user_feedback where id = p_feedback_id for update;

  if not found then
    raise exception 'Rəy tapılmadı';
  end if;

  if p_featured then
    if v_status <> 'published' or v_mod <> 'approved' then
      raise exception 'Yalnız yayımlanmış və təsdiqlənmiş rəy seçilə bilər';
    end if;
    update public.user_feedback
       set is_featured = true,
           featured_at = now(),
           featured_by = auth.uid()
     where id = p_feedback_id;
  else
    update public.user_feedback
       set is_featured = false,
           featured_at = null,
           featured_by = null
     where id = p_feedback_id;
  end if;
end;
$function$;

grant execute on function public.admin_toggle_feedback_featured(bigint, boolean)
  to authenticated;

-- ---------------------------------------------------------------------
-- 3) admin_get_feedback — 42 versiyası + is_featured sütunu
--    (return tipi dəyişir → əvvəlcə DROP, sonra recreate)
-- ---------------------------------------------------------------------
drop function if exists public.admin_get_feedback(text, text);
create or replace function public.admin_get_feedback(
  p_status text default null,
  p_moderation text default null
)
returns table (
  id bigint,
  user_id uuid,
  author_name text,
  rating integer,
  comment text,
  status text,
  hidden_reason text,
  moderation_status text,
  moderation_reason text,
  moderation_at timestamptz,
  is_featured boolean,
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
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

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
      uf.moderation_status,
      uf.moderation_reason,
      uf.moderation_at,
      uf.is_featured,
      uf.created_at,
      uf.updated_at,
      coalesce(
        (select count(*) from public.feedback_reports fr
          where fr.feedback_id = uf.id and fr.status = 'pending'),
        0
      )
      from public.user_feedback uf
      join public.profiles pr on pr.id = uf.user_id
     where (p_status is null or uf.status = p_status)
       and (p_moderation is null or uf.moderation_status = p_moderation)
     order by
       case when uf.moderation_status = 'pending_review' then 0 else 1 end,
       uf.updated_at desc
     limit 200;
end;
$function$;

grant execute on function public.admin_get_feedback(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) MİN UZUNLUQ — 15 simvol (mətn daxil EDİLİBSƏ).
--    * rating-only rəy (comment=null) icazəli — amma ictimai kartlarda
--      boş mətn gizlədilir (frontend + ana səhifə filtri)
--    * user_feedback (platforma rəyləri) + reviews (dərs rəyləri) — hər ikisi
--    * Mövcud satırlara TOXUNMUR (yalnız yeni yazılarda işə düşür)
-- ---------------------------------------------------------------------
create or replace function public.enforce_comment_min_length()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.comment is not null
     and length(btrim(new.comment)) < 15 then
    raise exception 'REVIEW_TOO_SHORT: Rəy mətni minimum 15 simvol olmalıdır';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_feedback_min_length on public.user_feedback;
create trigger trg_feedback_min_length
  before insert or update of comment on public.user_feedback
  for each row execute function public.enforce_comment_min_length();

drop trigger if exists trg_reviews_min_length on public.reviews;
create trigger trg_reviews_min_length
  before insert or update of comment on public.reviews
  for each row execute function public.enforce_comment_min_length();

commit;

-- =====================================================================
-- Doğrulama:
--   select * from user_feedback where is_featured;          -- boş başlayır
--   insert into user_feedback (user_id, rating, comment)
--     values (auth.uid(), 5, 'qısa');                        -- REVIEW_TOO_SHORT
--   select * from pg_trigger where tgname like '%min_length%';
-- =====================================================================
