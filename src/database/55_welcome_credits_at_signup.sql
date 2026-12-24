-- =====================================================================
-- Of Course — 55_welcome_credits_at_signup.sql
-- BUG DÜZƏLİŞİ: yeni istifadəçiyə qeydiyyatda +3 başlanğıc krediti
-- (istiqamət: platforma sahibinin tapşırığı — "yeni giriş zamanı +3
--  kredit vermir"; SEO vədi: "Start free with 3 welcome credits")
--
-- PROBLEM:
--   48-ci miqrasiya başlanğıc kreditlərini PROFİL TAMAMLANMASINA bağladı
--   (claim-gate: avatar + bio + ≥1 öyrətmə bacarığı → claim_starting_
--   credits RPC). Bu BİLƏRKDƏN edilmiş Growth dizaynı idi, amma sahib
--   bunu bug kimi qeyd etdi: qeydiyyatdan dərhal sonra balans 0 görünür.
--
-- HƏLL:
--   handle_new_user qeydiyyat ANINDA +3 kredit verir:
--     - profiles: credit_balance=3, starting_credits_granted=true
--     - credit_transactions: signup_bonus qeydi (Wallet tarixçəsi)
--     - notifications: 'starting_credits' bildirişi
--   StartingCreditsBanner (48-in frontend hissəsi) zərərsiz qalır:
--   granted=true olduqda banner heç vaxt göstərilmir; claim_starting_
--   credits RPC-si saxlanılır (idempotent — granted=true olanlara false
--   qaytarır, ikili veriş mümkün deyil).
--
-- MÜHÜM — 54 İLƏ UYĞUNLUQ:
--   Bu fayl 54-cü miqrasiyanın handle_new_user versiyasını ƏSAS götürür
--   (sosial giriş ad sanitizasiyası + social_name_sanitized auditi +
--   referal kodu + razılıqlar) və YALNIZ kredit hissəsini dəyişir.
--   54-ü tətbiq etdikdən SONRA icra edin (bu fayl onu əvəz edir).
--
-- QEYD: Bu miqrasiya 2026-12-24-də canlı bazaya tətbiq edilib
-- (əvvəl 46 nömrəsi ilə); nömrə toqquşmasına görə 55-ə keçirilib.
-- =====================================================================

-- 1) handle_new_user — 54 versiyası (sanitizasiya + audit) + dərhal +3
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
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
  values (new.id, v_name, 3, true);

  -- Başlanğıc krediti — dərhal: əməliyyat tarixçəsi + bildiriş
  insert into public.credit_transactions (user_id, amount, type, note)
  values (new.id, 3, 'signup_bonus', 'Başlanğıc krediti');

  insert into public.notifications (user_id, type)
  values (new.id, 'starting_credits');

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

-- 2) Remedia — claim-gate dövründə (48→55 arası) qeydiyyatdan keçib
--    bonus almayan istifadəçilərə idempotent geri-ödəniş
do $block$
declare
  r record;
begin
  for r in
    select p.id
      from public.profiles p
     where p.starting_credits_granted = false
       and not exists (
             select 1 from public.credit_transactions ct
              where ct.user_id = p.id
                and ct.type = 'signup_bonus'
           )
  loop
    -- sətir kilidi: paralel qeydiyyat/claim ilə yarışın qarşısı
    perform 1 from public.profiles where id = r.id for update;

    update public.profiles
       set credit_balance = credit_balance + 3,
           starting_credits_granted = true
     where id = r.id;

    insert into public.credit_transactions (user_id, amount, type, note)
    values (r.id, 3, 'signup_bonus', 'Başlanğıc krediti — gecikmiş bərpa (55)');

    insert into public.notifications (user_id, type)
    values (r.id, 'starting_credits');
  end loop;
end
$block$;

-- =====================================================================
-- YOXLANIŞ:
--   select starting_credits_granted, count(*) from public.profiles
--    group by 1;                        -- false = 0
--   Yeni qeydiyyat: balans dərhal 3.00; sosial girişdə ad sanitizasiyası
--   (security_events: social_name_sanitized) işləməyə davam edir.
-- =====================================================================
