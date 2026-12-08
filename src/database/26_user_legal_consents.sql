-- =====================================================================
-- Of Course — 26_user_legal_consents.sql
-- Qeydiyyat hüquqi razılığı (Feature 3 — Legal Consent & Terms)
--
-- ADDITIVE migration: mövcud cədvəllərə toxunmur, yalnız YENİ cədvəl
-- yaradır və handle_new_user funksiyasını razılıq qeydi ilə genişləndirir.
--
-- Komponentlər:
--   1. user_legal_consents cədvəli (append-only tarixçə — versiyalara görə)
--   2. RLS: istifadəçi yalnız ÖZ razılığını görə və YARADA bilər
--      (update/delete polisaları QƏSDƏN yoxdur — tarixçə dəyişilməz)
--   3. handle_new_user: qeydiyyat metadata-sında gələn razılığı DB-yə yazır
--      (e-poçt təsdiqi gözləyərkən belə razılıq qeydə alınır)
--
-- Versiya strategiyası:
--   terms_version + privacy_version cütlüyü üçün istifadəçi başına bir sətir.
--   Sənədlər yenilənəndə yeni versiya nömrəsi ilə YENİ sətir yaranır —
--   köhnə qeydlər heç vaxt üzərinə yazılmır.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) Cədvəl
-- ---------------------------------------------------------------------
create table if not exists public.user_legal_consents (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  terms_version     text not null,
  privacy_version   text not null,
  accepted_at       timestamptz not null default now(),
  document_language text not null default 'az',
  consent_status    text not null default 'accepted'
                    check (consent_status in ('accepted', 'declined')),
  created_at        timestamptz not null default now()
);

-- Eyni versiya cütlüyü üçün təkrar qeyd olmasın (idempotent insert)
create unique index if not exists user_legal_consents_unique
  on public.user_legal_consents (user_id, terms_version, privacy_version);

create index if not exists user_legal_consents_user_idx
  on public.user_legal_consents (user_id, accepted_at desc);

-- ---------------------------------------------------------------------
-- 2) RLS — yalnız öz razılıqları
-- ---------------------------------------------------------------------
alter table public.user_legal_consents enable row level security;

drop policy if exists "legal_consents_select_own" on public.user_legal_consents;
create policy "legal_consents_select_own" on public.user_legal_consents
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "legal_consents_insert_own" on public.user_legal_consents;
create policy "legal_consents_insert_own" on public.user_legal_consents
  for insert to authenticated
  with check (user_id = auth.uid());

-- UPDATE və DELETE polisaları QƏSDƏN yoxdur:
-- - razılıq tarixçəsi append-only-dir, client dəyişə/silə bilməz
-- - başqasının adına razılıq yarada bilməz (with check user_id = auth.uid())

revoke all on public.user_legal_consents from anon, authenticated;
grant select, insert on public.user_legal_consents to authenticated;

-- ---------------------------------------------------------------------
-- 3) handle_new_user — qeydiyyat metadata-sından razılığı DB-yə yaz
--
--    Register.tsx signUp(options.data.legal_consent) göndərir:
--      { terms_version, privacy_version, language, accepted_at }
--    E-poçt təsdiqi rejimində belə (sessiyasız qeydiyyat) razılıq
--    DB-də saxlanılır, çünki trigger auth.users INSERT-i ilə işləyir.
--    Metadata yoxdursa (köhnə qeydiyyatlar / konsentsiz yaradılma) —
--    səssizcə ötürülür, heç nə yazılmır.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_consent jsonb;
begin
  insert into public.profiles (id, full_name, credit_balance)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 3);

  insert into public.credit_transactions (user_id, amount, type, note)
  values (new.id, 3, 'signup_bonus', 'Başlanğıc krediti');

  -- Hüquqi razılıq (Feature 3): qeydiyyat zamanı göndərilən metadata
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
--   select * from pg_policies where tablename='user_legal_consents';
--   select pg_get_functiondef('public.handle_new_user()'::regprocedure);
-- =====================================================================
