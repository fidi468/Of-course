-- =====================================================================
-- Of Course — 61_fixes_and_secure_chat.sql
--
-- HİSSƏ A — KRİTİK CANLI PLATFORMA DÜZƏLİŞLƏRİ:
--   1) Sosial giriş (Facebook / Google OAuth) istifadəçilərində
--      email_confirmed_at NULL ola bildiyi üçün (məs. telefonla açılmış
--      Facebook hesabı) email_is_confirmed() və respond_to_request()
--      yenilənir: OAuth provayderi ilə təsdiqlənmiş və ya telefon/e-poçt
--      təsdiqli istifadəçilər bacarıq əlavə edə, dərs sorğusu göndərə
--      və sorğuları qəbul edə bilir.
--   2) check_booking_conflict(): cavablandırılmamış köhnə 'pending'
--      sorğuların təqvimi kilidləməsinin qarşısı alınır — toqquşma yalnız
--      təsdiqlənmiş ('accepted') dərslərə qarşı yoxlanılır və ləğv/rədd
--      zamanı toqquşma xətası atılmır.
--   3) get_group_room() + group_status_transition_allowed(): müəllim və
--      qeydiyyatlı iştirakçılar 'open', 'waiting_for_participants',
--      'confirmed' və 'in_progress' statuslu qrup dərslərində otağa
--      daxil ola bilir; müəllim dərs otağını açdıqda dərs avtomatik
--      'in_progress' statusuna keçə bilir (cron gözləmədən).
--   4) Müsaitlik təqvimi (user_availability / user_availability_dates)
--      ictimai kataloqda qonaqlar üçün də oxunaqlı olur.
--
-- HİSSƏ B–E — TƏHLÜKƏSİZ İSTİFADƏÇİLƏRARASI ÇAT SİSTEMİ (Secure Chat):
--   - Cədvəllər: chat_preferences, user_blocks, conversations,
--     conversation_members, messages, message_requests, message_reports.
--   - Request-to-Chat: qarşı tərəf qəbul edənə qədər yalnız 1 ilkin
--     sadə mətn mesajı (link, e-poçt, telefon, fayl, şəkil, səs QADAĞANDIR);
--     rədd edildikdə konfiqurasiyalı cooldown (standart 24 saat).
--   - Məxfilik tənzimləmələri: everyone | teachers_only |
--     lesson_connected | nobody.
--   - Üç söhbət növü: direct | individual_lesson | group_lesson.
--   - Bloklama və Şikayət (moderator axını, avtomatik cəza yoxdur).
--   - 4 dilli (AZ/EN/RU/TR) məzmun moderasiyası + rate-limit + spam qoruması.
--   - Sərt RLS + anon qadağası + Supabase Realtime nəşri.
-- =====================================================================

begin;

-- =====================================================================
-- HİSSƏ A: OAUTH TƏSDİQ, DƏRS SORĞUSU, BACARIQ ƏLAVƏSİ VƏ OTAQ GİRİŞİ
-- =====================================================================

create or replace function public.email_is_confirmed(p_user_id uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $fn$
  select exists (
    select 1
      from auth.users u
     where u.id = p_user_id
       and (
         u.email_confirmed_at is not null
         or u.phone_confirmed_at is not null
         or coalesce(u.raw_app_meta_data->>'provider', 'email') <> 'email'
         or exists (
           select 1 from auth.identities i
            where i.user_id = u.id
              and i.provider <> 'email'
         )
       )
  );
$fn$;

create or replace function public.respond_to_request(p_request_id bigint, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  r public.lesson_requests;
  bal numeric;
begin
  select * into r from public.lesson_requests where id = p_request_id for update;
  if not found then raise exception 'Sorğu tapılmadı'; end if;
  if r.teacher_id <> auth.uid() then raise exception 'İcazə yoxdur'; end if;
  if r.status <> 'pending' then raise exception 'Sorğu artıq cavablandırılıb'; end if;

  if not public.email_is_confirmed(auth.uid()) then
    raise exception 'E-poçt təsdiqlənməyib';
  end if;

  if p_accept then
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

create or replace function public.check_booking_conflict()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  conflict_count integer;
  new_start timestamptz := new.scheduled_at;
  new_end   timestamptz;
begin
  if new_start is null then
    return new;
  end if;

  -- Ləğv, rədd və ya tamamlanma keçidlərində vaxt toqquşması yoxlanmır
  if tg_op = 'UPDATE' and new.status not in ('pending', 'accepted') then
    return new;
  end if;

  new_end := new.scheduled_at + (new.duration_hours * interval '1 hour');

  -- Yalnız FAKTİKİ TƏSDİQLƏNMİŞ ('accepted') dərslər vaxtı bloklayır;
  -- cavabsız 'pending' sorğular təqvimi kilidləmir
  select count(*) into conflict_count
    from public.lesson_requests lr
   where lr.id <> coalesce(new.id, 0)
     and lr.status = 'accepted'
     and lr.scheduled_at is not null
     and (lr.requester_id = new.requester_id or lr.teacher_id = new.requester_id
          or lr.requester_id = new.teacher_id or lr.teacher_id = new.teacher_id)
     and lr.scheduled_at < new_end
     and (lr.scheduled_at + (lr.duration_hours * interval '1 hour')) > new_start;

  if conflict_count > 0 then
    raise exception 'BOOKING_CONFLICT: Bu vaxtda iştirakçılardan birinin təsdiqlənmiş dərsi var';
  end if;

  return new;
end;
$fn$;

create or replace function public.group_status_transition_allowed(
  p_from text, p_to text
) returns boolean
language sql immutable
set search_path = ''
as $fn$
  select (p_from, p_to) in (
    ('draft','open'), ('draft','cancelled'),
    ('open','confirmed'), ('open','in_progress'), ('open','waiting_for_participants'),
    ('open','cancelled'), ('open','draft'),
    ('waiting_for_participants','open'),
    ('waiting_for_participants','confirmed'),
    ('waiting_for_participants','in_progress'),
    ('waiting_for_participants','cancelled'),
    ('waiting_for_participants','waiting_for_participants'),
    ('confirmed','in_progress'), ('confirmed','cancelled'),
    ('in_progress','completed'), ('in_progress','cancelled')
  );
$fn$;

create or replace function public.get_group_room(p_group_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  g public.group_lessons%rowtype;
  v_uid uuid := auth.uid();
  v_reg_cnt int := 0;
begin
  if v_uid is null then raise exception 'Giriş tələb olunur'; end if;

  select * into g from public.group_lessons where id = p_group_id for update;
  if not found then raise exception 'Tapılmadı'; end if;

  if g.status in ('draft', 'completed', 'cancelled') then
    raise exception 'ROOM_NOT_OPEN';
  end if;

  if g.teacher_id = v_uid then
    select count(*) into v_reg_cnt
      from public.group_participants
     where group_lesson_id = p_group_id
       and status in ('registered', 'attended');

    if g.status = 'confirmed' or (g.status in ('open', 'waiting_for_participants') and v_reg_cnt >= 1) then
      perform set_config('app.bypass_group_guard', 'on', true);
      update public.group_lessons set status = 'in_progress' where id = p_group_id;
    end if;
    return g.room_name;
  end if;

  if g.status in ('open', 'waiting_for_participants', 'confirmed', 'in_progress')
     and exists (
       select 1 from public.group_participants
        where group_lesson_id = p_group_id
          and user_id = v_uid
          and status in ('registered', 'attended')
     ) then
    return g.room_name;
  end if;

  insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
  values ('unauthorized_room_access', v_uid, 'group_lesson', p_group_id::text, 'warning');
  raise exception 'ROOM_ACCESS_DENIED';
end;
$fn$;

-- İctimai kataloqda müəllim müsaitlik təqvimi qonaqlara da görünsün
drop policy if exists "availability_select_anon" on public.user_availability;
create policy "availability_select_anon" on public.user_availability
  for select to anon using (true);

drop policy if exists "avail_dates_select_anon" on public.user_availability_dates;
create policy "avail_dates_select_anon" on public.user_availability_dates
  for select to anon using (true);

commit;

-- =====================================================================
-- HİSSƏ B: KÖHNƏ BOŞ QARALAMA ÇAT SХEMİNİN TƏMİZLƏNMƏSİ VƏ YENİ CƏDVƏLLƏR
-- =====================================================================

begin;

-- Əgər əvvəlki natamam qaralama çat cədvəlləri (direct_pair_key olmayan) boşdursa,
-- tam uyğun sxem üçün təmiz yenidən qur (mövcud məlumat varsa toxunma!)
do $cleanup$
declare
  v_has_old_schema boolean;
  v_total_rows bigint := 0;
begin
  select exists (
    select 1 from information_schema.tables
     where table_schema = 'public' and table_name = 'conversations'
  ) and not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'conversations' and column_name = 'direct_pair_key'
  ) into v_has_old_schema;

  if v_has_old_schema then
    execute 'select (select count(*) from public.messages) + (select count(*) from public.conversations) + (select count(*) from public.message_requests)'
      into v_total_rows;

    if coalesce(v_total_rows, 0) = 0 then
      drop table if exists public.message_reports cascade;
      drop table if exists public.message_requests cascade;
      drop table if exists public.messages cascade;
      drop table if exists public.conversation_members cascade;
      drop table if exists public.conversations cascade;
      drop table if exists public.user_blocks cascade;
      drop table if exists public.chat_preferences cascade;
    end if;
  end if;
end;
$cleanup$;

-- Köhnə qaralama funksiyaları silinir ki, açıq SECURITY DEFINER qalmasın
drop function if exists public.block_user(uuid);
drop function if exists public.unblock_user(uuid);
drop function if exists public.chat_blocked_between(uuid, uuid);
drop function if exists public.chat_can_request(uuid, uuid);
drop function if exists public.chat_fold(text);
drop function if exists public.chat_has_links(text);
drop function if exists public.chat_rate_ok(uuid, text, numeric, interval);
drop function if exists public.delete_message(bigint);
drop function if exists public.expire_message_requests();
drop function if exists public.get_or_create_group_conversation(uuid);
drop function if exists public.get_or_create_lesson_conversation(bigint);
drop function if exists public.my_chat_overview();
drop function if exists public.report_chat(uuid, text, bigint, text);
drop function if exists public.respond_to_message_request(uuid, boolean);
drop function if exists public.send_message(uuid, text);
drop function if exists public.send_message_request(uuid, text);
drop function if exists public.mark_conversation_read(uuid);
drop function if exists public.chat_setting(text, numeric);
drop function if exists public.update_chat_report_status(uuid, text, text);

insert into public.app_settings (key, value)
values (
  'chat_system',
  '{"decline_cooldown_hours":24,"request_expiry_days":14,"max_requests_per_10min":5,"max_messages_per_min":25,"max_request_len":500,"max_message_len":2000}'::jsonb
)
on conflict (key) do nothing;

-- security_events və notifications CHECK genişlənməsi (mövcud bütün tiplərin tam superset-i)
alter table public.security_events
  drop constraint if exists security_events_event_type_check;
alter table public.security_events
  add constraint security_events_event_type_check check (event_type = ANY (ARRAY[
    'login_failed','login_success','registration_failed','registration_success',
    'password_reset_requested','lesson_request_blocked','unauthorized_room_access',
    'lesson_complete_failed','duplicate_complete_attempt','credit_transfer_blocked',
    'insufficient_credits','unauthorized_profile_update','unauthorized_admin_action',
    'trust_level_change_blocked','captcha_failed','captcha_bypass_attempt',
    'rate_limit_exceeded','suspended_user_action','phone_otp_failed',
    'phone_verification_blocked','unauthorized_phone_access',
    'malicious_file_blocked','feedback_moderation_action',
    'content_moderation_action','avatar_moderation_action',
    'name_admin_rename','name_remediated','name_rejected','social_name_sanitized',
    'login_rate_limited','login_suspicious_activity',
    'group_technical_issue',
    'chat_moderation_blocked','chat_rate_limited','chat_unauthorized_attempt','chat_message_reported'
  ]));

alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check check (type = ANY (ARRAY[
    'lesson_request','lesson_accepted','lesson_rejected','lesson_cancelled','lesson_rescheduled',
    'lesson_started','participant_joined','lesson_reminder_24h','lesson_reminder_1h',
    'lesson_reminder_10min','skill_proposal_new','skill_proposal_approved',
    'skill_proposal_rejected','achievement_earned','goal_completed',
    'bilo_question_new','bilo_question_answered','referral_bonus','starting_credits',
    'group_participant_joined','group_participant_left','group_reached_min',
    'group_confirmed','group_waiting','group_cancelled','group_reschedule_proposed',
    'group_reschedule_applied','group_reminder_24h','group_reminder_1h',
    'group_seat_available','group_interest_ready','group_completed','group_deadline_warning',
    'message_request','message_request_new','message_request_accepted','message_new','lesson_message_new'
  ]));

-- 1) chat_preferences
create table if not exists public.chat_preferences (
  id                            bigint generated always as identity primary key,
  user_id                       uuid not null unique references public.profiles(id) on delete cascade,
  who_can_message               text not null default 'everyone'
                                  check (who_can_message in ('everyone', 'teachers_only', 'lesson_connected', 'nobody')),
  message_notifications_enabled boolean not null default true,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);

-- 2) user_blocks
create table if not exists public.user_blocks (
  id              bigint generated always as identity primary key,
  blocker_id      uuid not null references public.profiles(id) on delete cascade,
  blocked_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  constraint user_blocks_no_self check (blocker_id <> blocked_user_id),
  unique (blocker_id, blocked_user_id)
);

create index if not exists user_blocks_blocker_idx on public.user_blocks (blocker_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_user_id);

-- 3) conversations
create table if not exists public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  type                 text not null check (type in ('direct', 'individual_lesson', 'group_lesson')),
  lesson_request_id    bigint unique references public.lesson_requests(id) on delete cascade,
  group_lesson_id      uuid unique references public.group_lessons(id) on delete cascade,
  direct_pair_key      text unique,
  last_message_at      timestamptz not null default now(),
  last_message_preview text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint conversations_type_target_chk check (
    (type = 'direct' and direct_pair_key is not null and lesson_request_id is null and group_lesson_id is null)
    or (type = 'individual_lesson' and lesson_request_id is not null and direct_pair_key is null and group_lesson_id is null)
    or (type = 'group_lesson' and group_lesson_id is not null and direct_pair_key is null and lesson_request_id is null)
  )
);

create index if not exists conversations_last_msg_idx on public.conversations (last_message_at desc);

-- 4) conversation_members
create table if not exists public.conversation_members (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            text not null default 'member' check (role in ('member', 'teacher', 'student')),
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  unique (conversation_id, user_id)
);

create index if not exists conv_members_user_idx on public.conversation_members (user_id, conversation_id);
create index if not exists conv_members_conv_idx on public.conversation_members (conversation_id);

-- 5) messages
create table if not exists public.messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  content         text not null check (length(btrim(content)) between 1 and 2000),
  message_type    text not null default 'text' check (message_type in ('text', 'system')),
  created_at      timestamptz not null default now(),
  edited_at       timestamptz,
  deleted_at      timestamptz
);

create index if not exists messages_conv_created_idx on public.messages (conversation_id, created_at asc);
create index if not exists messages_sender_created_idx on public.messages (sender_id, created_at desc);

-- 6) message_requests (Request-to-Chat)
create table if not exists public.message_requests (
  id              uuid primary key default gen_random_uuid(),
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  recipient_id    uuid not null references public.profiles(id) on delete cascade,
  initial_message text not null check (length(btrim(initial_message)) between 1 and 500),
  status          text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  conversation_id uuid references public.conversations(id) on delete set null,
  cooldown_until  timestamptz,
  created_at      timestamptz not null default now(),
  responded_at    timestamptz,
  expires_at      timestamptz not null default (now() + interval '14 days'),
  constraint message_requests_no_self check (sender_id <> recipient_id)
);

create unique index if not exists message_requests_pending_pair_uidx
  on public.message_requests (sender_id, recipient_id)
  where status = 'pending';
create index if not exists message_requests_recipient_idx
  on public.message_requests (recipient_id, status, created_at desc);
create index if not exists message_requests_sender_idx
  on public.message_requests (sender_id, status, created_at desc);

-- 7) message_reports
create table if not exists public.message_reports (
  id               bigint generated always as identity primary key,
  reporter_id      uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  message_id       bigint references public.messages(id) on delete set null,
  request_id       uuid references public.message_requests(id) on delete set null,
  reason           text not null check (reason in ('spam', 'harassment', 'abusive_language', 'suspicious_behavior', 'other')),
  description      text check (description is null or length(description) <= 500),
  status           text not null default 'pending' check (status in ('pending', 'reviewed', 'resolved', 'dismissed')),
  admin_note       text check (admin_note is null or length(admin_note) <= 500),
  reviewed_by      uuid references public.profiles(id) on delete set null,
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now(),
  constraint message_reports_no_self check (reporter_id <> reported_user_id)
);

create index if not exists message_reports_status_idx on public.message_reports (status, created_at desc);
create index if not exists message_reports_reporter_idx on public.message_reports (reporter_id);
create index if not exists message_reports_reported_idx on public.message_reports (reported_user_id);

commit;

-- =====================================================================
-- HİSSƏ C: CƏDVƏL İCAZƏLƏRİ (GRANTS), RLS SİYASƏTLƏRİ VƏ SƏLAHİYYƏT
-- =====================================================================

begin;

-- Qonaq (anon) heç bir özəl çat cədvəlinə müraciət edə bilməz
revoke all on table
  public.chat_preferences,
  public.user_blocks,
  public.conversations,
  public.conversation_members,
  public.messages,
  public.message_requests,
  public.message_reports
from public, anon, authenticated;

grant select, insert, update on table public.chat_preferences to authenticated;
grant usage, select on sequence public.chat_preferences_id_seq to authenticated;

grant select on table public.user_blocks to authenticated;
grant select on table public.conversations to authenticated;
grant select on table public.conversation_members to authenticated;
grant select, update on table public.messages to authenticated;
grant select on table public.message_requests to authenticated;
grant select, update on table public.message_reports to authenticated;

alter table public.chat_preferences enable row level security;
alter table public.user_blocks enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_requests enable row level security;
alter table public.message_reports enable row level security;

create or replace function public.chat_setting(p_key text, p_default numeric)
returns numeric
language sql stable security definer set search_path = ''
as $fn$
  select coalesce((value->>p_key)::numeric, p_default)
    from public.app_settings where key = 'chat_system';
$fn$;

-- Söhbət üzvlüyü və canlı icazə yoxlaması (RLS rekursiyasız)
create or replace function public.is_conversation_member(
  p_conversation_id uuid,
  p_user_id         uuid
) returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select p_user_id is not null and exists (
    select 1
      from public.conversation_members cm
      join public.conversations c on c.id = cm.conversation_id
     where cm.conversation_id = p_conversation_id
       and cm.user_id = p_user_id
       and (
         c.type = 'direct'
         or (
           c.type = 'individual_lesson'
           and exists (
             select 1 from public.lesson_requests lr
              where lr.id = c.lesson_request_id
                and lr.status in ('accepted', 'completed', 'pending_review')
                and (lr.requester_id = p_user_id or lr.teacher_id = p_user_id)
           )
         )
         or (
           c.type = 'group_lesson'
           and public.is_group_authorized_member(c.group_lesson_id, p_user_id)
         )
       )
  );
$fn$;

create or replace function public.are_users_blocked(p_u1 uuid, p_u2 uuid)
returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select exists (
    select 1 from public.user_blocks b
     where (b.blocker_id = p_u1 and b.blocked_user_id = p_u2)
        or (b.blocker_id = p_u2 and b.blocked_user_id = p_u1)
  );
$fn$;

-- chat_preferences: yalnız öz sətirini oxuyur və dəyişir
drop policy if exists "chat_prefs_select_own" on public.chat_preferences;
create policy "chat_prefs_select_own" on public.chat_preferences
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "chat_prefs_insert_own" on public.chat_preferences;
create policy "chat_prefs_insert_own" on public.chat_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "chat_prefs_update_own" on public.chat_preferences;
create policy "chat_prefs_update_own" on public.chat_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- user_blocks: YALNIZ bloklayan şəxs öz siyahısını görür (bloklanan şəxsə ifşa edilmir — Spec #9)
drop policy if exists "user_blocks_select_own" on public.user_blocks;
create policy "user_blocks_select_own" on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));

-- conversations: yalnız səlahiyyətli üzvlər görür (yazma yalnız RPC ilə)
drop policy if exists "conversations_select_member" on public.conversations;
create policy "conversations_select_member" on public.conversations
  for select to authenticated
  using (public.is_conversation_member(id, (select auth.uid())));

-- conversation_members: yalnız həmin söhbətin səlahiyyətli üzvləri görür
drop policy if exists "conv_members_select_member" on public.conversation_members;
create policy "conv_members_select_member" on public.conversation_members
  for select to authenticated
  using (public.is_conversation_member(conversation_id, (select auth.uid())));

-- messages: yalnız səlahiyyətli söhbət üzvləri oxuya bilir; göndərən yalnız öz mesajını redaktə/silə bilir
drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member" on public.messages
  for select to authenticated
  using (public.is_conversation_member(conversation_id, (select auth.uid())));

drop policy if exists "messages_update_own" on public.messages;
create policy "messages_update_own" on public.messages
  for update to authenticated
  using (sender_id = (select auth.uid()) and public.is_conversation_member(conversation_id, (select auth.uid())))
  with check (sender_id = (select auth.uid()) and public.is_conversation_member(conversation_id, (select auth.uid())));

-- message_requests: yalnız göndərən və alıcı oxuya bilir
drop policy if exists "msg_requests_select_party" on public.message_requests;
create policy "msg_requests_select_party" on public.message_requests
  for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

-- message_reports: YALNIZ səlahiyyətli admin/moderator oxuya və yeniləyə bilir (Spec #8 & #9)
drop policy if exists "msg_reports_select_admin" on public.message_reports;
create policy "msg_reports_select_admin" on public.message_reports
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
       where p.id = (select auth.uid()) and p.is_admin = true
    )
  );

drop policy if exists "msg_reports_update_admin" on public.message_reports;
create policy "msg_reports_update_admin" on public.message_reports
  for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
       where p.id = (select auth.uid()) and p.is_admin = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
       where p.id = (select auth.uid()) and p.is_admin = true
    )
  );

commit;

-- =====================================================================
-- HİSSƏ D: BACKEND RPC-LƏR — REQUEST-TO-CHAT, MODERASİYA, MESAJLAŞMA
-- =====================================================================

begin;

-- Məxfilik parametrlərini təmin edən və yeniləyən RPC-lər
create or replace function public.ensure_chat_preferences()
returns public.chat_preferences
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_row public.chat_preferences%rowtype;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  insert into public.chat_preferences (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_row from public.chat_preferences where user_id = v_uid;
  return v_row;
end;
$fn$;

create or replace function public.update_chat_preferences(
  p_who_can_message               text,
  p_message_notifications_enabled boolean
) returns public.chat_preferences
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_row public.chat_preferences%rowtype;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_who_can_message not in ('everyone', 'teachers_only', 'lesson_connected', 'nobody') then
    raise exception 'INVALID_PRIVACY_OPTION';
  end if;

  insert into public.chat_preferences (user_id, who_can_message, message_notifications_enabled, updated_at)
  values (v_uid, p_who_can_message, coalesce(p_message_notifications_enabled, true), now())
  on conflict (user_id) do update
    set who_can_message = excluded.who_can_message,
        message_notifications_enabled = excluded.message_notifications_enabled,
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$fn$;

-- İlkin mesaj sorğusunda link / xarici keçid / e-poçt / telefon / data-uri yoxlaması (Spec #4 & #10)
create or replace function public.contains_external_link(p_text text)
returns boolean
language sql immutable set search_path = ''
as $fn$
  select coalesce(p_text, '') ~* '(https?://|www\.|data:[a-z]+/|mailto:|tel:|t\.me/|wa\.me/|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\m[a-z0-9-]+\.(com|az|ru|tr|net|org|io|dev|app|me|gg|ly|info|biz|co|edu|gov|xyz)\M)';
$fn$;

-- Çat bildiriş helper-i (istifadəçinin həm chat_preferences, həm də notification_preferences parametrinə hörmət edir)
create or replace function public.notify_chat_user(
  p_recipient_id uuid,
  p_actor_id     uuid,
  p_notif_type   text,
  p_dedupe_min   int default 0
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_chat_notif_ok boolean := true;
begin
  if p_recipient_id is null or p_recipient_id = p_actor_id then return; end if;

  select coalesce(message_notifications_enabled, true)
    into v_chat_notif_ok
    from public.chat_preferences
   where user_id = p_recipient_id;

  if coalesce(v_chat_notif_ok, true) = false then
    return;
  end if;

  -- Eyni tipdən son N dəqiqədə oxunmamış bildiriş varsa təkrar yaratma (dublikatların qarşısı — Spec #11)
  if p_dedupe_min > 0 and exists (
    select 1 from public.notifications
     where user_id = p_recipient_id
       and actor_id is not distinct from p_actor_id
       and type = p_notif_type
       and is_read = false
       and created_at > now() - (p_dedupe_min || ' minutes')::interval
  ) then
    return;
  end if;

  insert into public.notifications (user_id, actor_id, type)
  values (p_recipient_id, p_actor_id, p_notif_type);

  perform public.enqueue_notification_email(
    p_recipient_id,
    'new_message',
    jsonb_build_object(
      'context_id', p_notif_type || ':' || coalesce(p_actor_id::text, '') || ':' || extract(epoch from date_trunc('hour', now()))::bigint::text,
      'url', '/messages'
    ),
    'chat:' || p_notif_type || ':' || p_recipient_id::text || ':' || coalesce(p_actor_id::text, 'sys') || ':' ||
      case when p_dedupe_min > 0 then extract(epoch from date_trunc('hour', now()))::bigint::text
           else extract(epoch from date_trunc('minute', now()))::bigint::text end
  );
exception when others then
  null;
end;
$fn$;

-- 1) send_message_request — Request-to-Chat (YALNIZ 1 ilkin sadə mətn mesajı!)
create or replace function public.send_message_request(
  p_recipient_id    uuid,
  p_initial_message text
) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid         uuid := auth.uid();
  v_clean       text := btrim(coalesce(p_initial_message, ''));
  v_max_len     int  := public.chat_setting('max_request_len', 500)::int;
  v_rate_cap    int  := public.chat_setting('max_requests_per_10min', 5)::int;
  v_recent_reqs int;
  v_who_can     text := 'everyone';
  v_pair_key    text;
  v_existing_c  uuid;
  v_mod         jsonb;
  v_req_id      uuid;
  v_is_teacher  boolean;
  v_is_lesson   boolean;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_recipient_id is null or p_recipient_id = v_uid then
    raise exception 'SELF_MESSAGE_NOT_ALLOWED';
  end if;

  if not exists (select 1 from public.profiles where id = p_recipient_id) then
    raise exception 'RECIPIENT_NOT_FOUND';
  end if;

  -- Dayandırılmış hesab yoxlaması
  if exists (
    select 1 from public.profiles
     where id = v_uid
       and is_suspended = true
       and (suspended_until is null or suspended_until > now())
  ) then
    raise exception 'ACCOUNT_SUSPENDED';
  end if;

  -- Uzunluq yoxlaması (1..500)
  if length(v_clean) < 1 then raise exception 'MESSAGE_EMPTY'; end if;
  if length(v_clean) > v_max_len then raise exception 'MESSAGE_TOO_LONG'; end if;

  -- Qəbuldan əvvəl xarici keçid / URL / fayl QADAĞANDIR (Spec #4 & #10)
  if public.contains_external_link(v_clean) then
    raise exception 'LINKS_NOT_ALLOWED_IN_REQUEST';
  end if;

  -- Bloklama yoxlaması (detal açıqlamadan neytral xəta — Spec #9)
  if public.are_users_blocked(v_uid, p_recipient_id) then
    raise exception 'MESSAGE_REQUEST_RESTRICTED';
  end if;

  -- Artıq qəbul edilmiş birbaşa söhbət varsa, yeni sorğuya ehtiyac yoxdur
  v_pair_key := least(v_uid::text, p_recipient_id::text) || ':' || greatest(v_uid::text, p_recipient_id::text);
  select id into v_existing_c
    from public.conversations
   where type = 'direct' and direct_pair_key = v_pair_key;
  if v_existing_c is not null then
    raise exception 'CONVERSATION_ALREADY_EXISTS';
  end if;

  -- Vaxtı keçmiş pending sorğuları rədd/bağlı say ki, ilişib qalmasın
  update public.message_requests
     set status = 'declined',
         responded_at = now()
   where ((sender_id = v_uid and recipient_id = p_recipient_id)
          or (sender_id = p_recipient_id and recipient_id = v_uid))
     and status = 'pending'
     and expires_at <= now();

  -- Gözləyən sorğu varsa (hər iki tərəfdən), ikinci mesaj göndərilə bilməz (Spec #4)
  if exists (
    select 1 from public.message_requests
     where ((sender_id = v_uid and recipient_id = p_recipient_id)
            or (sender_id = p_recipient_id and recipient_id = v_uid))
       and status = 'pending'
       and expires_at > now()
  ) then
    raise exception 'REQUEST_ALREADY_PENDING';
  end if;

  -- Rədd edilmiş sorğu üçün cooldown yoxlaması (Spec #4)
  if exists (
    select 1 from public.message_requests
     where sender_id = v_uid
       and recipient_id = p_recipient_id
       and status = 'declined'
       and cooldown_until is not null
       and cooldown_until > now()
  ) then
    raise exception 'REQUEST_COOLDOWN_ACTIVE';
  end if;

  -- Alıcının məxfilik tənzimləməsi (Spec #5: everyone | teachers_only | lesson_connected | nobody)
  select coalesce(who_can_message, 'everyone') into v_who_can
    from public.chat_preferences
   where user_id = p_recipient_id;
  v_who_can := coalesce(v_who_can, 'everyone');

  if v_who_can = 'nobody' then
    raise exception 'MESSAGE_REQUEST_RESTRICTED';
  elsif v_who_can = 'teachers_only' then
    select exists (
      select 1 from public.user_skills
       where user_id = v_uid and type = 'teach' and is_active = true
    ) into v_is_teacher;
    if not coalesce(v_is_teacher, false) then
      raise exception 'MESSAGE_PRIVACY_TEACHERS_ONLY';
    end if;
  elsif v_who_can = 'lesson_connected' then
    select exists (
      select 1 from public.lesson_requests lr
       where ((lr.requester_id = v_uid and lr.teacher_id = p_recipient_id)
              or (lr.requester_id = p_recipient_id and lr.teacher_id = v_uid))
         and lr.status in ('accepted', 'completed', 'pending_review')
    ) or exists (
      select 1
        from public.group_lessons g
       where (g.teacher_id = v_uid and public.is_group_authorized_member(g.id, p_recipient_id))
          or (g.teacher_id = p_recipient_id and public.is_group_authorized_member(g.id, v_uid))
          or (public.is_group_authorized_member(g.id, v_uid) and public.is_group_authorized_member(g.id, p_recipient_id))
    ) into v_is_lesson;
    if not coalesce(v_is_lesson, false) then
      raise exception 'MESSAGE_PRIVACY_LESSON_ONLY';
    end if;
  end if;

  -- Rate limiting: 10 dəqiqədə maksimum N sorğu
  select count(*) into v_recent_reqs
    from public.message_requests
   where sender_id = v_uid
     and created_at > now() - interval '10 minutes';
  if v_recent_reqs >= v_rate_cap then
    insert into public.security_events (event_type, user_id, resource_type, details, severity)
    values ('chat_rate_limited', v_uid, 'message_request', jsonb_build_object('count_10m', v_recent_reqs), 'warning');
    raise exception 'RATE_LIMIT_EXCEEDED';
  end if;

  -- 4 dilli məzmun moderasiyası (AZ/EN/RU/TR)
  v_mod := public.moderate_text(v_clean);
  if coalesce(v_mod->>'status', 'approved') = 'rejected' then
    insert into public.security_events (event_type, user_id, resource_type, details, severity)
    values ('chat_moderation_blocked', v_uid, 'message_request',
            jsonb_build_object('reason', v_mod->>'reason', 'categories', v_mod->'categories'), 'warning');
    raise exception 'CONTENT_REJECTED';
  end if;

  insert into public.message_requests (
    sender_id, recipient_id, initial_message, status, expires_at
  ) values (
    v_uid,
    p_recipient_id,
    v_clean,
    'pending',
    now() + (public.chat_setting('request_expiry_days', 14) || ' days')::interval
  )
  returning id into v_req_id;

  perform public.notify_chat_user(p_recipient_id, v_uid, 'message_request_new', 0);

  return jsonb_build_object('ok', true, 'request_id', v_req_id);
end;
$fn$;

-- 2) respond_message_request — YALNIZ alıcı qəbul və ya rədd edə bilər (Spec #4 & #8)
create or replace function public.respond_message_request(
  p_request_id uuid,
  p_action     text
) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid        uuid := auth.uid();
  r            public.message_requests%rowtype;
  v_pair_key   text;
  v_conv_id    uuid;
  v_cooldown_h numeric;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('accept', 'decline') then raise exception 'INVALID_ACTION'; end if;

  select * into r from public.message_requests where id = p_request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  -- Sərt yoxlama: göndərən öz sorğusunu qəbul edə BİLMƏZ!
  if r.recipient_id <> v_uid then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('chat_unauthorized_attempt', v_uid, 'message_request', p_request_id::text, 'warning');
    raise exception 'FORBIDDEN';
  end if;

  if r.status <> 'pending' then
    raise exception 'REQUEST_ALREADY_HANDLED';
  end if;

  if p_action = 'decline' then
    v_cooldown_h := public.chat_setting('decline_cooldown_hours', 24);
    update public.message_requests
       set status = 'declined',
           responded_at = now(),
           cooldown_until = now() + (v_cooldown_h || ' hours')::interval
     where id = p_request_id;

    return jsonb_build_object('ok', true, 'status', 'declined');
  end if;

  -- Qəbul zamanı bloklama varsa blokla
  if public.are_users_blocked(r.sender_id, r.recipient_id) then
    raise exception 'MESSAGE_REQUEST_RESTRICTED';
  end if;

  v_pair_key := least(r.sender_id::text, r.recipient_id::text) || ':' || greatest(r.sender_id::text, r.recipient_id::text);

  insert into public.conversations (type, direct_pair_key, last_message_at, last_message_preview)
  values ('direct', v_pair_key, now(), left(r.initial_message, 120))
  on conflict (direct_pair_key) do update
    set last_message_at = now(),
        last_message_preview = left(r.initial_message, 120),
        updated_at = now()
  returning id into v_conv_id;

  insert into public.conversation_members (conversation_id, user_id, role, last_read_at)
  values
    (v_conv_id, r.sender_id, 'member', r.created_at),
    (v_conv_id, r.recipient_id, 'member', now())
  on conflict (conversation_id, user_id) do nothing;

  -- İlkin sorğu mesajını söhbət tarixçəsinə ilk mesaj olaraq əlavə et
  insert into public.messages (conversation_id, sender_id, content, message_type, created_at)
  values (v_conv_id, r.sender_id, r.initial_message, 'text', r.created_at);

  update public.message_requests
     set status = 'accepted',
         responded_at = now(),
         conversation_id = v_conv_id
   where id = p_request_id;

  perform public.notify_chat_user(r.sender_id, v_uid, 'message_request_accepted', 0);

  return jsonb_build_object('ok', true, 'status', 'accepted', 'conversation_id', v_conv_id);
end;
$fn$;

-- 3) Fərdi dərs söhbətini aç / yarat (yalnız müəllim və tələbə, accepted/completed/pending_review)
create or replace function public.open_individual_lesson_chat(p_request_id bigint)
returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid     uuid := auth.uid();
  lr        public.lesson_requests%rowtype;
  v_conv_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into lr from public.lesson_requests where id = p_request_id;
  if not found then raise exception 'NOT_FOUND'; end if;

  if v_uid not in (lr.requester_id, lr.teacher_id) then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('chat_unauthorized_attempt', v_uid, 'individual_lesson_chat', p_request_id::text, 'warning');
    raise exception 'FORBIDDEN';
  end if;

  if lr.status not in ('accepted', 'completed', 'pending_review') then
    raise exception 'LESSON_CHAT_NOT_ACTIVE';
  end if;

  insert into public.conversations (type, lesson_request_id, last_message_at)
  values ('individual_lesson', p_request_id, now())
  on conflict (lesson_request_id) do update set updated_at = public.conversations.updated_at
  returning id into v_conv_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values
    (v_conv_id, lr.teacher_id, 'teacher'),
    (v_conv_id, lr.requester_id, 'student')
  on conflict (conversation_id, user_id) do nothing;

  return v_conv_id;
end;
$fn$;

-- 4) Qrup dərsi söhbətini aç / yarat (yalnız müəllim və səlahiyyətli qrup iştirakçıları)
create or replace function public.open_group_lesson_chat(p_group_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid     uuid := auth.uid();
  g         public.group_lessons%rowtype;
  v_conv_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into g from public.group_lessons where id = p_group_id;
  if not found then raise exception 'NOT_FOUND'; end if;

  if g.status in ('draft', 'cancelled') or not public.is_group_authorized_member(p_group_id, v_uid) then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('chat_unauthorized_attempt', v_uid, 'group_lesson_chat', p_group_id::text, 'warning');
    raise exception 'FORBIDDEN';
  end if;

  insert into public.conversations (type, group_lesson_id, last_message_at)
  values ('group_lesson', p_group_id, now())
  on conflict (group_lesson_id) do update set updated_at = public.conversations.updated_at
  returning id into v_conv_id;

  -- Müəllim + bütün aktiv qeydiyyatlı/attended üzvləri sinxronlaşdır
  insert into public.conversation_members (conversation_id, user_id, role)
  values (v_conv_id, g.teacher_id, 'teacher')
  on conflict (conversation_id, user_id) do nothing;

  insert into public.conversation_members (conversation_id, user_id, role)
  select v_conv_id, gp.user_id, 'student'
    from public.group_participants gp
   where gp.group_lesson_id = p_group_id
     and gp.status in ('registered', 'attended')
  on conflict (conversation_id, user_id) do nothing;

  return v_conv_id;
end;
$fn$;

-- 5) send_chat_message — mesaj göndərmə (RLS, bloklama, rate-limit, spam və 4 dilli moderasiya)
create or replace function public.send_chat_message(
  p_conversation_id uuid,
  p_content         text
) returns public.messages
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid        uuid := auth.uid();
  v_clean      text := btrim(coalesce(p_content, ''));
  v_max_len    int  := public.chat_setting('max_message_len', 2000)::int;
  v_rate_cap   int  := public.chat_setting('max_messages_per_min', 25)::int;
  v_recent_cnt int;
  v_dup_cnt    int;
  c            public.conversations%rowtype;
  v_other_id   uuid;
  v_mod        jsonb;
  v_msg        public.messages%rowtype;
  v_rec        uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  if exists (
    select 1 from public.profiles
     where id = v_uid
       and is_suspended = true
       and (suspended_until is null or suspended_until > now())
  ) then
    raise exception 'ACCOUNT_SUSPENDED';
  end if;

  if length(v_clean) < 1 then raise exception 'MESSAGE_EMPTY'; end if;
  if length(v_clean) > v_max_len then raise exception 'MESSAGE_TOO_LONG'; end if;

  select * into c from public.conversations where id = p_conversation_id;
  if not found then raise exception 'CONVERSATION_NOT_FOUND'; end if;

  -- Qrup söhbətində sonradan qoşulmuş səlahiyyətli üzvü avtomatik conversation_members-ə əlavə et
  if c.type = 'group_lesson' and c.group_lesson_id is not null
     and public.is_group_authorized_member(c.group_lesson_id, v_uid) then
    insert into public.conversation_members (conversation_id, user_id, role)
    values (
      p_conversation_id,
      v_uid,
      case when exists (select 1 from public.group_lessons gl where gl.id = c.group_lesson_id and gl.teacher_id = v_uid)
           then 'teacher' else 'student' end
    )
    on conflict (conversation_id, user_id) do nothing;
  end if;

  if not public.is_conversation_member(p_conversation_id, v_uid) then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('chat_unauthorized_attempt', v_uid, 'conversation', p_conversation_id::text, 'warning');
    raise exception 'FORBIDDEN';
  end if;

  -- Birbaşa söhbətdə bloklama yoxlaması
  if c.type = 'direct' then
    select cm.user_id into v_other_id
      from public.conversation_members cm
     where cm.conversation_id = p_conversation_id
       and cm.user_id <> v_uid
     limit 1;

    if v_other_id is not null and public.are_users_blocked(v_uid, v_other_id) then
      raise exception 'CONVERSATION_RESTRICTED';
    end if;
  end if;

  -- Rate limit (dəqiqədə maks 25 mesaj)
  select count(*) into v_recent_cnt
    from public.messages
   where sender_id = v_uid
     and created_at > now() - interval '1 minute';
  if v_recent_cnt >= v_rate_cap then
    insert into public.security_events (event_type, user_id, resource_type, details, severity)
    values ('chat_rate_limited', v_uid, 'message', jsonb_build_object('count_1m', v_recent_cnt), 'warning');
    raise exception 'RATE_LIMIT_EXCEEDED';
  end if;

  -- Spam aşkarlanması: son 30 saniyədə eyni mətn artıq 2+ dəfə göndərilibsə blokla
  select count(*) into v_dup_cnt
    from public.messages
   where sender_id = v_uid
     and conversation_id = p_conversation_id
     and content = v_clean
     and created_at > now() - interval '30 seconds';
  if v_dup_cnt >= 2 then
    raise exception 'SPAM_DETECTED';
  end if;

  -- 4 dilli məzmun moderasiyası (AZ/EN/RU/TR)
  v_mod := public.moderate_text(v_clean);
  if coalesce(v_mod->>'status', 'approved') = 'rejected' then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, details, severity)
    values ('chat_moderation_blocked', v_uid, 'conversation', p_conversation_id::text,
            jsonb_build_object('reason', v_mod->>'reason', 'categories', v_mod->'categories'), 'warning');
    raise exception 'CONTENT_REJECTED';
  end if;

  insert into public.messages (conversation_id, sender_id, content, message_type)
  values (p_conversation_id, v_uid, v_clean, 'text')
  returning * into v_msg;

  update public.conversations
     set last_message_at = v_msg.created_at,
         last_message_preview = left(v_clean, 120),
         updated_at = v_msg.created_at
   where id = p_conversation_id;

  update public.conversation_members
     set last_read_at = v_msg.created_at
   where conversation_id = p_conversation_id and user_id = v_uid;

  -- Digər üzvlərə bildiriş (15 dəqiqəlik deduplikasiya ilə spam-sız)
  for v_rec in
    select cm.user_id
      from public.conversation_members cm
     where cm.conversation_id = p_conversation_id
       and cm.user_id <> v_uid
  loop
    perform public.notify_chat_user(
      v_rec,
      v_uid,
      case when c.type = 'direct' then 'message_new' else 'lesson_message_new' end,
      15
    );
  end loop;

  return v_msg;
end;
$fn$;

-- 5b) delete_chat_message — göndərən yalnız ÖZ mesajını silə bilir (soft delete)
create or replace function public.delete_chat_message(p_message_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  m     public.messages%rowtype;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into m from public.messages where id = p_message_id;
  if not found then raise exception 'NOT_FOUND'; end if;

  if m.sender_id <> v_uid then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('chat_unauthorized_attempt', v_uid, 'message_delete', p_message_id::text, 'warning');
    raise exception 'FORBIDDEN';
  end if;

  update public.messages
     set deleted_at = now()
   where id = p_message_id
     and deleted_at is null;
end;
$fn$;

-- 6) mark_conversation_read — oxundu statusunu yenilə
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.is_conversation_member(p_conversation_id, v_uid) then
    raise exception 'FORBIDDEN';
  end if;

  update public.conversation_members
     set last_read_at = now()
   where conversation_id = p_conversation_id
     and user_id = v_uid;
end;
$fn$;

-- 7) block_chat_user, unblock_chat_user & get_my_blocked_users (Spec #5 & #9)
create or replace function public.block_chat_user(p_target_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_target_user_id is null or p_target_user_id = v_uid then
    raise exception 'INVALID_TARGET';
  end if;

  insert into public.user_blocks (blocker_id, blocked_user_id)
  values (v_uid, p_target_user_id)
  on conflict (blocker_id, blocked_user_id) do nothing;

  -- Gözləyən sorğuları səssiz bağla
  update public.message_requests
     set status = 'declined',
         responded_at = now(),
         cooldown_until = now() + interval '365 days'
   where ((sender_id = v_uid and recipient_id = p_target_user_id)
          or (sender_id = p_target_user_id and recipient_id = v_uid))
     and status = 'pending';
end;
$fn$;

create or replace function public.unblock_chat_user(p_target_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  delete from public.user_blocks
   where blocker_id = auth.uid()
     and blocked_user_id = p_target_user_id;
end;
$fn$;

create or replace function public.get_my_blocked_users()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'blocked_user_id', b.blocked_user_id,
        'full_name', p.full_name,
        'avatar_url', p.avatar_url,
        'created_at', b.created_at
      )
      order by b.created_at desc
    )
    from public.user_blocks b
    join public.profiles p on p.id = b.blocked_user_id
    where b.blocker_id = v_uid
  ), '[]'::jsonb);
end;
$fn$;

-- 8) report_chat_message — moderasiya şikayəti (avtomatik cəza YOXDUR — Spec #9)
create or replace function public.report_chat_message(
  p_reported_user_id uuid,
  p_reason           text,
  p_description      text default null,
  p_message_id       bigint default null,
  p_request_id       uuid default null
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid   uuid := auth.uid();
  v_clean text := nullif(left(btrim(coalesce(p_description, '')), 500), '');
  v_today int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reported_user_id is null or p_reported_user_id = v_uid then
    raise exception 'INVALID_TARGET';
  end if;
  if p_reason not in ('spam', 'harassment', 'abusive_language', 'suspicious_behavior', 'other') then
    raise exception 'INVALID_REASON';
  end if;

  -- Şikayət spam-ının qarşısı (gündə maks 15 şikayət)
  select count(*) into v_today
    from public.message_reports
   where reporter_id = v_uid
     and created_at > now() - interval '24 hours';
  if v_today >= 15 then
    raise exception 'RATE_LIMIT_EXCEEDED';
  end if;

  -- p_message_id verilibsə, şikayətçinin həmin söhbətin üzvü olduğunu yoxla
  if p_message_id is not null then
    if not exists (
      select 1 from public.messages m
       where m.id = p_message_id
         and m.sender_id = p_reported_user_id
         and public.is_conversation_member(m.conversation_id, v_uid)
    ) then
      raise exception 'FORBIDDEN';
    end if;
  end if;

  -- p_request_id verilibsə, şikayətçinin həmin sorğunun tərəfi olduğunu yoxla
  if p_request_id is not null then
    if not exists (
      select 1 from public.message_requests mr
       where mr.id = p_request_id
         and (mr.recipient_id = v_uid or mr.sender_id = v_uid)
    ) then
      raise exception 'FORBIDDEN';
    end if;
  end if;

  insert into public.message_reports (
    reporter_id, reported_user_id, message_id, request_id, reason, description, status
  ) values (
    v_uid, p_reported_user_id, p_message_id, p_request_id, p_reason, v_clean, 'pending'
  );

  insert into public.security_events (
    event_type, user_id, resource_type, resource_id, details, severity
  ) values (
    'chat_message_reported',
    v_uid,
    'profile',
    p_reported_user_id::text,
    jsonb_build_object('reason', p_reason, 'message_id', p_message_id, 'request_id', p_request_id),
    'warning'
  );
end;
$fn$;

-- 9) Başqa istifadəçinin açıq profilində yalnız "Mesaj sorğusu göndərmək mümkündürmü?" statusunu
--    ifşa etmədən yoxlayan təhlükəsiz funksiya (qarşı tərəfin bloku ifşa edilmir!)
create or replace function public.get_chat_relationship_status(p_target_user_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid       uuid := auth.uid();
  v_pair_key  text;
  v_conv_id   uuid;
  v_req       record;
  v_i_blocked boolean;
  v_who_can   text;
begin
  if v_uid is null or p_target_user_id is null or v_uid = p_target_user_id then
    return jsonb_build_object('state', 'self_or_guest');
  end if;

  select exists (
    select 1 from public.user_blocks
     where blocker_id = v_uid and blocked_user_id = p_target_user_id
  ) into v_i_blocked;

  if v_i_blocked then
    return jsonb_build_object('state', 'blocked_by_me');
  end if;

  v_pair_key := least(v_uid::text, p_target_user_id::text) || ':' || greatest(v_uid::text, p_target_user_id::text);
  select id into v_conv_id
    from public.conversations
   where type = 'direct' and direct_pair_key = v_pair_key;

  if v_conv_id is not null then
    return jsonb_build_object('state', 'connected', 'conversation_id', v_conv_id);
  end if;

  select id, sender_id, status into v_req
    from public.message_requests
   where ((sender_id = v_uid and recipient_id = p_target_user_id)
          or (sender_id = p_target_user_id and recipient_id = v_uid))
     and status = 'pending'
     and expires_at > now()
   limit 1;

  if v_req.id is not null then
    return jsonb_build_object(
      'state', case when v_req.sender_id = v_uid then 'pending_outgoing' else 'pending_incoming' end,
      'request_id', v_req.id
    );
  end if;

  select coalesce(who_can_message, 'everyone') into v_who_can
    from public.chat_preferences
   where user_id = p_target_user_id;

  if coalesce(v_who_can, 'everyone') = 'nobody' then
    return jsonb_build_object('state', 'closed');
  end if;

  return jsonb_build_object('state', 'can_request');
end;
$fn$;

-- 10) get_my_conversations — sol panel və söhbət başlığı üçün vahid icmal (yalnız üzv olduğu söhbətlər)
create or replace function public.get_my_conversations()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  return coalesce((
    select jsonb_agg(item order by (item->>'last_message_at') desc nulls last)
    from (
      select jsonb_build_object(
        'id', c.id,
        'type', c.type,
        'lesson_request_id', c.lesson_request_id,
        'group_lesson_id', c.group_lesson_id,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'my_role', me.role,
        'my_last_read_at', me.last_read_at,
        'unread_count', (
          select count(*)::int
            from public.messages m
           where m.conversation_id = c.id
             and m.sender_id <> v_uid
             and m.deleted_at is null
             and m.created_at > me.last_read_at
        ),
        'peer', (
          case when c.type in ('direct', 'individual_lesson') then (
            select jsonb_build_object(
              'id', p.id,
              'full_name', p.full_name,
              'avatar_url', p.avatar_url,
              'last_read_at', cm2.last_read_at
            )
            from public.conversation_members cm2
            join public.profiles p on p.id = cm2.user_id
            where cm2.conversation_id = c.id
              and cm2.user_id <> v_uid
            limit 1
          ) else null end
        ),
        'lesson_title', (
          case
            when c.type = 'individual_lesson' then (
              select s.name
                from public.lesson_requests lr
                join public.skills s on s.id = lr.skill_id
               where lr.id = c.lesson_request_id
            )
            when c.type = 'group_lesson' then (
              select g.title
                from public.group_lessons g
               where g.id = c.group_lesson_id
            )
            else null
          end
        ),
        'group_skill_name', (
          case when c.type = 'group_lesson' then (
            select g.skill_name from public.group_lessons g where g.id = c.group_lesson_id
          ) else null end
        ),
        'member_count', (
          select count(*)::int from public.conversation_members cm3 where cm3.conversation_id = c.id
        ),
        'i_blocked_peer', (
          case when c.type = 'direct' then exists (
            select 1
              from public.conversation_members cm2
              join public.user_blocks b on b.blocker_id = v_uid and b.blocked_user_id = cm2.user_id
             where cm2.conversation_id = c.id and cm2.user_id <> v_uid
          ) else false end
        ),
        'is_restricted', (
          case when c.type = 'direct' then exists (
            select 1
              from public.conversation_members cm2
             where cm2.conversation_id = c.id
               and cm2.user_id <> v_uid
               and public.are_users_blocked(v_uid, cm2.user_id)
          ) else false end
        )
      ) as item
      from public.conversations c
      join public.conversation_members me
        on me.conversation_id = c.id and me.user_id = v_uid
      where public.is_conversation_member(c.id, v_uid)
    ) sub
  ), '[]'::jsonb);
end;
$fn$;

-- 11) get_my_message_requests — gələn və göndərilən mesaj sorğuları
create or replace function public.get_my_message_requests()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  return jsonb_build_object(
    'incoming', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'sender_id', r.sender_id,
          'sender_name', p.full_name,
          'sender_avatar', p.avatar_url,
          'initial_message', r.initial_message,
          'status', r.status,
          'created_at', r.created_at,
          'expires_at', r.expires_at
        )
        order by r.created_at desc
      )
      from public.message_requests r
      join public.profiles p on p.id = r.sender_id
      where r.recipient_id = v_uid
        and r.status = 'pending'
        and r.expires_at > now()
        and not public.are_users_blocked(v_uid, r.sender_id)
    ), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'recipient_id', r.recipient_id,
          'recipient_name', p.full_name,
          'recipient_avatar', p.avatar_url,
          'initial_message', r.initial_message,
          'status', r.status,
          'created_at', r.created_at,
          'expires_at', r.expires_at
        )
        order by r.created_at desc
      )
      from public.message_requests r
      join public.profiles p on p.id = r.recipient_id
      where r.sender_id = v_uid
        and r.status = 'pending'
        and r.expires_at > now()
    ), '[]'::jsonb)
  );
end;
$fn$;

-- 12) get_unread_chat_counts — Navbar və MobileNav üçün yüngül sayğac
create or replace function public.get_unread_chat_counts()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_unread int := 0;
  v_reqs int := 0;
begin
  if v_uid is null then
    return jsonb_build_object('unread_messages', 0, 'pending_requests', 0);
  end if;

  select coalesce(sum(cnt), 0)::int into v_unread
  from (
    select count(*) as cnt
      from public.conversation_members me
      join public.messages m on m.conversation_id = me.conversation_id
     where me.user_id = v_uid
       and public.is_conversation_member(me.conversation_id, v_uid)
       and m.sender_id <> v_uid
       and m.deleted_at is null
       and m.created_at > me.last_read_at
  ) s;

  select count(*)::int into v_reqs
    from public.message_requests r
   where r.recipient_id = v_uid
     and r.status = 'pending'
     and r.expires_at > now()
     and not public.are_users_blocked(v_uid, r.sender_id);

  return jsonb_build_object('unread_messages', v_unread, 'pending_requests', v_reqs);
end;
$fn$;

-- 13) Moderator funksiyaları: yalnız admin mesaj şikayətlərini görə və həll edə bilər (Spec #9)
create or replace function public.admin_list_message_reports(p_status text default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.profiles where id = v_uid and is_admin = true
  ) then
    raise exception 'FORBIDDEN';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', mr.id,
        'reporter_id', mr.reporter_id,
        'reporter_name', pr.full_name,
        'reported_user_id', mr.reported_user_id,
        'reported_name', pd.full_name,
        'message_id', mr.message_id,
        'message_content', m.content,
        'request_id', mr.request_id,
        'request_content', req.initial_message,
        'reason', mr.reason,
        'description', mr.description,
        'status', mr.status,
        'admin_note', mr.admin_note,
        'reviewed_at', mr.reviewed_at,
        'created_at', mr.created_at
      )
      order by mr.created_at desc
    )
    from public.message_reports mr
    left join public.profiles pr on pr.id = mr.reporter_id
    left join public.profiles pd on pd.id = mr.reported_user_id
    left join public.messages m on m.id = mr.message_id
    left join public.message_requests req on req.id = mr.request_id
    where p_status is null or p_status = 'all' or mr.status = p_status
  ), '[]'::jsonb);
end;
$fn$;

create or replace function public.admin_resolve_message_report(
  p_report_id bigint,
  p_status    text,
  p_note      text default null
) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.profiles where id = v_uid and is_admin = true
  ) then
    insert into public.security_events (event_type, user_id, resource_type, resource_id, severity)
    values ('unauthorized_admin_action', v_uid, 'message_reports', p_report_id::text, 'critical');
    raise exception 'FORBIDDEN';
  end if;

  if p_status not in ('pending', 'reviewed', 'resolved', 'dismissed') then
    raise exception 'INVALID_STATUS';
  end if;

  update public.message_reports
     set status = p_status,
         admin_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''),
         reviewed_by = v_uid,
         reviewed_at = now()
   where id = p_report_id;
end;
$fn$;

-- ---------------------------------------------------------------------
-- İcra hüquqları (anon heç bir SECURITY DEFINER çat funksiyasını çağıra bilməz!)
-- ---------------------------------------------------------------------
revoke all on function public.chat_setting(text, numeric) from public, anon, authenticated;
revoke all on function public.notify_chat_user(uuid, uuid, text, int) from public, anon, authenticated;
revoke all on function public.are_users_blocked(uuid, uuid) from public, anon, authenticated;
revoke all on function public.contains_external_link(text) from public, anon;
revoke all on function public.is_conversation_member(uuid, uuid) from public, anon;
revoke all on function public.ensure_chat_preferences() from public, anon;
revoke all on function public.update_chat_preferences(text, boolean) from public, anon;
revoke all on function public.send_message_request(uuid, text) from public, anon;
revoke all on function public.respond_message_request(uuid, text) from public, anon;
revoke all on function public.open_individual_lesson_chat(bigint) from public, anon;
revoke all on function public.open_group_lesson_chat(uuid) from public, anon;
revoke all on function public.send_chat_message(uuid, text) from public, anon;
revoke all on function public.delete_chat_message(bigint) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.block_chat_user(uuid) from public, anon;
revoke all on function public.unblock_chat_user(uuid) from public, anon;
revoke all on function public.get_my_blocked_users() from public, anon;
revoke all on function public.report_chat_message(uuid, text, text, bigint, uuid) from public, anon;
revoke all on function public.get_chat_relationship_status(uuid) from public, anon;
revoke all on function public.get_my_conversations() from public, anon;
revoke all on function public.get_my_message_requests() from public, anon;
revoke all on function public.get_unread_chat_counts() from public, anon;
revoke all on function public.admin_list_message_reports(text) from public, anon;
revoke all on function public.admin_resolve_message_report(bigint, text, text) from public, anon;
revoke all on function public.check_booking_conflict() from public, anon, authenticated;
revoke all on function public.email_is_confirmed(uuid) from public, anon;
revoke all on function public.respond_to_request(bigint, boolean) from public, anon;
revoke all on function public.get_group_room(uuid) from public, anon;

grant execute on function public.contains_external_link(text) to authenticated;
grant execute on function public.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function public.ensure_chat_preferences() to authenticated;
grant execute on function public.update_chat_preferences(text, boolean) to authenticated;
grant execute on function public.send_message_request(uuid, text) to authenticated;
grant execute on function public.respond_message_request(uuid, text) to authenticated;
grant execute on function public.open_individual_lesson_chat(bigint) to authenticated;
grant execute on function public.open_group_lesson_chat(uuid) to authenticated;
grant execute on function public.send_chat_message(uuid, text) to authenticated;
grant execute on function public.delete_chat_message(bigint) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.block_chat_user(uuid) to authenticated;
grant execute on function public.unblock_chat_user(uuid) to authenticated;
grant execute on function public.get_my_blocked_users() to authenticated;
grant execute on function public.report_chat_message(uuid, text, text, bigint, uuid) to authenticated;
grant execute on function public.get_chat_relationship_status(uuid) to authenticated;
grant execute on function public.get_my_conversations() to authenticated;
grant execute on function public.get_my_message_requests() to authenticated;
grant execute on function public.get_unread_chat_counts() to authenticated;
grant execute on function public.admin_list_message_reports(text) to authenticated;
grant execute on function public.admin_resolve_message_report(bigint, text, text) to authenticated;
grant execute on function public.email_is_confirmed(uuid) to authenticated;
grant execute on function public.respond_to_request(bigint, boolean) to authenticated;
revoke all on table
  public.chat_preferences,
  public.user_blocks,
  public.conversations,
  public.conversation_members,
  public.messages,
  public.message_requests,
  public.message_reports
from anon;

grant execute on function public.get_group_room(uuid) to authenticated;

commit;

-- =====================================================================
-- HİSSƏ E: SUPABASE REALTIME PUBLICATION (idempotent) + SCHEMA RELOAD
-- =====================================================================
do $rt$
declare
  tbl text;
begin
  foreach tbl in array array['messages', 'conversations', 'conversation_members', 'message_requests'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$rt$;

notify pgrst, 'reload schema';
