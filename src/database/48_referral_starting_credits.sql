-- =====================================================================
-- Of Course — 48_referral_starting_credits.sql
-- BÖYÜMƏ (Faza 14 + Growth):
--   1) Referal sistemi: hər profildə unikal referral_code; dost kodla
--      qeydiyyatdan keçəndə +1 bonus kredit (referal tipi 01-dən hazır idi)
--   2) 3 başlanğıc krediti PROFİL TAMAMLANMAYA bağlanır:
--      avatar + bio + ən az 1 "Öyrədə bilərəm" bacarığı → claim_starting_credits
--   3) handle_new_user yenilənir: kredit 0 ilə başlayır (razılıq məntiqi
--      37 versiyasından TAM saxlanılır)
--   4) notifications tipinə referral_bonus əlavə olunur
-- Mövcud istifadəçilər itirmir: signup_bonus əməliyyatı olanlar
-- starting_credits_granted=true backfill olunur.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) profiles — referal + başlanğıc kredit sütunları
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists referral_code text,
  add column if not exists referred_by uuid references public.profiles(id) on delete set null,
  add column if not exists referral_credits_granted boolean not null default false,
  add column if not exists starting_credits_granted boolean not null default false;

-- Unikal kodlar — mövcud istifadəçilər üçün backfill (toqquşmasız)
do $$
declare
  r record;
  v_code text;
begin
  for r in select id from public.profiles where referral_code is null loop
    loop
      v_code := upper(substr(md5(random()::text || r.id::text || clock_timestamp()::text), 1, 8));
      begin
        update public.profiles set referral_code = v_code where id = r.id;
        exit;
      exception when unique_violation then
        -- kod toqquşdu — yenidən cəhd et
      end;
    end loop;
  end loop;
end $$;

create unique index if not exists profiles_referral_code_idx
  on public.profiles (referral_code) where referral_code is not null;

-- Mövcud istifadəçilər (3 krediti artıq almışlar) — flag backfill
update public.profiles p
   set starting_credits_granted = true
 where exists (
   select 1 from public.credit_transactions ct
    where ct.user_id = p.id and ct.type = 'signup_bonus'
 );

-- ---------------------------------------------------------------------
-- 2) notifications tip genişlənməsi (41 listinin strict superset-i)
-- ---------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in (
    'lesson_request', 'lesson_accepted', 'lesson_rejected', 'lesson_cancelled',
    'lesson_started', 'participant_joined',
    'lesson_reminder_24h', 'lesson_reminder_1h', 'lesson_reminder_10min',
    'skill_proposal_new', 'skill_proposal_approved', 'skill_proposal_rejected',
    'achievement_earned', 'goal_completed',
    'bilo_question_new', 'bilo_question_answered',
    'referral_bonus', 'starting_credits'
  ));

-- ---------------------------------------------------------------------
-- 3) claim_referral — kodla gələn yeni istifadəçi tərəfindən çağırılır
--    * öz kodu → rədd; artıq referal almış → rədd
--    * REFERER +1 kredit (credit_transactions 'referral')
-- ---------------------------------------------------------------------
create or replace function public.claim_referral(p_code text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid;
  v_referrer uuid;
  v_name text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select id, full_name into v_referrer, v_name
    from public.profiles
   where referral_code = upper(btrim(p_code))
     and id <> v_uid
   limit 1;

  if v_referrer is null then
    return false; -- kod tapılmadı / öz kodudur
  end if;

  -- Atomik tələb: referred_by boş olan sətirə yazılır (iki dəfə alına bilməz)
  update public.profiles
     set referred_by = v_referrer,
         referral_credits_granted = true
   where id = v_uid
     and referred_by is null
     and referral_credits_granted = false;

  if not found then
    return false;
  end if;

  -- Referer-ə +1 kredit
  update public.profiles
     set credit_balance = credit_balance + 1
   where id = v_referrer;

  insert into public.credit_transactions (user_id, amount, type, note)
  values (v_referrer, 1, 'referral', 'Dəvət bonusu — dostun platformaya qoşuldu');

  insert into public.notifications (user_id, type)
  values (v_referrer, 'referral_bonus');

  return true;
end;
$function$;

grant execute on function public.claim_referral(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4) handle_new_user — 37 razılıq məntiqi TAM saxlanılır,
--    kredit 0 ilə başlayır (signup_bonus yoxdur — claim ilə verilir)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_consent jsonb;
  v_docs    jsonb;
  v_doc     jsonb;
  v_code    text;
  v_code_ok boolean := false;
begin
  insert into public.profiles (id, full_name, credit_balance, starting_credits_granted)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 0, false);

  -- Referal kodu — hər yeni istifadəçiyə unikal 8 simvollu kod (toqquşmasız)
  for i in 1..10 loop
    v_code := upper(substr(md5(new.id::text || clock_timestamp()::text || i::text), 1, 8));
    begin
      update public.profiles
         set referral_code = v_code
       where id = new.id and referral_code is null;
      if found then v_code_ok := true; end if;
      exit when v_code_ok;
    exception when unique_violation then
      -- kod toqquşdu — növbəti iterasiya
    end;
  end loop;

  -- Hüquqi razılıq cütlüyü (26 — user_legal_consents, uyğunluq üçün qalır)
  v_consent := new.raw_user_meta_data->'legal_consent';
  if v_consent is not null
     and v_consent->>'terms_version' is not null
     and v_consent->>'privacy_version' is not null then
    insert into public.user_legal_consents
      (user_id, terms_version, privacy_version, document_language, accepted_at, consent_status)
    values
      (new.id,
       v_consent->>'terms_version',
       v_consent->>'privacy_version',
       coalesce(v_consent->>'language', 'az'),
       coalesce((v_consent->>'accepted_at')::timestamptz, now()),
       'accepted')
    on conflict (user_id, terms_version, privacy_version) do nothing;
  end if;

  -- Sənəd başına razılıqlar (37 — document_consents)
  v_docs := new.raw_user_meta_data->'document_consents';
  if v_docs is not null and jsonb_typeof(v_docs) = 'array' then
    for v_doc in select * from jsonb_array_elements(v_docs) loop
      if v_doc->>'type' is not null and v_doc->>'version' is not null then
        insert into public.document_consents
          (user_id, document_type, document_version, accepted_at, consent_status)
        values
          (new.id,
           v_doc->>'type',
           v_doc->>'version',
           coalesce((v_doc->>'accepted_at')::timestamptz, now()),
           'accepted')
        on conflict (user_id, document_type, document_version) do nothing;
      end if;
    end loop;
  end if;

  return new;
end;
$function$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 5) claim_starting_credits — profil tamamlanıbsa 3 kredit
--    Şərtlər: avatar + bio + ən az 1 AKTİV "teach" bacarığı
--    (is_active sütunu yoxdursa — 22 miqrasiyası işlədilməyibsə —
--     bütün teach bacarıqları hesablanır; səhifə qırılmır)
-- ---------------------------------------------------------------------
create or replace function public.claim_starting_credits()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid;
  v_avatar text;
  v_bio text;
  v_teach_count int;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select avatar_url, bio into v_avatar, v_bio
    from public.profiles where id = v_uid for update;

  if not found then
    raise exception 'Profil tapılmadı';
  end if;

  select count(*) into v_teach_count
    from public.user_skills
   where user_id = v_uid
     and type = 'teach'
     and coalesce(is_active, true);

  if v_avatar is null or coalesce(btrim(coalesce(v_bio, '')), '') = ''
     or v_teach_count < 1 then
    raise exception 'PROFILE_INCOMPLETE';
  end if;

  update public.profiles
     set credit_balance = credit_balance + 3,
         starting_credits_granted = true
   where id = v_uid
     and starting_credits_granted = false;

  if not found then
    return false; -- artıq almışdır
  end if;

  insert into public.credit_transactions (user_id, amount, type, note)
  values (v_uid, 3, 'signup_bonus', 'Başlanğıc krediti — profil tamamlandı');

  insert into public.notifications (user_id, type)
  values (v_uid, 'starting_credits');

  return true;
end;
$function$;

grant execute on function public.claim_starting_credits() to authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   select referral_code is not null as has_code, count(*)
--     from public.profiles group by 1;                       -- hamısı kodlu
--   select pg_get_functiondef('public.handle_new_user()'::regprocedure);
--   -- Yeni user → credit_balance=0; claim → 3
-- =====================================================================
