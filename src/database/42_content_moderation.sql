-- =====================================================================
-- Of Course — 42_content_moderation.sql
-- MƏZMUN MODERASİYA VƏ TƏHLÜKƏSİZLİK SİSTEMİ (4 dillə: AZ / EN / RU / TR)
--
-- Komponentlər:
--   1. moderation_terms — qadağan terms bazası (profanity/insult/hate/
--      threat/sexual), 4 dil; yalnız admin idarə edir
--   2. moderation_whitelist — false-positive qorunması (token səviyyəsi)
--   3. moderate_text(text) — SECURITY DEFINER mətn moderasiya mühərriki:
--      NFKD + diakritik normalizasiya, kiril→translit, leet (@/$/0/1/3...),
--      təkrar hərflərin yığılması, ayırıcı obfuskasiya (s.i.k), dil
--      aşkarlama (az_tr/en/ru), token-equality + uzun terms üçün substring,
--      spam heuristika (URL/promo/telefon/@), ALL-CAPS. Nəticə:
--      approved | rejected | pending_review (jsonb)
--   4. user_feedback moderasiyası: moderation_status/reason/lang/
--      categories/at/by sütunları + BEFORE trigger (bypass olmaz —
--      klient nə yazsa yazsın trigger yenidən hesablayır) + RLS
--      (anon/authenticated yalnız approved görür; öz satırını görür)
--   5. reviews (müəllim rəyləri) — eyni trigger + RLS
--   6. avatar_moderations — profil şəkli üçün PRIVATE staging:
--      format+magic-bytes+ölçü validasiyası server tərəfdə, yalnız admin
--      təsdiqindən sonra profiles.avatar_url-a düşür. Provayder
--      konfiqurasiya olunmadığından FAIL-SAFE: hər yeni şəkil pending.
--   7. guard_avatar_url trigger — profiles.avatar_url birbaşa bypassını
--      blokla (yalnız admin / silinmə / əvvəllər təsdiqlənmiş eyni şəkil)
--   8. Admin RPC-lər: admin_review_feedback, admin_remoderate_content,
--      submit_avatar_for_moderation, admin_review_avatar,
--      admin_get_pending_avatars — hamısı audit (security_events)
--   9. get_feedback_stats / admin_get_feedback yeniləndi
--  10. security_events event_type CHECK genişləndirildi
--
-- TƏHLÜKƏSİZLİK:
--   - İstifadəçi öz pending/rejected məzmununu təsdiqləyə BİLMƏZ
--     (sütun-grant-lar: update yalnız rating+comment; approve yalnız admin RPC)
--   - Rejected/pending məzmun RLS ilə ictimai görünməzdir
--   - Pending şəkillər yalnız sahibi və admin tərəfindən görünür
--   - Mövcud məzmun backfill: approved (geriyə uyğun gizlətmə yoxdur;
--     admin istəsə admin_remoderate_content ilə yenidən yoxlaya bilər)
--
-- İşlədilmə: Supabase Dashboard → SQL Editor → yapışdır və Run.
-- Təkrar işlətmək təhlükəsizdir (IF NOT EXISTS / OR REPLACE / idempotent).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) security_events CHECK constraint — 2 yeni event tipi
-- ---------------------------------------------------------------------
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
    'content_moderation_action','avatar_moderation_action'
  ]));

-- ---------------------------------------------------------------------
-- 2) moderation_terms — qadağan terms bazası (yalnız admin idarə edir)
--    term-lar NORMALİZƏ OLUNMUŞ formadadır (lowercase, ascii-translit,
--    diakritiksiz, leet-siz). Mühərrik mətni eyni qaydada normalizə edir.
-- ---------------------------------------------------------------------
create table if not exists public.moderation_terms (
  id       bigint generated always as identity primary key,
  term     text not null check (term = lower(term) and term ~ '^[a-z0-9]+$'),
  lang     text not null check (lang in ('az_tr','en','ru')),
  category text not null check (category in ('profanity','insult','hate','threat','sexual')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (term, lang)
);
create index if not exists moderation_terms_term_idx on public.moderation_terms (term);

alter table public.moderation_terms enable row level security;

drop policy if exists "moderation_terms_admin" on public.moderation_terms;
create policy "moderation_terms_admin" on public.moderation_terms
  for all to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true)
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true)
  );

revoke all on public.moderation_terms from anon, authenticated;
-- SELECT verilmir: mühərrik SECURITY DEFINER-dir → söz siyahısı klienta açılmır

-- ---------------------------------------------------------------------
-- 3) moderation_whitelist — false-positive qorunması
--    (match olunan TAM token bu siyahidadırsa, term sayılmır)
-- ---------------------------------------------------------------------
create table if not exists public.moderation_whitelist (
  id    bigint generated always as identity primary key,
  token text not null unique check (token ~ '^[a-z0-9]+$'),
  note  text,
  created_at timestamptz not null default now()
);

alter table public.moderation_whitelist enable row level security;

drop policy if exists "moderation_whitelist_admin" on public.moderation_whitelist;
create policy "moderation_whitelist_admin" on public.moderation_whitelist
  for all to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true)
  )
  with check (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin = true)
  );

revoke all on public.moderation_whitelist from anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) moderate_text — MƏTN MODERASİYA MÜHƏRTRİKİ (SECURITY DEFINER)
--    Giriş: istənilən mətn. Çıxış: jsonb {status, reason, lang, categories}
-- ---------------------------------------------------------------------
create or replace function public.moderate_text(p_text text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_raw       text := coalesce(p_text, '');
  v_low       text;
  v_norm      text;      -- ascii-normal (leet+translit, təkrar yığılmış)
  v_cond      text;      -- ayırıcısız (s.i.k → sik)
  v_tokens    text[];
  v_cyr       integer;
  v_lang      text;
  v_letters   integer;
  v_upper     integer;
  v_caps      boolean := false;
  v_urls      boolean := false;
  v_promo     integer := 0;
  v_contact   boolean := false;
  v_signals   integer := 0;
  v_leet      boolean := false;
  v_cat       text;
  v_tlang     text;
  v_term      text;
  v_tok       text;
  v_status    text;
  v_reason    text;
  v_cats      text := '';
  v_spamcodes text := '';
begin
  if length(btrim(v_raw)) = 0 then
    return jsonb_build_object('status','approved','reason',null,'lang','zz','categories','');
  end if;

  v_low := lower(btrim(v_raw));

  -- Leet əlaməti: hərf-rəqəm qarışığı və ya leet simvolları.
  -- Belə mətndə dil aşkarlanması etibarsızdır → dil qapısı yumşaldılır.
  if v_low ~ '[a-z][0-9]|[0-9][a-z]|[@$€£!]' then
    v_leet := true;
  end if;

  -- UIC: soft-hyphen, zero-width, birləşdirici işarələr
  v_low := regexp_replace(v_low, '[\u00ad\u0300-\u036f\u200b-\u200d\ufeff]', '', 'g');

  -- ALL-CAPS aşkarlama (orijinal mətn üzərindən)
  v_letters := length(regexp_replace(v_raw, '[^A-Za-zA-ZÀ-ÿА-Яа-яЁё]', '', 'g'));
  if v_letters >= 30 then
    v_upper := length(regexp_replace(v_raw, '[^A-ZÀ-ÞА-ЯЁ]', '', 'g'));
    v_caps := v_upper::numeric / v_letters >= 0.85;
  end if;

  -- ---------- Dil aşkarlama ----------
  v_cyr := length(regexp_replace(v_low, '[^а-яё]', '', 'g'));
  if v_cyr >= 3 then
    v_lang := 'ru';
  elsif v_low ~ '[əğıışçöü]' then
    v_lang := 'az_tr';
  else
    v_lang :=
      case
        when (select count(*) from unnest(array[
          'və','bir','bu','nə','ilə','üçün','amma','çünki','çox','belə',
          've','icin','nasil','oldu','olduk','deyil','degil','benim','senin',
          'bunu','buna','olur','olmaz','ben','sen','var','yox','salam'
        ]) w where position(w in v_low) > 0) >= 1 then 'az_tr'
        when (select count(*) from unnest(array[
          'the','and','you','is','are','this','have','for','with','not','my',
          'it''s','very','good','great','free','chat','nice','cool','happens',
          'was','were','been','going','just','like','love','yes','okay','please',
          'thanks','thank','hello','how','what','when','why','who','here','there'
        ]) w where position(w in v_low) > 0) >= 2 then 'en'
        else 'zz'
      end;
  end if;

  -- ---------- Normalizasiya ----------
  v_norm := v_low;
  -- AZ/TR xüsusi hərflər (NFKD parçalamır) + qalan diakritiklər
  v_norm := translate(v_norm, 'əğıışçöü', 'egiiscou');
  v_norm := translate(v_norm, 'ёўґїієљњќђ', 'eugnieenjd');
  v_norm := regexp_replace(normalize(v_norm, NFKD), '[\u0300-\u036f]', '', 'g');
  -- Kiril → translit (əvvəlcə digraflar, sonra tək hərflər)
  v_norm := replace(v_norm, 'ж','zh');
  v_norm := replace(v_norm, 'ч','ch');
  v_norm := replace(v_norm, 'ш','sh');
  v_norm := replace(v_norm, 'щ','sch');
  v_norm := replace(v_norm, 'ю','yu');
  v_norm := replace(v_norm, 'я','ya');
  v_norm := translate(v_norm,
    'абвгдезийклмнопрстуфхцъыьэ',
    'abvgdeziyklmnoprstufhcu''ye');
  -- Leet / simvol əvəzləmələri ('!' → 'i': b!tch → bitch)
  v_norm := translate(v_norm, '013456789@$€£!', 'oieasbtbgaseli');
  -- Təkrar hərflərin yığılması (siiiik → sik)
  v_norm := regexp_replace(v_norm, '(.)\1+', '\1', 'g');

  -- Ayırıcısız variant (s.i.k / s-i-k / s i k → sik)
  v_cond := regexp_replace(v_norm, '[^a-z0-9]', '', 'g');
  v_cond := regexp_replace(v_cond, '(.)\1+', '\1', 'g');

  v_tokens := regexp_split_to_array(v_norm, '[^a-z0-9]+');

  -- ---------- Spam siqnalları ----------
  if v_low ~ '(https?://|www\.|\.com\b|\.net\b|\.org\b|\.xyz\b|t\.me/|wa\.me/|bit\.ly|tinyurl|telegram|whatsapp|linktr)' then
    v_urls := true; v_signals := v_signals + 1; v_spamcodes := 'url';
  end if;
  select count(*) into v_promo from unnest(array[
    'qazanc','invest','kripto','crypto','kazino','casino','merc','bahis',
    'betting','iddaa','stavka','stavki','zarabotok','jackpot','lotereya'
  ]) w where w = any(v_tokens);
  if v_promo > 0 then
    -- 2+ müxtəlif promo sözü aydın spam siqnalıdır (çəkili siqnal)
    v_signals := v_signals + (case when v_promo >= 2 then 2 else 1 end);
    v_spamcodes := trim(v_spamcodes || ',promo');
  end if;
  if v_low ~ '([0-9][ -]?){7,}' or position('@' in v_low) > 0 then
    v_contact := true; v_signals := v_signals + 1;
    v_spamcodes := trim(v_spamcodes || ',contact');
  end if;

  -- ---------- Qadağan terms ilə uyğunluq ----------
  -- Qayda: qısa terms (≤4) → token/condensed TAM bərabərliyi + dil qapısı;
  --        uzun terms (≥5) → token/condensed substring (istənilən dil);
  -- whitelist: match olunan tam token siyahidadırsa sayılmır.
  -- MÜHƏM: mətn təkrar hərflərdən yığıldığı üçün term-lar da eyni
  -- qaydada yığılır (nterm): 'asshole'→'ashole', 'nigger'→'niger' —
  -- əks halda bu terms heç vaxt uyğun gəlməzdi.
  select m.category, m.lang, m.term, m.tok
    into v_cat, v_tlang, v_term, v_tok
  from (
    select b.category, b.lang, b.term, b.nterm,
      case
        when char_length(b.nterm) <= 4 then
          (select tk from unnest(v_tokens) tk where tk = b.nterm limit 1)
        else
          (select tk from unnest(v_tokens) tk
            where position(b.nterm in tk) > 0 limit 1)
      end as tok,
      b.prio
    from (
      select mt.category, mt.lang, mt.term,
        regexp_replace(mt.term, '(.)\1+', '\1', 'g') as nterm,
        -- term 2+ dildə seed olunubsa dildən asılı konseptdir → dil qapısı
        -- yoxlanmadan token-equality ilə axtarıla bilər (məs. 'sex')
        (select count(distinct x.lang) from public.moderation_terms x
          where x.term = mt.term) >= 2 as multi_lang,
        case mt.category
          when 'threat' then 1
          when 'hate' then 2
          when 'profanity' then 3
          when 'insult' then 4
          when 'sexual' then 5
        end as prio
      from public.moderation_terms mt
    ) b
    where (
            -- Dil qapısı: ≥5 term hər dildə; qısa term yalnız aşkarlanmış dildə.
            -- İSTİSNALAR: (a) bütün mətn yığılıb term-ə bərabərdirsə (s i k →
            -- 'sik'), (b) leet-qarışıq mətndə dil aşkarlanması etibarsızdır,
            -- (c) term 2+ dildə seed olunubsa (məs. 'sex').
            char_length(b.nterm) >= 5
            or b.lang = v_lang
            or b.nterm = v_cond
            or (v_leet and b.nterm = any(v_tokens))
            or (b.multi_lang and b.nterm = any(v_tokens))
          )
      and (
        (char_length(b.nterm) <= 4 and
          (b.nterm = any(v_tokens) or b.nterm = v_cond))
        or
        (char_length(b.nterm) >= 5 and
          (exists (select 1 from unnest(v_tokens) tk
                    where position(b.nterm in tk) > 0)
           or (v_cond <> '' and position(b.nterm in v_cond) > 0)))
      )
  ) m
  where m.tok is null
     or not exists (select 1 from public.moderation_whitelist w where w.token = m.tok)
  order by m.prio
  limit 1;

  -- ---------- Status qərarı ----------
  if v_cat in ('threat','hate','profanity','insult') then
    v_status := 'rejected';
    v_reason := v_cat || ':' || coalesce(v_tlang,'zz') || ':' || v_term;
    v_cats := v_cat;
  elsif v_signals >= 2 then
    v_status := 'rejected';
    v_reason := 'spam:' || v_spamcodes;
    v_cats := 'spam';
  elsif v_cat = 'sexual' then
    v_status := 'pending_review';
    v_reason := 'sexual:' || coalesce(v_tlang,'zz') || ':' || v_term;
    v_cats := 'sexual';
  elsif v_signals = 1 then
    v_status := 'pending_review';
    v_reason := 'spam:' || v_spamcodes;
    v_cats := 'spam';
  elsif v_caps then
    v_status := 'pending_review';
    v_reason := 'caps';
    v_cats := 'caps';
  else
    v_status := 'approved';
    v_reason := null;
  end if;

  return jsonb_build_object(
    'status', v_status,
    'reason', v_reason,
    'lang', coalesce(v_lang, 'zz'),
    'categories', coalesce(v_cats, '')
  );
end;
$function$;

revoke execute on function public.moderate_text(text) from public, anon;
grant execute on function public.moderate_text(text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Terms seed — 4 dil (normalizə olunmuş formada)
-- ---------------------------------------------------------------------
insert into public.moderation_terms (term, lang, category) values
  -- AZ/TR — profanity
  ('am','az_tr','profanity'),('amk','az_tr','profanity'),
  ('amciq','az_tr','profanity'),('amcik','az_tr','profanity'),
  ('amina','az_tr','profanity'),('amini','az_tr','profanity'),
  ('sik','az_tr','profanity'),('sikim','az_tr','profanity'),
  ('sikir','az_tr','profanity'),('sikmek','az_tr','profanity'),
  ('siksin','az_tr','profanity'),('sikdir','az_tr','profanity'),
  ('sikdi','az_tr','profanity'),('siken','az_tr','profanity'),
  ('sikme','az_tr','profanity'),('got','az_tr','profanity'),
  ('gotum','az_tr','profanity'),('gotunu','az_tr','profanity'),
  ('gotume','az_tr','profanity'),('gotveren','az_tr','profanity'),
  ('gotalaq','az_tr','profanity'),('pox','az_tr','profanity'),
  ('poxu','az_tr','profanity'),('poxun','az_tr','profanity'),
  ('poxunu','az_tr','profanity'),('poxveren','az_tr','profanity'),
  ('pipik','az_tr','profanity'),('pipis','az_tr','profanity'),
  ('cindir','az_tr','profanity'),
  -- AZ/TR — insult
  ('pic','az_tr','insult'),('pici','az_tr','insult'),
  ('gerizekali','az_tr','insult'),
  -- AZ/TR — threat
  ('oleceksen','az_tr','threat'),('oldurecem','az_tr','threat'),
  ('oldureceyem','az_tr','threat'),('oldurecegim','az_tr','threat'),
  ('oldureceksen','az_tr','threat'),('bogacam','az_tr','threat'),
  ('vuracam','az_tr','threat'),('geberecem','az_tr','threat'),
  ('geberecegim','az_tr','threat'),('bogazlayacagim','az_tr','threat'),
  -- EN — profanity
  ('fuck','en','profanity'),('fucking','en','profanity'),
  ('fucked','en','profanity'),('fucker','en','profanity'),
  ('fuckin','en','profanity'),('fck','en','profanity'),
  ('fcking','en','profanity'),('fuk','en','profanity'),
  ('shit','en','profanity'),('shitty','en','profanity'),
  ('shits','en','profanity'),('bitch','en','profanity'),
  ('bitches','en','profanity'),('bitchy','en','profanity'),
  ('asshole','en','profanity'),('arsehole','en','profanity'),
  ('cunt','en','profanity'),('motherfucker','en','profanity'),
  ('dickhead','en','profanity'),('wanker','en','profanity'),
  ('bastard','en','profanity'),('whore','en','profanity'),
  ('slut','en','profanity'),('ass','en','profanity'),
  ('dumbass','en','profanity'),('jackass','en','profanity'),
  -- EN — hate
  ('nigger','en','hate'),('nigga','en','hate'),('faggot','en','hate'),
  ('fag','en','hate'),('retard','en','hate'),('kike','en','hate'),
  ('chink','en','hate'),('spic','en','hate'),('tranny','en','hate'),
  ('wetback','en','hate'),('raghead','en','hate'),('gook','en','hate'),
  ('coon','en','hate'),
  -- EN — threat
  ('killyou','en','threat'),('illkillyou','en','threat'),
  ('iwillkillyou','en','threat'),('kys','en','threat'),
  -- RU — profanity
  ('huy','ru','profanity'),('xyj','ru','profanity'),
  ('pizda','ru','profanity'),('pizdec','ru','profanity'),
  ('blya','ru','profanity'),('blyat','ru','profanity'),
  ('blyad','ru','profanity'),('blyadi','ru','profanity'),
  ('suka','ru','profanity'),('suki','ru','profanity'),
  ('ebal','ru','profanity'),('ebat','ru','profanity'),
  ('ebano','ru','profanity'),('ebalo','ru','profanity'),
  ('eban','ru','profanity'),('eblan','ru','profanity'),
  ('mudak','ru','profanity'),('mudila','ru','profanity'),
  ('pidor','ru','profanity'),('pidaras','ru','profanity'),
  ('zalupa','ru','profanity'),('manda','ru','profanity'),
  ('gandon','ru','profanity'),('spizdil','ru','profanity'),
  -- RU — hate
  ('churka','ru','hate'),('hach','ru','hate'),('zhid','ru','hate'),
  -- RU — threat (translit: ю→yu, ь→y — uyğun translit forma)
  ('ubyu','ru','threat'),('ubyutebja','ru','threat'),
  ('ubivu','ru','threat'),
  ('zastrelyu','ru','threat'),
  ('poveshu','ru','threat'),
  -- bütün dillər — şübhəli (pending): seksual məzmun
  ('sex','az_tr','sexual'),('seks','az_tr','sexual'),
  -- AZ 'soyuş' slang (soyunmaq tələb forması, cinsi təcavüz konteksti):
  -- ş→s normalizasiyası 'soyuş'→'soyus' qaytarır; 5 hərf → substring match
  -- 'soyush/soyuşmaq/soyusam' də tutulur. FP yoxdur: 'soyuq', 'soyuducu',
  -- 'soyunma otağı' 'soyus' ehtiva etmir → approved qalır.
  -- Prod: id=513 (2026-12-23, real test ilə təsdiqlənib).
  ('soyus','az_tr','sexual'),
  ('sex','en','sexual'),('porn','en','sexual'),('porno','en','sexual'),
  ('nude','en','sexual'),('nudes','en','sexual'),
  ('seks','ru','sexual'),('sex','ru','sexual'),('porn','ru','sexual'),
  ('porno','ru','sexual')
on conflict (term, lang) do nothing;

-- Defensive whitelist (false-positive qorunması — genişləndirilə bilər)
insert into public.moderation_whitelist (token, note) values
  ('klass','AZ sinif'),
  ('scunthorpe','ingilis toponimi (clunthorpe problemi)'),
  ('assassin','EN analiz sözü'),
  ('analysis','EN analiz sözü'),
  ('shaitan','AZ şeytan — məcazi istifadə ola bilər')
on conflict (token) do nothing;

-- ---------------------------------------------------------------------
-- 6) user_feedback — moderasiya sütunları + trigger + RLS
-- ---------------------------------------------------------------------
alter table public.user_feedback
  add column if not exists moderation_status text
    check (moderation_status in ('approved','rejected','pending_review')),
  add column if not exists moderation_reason text,
  add column if not exists moderation_lang text,
  add column if not exists moderation_categories text,
  add column if not exists moderation_at timestamptz,
  add column if not exists moderation_by uuid references public.profiles(id) on delete set null;

create index if not exists user_feedback_moderation_idx
  on public.user_feedback (moderation_status, created_at desc);

-- Mövcud məzmun geri uyğunlaşdırılır (geriyə gizlətmə YOXDUR —
-- admin istəsə admin_remoderate_content ilə yenidən yoxlaya bilər)
update public.user_feedback
   set moderation_status = 'approved',
       moderation_reason = 'backfill:existing',
       moderation_at = now()
 where moderation_status is null;

-- FAIL-SAFE default: trigger yazmırsa (xarici yol) → pending
alter table public.user_feedback
  alter column moderation_status set default 'pending_review';

create or replace function public.apply_feedback_moderation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare v jsonb;
begin
  -- mətn dəyişməyibsə (admin qərarı / bal dəyişikliyi) → toxunma
  if tg_op = 'UPDATE' and new.comment is not distinct from old.comment then
    return new;
  end if;

  v := public.moderate_text(new.comment);
  new.moderation_status    := v->>'status';
  new.moderation_reason    := v->>'reason';
  new.moderation_lang      := v->>'lang';
  new.moderation_categories := v->>'categories';
  new.moderation_at        := now();
  new.moderation_by        := null; -- avtomatik qərar
  return new;
end;
$function$;

drop trigger if exists trg_feedback_moderate on public.user_feedback;
create trigger trg_feedback_moderate
  before insert or update of comment on public.user_feedback
  for each row execute function public.apply_feedback_moderation();

-- RLS: yalnız approved ictimaidir; müəllif öz satırını hər vəziyyətdə görür
drop policy if exists "feedback_select_public" on public.user_feedback;
create policy "feedback_select_public" on public.user_feedback
  for select to anon
  using (status = 'published' and moderation_status = 'approved');

drop policy if exists "feedback_select_own_or_public" on public.user_feedback;
create policy "feedback_select_own_or_public" on public.user_feedback
  for select to authenticated
  using (
    (status = 'published' and moderation_status = 'approved')
    or user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

-- INSERT/UPDATE/DELETE policy-ləri dəyişmir; sütun-grant-lar yalnız
-- (rating, comment) olduğundan istifadəçi moderation_status DƏYİŞƏ BİLMƏZ

-- ---------------------------------------------------------------------
-- 7) reviews (müəllim rəyləri) — moderasiya sütunları + trigger + RLS
-- ---------------------------------------------------------------------
alter table public.reviews
  add column if not exists moderation_status text
    check (moderation_status in ('approved','rejected','pending_review')),
  add column if not exists moderation_reason text,
  add column if not exists moderation_lang text,
  add column if not exists moderation_categories text,
  add column if not exists moderation_at timestamptz,
  add column if not exists moderation_by uuid references public.profiles(id) on delete set null;

create index if not exists reviews_moderation_idx
  on public.reviews (moderation_status, created_at desc);

update public.reviews
   set moderation_status = 'approved',
       moderation_reason = 'backfill:existing',
       moderation_at = now()
 where moderation_status is null;

alter table public.reviews
  alter column moderation_status set default 'pending_review';

create or replace function public.apply_review_moderation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare v jsonb;
begin
  if tg_op = 'UPDATE' and new.comment is not distinct from old.comment then
    return new;
  end if;

  v := public.moderate_text(new.comment);
  new.moderation_status    := v->>'status';
  new.moderation_reason    := v->>'reason';
  new.moderation_lang      := v->>'lang';
  new.moderation_categories := v->>'categories';
  new.moderation_at        := now();
  new.moderation_by        := null;
  return new;
end;
$function$;

drop trigger if exists trg_review_moderate on public.reviews;
create trigger trg_review_moderate
  before insert or update of comment on public.reviews
  for each row execute function public.apply_review_moderation();

-- SELECT: approved + öz rəyi + admin
drop policy if exists "reviews_select" on public.reviews;
drop policy if exists "reviews_select_all" on public.reviews;
drop policy if exists "reviews_select_visible" on public.reviews;
create policy "reviews_select_visible" on public.reviews
  for select to authenticated
  using (
    moderation_status = 'approved'
    or reviewer_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

-- Sütun grant-ları sərtləşdirilir: istifadəçi moderation_status yazə bilməsin
revoke update on public.reviews from authenticated;
grant update (rating, comment) on public.reviews to authenticated;
revoke insert on public.reviews from authenticated;
grant insert (lesson_request_id, reviewer_id, teacher_id, rating, comment, skill_id)
  on public.reviews to authenticated;

-- ---------------------------------------------------------------------
-- 8) get_feedback_stats — yalnız approved rəylər hesablanır
-- ---------------------------------------------------------------------
create or replace function public.get_feedback_stats()
returns table (avg_rating numeric, total bigint, per_star jsonb)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    round(avg(rating)::numeric, 2),
    count(*)::bigint,
    jsonb_build_object(
      '1', count(*) filter (where rating = 1),
      '2', count(*) filter (where rating = 2),
      '3', count(*) filter (where rating = 3),
      '4', count(*) filter (where rating = 4),
      '5', count(*) filter (where rating = 5)
    )
  from public.user_feedback
  where status = 'published' and moderation_status = 'approved';
$function$;

-- ---------------------------------------------------------------------
-- 9) admin_get_feedback — moderation sütunları + p_moderation filtri
-- ---------------------------------------------------------------------
drop function if exists public.admin_get_feedback(text);
create or replace function public.admin_get_feedback(
  p_status text default null,
  p_moderation text default null
)
returns table (
  id bigint,
  user_id uuid,
  author_name text,
  rating integer,
  comment text,
  status text,
  hidden_reason text,
  moderation_status text,
  moderation_reason text,
  moderation_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  report_count bigint
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  return query
    select
      uf.id,
      uf.user_id,
      pr.full_name,
      uf.rating,
      uf.comment,
      uf.status,
      uf.hidden_reason,
      uf.moderation_status,
      uf.moderation_reason,
      uf.moderation_at,
      uf.created_at,
      uf.updated_at,
      coalesce(
        (select count(*) from public.feedback_reports fr
          where fr.feedback_id = uf.id and fr.status = 'pending'),
        0
      )
      from public.user_feedback uf
      join public.profiles pr on pr.id = uf.user_id
     where (p_status is null or uf.status = p_status)
       and (p_moderation is null or uf.moderation_status = p_moderation)
     order by
       case when uf.moderation_status = 'pending_review' then 0 else 1 end,
       uf.updated_at desc
     limit 200;
end;
$function$;

-- ---------------------------------------------------------------------
-- 10) admin_review_feedback — admin qərarı (approve/reject/pending)
-- ---------------------------------------------------------------------
create or replace function public.admin_review_feedback(
  p_feedback_id bigint,
  p_action text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_action not in ('approve','reject','pending') then
    raise exception 'Etibarsız əməliyyat';
  end if;

  if p_action = 'approve' then
    v_status := 'approved';
  elsif p_action = 'reject' then
    v_status := 'rejected';
    if p_reason is null or length(trim(p_reason)) < 3 then
      raise exception 'Rədd üçün səbəb tələb olunur';
    end if;
  else
    v_status := 'pending_review';
  end if;

  update public.user_feedback
     set moderation_status = v_status,
         moderation_reason = case
           when p_reason is not null and length(trim(p_reason)) > 0
             then 'admin:' || left(trim(p_reason), 300)
           else moderation_reason end,
         moderation_by = auth.uid(),
         moderation_at = now()
   where id = p_feedback_id;

  if not found then
    raise exception 'Rəy tapılmadı';
  end if;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values
    ('content_moderation_action', auth.uid(), 'user_feedback',
     p_feedback_id::text,
     jsonb_build_object('action', p_action, 'status', v_status,
       'reason', left(trim(coalesce(p_reason,'')), 300)),
     'info');
end;
$function$;

-- ---------------------------------------------------------------------
-- 11) admin_remoderate_content — mövcud məzmunu yenidən yoxla (admin)
--     p_table: 'user_feedback' | 'reviews'
-- ---------------------------------------------------------------------
create or replace function public.admin_remoderate_content(p_table text)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
  v_count integer := 0;
  r record;
  v jsonb;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_table = 'user_feedback' then
    for r in select id, comment from public.user_feedback loop
      v := public.moderate_text(r.comment);
      update public.user_feedback
         set moderation_status = v->>'status',
             moderation_reason = v->>'reason',
             moderation_lang = v->>'lang',
             moderation_categories = v->>'categories',
             moderation_at = now()
       where id = r.id;
      v_count := v_count + 1;
    end loop;
  elsif p_table = 'reviews' then
    for r in select id, comment from public.reviews loop
      v := public.moderate_text(r.comment);
      update public.reviews
         set moderation_status = v->>'status',
             moderation_reason = v->>'reason',
             moderation_lang = v->>'lang',
             moderation_categories = v->>'categories',
             moderation_at = now()
       where id = r.id;
      v_count := v_count + 1;
    end loop;
  else
    raise exception 'Etibarsız cədvəl';
  end if;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values
    ('content_moderation_action', auth.uid(), p_table, null,
     jsonb_build_object('action','remoderate','rows', v_count), 'info');

  return v_count;
end;
$function$;

-- ---------------------------------------------------------------------
-- 12) avatar_moderations — profil şəkli üçün PRIVATE staging
-- ---------------------------------------------------------------------
create table if not exists public.avatar_moderations (
  -- QEYD: user_id UNIQUE DEYİL — istifadəçinin təsdiqlənmiş köhnə şəkli
  -- hash müqayisəsi üçün saxlanılır; "bir pending" qaydası aşağıdakı
  -- partial unique index ilə qorunur.
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  image_data    text not null,
  image_hash    text not null,
  status        text not null default 'pending_review'
                  check (status in ('pending_review','approved','rejected')),
  moderation_reason text,
  moderated_by  uuid references public.profiles(id) on delete set null,
  moderated_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.avatar_moderations enable row level security;

-- Bir istifadəcinin yalnız BİR pending namizədi ola bilər
-- (approved/rejected köhnə namizədlər hash müqayisəsi üçün qalır)
create unique index if not exists avatar_moderations_one_pending_idx
  on public.avatar_moderations (user_id) where status = 'pending_review';

-- SELECT: yalnız sahibi və admin (pending şəkillər ictimai DEYİL)
drop policy if exists "avatar_mod_select" on public.avatar_moderations;
create policy "avatar_mod_select" on public.avatar_moderations
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

-- DELETE: yalnız sahibi öz pending/rejected namizədini ləğv edə bilər
drop policy if exists "avatar_mod_delete_own" on public.avatar_moderations;
create policy "avatar_mod_delete_own" on public.avatar_moderations
  for delete to authenticated
  using (user_id = auth.uid() and status <> 'approved');

revoke all on public.avatar_moderations from anon, authenticated;
grant select, delete on public.avatar_moderations to authenticated;
-- INSERT/UPDATE YOK: yalnız RPC (security definer) vasitəsilə

create or replace function public.touch_avatar_mod_updated_at()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists trg_avatar_mod_touch on public.avatar_moderations;
create trigger trg_avatar_mod_touch
  before update on public.avatar_moderations
  for each row execute function public.touch_avatar_mod_updated_at();

-- ---------------------------------------------------------------------
-- 13) submit_avatar_for_moderation — istifadəçi yeni avatar namizədi
--     SERVER tərəfdə validasiya: format, base64, MAGIC BYTES, ölçü.
--     FAIL-SAFE: provayder konfiqurasiya olunmadığından status = pending.
-- ---------------------------------------------------------------------
create or replace function public.submit_avatar_for_moderation(
  p_image_data_url text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid     uuid := auth.uid();
  v_b64     text;
  v_bytes   bytea;
  v_b0      integer; v_b1 integer; v_b2 integer; v_b3 integer;
  v_ok      boolean := false;
  v_hash    text;
  v_existing record;
  v_id      bigint;
  v_status  text;
begin
  if v_uid is null then
    raise exception 'Giriş tələb olunur';
  end if;

  -- format: yalnız image/jpeg|png|webp|gif data URL
  if p_image_data_url !~ '^data:image/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$' then
    raise exception 'avatar_invalid_format';
  end if;

  if length(p_image_data_url) > 400000 then
    raise exception 'avatar_too_large';
  end if;

  v_b64 := substr(p_image_data_url, position('base64,' in p_image_data_url) + 7);
  v_bytes := decode(v_b64, 'base64');

  if octet_length(v_bytes) < 100 then
    raise exception 'avatar_invalid_content';
  end if;

  -- MAGIC BYTES: faylın REAL məzmunu yoxlanır (degişdirilmiş uzantı bloklanır)
  v_b0 := get_byte(v_bytes, 0);
  v_b1 := get_byte(v_bytes, 1);
  v_b2 := get_byte(v_bytes, 2);
  v_b3 := get_byte(v_bytes, 3);

  if v_b0 = 255 and v_b1 = 216 and v_b2 = 255 then          -- FF D8 FF = JPEG
    v_ok := true;
  elsif v_b0 = 137 and v_b1 = 80 and v_b2 = 78 and v_b3 = 71 then -- 89 PNG
    v_ok := true;
  elsif v_b0 = 71 and v_b1 = 73 and v_b2 = 70 then          -- GIF8
    v_ok := true;
  elsif v_b0 = 82 and v_b1 = 73 and v_b2 = 70 and v_b3 = 70 -- RIFF....WEBP
        and octet_length(v_bytes) > 11
        and get_byte(v_bytes, 8) = 87 and get_byte(v_bytes, 9) = 69
        and get_byte(v_bytes, 10) = 66 and get_byte(v_bytes, 11) = 80 then
    v_ok := true;
  end if;

  if not v_ok then
    raise exception 'avatar_invalid_content';
  end if;

  v_hash := md5(p_image_data_url);

  -- Eyni şəkil əvvəllər təsdiqlənib? → birbaşa tətbiq et (məzmun eynidir)
  select * into v_existing from public.avatar_moderations
    where user_id = v_uid and image_hash = v_hash and status = 'approved';

  if found then
    update public.profiles set avatar_url = v_existing.image_data
      where id = v_uid;
    return jsonb_build_object('id', v_existing.id, 'status', 'approved');
  end if;

  -- köhnə namizədi əvəz et (istifadəçinin yeganə pending slotu)
  delete from public.avatar_moderations
    where user_id = v_uid and status <> 'approved';

  insert into public.avatar_moderations
    (user_id, image_data, image_hash, status)
  values
    (v_uid, p_image_data_url, v_hash, 'pending_review')
  returning id into v_id;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values
    ('avatar_moderation_action', v_uid, 'avatar_moderations',
     v_id::text, jsonb_build_object('action','submit','bytes', octet_length(v_bytes)), 'info');

  return jsonb_build_object('id', v_id, 'status', 'pending_review');
end;
$function$;

-- ---------------------------------------------------------------------
-- 14) admin_review_avatar — admin qərarı (approve/reject)
--     approve → profiles.avatar_url YALNIZ BURADA yenilənir
-- ---------------------------------------------------------------------
create or replace function public.admin_review_avatar(
  p_avatar_id bigint,
  p_action text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
  m record;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  if p_action not in ('approve','reject') then
    raise exception 'Etibarsız əməliyyat';
  end if;

  if p_action = 'reject' and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Rədd üçün səbəb tələb olunur';
  end if;

  select * into m from public.avatar_moderations where id = p_avatar_id;
  if not found then
    raise exception 'Namizəd tapılmadı';
  end if;

  update public.avatar_moderations
     set status = case when p_action = 'approve' then 'approved' else 'rejected' end,
         moderation_reason = case
           when p_action = 'reject' then 'admin:' || left(trim(coalesce(p_reason,'')), 300)
           else null end,
         moderated_by = auth.uid(),
         moderated_at = now()
   where id = p_avatar_id;

  if p_action = 'approve' then
    update public.profiles set avatar_url = m.image_data where id = m.user_id;
  end if;

  insert into public.security_events
    (event_type, user_id, resource_type, resource_id, details, severity)
  values
    ('avatar_moderation_action', auth.uid(), 'avatar_moderations',
     p_avatar_id::text,
     jsonb_build_object('action', p_action, 'target_user', m.user_id,
       'reason', left(trim(coalesce(p_reason,'')), 300)),
     'info');
end;
$function$;

-- ---------------------------------------------------------------------
-- 15) admin_get_pending_avatars — admin kuyu
-- ---------------------------------------------------------------------
create or replace function public.admin_get_pending_avatars(
  p_status text default 'pending_review'
)
returns table (
  id bigint,
  user_id uuid,
  author_name text,
  image_data text,
  image_hash text,
  status text,
  moderation_reason text,
  created_at timestamptz,
  moderated_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  if auth.uid() is null then
    raise exception 'Giriş tələb olunur';
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if not coalesce(v_admin, false) then
    raise exception 'Yalnız admin';
  end if;

  return query
    select
      am.id, am.user_id, pr.full_name, am.image_data, am.image_hash,
      am.status, am.moderation_reason, am.created_at, am.moderated_at
    from public.avatar_moderations am
    join public.profiles pr on pr.id = am.user_id
    where am.status = p_status
    order by am.created_at asc
    limit 100;
end;
$function$;

-- ---------------------------------------------------------------------
-- 16) guard_avatar_url — profiles.avatar_url bypass bloku
--     avatar_url dəyişə bilər YALNIZ: (a) admin, (b) silinmə/null,
--     (c) əvvəllər təsdiqlənmiş eyni məzmun. Qalan hallar → exception.
-- ---------------------------------------------------------------------
create or replace function public.guard_avatar_url()
returns trigger
language plpgsql
security invoker
set search_path to ''
as $function$
declare
  v_admin boolean;
begin
  if tg_op = 'UPDATE' and new.avatar_url is not distinct from old.avatar_url then
    return new;
  end if;

  -- silinmə / boşaltma → icazəli
  if new.avatar_url is null or length(btrim(new.avatar_url)) = 0 then
    return new;
  end if;

  -- sistem konteksti (signup trigger və s.)
  if auth.uid() is null then
    return new;
  end if;

  select coalesce(p.is_admin, false) into v_admin
    from public.profiles p where p.id = auth.uid();

  if v_admin then
    return new;
  end if;

  -- eyni məzmun əvvəllər TƏSDİQLƏNİB? (təkrar yükləmə)
  if exists (
    select 1 from public.avatar_moderations am
     where am.user_id = new.id
       and am.image_data = new.avatar_url
       and am.status = 'approved'
  ) then
    return new;
  end if;

  raise exception 'avatar_url yalnız moderasiya təsdiqindən sonra dəyişdirilə bilər (42_content_moderation.sql)';
end;
$function$;

drop trigger if exists trg_guard_avatar_url on public.profiles;
create trigger trg_guard_avatar_url
  before insert or update of avatar_url on public.profiles
  for each row execute function public.guard_avatar_url();

-- ---------------------------------------------------------------------
-- 17) RPC grant-ları
-- ---------------------------------------------------------------------
revoke execute on function public.admin_review_feedback(bigint, text, text)
  from public, anon;
revoke execute on function public.admin_remoderate_content(text)
  from public, anon;
revoke execute on function public.admin_review_avatar(bigint, text, text)
  from public, anon;
revoke execute on function public.admin_get_pending_avatars(text)
  from public, anon;
revoke execute on function public.submit_avatar_for_moderation(text)
  from public, anon;
revoke execute on function public.admin_get_feedback(text, text)
  from public, anon;

grant execute on function public.admin_review_feedback(bigint, text, text) to authenticated;
grant execute on function public.admin_remoderate_content(text) to authenticated;
grant execute on function public.admin_review_avatar(bigint, text, text) to authenticated;
grant execute on function public.admin_get_pending_avatars(text) to authenticated;
grant execute on function public.submit_avatar_for_moderation(text) to authenticated;
grant execute on function public.admin_get_feedback(text, text) to authenticated;

commit;

-- =====================================================================
-- Doğrulama:
--   select public.moderate_text('Əla platformadır, təşəkkürlər!');   -- approved
--   select public.moderate_text('s i k');                            -- rejected
--   select public.moderate_text('Get nice, cool stuff!');            -- approved
--   select public.moderate_text('you asshole!');                     -- rejected
--     (collapse uyğunluğu: asshole → ashole nterm)
--   select public.moderate_text('b!tch');                            -- rejected
--     (leet '!': b!tch → bitch)
--   select count(*) from public.moderation_terms;                    -- > 90
-- =====================================================================
