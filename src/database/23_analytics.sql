-- =====================================================================
-- Of Course — 23_analytics.sql
-- İNKiŞAF PLANI IX: Analitika və istifadəçi davranışının izlənməsi
--
-- Hadisələr (plan IX cədvəli):
--   sign_up, skill_search, lesson_request, lesson_complete,
--   subscription_purchase, calendar_add
--
-- Məxfilik (plan IX): yalnız hadisə adı + ümumi metadata saxlanılır;
-- telefon, e-poçt və digər şəxsi məlumatlar analitikaya ötürülmür.
--
-- Həll:
--   1. app_events cədvəli + RLS
--   2. log_app_event RPC — istifadəçi öz hadisəsini yaza bilər
--   3. lesson_requests trigger — dərs tamamlananda server tərəfindən
--      hər iki iştirakçı üçün lesson_complete hadisəsi yazılır
--
-- İşlədilmə: Supabase Dashboard → SQL Editor → yapıştır → Run.
-- Təkrar işlətmək təhlükəsizdir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) app_events cədvəli
-- ---------------------------------------------------------------------
create table if not exists public.app_events (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete set null,
  event_name text not null check (event_name in (
    'sign_up',
    'skill_search',
    'lesson_request',
    'lesson_complete',
    'subscription_purchase',
    'calendar_add'
  )),
  metadata   jsonb,
  created_at timestamptz not null default now()
);

create index if not exists app_events_name_idx on public.app_events (event_name, created_at desc);
create index if not exists app_events_user_idx on public.app_events (user_id, created_at desc);

alter table public.app_events enable row level security;

-- Oxuma: istifadəçi öz hadisələrini, admin hamısını görə bilər
drop policy if exists "events_select_own" on public.app_events;
create policy "events_select_own" on public.app_events
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "events_select_admin" on public.app_events;
create policy "events_select_admin" on public.app_events
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
       where p.id = auth.uid()
         and coalesce(p.is_admin, false)
    )
  );

-- Birbaşa INSERT qadağandır — yalnız RPC ilə yazılır
revoke all on public.app_events from anon, authenticated;
grant select on public.app_events to authenticated;

-- ---------------------------------------------------------------------
-- 2) log_app_event RPC — client-dan hadisə yazmaq üçün
-- ---------------------------------------------------------------------
create or replace function public.log_app_event(
  p_event_name text,
  p_metadata jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Sürət limiti: 1 istifadəçi üçün dəqiqədə 30 hadisə (spam qorunması)
  if (
    select count(*)
      from public.app_events
     where user_id = auth.uid()
       and created_at > now() - interval '1 minute'
  ) >= 30 then
    return;  -- limiti aşmışsa səssizcə keç
  end if;

  insert into public.app_events (user_id, event_name, metadata)
  values (auth.uid(), p_event_name, p_metadata)
  on conflict do nothing;
exception
  when check_violation then
    return;  -- naməlum hadisə adı — səssizcə keç
  when others then
    return;  -- analitika heç vaxt istifadəçi axınını pozmur
end;
$function$;

revoke all on function public.log_app_event(text, jsonb) from public, anon;
grant execute on function public.log_app_event(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 3) lesson_complete hadisəsi — server tərəfi trigger
-- ---------------------------------------------------------------------
create or replace function public.log_lesson_complete_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'completed' and coalesce(old.status, '') <> 'completed' then
    insert into public.app_events (user_id, event_name, metadata)
    values (new.requester_id, 'lesson_complete',
            jsonb_build_object('lesson_id', new.id, 'role', 'student')),
           (new.teacher_id, 'lesson_complete',
            jsonb_build_object('lesson_id', new.id, 'role', 'teacher'));
  end if;

  return null;  -- AFTER trigger
end;
$function$;

drop trigger if exists trg_log_lesson_complete on public.lesson_requests;
create trigger trg_log_lesson_complete
  after update of status on public.lesson_requests
  for each row
  execute function public.log_lesson_complete_events();

commit;
