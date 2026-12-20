-- =====================================================================
-- Of Course — 37_consent_documents.sql
-- Hüquqi sənəd razılıqları (sənəd başına / versiyalı), dərs otağı
-- xəbərdarlığı təsdiqi və cookie razılıq qeydləri.
--
-- ADDITIVE: user_legal_consents (26) saxlanılır və tarixçə kimi işləyir.
-- Yeni prinsip: hər sənəd AYRI versiyası ilə document_consents-də qeyd
-- olunur → sənədlərdən biri dəyişəndə YALNIZ həmin sənəd üçün yenidən
-- razılıq tələb olunur.
--
-- Komponentlər:
--   1. document_versions — hər sənədin cari versiyası (informasiya üçün;
--      mənbə: src/lib/legal.ts — frontend konstantu ilə sinxron saxlanılır)
--   2. document_consents — User ID, document type, version, timestamp,
--      status (append-only, RLS: yalnız öz razılığı)
--   3. classroom_acknowledgments — dərs otağı xəbərdarlığının versiyası
--      və təsdiq vaxtı
--   4. cookie_consents — cookie razılığının vaxtı, versiyası və seçilmiş
--      kateqoriyaları (istifadəçi dəyişə bilər → upsert)
--   5. handle_new_user genişlənməsi — qeydiyyat metadata-sından
--      document_consents qeydləri (e-poçt təsdiqi gözləyən axında belə)
--
-- Frontend versiya mənbəyi: src/lib/legal.ts
--   terms=1.1, privacy=1.1, community_guidelines=1.0
--   cookie_policy=1.0, reporting_safety=1.0, copyright=1.0
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) document_versions
-- ---------------------------------------------------------------------
create table if not exists public.document_versions (
  document_type   text primary key check (document_type in
    ('terms', 'privacy', 'cookie_policy', 'community_guidelines',
     'reporting_safety', 'copyright')),
  current_version text not null,
  updated_at      timestamptz not null default now()
);

insert into public.document_versions (document_type, current_version) values
  ('terms',               '1.1'),
  ('privacy',             '1.1'),
  ('cookie_policy',       '1.0'),
  ('community_guidelines','1.0'),
  ('reporting_safety',    '1.0'),
  ('copyright',           '1.0')
on conflict (document_type) do update
  set current_version = excluded.current_version,
      updated_at = now();

-- Versiya cədvəli hər kəs üçün oxunabilirdir (mətnlərin özü frontend-dədir,
-- burada yalnız versiya nömrələri var — məxfilik daşıymır)
alter table public.document_versions enable row level security;

drop policy if exists "document_versions_select_all" on public.document_versions;
create policy "document_versions_select_all" on public.document_versions
  for select to authenticated using (true);

revoke all on public.document_versions from anon, authenticated;
grant select on public.document_versions to authenticated;

-- ---------------------------------------------------------------------
-- 2) document_consents — sənəd başına razılıq tarixçəsi
-- ---------------------------------------------------------------------
create table if not exists public.document_consents (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  document_type     text not null,
  document_version  text not null,
  accepted_at       timestamptz not null default now(),
  consent_status    text not null default 'accepted'
                    check (consent_status in ('accepted', 'declined')),
  created_at        timestamptz not null default now(),
  unique (user_id, document_type, document_version)
);

create index if not exists document_consents_user_idx
  on public.document_consents (user_id, accepted_at desc);

alter table public.document_consents enable row level security;

drop policy if exists "document_consents_select_own" on public.document_consents;
create policy "document_consents_select_own" on public.document_consents
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "document_consents_insert_own" on public.document_consents;
create policy "document_consents_insert_own" on public.document_consents
  for insert to authenticated
  with check (user_id = auth.uid());

-- UPDATE/DELETE QƏSDƏN yoxdur — razılıq tarixçəsi append-only (26 pattern)

revoke all on public.document_consents from anon, authenticated;
grant select, insert on public.document_consents to authenticated;

-- ---------------------------------------------------------------------
-- 3) classroom_acknowledgments — dərs otağı xəbərdarlığı təsdiqi
--    Versiya + təsdiq vaxtı saxlanılır; xəbərdarlıq mətni dəyişəndə
--    yeni versiya ilə yenidən təsdiq tələb olunur.
-- ---------------------------------------------------------------------
create table if not exists public.classroom_acknowledgments (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  notice_version   text not null,
  acknowledged_at  timestamptz not null default now(),
  unique (user_id, notice_version)
);

alter table public.classroom_acknowledgments enable row level security;

drop policy if exists "classroom_acks_select_own" on public.classroom_acknowledgments;
create policy "classroom_acks_select_own" on public.classroom_acknowledgments
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "classroom_acks_insert_own" on public.classroom_acknowledgments;
create policy "classroom_acks_insert_own" on public.classroom_acknowledgments
  for insert to authenticated
  with check (user_id = auth.uid());

revoke all on public.classroom_acknowledgments from anon, authenticated;
grant select, insert on public.classroom_acknowledgments to authenticated;

-- ---------------------------------------------------------------------
-- 4) cookie_consents — razılığın vaxtı, versiyası və kateqoriyaları
--    İstifadəçi seçimini sonradan dəyişə bildiyi üçün upsert mümkündür.
--    (Qonaq istifadəçinin razılığı yalnız brauzerin localStorage-ında
--     saxlanılır — DB-yə yalnız giriş etmiş istifadəçi üçün yazılır.)
-- ---------------------------------------------------------------------
create table if not exists public.cookie_consents (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  consent_version  text not null,
  categories       jsonb not null,
  decided_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, consent_version),
  check (categories ? 'essential' and categories ? 'functional' and categories ? 'analytics')
);

alter table public.cookie_consents enable row level security;

drop policy if exists "cookie_consents_select_own" on public.cookie_consents;
create policy "cookie_consents_select_own" on public.cookie_consents
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "cookie_consents_insert_own" on public.cookie_consents;
create policy "cookie_consents_insert_own" on public.cookie_consents
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "cookie_consents_update_own" on public.cookie_consents;
create policy "cookie_consents_update_own" on public.cookie_consents
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.cookie_consents from anon, authenticated;
grant select, insert, update on public.cookie_consents to authenticated;

-- ---------------------------------------------------------------------
-- 5) handle_new_user — qeydiyyat metadata-sından document_consents
--    Register.tsx signUp(options.data.document_consents) göndərir:
--      [{ type: 'terms', version: '1.1' }, ... ]
--    E-poçt təsdiqi rejimində belə (sessiyasız qeydiyyat) razılıq
--    DB-də qeyd olunur — trigger auth.users INSERT ilə işləyir (26 pattern).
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
begin
  insert into public.profiles (id, full_name, credit_balance)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 3);

  insert into public.credit_transactions (user_id, amount, type, note)
  values (new.id, 3, 'signup_bonus', 'Başlanğıc krediti');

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

commit;

-- =====================================================================
-- Doğrulama:
--   select * from document_versions order by document_type;
--   select * from pg_policies where tablename in
--     ('document_consents','classroom_acknowledgments','cookie_consents');
--   select pg_get_functiondef('public.handle_new_user()'::regprocedure);
-- =====================================================================
