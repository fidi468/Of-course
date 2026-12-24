-- =====================================================================
-- Of Course — 54_social_login_name_fix.sql
-- SOSİAL GİRİŞ (GOOGLE / FACEBOOK) DÜZƏLİŞİ — "Database error saving new user"
--
-- PROBLEM (canlı mühitdə təsdiqlənib):
--   Google/Facebook ilə İLK dəfə daxil olan istifadəçi login səhifəsinə
--   geri qayıdırdı. Səbəb: GoTrue auth.users INSERT-i `handle_new_user`
--   trigger-ini işə salır; trigger provayderdən gələn XAM adı
--   (raw_user_meta_data->>'full_name') profiles.cədvəlinə yazır.
--   `guard_profile_name` (45) BEFORE INSERT trigger-i isə reallıqdakı
--   provayder adlarının bir hissəsini RƏDD edir:
--     - TAM BÖYÜK hərflə yazılmış Google adları   → format:caps
--     - rəqəm/simvol daşıyan Facebook adları      → format:chars
--     - 1 simvolluk adlar                         → format:too_short
--   Rədd → exception → auth.users INSERT rollback → GoTrue 500 →
--   callback app-ə `?error=server_error&error_description=Database error
--   saving new user` ilə qayıdır → istifadəçi login səhifəsində "yalnız"
--   qalır. (E-poçt qeydiyyatı Register.tsx-də önbaxışı RPC ilə yoxlanır —
--   bu səbəbdən e-poçt axını işləyirdi, yalnız sosial giriş partlayırdı.)
--
-- HƏLL:
--   1) sanitize_signup_name(text) — provayder adını qaydalara uyğunlaşdırır:
--        - qaydalara uyğun ad TOXUNULMADAN saxlanılır
--        - TAM BÖYÜK adlar → söz-başı böyüyə salınır ("FIDAN M." → "Fidan M.")
--        - rəqəm/emoji/simvollar silinir, çoxlu boşluqlar yığılır
--        - maksimum 4 söz saxlanılır
--        - nəticə yenə qaydalara uyğun deyilsə → BOŞ ad ("")
--          (guard boş adı icazə verir — qeydiyyat HEÇ VAXT partlamır;
--           istifadəçi adını sonra Profildə təyin edə bilər)
--   2) handle_new_user — ad sanitizasiyadan SONRA yazılır; dəyişən adlar
--      security_events-a best-effort audit edilir (social_name_sanitized).
--      Qalan məntiq (referal kodu, razılıqlar) 48 versiyası ilə EYNİDİR.
--   3) security_events event_type CHECK — + 'social_name_sanitized'
--
-- TƏTBİQ: Supabase Dashboard → SQL Editor → tam faylı işlət (idempotent).
-- TƏHLÜKƏSİZLİK: e-poçt qeydiyyatı davranışı DƏYİŞMƏZ (adlar artıq
--   ön-yoxlamadan keçir); yalnız provayderdən gələn xam adlar təsir edir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) security_events event_type CHECK — 1 yeni hadisə
-- ---------------------------------------------------------------------
alter table public.security_events
  drop constraint if exists security_events_event_type_check;

alter table public.security_events
  add constraint security_events_event_type_check check (event_type = ANY (ARRAY[
    -- migration 11 (audit log)
    'login_failed','login_success','registration_failed','registration_success',
    'password_reset_requested','lesson_request_blocked','unauthorized_room_access',
    'lesson_complete_failed','duplicate_complete_attempt','credit_transfer_blocked',
    'insufficient_credits','unauthorized_profile_update','unauthorized_admin_action',
    'trust_level_change_blocked','captcha_failed','captcha_bypass_attempt',
    'rate_limit_exceeded','suspended_user_action',
    -- migration 35/36/38 (telefon təsdiqi, admin çıxışı, PDF)
    'phone_otp_failed','phone_verification_blocked','unauthorized_phone_access',
    'malicious_file_blocked',
    -- migration 42 (məzmun moderasiyası)
    'feedback_moderation_action','content_moderation_action','avatar_moderation_action',
    -- migration 45 (ad moderasiyası)
    'name_rejected','name_admin_rename','name_remediated',
    -- migration 54 (sosial giriş ad sanitizasiyası) — YENİ
    'social_name_sanitized'
  ]));

-- ---------------------------------------------------------------------
-- 2) sanitize_signup_name — provayder adını qaydalara uyğunlaşdır
--
--    QAYTARIR: text — ya olduğu kimi (uyğundursa), ya sanitizə olunmuş
--    variant, ya da '' (heç nə uyğun gəlmirsə).
--    YOXLAYICI: public.validate_display_name (45) — canlı DB-də mövcud.
-- ---------------------------------------------------------------------
create or replace function public.sanitize_signup_name(p_name text)
returns text
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_raw text;
  v_s   text;
begin
  v_raw := btrim(coalesce(p_name, ''));
  if v_raw = '' then
    return '';
  end if;

  -- a) artıq bütün qaydalara uyğundur (format + moderasiya) → toxunma
  if coalesce(public.validate_display_name(v_raw) ->> 'status', 'rejected')
     = 'approved' then
    return v_raw;
  end if;

  -- b) sanitizasiya — validator-un icazə verdikləri SAXLANILIR:
  --    hərflər (latın + kiril + AZ xüsusi hərfləri), boşluq, icazəli
  --    punktuasiya (' ’ - . — O'Brien, Jean-Luc qorunur);
  --    RƏQƏM/emoji/digər simvollar silinir
  v_s := replace(v_raw, '’', '''');
  v_s := regexp_replace(v_s, '[^A-Za-zÀ-ÿĀ-ſƀ-ɏɐ-ʯЀ-ӿ'' .\-]', '', 'g');
  v_s := btrim(regexp_replace(v_s, '\s+', ' ', 'g'));

  if v_s <> '' then
    -- c) validator-un BÖYÜK-hərf qaydasını (≥3 hərf, 90%+ böyük) pozan
    --    sözlər söz-başı böyüyə salınır (Google caps hesabları).
    --    Qarışıq ("McDonald", "İsabella") və kiçik hərflər TOXUNULMUR.
    v_s := (
      select string_agg(
        case
          when length(regexp_replace(w, '[^A-Za-zÀ-ÿĀ-ſƀ-ɏɐ-ʯЀ-ӿ]', '', 'g')) >= 3
               and length(regexp_replace(w, '[^A-Za-zÀ-ÿĀ-ſƀ-ɏɐ-ʯЀ-ӿ]', '', 'g')) > 0
               and length(regexp_replace(w, '[^A-ZÀ-ÞЀ-ЯƏİĞŞ]', '', 'g'))::numeric
                   / length(regexp_replace(w, '[^A-Za-zÀ-ÿĀ-ſƀ-ɏɐ-ʯЀ-ӿ]', '', 'g')) >= 0.9
            then initcap(lower(w))
          else w
        end,
        ' ' order by ord)
      from unnest(string_to_array(v_s, ' ')) with ordinality as t(w, ord)
    );

    -- d) maksimum 4 söz (ad, ata adı, soyad, qısaltma)
    v_s := btrim((
      select string_agg(w, ' ')
      from (
        select w from unnest(string_to_array(v_s, ' ')) with ordinality as t(w, ord)
        order by ord limit 4
      ) k
    ));
  end if;

  -- e) yekun qapı — sanitizə olunmuş variant da qaydalara uyğun deyilsə
  --    BOŞ ad: guard_profile_name boş adı buraxır → qeydiyyat partlamır
  if v_s <> ''
     and coalesce(public.validate_display_name(v_s) ->> 'status', 'rejected')
         = 'approved' then
    return v_s;
  end if;

  return '';
end;
$function$;

-- ---------------------------------------------------------------------
-- 3) handle_new_user — 48 versiyası + ad sanitizasiyası + audit
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_consent  jsonb;
  v_docs     jsonb;
  v_doc      jsonb;
  v_code     text;
  v_code_ok  boolean := false;
  v_raw_name text;
  v_name     text;
begin
  -- Provayder (Google/Facebook) adı sanitizasiya olunur — guard_profile_name
  -- rədd etdiyi ad qeydiyyatı rollback etməsin. E-poçt qeydiyyatında ad
  -- Register.tsx ön-yoxlamasından keçir → sanitize DƏYİŞMƏZ (no-op).
  v_raw_name := btrim(coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    ''));
  v_name := public.sanitize_signup_name(v_raw_name);

  insert into public.profiles (id, full_name, credit_balance, starting_credits_granted)
  values (new.id, v_name, 0, false);

  -- Ad dəyişdirilibsə — best-effort audit (xəta qeydiyyatı bloklamamalıdır)
  if v_raw_name <> '' and v_name <> v_raw_name then
    begin
      insert into public.security_events (event_type, user_id, resource_type,
                                          resource_id, details, severity)
      values (
        'social_name_sanitized',
        new.id,
        'profile',
        new.id::text,
        jsonb_build_object(
          'attempted_name', left(v_raw_name, 80),
          'stored_name',    left(v_name, 80)
        ),
        'info'
      );
    exception when others then
      null; -- audit xətası əsas əməliyyatı bloklamamalıdır
    end;
  end if;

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

commit;

-- YOXLAMA (SQL Editor):
--   select public.sanitize_signup_name('FIDAN MEMMEDOVA');  -- → Fidan Memmedova
--   select public.sanitize_signup_name('Aydan 2005');       -- → Aydan
--   select public.sanitize_signup_name('Fidan Memmedova');  -- → dəyişmir
--   select public.sanitize_signup_name('A');                -- → ''
