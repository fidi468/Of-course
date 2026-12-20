-- =====================================================================
-- Of Course — 28_attendance_confirmation_split.sql
-- İştirak TƏSDİQİNİ lesson_attendance-dan AYRI cədvələ köçürür.
--
-- SƏBƏB: lesson_attendance.joined_at sütununda DEFAULT now() var və
-- NOT NULL-dur. Migration 27-dəki "yalnız təsdiq" sətri buna görə
-- avtomatik joined_at=qeyd vaxtı alırdı — bu isə saxta "qoşulma"
-- qeydi kimi calculate_attended_seconds / avtomatik tamamlama
-- hesablamalarını korlaya bilərdi (kredit iqtisadiyyatı riski).
--
-- Həll: təsdiqlər üçün AYRI cədvəl (lesson_confirmations) — attendance
-- riyaziyyatına heç bir təsiri yoxdur. confirm_attendance və
-- get_attendance_confirmations RPC-ləri yeni cədvəli istifadə edir
-- (27-dəki versiyaların ƏVƏZİNƏ — CREATE OR REPLACE).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Ayrı təsdiq cədvəli
-- ---------------------------------------------------------------------
create table if not exists public.lesson_confirmations (
  id                bigint generated always as identity primary key,
  lesson_request_id bigint not null references public.lesson_requests(id) on delete cascade,
  user_id           uuid   not null references public.profiles(id) on delete cascade,
  confirmed_at      timestamptz not null default now(),
  unique (lesson_request_id, user_id)
);

alter table public.lesson_confirmations enable row level security;

-- RLS polisaları QƏSDƏN yoxdur: client birbaşa bu cədvələ GİRƏ BİLMƏZ.
-- Bütün oxuma/yazma yalnız SECURITY DEFINER RPC-lər vasitəsilə
-- (iştirakçı yoxlaması server tərəfində).
revoke all on public.lesson_confirmations from anon, authenticated;

-- 27-də yaradılan köhnə "yalnız təsdiq" sətrlərini təmizlə
-- (joined_at=null olan sətrlər) və real təsdiqləri yeni cədvələ köçür
delete from public.lesson_attendance
 where confirmed_at is not null and joined_at is null;

insert into public.lesson_confirmations (lesson_request_id, user_id, confirmed_at)
select la.lesson_request_id, la.user_id, la.confirmed_at
  from public.lesson_attendance la
 where la.confirmed_at is not null
on conflict (lesson_request_id, user_id) do nothing;

-- ---------------------------------------------------------------------
-- 2) confirm_attendance — 27 versiyasının ƏVƏZİNƏ
-- ---------------------------------------------------------------------
create or replace function public.confirm_attendance(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  lr public.lesson_requests;
begin
  select * into lr from public.lesson_requests where id = p_request_id;
  if not found then raise exception 'Sorğu tapılmadı'; end if;

  if auth.uid() is null or auth.uid() not in (lr.requester_id, lr.teacher_id) then
    raise exception 'İcazə yoxdur — yalnız dərs iştirakçısı təsdiq verə bilər';
  end if;

  if lr.status not in ('accepted', 'completed') then
    raise exception 'Bu dərsin iştirakı təsdiqlənə bilməz';
  end if;

  -- İdempotent: unikal (lesson_request_id, user_id) — dubl təsdiq yoxdur
  insert into public.lesson_confirmations (lesson_request_id, user_id)
  values (p_request_id, auth.uid())
  on conflict (lesson_request_id, user_id) do nothing;
end;
$function$;

revoke execute on function public.confirm_attendance(bigint) from public, anon;
grant execute on function public.confirm_attendance(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 3) get_attendance_confirmations — 27 versiyasının ƏVƏZİNƏ
-- ---------------------------------------------------------------------
create or replace function public.get_attendance_confirmations(p_request_id bigint)
returns table (user_id uuid, confirmed_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  lr public.lesson_requests;
begin
  select * into lr from public.lesson_requests where id = p_request_id;
  if not found then return; end if;

  if auth.uid() is null or auth.uid() not in (lr.requester_id, lr.teacher_id) then
    return;
  end if;

  return query
    select lc.user_id, lc.confirmed_at
      from public.lesson_confirmations lc
     where lc.lesson_request_id = p_request_id;
end;
$function$;

revoke execute on function public.get_attendance_confirmations(bigint) from public, anon;
grant execute on function public.get_attendance_confirmations(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 4) Təmizlik: lesson_attendance.confirmed_at artıq istifadə olunmur —
--    saxlanır (additive prinsip, silmirik) amma köhnə mənasız dəyərlər silinir
-- ---------------------------------------------------------------------
update public.lesson_attendance set confirmed_at = null where confirmed_at is not null;

commit;

-- =====================================================================
-- Doğrulama:
--   select * from pg_policies where tablename='lesson_confirmations';  → boş olmalıdır
--   select count(*) from lesson_confirmations;
-- =====================================================================
