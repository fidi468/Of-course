-- =====================================================================
-- Of Course — 51_escrow_trial.sql
-- KREDIT QORUNMASI (ESCROW) + SINAQ DƏRSİ (0.5 kredit / 30 dəq)
--
-- PROBLEM (istifadəçi prioriteti #4):
--   Hazırkı sistem "tamamlanda ödə" modelidir: müəllim seansı bitirəndə
--   şagirdin balansından kredit çıxılır. Əgər o anda balans yoxdursa,
--   auto-complete dərsi pending_review-a salır — müəllim əməksiz qalır.
--
-- HƏLL — ESCROW:
--   Müəllim sorğunu QƏBUL edəndə şagirdin krediti dərhal balansdan
--   çıxılıb "bloklanır" (escrow_hold). Seans bitəndə kredit müəllimə
--   buraxılır (lesson_earned). Ləğv olunanda şagirdə qaytarılır
--   (escrow_refund). Artıq müəllim seans bitirdikdən sonra kreditin
--   yox olmasını narahat olmur — kredit SEANS BAŞLAMAZDAN ƏVVƏL zəmanətə
--   alınır.
--
-- SINAQ DƏRSİ:
--   İstifadəçi müəllimlə tanışlıq üçün 30 dəqiqəlik sınaq dərsi göndərə
--   bilər — 0.5 kredit. Server tərəfdə limitlər:
--     • istifadəçi ümumilikdə maksimum 2 sınaq dərsi göndərə bilər
--     • hər bir müəllim üçün maksimum 1 sınaq dərsi
--   (limitlər reyeksiyaları hesaba almır — rədd olunan sınaq limit yandırır)
--
-- TİPLƏR:
--   credit_balance, credit_transactions.amount, duration_hours numeric-
--   ə genişləndirilir (0.5 kredit dəyərləri üçün).
--
-- GERİYYƏ UYĞUNLUQ:
--   Köhnə 'accepted' dərslər (escrow_status='none') köhnə yol ilə
--   işləməyə davam edir — complete_lesson / auto_complete /
--   resolve_pending_lesson hər iki yolunu dəstəkləyir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Tip genişləndirmələri (0.5 kredit dəyərləri)
-- ---------------------------------------------------------------------
alter table public.profiles
  alter column credit_balance type numeric(10,2) using credit_balance::numeric(10,2);

alter table public.credit_transactions
  alter column amount type numeric(10,2) using amount::numeric(10,2);

alter table public.lesson_requests
  alter column duration_hours type numeric(3,1) using duration_hours::numeric(3,1);

alter table public.lesson_requests
  drop constraint lesson_requests_duration_hours_check;
alter table public.lesson_requests
  add constraint lesson_requests_duration_hours_check
    check (duration_hours >= 0.5 and duration_hours <= 4);

-- ---------------------------------------------------------------------
-- 2) Yeni tranzaksiya növləri: escrow_hold, escrow_refund
--    (buraxılma müəllimə lesson_earned kimi yazılır)
-- ---------------------------------------------------------------------
alter table public.credit_transactions
  drop constraint credit_transactions_type_check;
alter table public.credit_transactions
  add constraint credit_transactions_type_check
    check (type = any (array[
      'signup_bonus','lesson_earned','lesson_spent','subscription',
      'referral','expired','adjustment','escrow_hold','escrow_refund'
    ]::text[]));

-- ---------------------------------------------------------------------
-- 3) Escrow + sınaq sütunları
-- ---------------------------------------------------------------------
alter table public.lesson_requests
  add column if not exists is_trial boolean not null default false,
  add column if not exists escrow_status text not null default 'none'
    check (escrow_status in ('none','held','released','refunded')),
  add column if not exists escrow_amount numeric(10,2) not null default 0;

create index if not exists lesson_requests_escrow_status_idx
  on public.lesson_requests (escrow_status);

commit;

-- ---------------------------------------------------------------------
-- 4) check_request_balance — numeric + sınaq dərsi qaydaları
--    (BEFORE INSERT trigger: lesson_request_balance)
-- ---------------------------------------------------------------------
create or replace function public.check_request_balance()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  bal numeric;
  trial_total integer;
  trial_with_teacher integer;
begin
  -- Sınaq dərsi qaydaları
  if new.is_trial is null then
    new.is_trial := false;
  end if;

  if new.is_trial then
    -- Sınaq dərsi dəqiq 0.5 kredit (30 dəq) olmalıdır
    if new.duration_hours <> 0.5 then
      raise exception 'TRIAL_DURATION: Sınaq dərsi yalnız 30 dəqiqə (0.5 kredit) ola bilər';
    end if;
    -- 0.5 müddəti is_trial=true olmalıdır
  elsif new.duration_hours = 0.5 then
    new.is_trial := true;
  end if;

  if new.is_trial then
    -- İstifadəçi ümumi limiti: 2 sınaq (rədd/ləğv olunanlar hesaba alınmır)
    select count(*) into trial_total
      from public.lesson_requests
     where requester_id = new.requester_id
       and is_trial = true
       and status in ('pending','accepted','completed','pending_review');

    if trial_total >= 2 then
      raise exception 'TRIAL_LIMIT: Sınaq dərsi limiti bitdi (maksimum 2)';
    end if;

    -- Müəllim başına limit: 1 sınaq
    select count(*) into trial_with_teacher
      from public.lesson_requests
     where requester_id = new.requester_id
       and teacher_id = new.teacher_id
       and is_trial = true
       and status in ('pending','accepted','completed','pending_review');

    if trial_with_teacher >= 1 then
      raise exception 'TRIAL_TEACHER_LIMIT: Bu müəllimlə artıq sınaq dərsi var';
    end if;
  end if;

  -- Kredit balansı yoxlaması
  select credit_balance into bal from public.profiles where id = new.requester_id;
  if bal is null or bal < new.duration_hours then
    raise exception 'Kifayət qədər kredit yoxdur';
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------
-- 5) respond_to_request — QƏBUL edəndə ESCROW (kredit bloklanır)
-- ---------------------------------------------------------------------
create or replace function public.respond_to_request(p_request_id bigint, p_accept boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.lesson_requests;
  teacher_verified boolean;
  bal numeric;
begin
  select * into r from public.lesson_requests where id = p_request_id for update;
  if not found then raise exception 'Sorğu tapılmadı'; end if;
  if r.teacher_id <> auth.uid() then raise exception 'İcazə yoxdur'; end if;
  if r.status <> 'pending' then raise exception 'Sorğu artıq cavablandırılıb'; end if;

  -- Email təsdiqlənmə yoxlaması (migration 09 — qalır)
  select (email_confirmed_at is not null) into teacher_verified
    from auth.users where id = auth.uid();

  if not coalesce(teacher_verified, false) then
    raise exception 'E-poçt təsdiqlənməyib';
  end if;

  if p_accept then
    -- ESCROW: şagirdin kreditini balansdan çıxıb blokla
    select credit_balance into bal
      from public.profiles
     where id = r.requester_id
     for update;

    if bal is null or bal < r.duration_hours then
      raise exception 'ESCROW_INSUFFICIENT: Şagirdin krediti çatmır — sorğu qəbul edilə bilməz';
    end if;

    update public.profiles
       set credit_balance = credit_balance - r.duration_hours
     where id = r.requester_id;

    insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
      (r.requester_id, r.id, -r.duration_hours, 'escrow_hold',
       'Seans qəbul olundu — kredit seans bitənə qədər bloklandı');

    update public.lesson_requests
       set status = 'accepted',
           escrow_status = 'held',
           escrow_amount = r.duration_hours
     where id = r.id;
  else
    update public.lesson_requests
       set status = 'rejected'
     where id = r.id;
  end if;
end;
$function$;

revoke execute on function public.respond_to_request(bigint, boolean) from public, anon;
grant execute on function public.respond_to_request(bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 6) cancel_request — bloklanmış krediti QAYTAR
--    Qayda: seans BAŞLADIQDAN SONRA (lesson_started_at doludursa)
--    ləğv OLUNMUR — tamamlama/auto-complete/pending_review yolu işləyir.
--    Bu müəllimi "dərs ortasında ləğv etməklə ödənişdən yayınmaqdan"
--    və şagirdi "başlamamış seansa kilidlənməkdən" qoruyur.
-- ---------------------------------------------------------------------
create or replace function public.cancel_request(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.lesson_requests;
begin
  select * into r from public.lesson_requests where id = p_request_id for update;
  if not found then raise exception 'Sorğu tapılmadı'; end if;
  if auth.uid() not in (r.requester_id, r.teacher_id) then raise exception 'İcazə yoxdur'; end if;
  if r.status not in ('pending','accepted') then raise exception 'Bu sorğunu ləğv etmək olmaz'; end if;

  -- Seans başlayıbsa ləğv yoxdur (qılınmiş vaxt pending_review ilə həll olunur)
  if r.status = 'accepted' and r.lesson_started_at is not null then
    raise exception 'CANCEL_AFTER_START: Seans başladıqdan sonra ləğv edilə bilməz';
  end if;

  -- Bloklanmış kredit varsa şagirdə qaytar
  if r.escrow_status = 'held' and r.escrow_amount > 0 then
    update public.profiles
       set credit_balance = credit_balance + r.escrow_amount
     where id = r.requester_id;

    insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
      (r.requester_id, r.id, r.escrow_amount, 'escrow_refund',
       'Seans ləğv olundu — bloklanmış kredit qaytarıldı');
  end if;

  update public.lesson_requests
     set status = 'cancelled',
         escrow_status = case when r.escrow_status = 'held' then 'refunded' else r.escrow_status end
   where id = r.id;
end;
$function$;

revoke execute on function public.cancel_request(bigint) from public, anon;
grant execute on function public.cancel_request(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 7) complete_lesson — escrow BURAXILIŞI
-- ---------------------------------------------------------------------
create or replace function public.complete_lesson(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r   public.lesson_requests;
  bal numeric;
  elapsed_minutes numeric;
  required_minutes numeric;
begin
  select * into r from public.lesson_requests where id = p_request_id for update;
  if not found then raise exception 'Sorğu tapılmadı'; end if;

  -- Təhlükəsizlik: yalnız müəllim tamamlaya bilər
  if r.teacher_id <> auth.uid() then
    raise exception 'Yalnız müəllim seansı bitirə bilər';
  end if;

  -- Status yoxlaması
  if r.status = 'completed' then
    raise exception 'Dərs artıq tamamlanıb';
  end if;

  if r.status <> 'accepted' then
    raise exception 'Seans əvvəlcə təsdiqlənməlidir';
  end if;

  -- VAXT YOXLAMASI: dərs başlamalıdır
  if r.lesson_started_at is null then
    raise exception 'Dərs hələ başlamayıb — əvvəlcə otağa qoşulun';
  end if;

  -- Vaxt hesablaması: dərsin real müddəti keçibmi?
  elapsed_minutes := extract(epoch from (now() - r.lesson_started_at)) / 60;
  required_minutes := r.duration_hours * 60;

  -- 1 dəqiqə tolerans (şəbəkə gecikməsi üçün)
  if elapsed_minutes < required_minutes - 1 then
    raise exception 'Dərs müddəti hələ tamamlanmayıb (% dəq qalıb)',
      required_minutes - elapsed_minutes;
  end if;

  if r.escrow_status = 'held' then
    -- ESCROW yolu: kredit artıq bloklanıb — müəllimə burax
    update public.profiles
       set credit_balance = credit_balance + r.escrow_amount
     where id = r.teacher_id;

    insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
      (r.teacher_id, r.id, r.escrow_amount, 'lesson_earned', 'Dərs verdin');

    update public.lesson_requests
       set status = 'completed',
           completed_at = now(),
           lesson_ended_at = now(),
           escrow_status = 'released'
     where id = r.id;
  else
    -- KÖHNƏ yol (escrow yoxdur): tamamlanan anda ödəniş
    select credit_balance into bal from public.profiles where id = r.requester_id for update;
    if bal < r.duration_hours then
      raise exception 'Öyrənənin krediti çatmır';
    end if;

    update public.profiles
       set credit_balance = credit_balance - r.duration_hours
     where id = r.requester_id;

    update public.profiles
       set credit_balance = credit_balance + r.duration_hours
     where id = r.teacher_id;

    insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
      (r.requester_id, r.id, -r.duration_hours, 'lesson_spent',  'Dərs üçün ödəniş'),
      (r.teacher_id,   r.id,  r.duration_hours, 'lesson_earned', 'Dərs verdin');

    update public.lesson_requests
       set status = 'completed',
           completed_at = now(),
           lesson_ended_at = now()
     where id = r.id;
  end if;
end;
$function$;

revoke execute on function public.complete_lesson(bigint) from public, anon;
grant execute on function public.complete_lesson(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 8) resolve_pending_lesson — escrow dəstəyi
--    complete → bloklanmış kredit müəllimə buraxılır (yoxlama ehtiyacı yoxdur)
--    cancel  → bloklanmış kredit şagirdə qaytarılır
-- ---------------------------------------------------------------------
create or replace function public.resolve_pending_lesson(p_request_id bigint, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  is_admin boolean;
  r public.lesson_requests;
  bal numeric;
begin
  select p.is_admin into is_admin from public.profiles p where p.id = auth.uid();
  if not coalesce(is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  select * into r from public.lesson_requests where id = p_request_id for update;
  if not found then raise exception 'Sorğu tapılmadı'; end if;

  if r.status <> 'pending_review' then
    raise exception 'Bu dərs pending_review statusunda deyil';
  end if;

  if p_action = 'complete' then
    if r.escrow_status = 'held' then
      -- ESCROW: bloklanmış krediti müəllimə burax
      update public.profiles
         set credit_balance = credit_balance + r.escrow_amount
       where id = r.teacher_id;

      insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
        (r.teacher_id, r.id, r.escrow_amount, 'lesson_earned', 'Admin manual complete (bloklanmış kredit)');

      update public.lesson_requests
         set status = 'completed',
             completed_at = now(),
             lesson_ended_at = now(),
             escrow_status = 'released'
       where id = r.id;
    else
      -- KÖHNƏ yol: tamamlanan anda ödəniş
      select credit_balance into bal
        from public.profiles
       where id = r.requester_id
       for update;

      if bal is null or bal < r.duration_hours then
        raise exception 'Tələbənin krediti çatmır (%)', bal;
      end if;

      update public.profiles
         set credit_balance = credit_balance - r.duration_hours
       where id = r.requester_id;

      update public.profiles
         set credit_balance = credit_balance + r.duration_hours
       where id = r.teacher_id;

      insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
        (r.requester_id, r.id, -r.duration_hours, 'lesson_spent',  'Admin manual complete'),
        (r.teacher_id,   r.id,  r.duration_hours, 'lesson_earned', 'Admin manual complete');

      update public.lesson_requests
         set status = 'completed',
             completed_at = now(),
             lesson_ended_at = now()
       where id = r.id;
    end if;

  elsif p_action = 'cancel' then
    -- Bloklanmış kredit varsa şagirdə qaytar
    if r.escrow_status = 'held' and r.escrow_amount > 0 then
      update public.profiles
         set credit_balance = credit_balance + r.escrow_amount
       where id = r.requester_id;

      insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
        (r.requester_id, r.id, r.escrow_amount, 'escrow_refund',
         'Admin ləğvi — bloklanmış kredit qaytarıldı');
    end if;

    update public.lesson_requests
       set status = 'cancelled',
           lesson_ended_at = now(),
           escrow_status = case when r.escrow_status = 'held' then 'refunded' else r.escrow_status end
     where id = r.id;

  else
    raise exception 'Yanlış action (complete və ya cancel)';
  end if;

  -- Audit log
  insert into public.security_events (event_type, user_id, resource_type, resource_id, severity, details)
  values (
    'unauthorized_admin_action',
    auth.uid(),
    'lesson_request',
    p_request_id::text,
    'info',
    jsonb_build_object(
      'action', 'resolve_pending_lesson',
      'resolution', p_action,
      'note', p_note,
      'admin_id', auth.uid()
    )
  );
end;
$function$;

revoke execute on function public.resolve_pending_lesson(bigint, text, text) from public, anon;
grant execute on function public.resolve_pending_lesson(bigint, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 9) auto_complete_expired_lessons — escrow dəstəyi
--    held escrow → balans yoxlaması LAĞVUR (kredit artıq bloklanıb)
-- ---------------------------------------------------------------------
create or replace function public.auto_complete_expired_lessons()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  completed_count integer := 0;
  r record;
  bal numeric;
  teacher_seconds integer;
  student_seconds integer;
  required_seconds integer;
  attendance_ok boolean;
begin
  -- Əvvəlcə stale session-ları bağla
  perform public.close_stale_sessions();

  for r in
    select lr.id, lr.requester_id, lr.teacher_id, lr.duration_hours,
           lr.lesson_started_at, lr.escrow_status, lr.escrow_amount
      from public.lesson_requests lr
     where lr.status = 'accepted'
       and lr.lesson_started_at is not null
       and now() - lr.lesson_started_at >= (lr.duration_hours || ' hours')::interval
     for update of lr
  loop
    required_seconds := (r.duration_hours * 3600)::integer;

    teacher_seconds := public.calculate_attended_seconds(r.id, r.teacher_id);
    student_seconds := public.calculate_attended_seconds(r.id, r.requester_id);

    attendance_ok := (teacher_seconds >= required_seconds * 0.8)
                     and (student_seconds >= required_seconds * 0.8);

    if not attendance_ok then
      -- STATUS: pending_review (NOT completed) — admin manual yoxlama tələb olunur
      -- ESCROW held qalır: admin həll edəndə release/refund olunur
      update public.lesson_requests
         set status = 'pending_review',
             lesson_ended_at = now()
       where id = r.id;

      insert into public.security_events (event_type, resource_type, resource_id, severity, details)
      values (
        'credit_transfer_blocked',
        'lesson_request',
        r.id::text,
        'warning',
        jsonb_build_object(
          'reason', 'insufficient_attendance',
          'teacher_seconds', teacher_seconds,
          'student_seconds', student_seconds,
          'required_seconds', required_seconds,
          'threshold', '80%',
          'escrow_status', r.escrow_status
        )
      );

      completed_count := completed_count + 1;
      continue;
    end if;

    if r.escrow_status = 'held' then
      -- ESCROW yolu: kredit artıq bloklanıb — müəllimə burax, balans yoxlama yoxdur
      update public.profiles
         set credit_balance = credit_balance + r.escrow_amount
       where id = r.teacher_id;

      insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
        (r.teacher_id, r.id, r.escrow_amount, 'lesson_earned', 'Dərs verdin (auto)');

      update public.lesson_requests
         set status = 'completed',
             completed_at = now(),
             lesson_ended_at = now(),
             escrow_status = 'released'
       where id = r.id;

      completed_count := completed_count + 1;
      continue;
    end if;

    -- KÖHNƏ yol (escrow yoxdur): kredit balansını yoxla
    select credit_balance into bal
      from public.profiles
     where id = r.requester_id
     for update;

    if bal is null or bal < r.duration_hours then
      -- STATUS: pending_review — kredit problemi admin tərəfindən həll olunmalı
      update public.lesson_requests
         set status = 'pending_review',
             lesson_ended_at = now()
       where id = r.id;

      insert into public.security_events (event_type, resource_type, resource_id, severity, details)
      values (
        'credit_transfer_blocked',
        'lesson_request',
        r.id::text,
        'warning',
        jsonb_build_object('reason', 'insufficient_credits', 'balance', bal, 'required', r.duration_hours)
      );

      completed_count := completed_count + 1;
      continue;
    end if;

    -- UĞURLU — atomik kredit köçürməsi + status = 'completed'
    update public.profiles
       set credit_balance = credit_balance - r.duration_hours
     where id = r.requester_id;

    update public.profiles
       set credit_balance = credit_balance + r.duration_hours
     where id = r.teacher_id;

    insert into public.credit_transactions (user_id, lesson_request_id, amount, type, note) values
      (r.requester_id, r.id, -r.duration_hours, 'lesson_spent',  'Dərs üçün ödəniş (auto)'),
      (r.teacher_id,   r.id,  r.duration_hours, 'lesson_earned', 'Dərs verdin (auto)');

    update public.lesson_requests
       set status = 'completed',
           completed_at = now(),
           lesson_ended_at = now()
     where id = r.id;

    completed_count := completed_count + 1;
  end loop;

  return completed_count;
end;
$function$;

-- ---------------------------------------------------------------------
-- 10) Tip dəyişdiyi üçün RETURNS TABLE numeric olan funksiyalar
--     (OR REPLACE return tipini dəyişə bilmir — DROP + CREATE)
-- ---------------------------------------------------------------------
drop function if exists public.get_lesson_timing(bigint);
create function public.get_lesson_timing(p_request_id bigint)
returns table(
  status text,
  lesson_started_at timestamptz,
  lesson_ended_at timestamptz,
  duration_hours numeric,
  elapsed_seconds integer,
  remaining_seconds integer
)
language plpgsql
security definer
set search_path to ''
as $function$
declare r public.lesson_requests;
begin
  select * into r from public.lesson_requests where id = p_request_id;
  if not found then return; end if;

  -- Təhlükəsizlik: yalnız iştirakçılar
  if auth.uid() not in (r.requester_id, r.teacher_id) then
    return;
  end if;

  if r.lesson_started_at is not null then
    return query select
      r.status,
      r.lesson_started_at,
      r.lesson_ended_at,
      r.duration_hours,
      extract(epoch from (now() - r.lesson_started_at))::integer,
      greatest(0, (r.duration_hours * 3600 - extract(epoch from (now() - r.lesson_started_at)))::integer);
  else
    return query select r.status, null::timestamptz, null::timestamptz,
      r.duration_hours, 0, (r.duration_hours * 3600)::integer;
  end if;
end;
$function$;

revoke execute on function public.get_lesson_timing(bigint) from public, anon;
grant execute on function public.get_lesson_timing(bigint) to authenticated;

drop function if exists public.get_teacher_busy_slots(uuid, timestamptz, timestamptz);
create function public.get_teacher_busy_slots(p_teacher_id uuid, p_from timestamptz, p_to timestamptz)
returns table (
  scheduled_at timestamptz,
  duration_hours numeric,
  status text
)
language sql
stable
security definer
set search_path to public
as $function$
  select lr.scheduled_at, lr.duration_hours, lr.status
  from public.lesson_requests lr
  where lr.teacher_id = p_teacher_id
    and lr.status in ('pending', 'accepted')
    and lr.scheduled_at is not null
    and lr.scheduled_at >= p_from
    and lr.scheduled_at < p_to
$function$;

revoke execute on function public.get_teacher_busy_slots(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.get_teacher_busy_slots(uuid, timestamptz, timestamptz) to authenticated;

drop function if exists public.get_pending_review_lessons();
create function public.get_pending_review_lessons()
returns table(lesson_request_id bigint, teacher_name text, student_name text, skill_name text, duration_hours numeric, lesson_started_at timestamptz, teacher_attendance_pct numeric, student_attendance_pct numeric, blocking_reason text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  is_admin boolean;
  r record;
  req_seconds integer;
  teacher_sec integer;
  student_sec integer;
  reason text;
begin
  select p.is_admin into is_admin from public.profiles p where p.id = auth.uid();
  if not coalesce(is_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  for r in
    select lr.id, lr.requester_id, lr.teacher_id, lr.duration_hours, lr.lesson_started_at,
           lr.skill_id, lr.escrow_status
      from public.lesson_requests lr
     where lr.status = 'pending_review'
     order by lr.lesson_started_at desc
  loop
    req_seconds := (r.duration_hours * 3600)::integer;
    teacher_sec := public.calculate_attended_seconds(r.id, r.teacher_id);
    student_sec := public.calculate_attended_seconds(r.id, r.requester_id);

    -- Audit log-dan blocking reason tap
    select details->>'reason' into reason
      from public.security_events
     where event_type = 'credit_transfer_blocked'
       and resource_id = r.id::text
     order by created_at desc
     limit 1;

    return query select
      r.id,
      (select full_name from public.profiles where id = r.teacher_id),
      (select full_name from public.profiles where id = r.requester_id),
      (select name from public.skills where id = r.skill_id),
      r.duration_hours,
      r.lesson_started_at,
      round((teacher_sec::numeric / req_seconds::numeric) * 100, 1),
      round((student_sec::numeric / req_seconds::numeric) * 100, 1),
      coalesce(reason, 'unknown');
  end loop;
end;
$function$;

revoke execute on function public.get_pending_review_lessons() from public, anon;
grant execute on function public.get_pending_review_lessons() to authenticated;

-- ---------------------------------------------------------------------
-- 11) check_booking_conflict — numeric duration uyğun düzəliş
--     make_interval(hours => numeric) yoxdur → interval məhsulu
-- ---------------------------------------------------------------------
create or replace function public.check_booking_conflict()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  conflict_count integer;
  new_start timestamptz := new.scheduled_at;
  new_end   timestamptz := new.scheduled_at + (new.duration_hours * interval '1 hour');
begin
  if new_start is null then
    return new; -- vaxt göstərilməyibsə yoxlama yoxdur
  end if;

  select count(*) into conflict_count
    from public.lesson_requests lr
   where lr.id <> coalesce(new.id, 0)   -- UPDATE halları üçün özünü sayma
     and lr.status in ('pending', 'accepted')
     and lr.scheduled_at is not null
     and (lr.requester_id = new.requester_id or lr.teacher_id = new.requester_id
          or lr.requester_id = new.teacher_id   or lr.teacher_id = new.teacher_id)
     and lr.scheduled_at < new_end
     and (lr.scheduled_at + (lr.duration_hours * interval '1 hour')) > new_start;

  if conflict_count > 0 then
    raise exception 'BOOKING_CONFLICT: Bu vaxtda iştirakçılardan birinin başqa dərsi var';
  end if;

  return new;
end;
$function$;
