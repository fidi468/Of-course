-- =====================================================================
-- Of Course — 45_name_moderation.sql
-- İSTİFADƏÇİ ADI MODERASİYASI (ad/soyadda soyus, təhqir, rasizm QADAĞAN)
--
-- MƏQSƏD:
--   Platformaya qeydiyyat zamanı və profil redaktəsində təhqiramiz,
--   qəbahətli, nifrət dolu (rasizm) və ya spam xarakterli adların
--   YAZILMASININ qarşısını almaq. Qərar TAM server tərəfindədir.
--
-- KOMPONENTLƏR:
--   1. validate_display_name(text) — ad yoxlama RPC-si:
--        - format qaydaları: 2-50 simvol, yalnız hərflər (latın + kiril +
--          AZ xüsusi hərfləri) + boşluq + tire + apastrof + nöqtə,
--          maksimum 4 söz, rəqəm/link/@ QADAĞAN, 3+ eyni hərf ardıcıllığı
--          qadağan, tam-BÖYÜK-hərf qadağan
--        - mövcud moderate_text() mühərriki (42_content_moderation.sql):
--          qəbahət (profanity), təhqir (insult), nifrət/rasizm (hate),
--          təhdid (threat), uyğunsuz (sexual) — 4 dil, leet/obfuskasiya
--          normalizasiyası ilə
--      Qayda pozuntusu varsa rədd: {'status':'rejected','reason':...}
--   2. guard_profile_name() — BEFORE INSERT/UPDATE trigger
--      (profiles.full_name): klient nə göndərsə göndərsin server yenidən
--      yoxlayır; qeydiyyat (handle_new_user) üçün də tətbiq olunur.
--      Rədd → exception + security_events audit (event: name_rejected).
--      İstisna: admin adı dəyişə bilər (audit olunur).
--   3. security_events event_type siyahısı: + 'name_rejected',
--      'name_admin_rename', 'name_remediated'
--   4. admin_rename_user(uuid, text, text) — moderator adı dəyişir (audit).
--   5. report_offensive_names() — mövcud profillərdə problemli adların
--      HESABATI (heç nə dəyişmir; admin-only).
--   6. remediate_offensive_names(p_suspend_mode) — problemli adlıların
--      AVTOMATİK təmizlənməsi:
--        - ad 'İstifadəçi' ilə əvəz olunur
--        - p_suspend_mode='hate_only' (default): nifrət/təhqir (rasizm)
--          kateqoriyalılar QALICI dayandırılır; 'all': hamı; 'none': heç kim
--        - hər əməliyyat security_events-ə yazılır
--
-- İSTİFADƏ (Supabase SQL Editor):
--   1) Bu faylı tam icra et (idempotentdir)
--   2) Hesabat:  select * from public.report_offensive_names();
--   3) Təmizlə:  select public.remediate_offensive_names('hate_only');
--
-- TƏHLÜKƏSİZLİK:
--   - validate_display_name anon üçün AÇIQDIR (qeydiyyat önbaxışı) —
--     heç bir məlumat ifşa etmir, yalnız təqdim olunan mətnin qərarını qaytarır
--   - admin/report/remediate RPC-ləri authenticated-only + daxili is_admin
--     yoxlaması (pozuntu → 'unauthorized_admin_action' audit)
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) security_events event_type CHECK — 3 yeni ad-moderasiya hadisəsi
--    (42_content_moderation.sql-dəki tam siyahı + yenilər)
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
    -- migration 45 (ad moderasiyası) — YENİ
    'name_rejected','name_admin_rename','name_remediated'
  ]));

-- ---------------------------------------------------------------------
-- 2) validate_display_name — ad yoxlama mühərriki (format + moderasiya)
--
--    QAYTARIR: jsonb
--      {'status':'approved','reason':null,'category':null}
--      {'status':'rejected','reason':'format:too_short','category':'format'}
--      {'status':'rejected','reason':'moderation:profanity:az_tr:...','category':'profanity'}
-- ---------------------------------------------------------------------
create or replace function public.validate_display_name(p_name text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_name    text;        -- trim olunmuş ad
  v_clean   text;        -- punktuasiya boşluqla əvəz olunub
  v_flat    text;        -- çoxlu boşluqlar yığılıb
  v_letters integer;     -- hərf sayı
  v_upper   integer;     -- BÖYÜK hərf sayı
  v_words   integer;     -- söz sayı
  v_mod     jsonb;       -- moderate_text nəticəsi
  v_reason  text;
  v_cat     text;
  v_tokens text[];      -- adın tokenləri
  v_safe   text[] := array['amanda','amina','niger'];  -- qorunan adlar
  v_check  text;         -- safe-token-lardan təmizlənmiş yoxlama mətni
  v_term   text;         -- tutulan qısa term
begin
  v_name := btrim(coalesce(p_name, ''));
  if v_name = '' then
    return jsonb_build_object('status','rejected','reason','format:empty','category','format');
  end if;

  -- Uzunluq: 2..50 simvol
  if length(v_name) > 50 then
    return jsonb_build_object('status','rejected','reason','format:too_long','category','format');
  end if;
  if length(v_name) < 2 then
    return jsonb_build_object('status','rejected','reason','format:too_short','category','format');
  end if;

  -- Əlaqə/link/istifadəçi adı işarəsi: URL, www, domen, @, 7+ rəqəm (telefon)
  -- (Postgres ARE söz sərhədi \y kimi yazılır — \b YOXDUR)
  if v_name ~* '(https?://|www\.|\.com|\.net|\.org|\.xyz|\.az\y|\.ru\y|\.me\y|t\.me|wa\.me|bit\.ly|@[a-z0-9_]|[0-9]{7})' then
    return jsonb_build_object('status','rejected','reason','format:contact','category','format');
  end if;

  -- Rəqəm və texniki simvollar → qadağan
  if v_name ~ '[0-9#$%&*+=<>{}\[\]|/^~`_?!]' then
    return jsonb_build_object('status','rejected','reason','format:chars','category','format');
  end if;

  -- İcazəli punktuasiya (- ' ’ .) boşluqla əvəz olunur; qalanlar
  -- YALNIZ hərf olmalıdır:
  --   latın A-Za-z + À-ÿ (ÇÖÜçöü daxil) + Ā-ſ (İ ı Ğ ğ Ş ş daxil)
  --   + ƀ-ɏ (Ə daxil) + ɐ-ʯ (ə daxil) + kiril Ѐ-ӿ (А-Яа-яЁё daxil) + boşluq
  v_clean := translate(replace(v_name, '’', ''''), '''-.', '   ');
  if v_clean ~ '[^A-Za-zÀ-ÿĀ-ſƀ-ɏɐ-ʯЀ-ӿ ]' then
    return jsonb_build_object('status','rejected','reason','format:chars','category','format');
  end if;
  if v_clean ~ '[×÷]' then
    return jsonb_build_object('status','rejected','reason','format:chars','category','format');
  end if;

  -- Ən azı 2 hərf
  v_letters := length(regexp_replace(v_clean,
    '[^A-Za-zÀ-ÿĀ-ſƀ-ɏɐ-ʯЀ-ӿ]', '', 'g'));
  if v_letters < 2 then
    return jsonb_build_object('status','rejected','reason','format:no_letters','category','format');
  end if;

  -- Söz sayı: maksimum 4 (ad, ata adı, soyad, qısaltma)
  v_flat  := btrim(regexp_replace(v_clean, '\s+', ' ', 'g'));
  v_words := coalesce(array_length(string_to_array(v_flat, ' '), 1), 0);
  if v_words < 1 then
    return jsonb_build_object('status','rejected','reason','format:no_letters','category','format');
  end if;
  if v_words > 4 then
    return jsonb_build_object('status','rejected','reason','format:too_many_words','category','format');
  end if;

  -- 3+ eyni hərf ardıcıllığı (aaaaa) → qadağan
  if lower(v_clean) ~ '(.)\1\1' then
    return jsonb_build_object('status','rejected','reason','format:repeat','category','format');
  end if;

  -- Tam-BÖYÜK-hərf adı (3+ hərfdə, 90%+ böyük) → qadağan
  if v_letters >= 3 then
    v_upper := length(regexp_replace(v_clean,
      '[^A-ZÀ-ÞЀ-ЯƏİĞŞ]', '', 'g'));
    if v_upper::numeric / v_letters >= 0.9 then
      return jsonb_build_object('status','rejected','reason','format:caps','category','format');
    end if;
  end if;

  -- AD ÜÇÜN FALSE-POSITIVE QORUMASI:
  -- 'Amanda' ru 'manda', 'Amina' az 'amina', 'Nigər' ru 'niger'
  -- term-ləri ilə toqquşan REAL Azərbaycan adlarıdır. Bu tokenlər ad
  -- yoxlamasından ÇIXARILIR (yalnız ad sahəsində; qlobal whitelist-ə
  -- yazılmır → rəylərin moderasiyası zəifləmir).
  -- Qeyd: split pattern-i TUTUCU QRUPLA yazılıb — kiril və digər
  -- qeyri-latın hissələr itmir, yoxlamada qalırlar.
  v_tokens := regexp_split_to_array(
                 lower(translate(v_name, 'ƏəĞğIıİiŞşÇçÖöÜü',
                                 'EeGgIiIiSsCcOoUu')), '([^a-z]+)');
  select string_agg(t, ' ') into v_check
    from unnest(v_tokens) t
   where t <> '' and not (t = any(v_safe));
  v_check := coalesce(btrim(v_check), '');

  -- Adın BÜTÜN mənalı sözləri qorunan addırsa → moderasiyaya ehtiyac yoxdur
  -- (qorunmayan hər hansı hissə — o cümlədən kiril sözlər — v_check-də qalır
  --  və tam yoxlamaya düşür)
  if v_check = '' and exists (
       select 1 from unnest(v_tokens) t
        where t = any(v_safe)
     ) then
    return jsonb_build_object('status','approved','reason',null,'category',null);
  end if;

  -- Mövcud moderasiya mühərriki (42_content_moderation.sql):
  -- soyus / təhqir / nifrət (rasizm) / təhdid / sexual — 4 dil.
  -- Qorunan ad tokenları çıxarılmış qalan mətn göndərilir (məs.
  -- 'Amina Quliyeva' → 'quliyeva'), kiril adı olduğu kimi gedir.
  v_mod := public.moderate_text(
             case when v_check <> '' then v_check else v_name end);
  if coalesce(v_mod->>'status','approved') <> 'approved' then
    v_reason := 'moderation:' || coalesce(v_mod->>'reason', 'inappropriate');
    v_cat     := split_part(coalesce(v_mod->>'reason', 'inappropriate'), ':', 1);
    if v_cat not in ('profanity','insult','hate','threat','sexual','spam','caps') then
      v_cat := 'inappropriate';
    end if;
    return jsonb_build_object('status','rejected','reason',v_reason,'category',v_cat);
  end if;

  -- -----------------------------------------------------------------
  -- AD-ÜZRƏ QISA-TERM QAPISI (n → 2): moderate_text-in dil aşkarlanması
  -- marker sözlərə ('və','bu','var'...) güvənir; ad 1-4 sözdən ibarət
  -- olduğundan demək olar ki, həmişə 'zz' çıxır və ≤4 hərfli terms
  -- ('pust','ibne','esek','sik'...) dil qapısı ilə bağlanırdı.
  -- Buna görə: adın YIĞILMIŞ (ss→s) tokenləri üçün dil-qapısız
  -- tam-söz bərabərliyi. False-positive qoruması: v_safe adları
  -- ('amanda','amina','niger') + qlobal whitelist moderasiyadan
  -- çıxarılır (rəy moderasiyası toxunulmaz qalır).
  -- -----------------------------------------------------------------
  select t.category, t.term
    into v_cat, v_term
    from public.moderation_terms t
    cross join lateral (
      select array_agg(distinct regexp_replace(tok,'(.)\1+','\1','g')) as ctoks
        from unnest(v_tokens) tok
       where tok <> '' and tok <> all(v_safe)
    ) agg
   where char_length(regexp_replace(t.term,'(.)\1+','\1','g')) <= 4
     and regexp_replace(t.term,'(.)\1+','\1','g') = any(agg.ctoks)
     and not exists (select 1 from public.moderation_whitelist w
                      where w.token = regexp_replace(t.term,'(.)\1+','\1','g'))
   order by case t.category when 'threat' then 1 when 'hate' then 2
              when 'profanity' then 3 when 'insult' then 4
              else 5 end, t.term
   limit 1;

  if found then
    return jsonb_build_object(
      'status','rejected',
      'reason','moderation:' || coalesce(v_cat,'insult') || ':name:' || coalesce(v_term,''),
      'category', coalesce(v_cat,'insult'));
  end if;

  return jsonb_build_object('status','approved','reason',null,'category',null);
end;
$function$;

revoke execute on function public.validate_display_name(text) from public;
grant execute on function public.validate_display_name(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2.6) precheck_display_name — önbaxış RPC + QALICI rədd auditi
--
--      QEYD: guard trigger-dəki audit yazısı rədd halında eyni
--      transaksiyada roll-back olunur (Postgres avtonom transaksiya
--      saxlamır) — yəni trigger yolu heç vaxt name_rejected yazısı
--      qoymur. Buna görə rədd cəhdləri BURADA, müstəqil transaksiyada
--      qeyd olunur: frontend precheckDisplayName() məhz bu RPC-ni
--      çağırır. validate_display_name saf (stable) qalır.
-- ---------------------------------------------------------------------
create or replace function public.precheck_display_name(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_verdict jsonb;
begin
  v_verdict := public.validate_display_name(p_name);
  if coalesce(v_verdict->>'status','approved') <> 'approved' then
    begin
      insert into public.security_events (event_type, user_id, resource_type,
                                          resource_id, details, severity)
      values (
        'name_rejected',
        auth.uid(),
        'profile',
        null,
        jsonb_build_object(
          'attempted_name', left(coalesce(p_name, ''), 80),
          'reason',         v_verdict->>'reason',
          'category',       v_verdict->>'category',
          'context',        'precheck'
        ),
        'warning'
      );
    exception when others then
      null; -- audit xətası önbaxışı bloklamamalıdır
    end;
  end if;
  return v_verdict;
end;
$function$;

revoke execute on function public.precheck_display_name(text) from public;
grant execute on function public.precheck_display_name(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2.5) Terms seed ƏLAVƏSİ — rasizm / təhqir örtüyünü genişləndir
--      (42-dəki siyahıya əlavə; substring riskləri yoxlanılıb:
--       ≤4 hərf = yalnız tam söz — real ad toqquşması yoxdur)
-- ---------------------------------------------------------------------
insert into public.moderation_terms (term, lang, category) values
  -- AZ/TR — insult (ağır təhqirlər)
  ('donuz','az_tr','insult'),      -- donuz
  ('okuz','az_tr','insult'),       -- öküz (4 hərf → tam söz)
  ('kopek','az_tr','insult'),      -- it (TR)
  ('budala','az_tr','insult'),     -- ağılsız
  ('maymun','az_tr','insult'),     -- meymun (irqçi təhqir konteksti)
  -- AZ/TR — profanity əlavələri
  ('qanciq','az_tr','profanity'),
  ('qehbe','az_tr','profanity'),
  ('qehpe','az_tr','profanity'),
  ('kahbe','az_tr','profanity'),
  ('kahpe','az_tr','profanity'),
  ('orospu','az_tr','profanity'),
  ('kotuk','az_tr','profanity'),
  -- AZ/TR — profanity əlavələri (2.5b: real qeydiyyat cəhdi aşkar etdi —
  -- 42-də 'sikdir' var idi, amma ən yaygın yazılış 'siktir' deyildi və
  -- 'sik' 3 hərf olduğundan yalnız TAM SÖZ tutur, 'Siktir Oglu' keçirdi)
  ('siktir','az_tr','profanity'),
  ('sikti','az_tr','profanity'),      -- 'siktiyim' və s. substring
  ('siktrim','az_tr','profanity'),
  ('sikerim','az_tr','profanity'),
  ('sikis','az_tr','profanity'),
  ('yarraq','az_tr','profanity'),
  ('yarrag','az_tr','profanity'),
  ('dassaq','az_tr','profanity'),      -- daşşaq (ş→s normalizasiyası)
  ('gotun','az_tr','profanity'),
  -- AZ/TR — insult əlavələri (substring riski yoxlanılıb: heç bir real
  -- Azərbaycan adı bu ardıcıllıqları daxilmir)
  ('peyser','az_tr','insult'),
  ('pust','az_tr','insult'),           -- puşt (ş→s)
  ('essek','az_tr','insult'),          -- eşşək
  ('esek','az_tr','insult'),
  ('aptal','az_tr','insult'),
  ('salak','az_tr','insult'),
  ('ibne','az_tr','insult'),
  -- AZ/TR — hate (irqçi)
  ('zenci','az_tr','hate'),
  -- RU — hate əlavələri ('negr' 4 hərf → TAM SÖZ; 'Nigər' adının
  -- 'niger' normalizə formasına toxunmur — 'niger' term QEYD EDİLMİR)
  ('negr','ru','hate'),
  ('yid','ru','hate'),
  -- EN — hate əlavəsi
  ('negro','en','hate')
on conflict (term, lang) do nothing;

-- Qlobal whitelist: 'Amanda' — ru 'manda' substring-i tam 'amanda'
-- tokenunu əhatə edir; rəydə müəllim adı ola bilər → qorunur.
-- (kəsilmiş 'manda' sözü hələ də tutulur — yalnız tam 'amanda' azaddır)
insert into public.moderation_whitelist (token, note) values
  ('amanda','AZ/qadın adı — ru substring FP qoruması')
on conflict (token) do nothing;

-- ---------------------------------------------------------------------
-- 3) guard_profile_name — profiles.full_name server tərəfli qorunması
--    (bypass olmaz: qeydiyyat handle_new_user vasitəsilə də tətbiq olunur)
-- ---------------------------------------------------------------------
create or replace function public.guard_profile_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_verdict jsonb;
  v_is_admin boolean := false;
begin
  -- dəyişməyibsə → toxunma
  if tg_op = 'UPDATE' and new.full_name is not distinct from old.full_name then
    return new;
  end if;

  -- boş ad — sistemin default davranışı (handle_new_user coalesce '') → icazə
  if new.full_name is null or length(btrim(new.full_name)) = 0 then
    return new;
  end if;

  -- moderator istisnası: admin adı bilərəkdən təyin/dəyişə bilər
  -- (problemli adın təmizlənməsi; hər əməliyyat auditdədir)
  if auth.uid() is not null then
    select coalesce(p.is_admin, false) into v_is_admin
      from public.profiles p
     where p.id = auth.uid();
    if v_is_admin then
      return new;
    end if;
  end if;

  v_verdict := public.validate_display_name(new.full_name);

  if coalesce(v_verdict->>'status','approved') <> 'approved' then
    -- audit: kim, nə cəhd etdi
    begin
      insert into public.security_events (event_type, user_id, resource_type,
                                          resource_id, details, severity)
      values (
        'name_rejected',
        coalesce(auth.uid(), new.id),
        'profile',
        new.id::text,
        jsonb_build_object(
          'attempted_name', left(new.full_name, 80),
          'reason',         v_verdict->>'reason',
          'category',       v_verdict->>'category',
          'context',        tg_op
        ),
        'warning'
      );
    exception when others then
      null; -- audit xətası əsas əməliyyatı bloklamamalıdır
    end;

    raise exception 'ofcourse_name_rejected:%',
      coalesce(v_verdict->>'reason', 'format:invalid');
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_guard_profile_name on public.profiles;
create trigger trg_guard_profile_name
  before insert or update of full_name on public.profiles
  for each row execute function public.guard_profile_name();

-- ---------------------------------------------------------------------
-- 4) admin_rename_user — moderator adı dəyişir (audit + səbəb MÜTLƏQ)
-- ---------------------------------------------------------------------
create or replace function public.admin_rename_user(
  p_user_id  uuid,
  p_new_name text,
  p_reason   text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin   boolean;
  v_old     text;
  v_verdict jsonb;
begin
  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p
   where p.id = auth.uid();
  if not coalesce(v_admin, false) then
    insert into public.security_events (event_type, user_id, resource_type,
                                        resource_id, details, severity)
    values ('unauthorized_admin_action', auth.uid(), 'profile',
            p_user_id::text,
            jsonb_build_object('action','admin_rename_user'), 'critical');
    raise exception 'Yalnız administrator bu əməliyyatı edə bilər';
  end if;

  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'Səbəb mütləqdir';
  end if;

  v_verdict := public.validate_display_name(p_new_name);
  if coalesce(v_verdict->>'status','approved') <> 'approved' then
    raise exception 'ofcourse_name_rejected:%',
      coalesce(v_verdict->>'reason','format:invalid');
  end if;

  select full_name into v_old
    from public.profiles
   where id = p_user_id;
  if not found then
    raise exception 'İstifadəçi tapılmadı';
  end if;

  update public.profiles
     set full_name = btrim(p_new_name)
   where id = p_user_id;

  insert into public.security_events (event_type, user_id, resource_type,
                                      resource_id, details, severity)
  values (
    'name_admin_rename',
    p_user_id,
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'old_name', left(v_old, 80),
      'new_name', left(btrim(p_new_name), 80),
      'reason',   left(btrim(p_reason), 200),
      'admin_id', auth.uid()
    ),
    'warning'
  );

  return jsonb_build_object('ok', true, 'old_name', v_old,
                            'new_name', btrim(p_new_name));
end;
$function$;

-- ---------------------------------------------------------------------
-- 5) report_offensive_names — problemli adların HESABATI (dəyişiklik YOX)
-- ---------------------------------------------------------------------
create or replace function public.report_offensive_names()
returns table (
  user_id       uuid,
  full_name     text,
  reason        text,
  category      text,
  is_suspended  boolean,
  created_at    timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_admin boolean;
  r record;
begin
  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p
   where p.id = auth.uid();

  -- SQL Editor (postgres rolu, auth.uid() null) icazəlidir;
  -- API çağırışında yalnız admin
  if auth.uid() is not null and not coalesce(v_admin, false) then
    raise exception 'Yalnız administrator baxa bilər';
  end if;

  for r in
    select p.id as uid, p.full_name as uname, p.is_suspended as susp,
           p.created_at as created,
           public.validate_display_name(p.full_name) as verdict
      from public.profiles p
     where p.full_name is not null
       and btrim(p.full_name) <> ''
       and public.validate_display_name(p.full_name)->>'status' = 'rejected'
     order by p.created_at desc
  loop
    user_id      := r.uid;
    full_name    := r.uname;
    reason       := r.verdict->>'reason';
    category     := r.verdict->>'category';
    is_suspended := coalesce(r.susp, false);
    created_at   := r.created;
    return next;
  end loop;
end;
$function$;

-- ---------------------------------------------------------------------
-- 6) remediate_offensive_names — problemli adların AVTOMATİK təmizlənməsi
--    p_suspend_mode: 'hate_only' (default) | 'all' | 'none'
-- ---------------------------------------------------------------------
create or replace function public.remediate_offensive_names(
  p_suspend_mode text default 'hate_only'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_admin     boolean;
  v_renamed   integer := 0;
  v_suspended integer := 0;
  v_report    jsonb   := '[]'::jsonb;
  v_should    boolean;
  r record;
begin
  if p_suspend_mode not in ('hate_only','all','none') then
    raise exception 'p_suspend_mode: hate_only | all | none';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p
   where p.id = auth.uid();

  -- SQL Editor (postgres rolu) icazəli; API-də yalnız admin
  if auth.uid() is not null and not coalesce(v_admin, false) then
    insert into public.security_events (event_type, user_id, resource_type,
                                        resource_id, details, severity)
    values ('unauthorized_admin_action', auth.uid(), 'profile', null,
            jsonb_build_object('action','remediate_offensive_names'), 'critical');
    raise exception 'Yalnız administrator bu əməliyyatı edə bilər';
  end if;

  for r in
    select p.id as uid, p.full_name as uname, p.is_suspended as susp,
           public.validate_display_name(p.full_name) as verdict
      from public.profiles p
     where p.full_name is not null
       and btrim(p.full_name) <> ''
       and public.validate_display_name(p.full_name)->>'status' = 'rejected'
     order by p.created_at desc
  loop
    -- 1) Adı neytral dəyərlə əvəz et (guard 'İstifadəçi'yə icazə verir)
    update public.profiles
       set full_name = 'İstifadəçi'
     where id = r.uid;
    v_renamed := v_renamed + 1;

    -- 2) Dayandırma qərarı
    v_should := false;
    if p_suspend_mode = 'all' then
      v_should := true;
    elsif p_suspend_mode = 'hate_only'
          and coalesce(r.verdict->>'category','') in ('hate','insult') then
      v_should := true;
    end if;

    if v_should and not coalesce(r.susp, false) then
      update public.profiles
         set is_suspended     = true,
             suspended_until  = null,  -- qalıcı (müddətsiz)
             suspended_reason = 'Təhqiramiz istifadəçi adı avtomatik aşkarlandı ('
                                || coalesce(r.verdict->>'reason','') || ')'
       where id = r.uid;
      v_suspended := v_suspended + 1;
    end if;

    -- 3) Audit
    insert into public.security_events (event_type, user_id, resource_type,
                                        resource_id, details, severity)
    values (
      'name_remediated',
      r.uid,
      'profile',
      r.uid::text,
      jsonb_build_object(
        'old_name',  left(r.uname, 80),
        'new_name',  'İstifadəçi',
        'reason',    r.verdict->>'reason',
        'category',  r.verdict->>'category',
        'suspended', v_should,
        'mode',      p_suspend_mode
      ),
      'critical'
    );

    v_report := v_report || jsonb_build_object(
      'user_id',   r.uid,
      'old_name',  left(r.uname, 80),
      'reason',    r.verdict->>'reason',
      'category',  r.verdict->>'category',
      'suspended', v_should
    )::jsonb;
  end loop;

  return jsonb_build_object(
    'ok',        true,
    'renamed',   v_renamed,
    'suspended', v_suspended,
    'mode',      p_suspend_mode,
    'details',   v_report
  );
end;
$function$;

-- ---------------------------------------------------------------------
-- 7) İcazələr (grants)
-- ---------------------------------------------------------------------
revoke execute on function public.admin_rename_user(uuid, text, text) from public, anon;
revoke execute on function public.report_offensive_names()         from public, anon;
revoke execute on function public.remediate_offensive_names(text) from public, anon;

grant execute on function public.admin_rename_user(uuid, text, text) to authenticated;
grant execute on function public.report_offensive_names()            to authenticated;
grant execute on function public.remediate_offensive_names(text)    to authenticated;

-- validate_display_name yuxarıda anon+authenticated-ə verilib
-- (qeydiyyat önbaxışı anon kontekstində baş verir)

commit;

-- =====================================================================
-- TEST (icradan sonra SQL Editor-də yoxla):
--
--   1) Yaxşı adlar keçməlidir:
--      select public.validate_display_name('Fatimə Quliyeva');
--      select public.validate_display_name('Владимир Смирнов');
--
--   2) Pis adlar rədd olunmalıdır:
--      select public.validate_display_name('Siktir Oglu');      -- profanity
--      select public.validate_display_name('user123');           -- rəqəm
--      select public.validate_display_name('www.spam.com Eli');  -- link
--
--   3) Mövcud istifadəçilərin hesabatı:
--      select * from public.report_offensive_names();
--
--   4) Təmizləmə + rasistlərin dayandırılması:
--      select public.remediate_offensive_names('hate_only');
-- =====================================================================
