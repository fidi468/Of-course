# Konfiqurasiya Təlimatı — Telefon OTP, Cookie razılığı və əlaqəli xidmətlər

Bu sənəd yeni təhlükəsizlik/hüquqi funksiyaların istehsal (production) mühitinə
qoşulması üçün lazım olan addımları və **sizdən tələb olunan məlumatları**
izah edir. Heç bir secret kodda yazılmayıb — hamısı dashboard/lifecycle
parametrlərində saxlanılır.

## 1. SMS OTP (Supabase Phone Authentication)

Migration 35 tətbiq edildikdən sonra qeydiyyat və növbəti girişlərdə telefon
təsdiqi **konfiqurasiya tələb edir**. Əks halda istifadəçilər aydın xəta görür
("SMS provayderi hələ konfiqurasiya olunmayıb") və dərs/kredit əməliyyatları
server tərəfindən bloklanır.

**Supabase Dashboard → Project Settings → Authentication → Phone:**

| Parametr | Tövsiyə | Qeyd |
| --- | --- | --- |
| SMS Provider | Twilio / MessageBird / Vonage / Textlocal | BİRİ seçib hesab açın; provayder **API açarlarını Supabase dashboard-a** daxil edin (repo-ya yazılmır) |
| Confirm phone | AÇIQ | `auth.users.phone_confirmed_at` yalnız OTP təsdiqində set olunur; `save_verified_phone()` RPC bundan asılıdır |
| OTP Expiry | 60 saniyə | `verifyOtp`-in `type: 'phone_change'` axını |
| Rate limits | Supabase default (SMS/hour/IP) + bizim 60s client cooldown | SMS spamına qarşı |
| CAPTCHA (Auth) | İstəyə bağlı | Supabase Auth səviyyəsində CAPTCHA; əlavə olaraq frontend-də Turnstile tokeni `verify_turnstile` RPC ilə yoxlanır (aktivdirsə) |

**Lazım olan məlumatlar (bizə / Supabase dashboard-a):**
- Seçdiyiniz SMS provayder adı və hesab API açarları (Twilio Account SID + Auth
  Token, MessageBird API key və s.) — bunlar Supabase Auth settings-ə daxil
  edilir, KODA yazılmır.
- Provayder balansı/məhdudiyyətləri (Azərbaycan +994 göndərişini dəstəklədiyini
  yoxlayın).

**Texniki axın (kod tərəfində hazır):**
1. `supabase.auth.updateUser({ phone: '+994XXXXXXXXX' })` → Supabase OTP SMS göndərir
2. `supabase.auth.verifyOtp({ type: 'phone_change', token })` → `auth.users.phone_confirmed_at` set olunur
3. `save_verified_phone()` RPC (SECURITY DEFINER) → `user_phones` cədvəlinə yalnız
   təsdiqlənmiş nömrə yazılır; klient özbaşına dəyər yaza bilmir.
4. Unikallıq: `auth.users.phone` unique + `user_phones.phone` unique
   (paralel qeydiyyat yarışı daxil) + RPC-də başqa hesab yoxlaması.

## 2. Cloudflare Turnstile (mövcud, əlaqəli)

`.env`:
```
VITE_TURNSTILE_SITE_KEY=...        # frontend
```
Server secret (Supabase Vault):
```sql
select vault.create_secret('0x...', 'turnstile_secret');
```
Telefon OTP göndərmə düyməsi də CAPTCHA arxasındandır (aktivdirsə).

## 3. Cookie razılığı

- Kod dəyişikliyi tələb etmir; razılıq qeydləri brauzer `localStorage` +
  `cookie_consents` cədvəlində (migration 37) saxlanılır.
- Versiya: `CONSENT_VERSION = '1.0'` (`src/lib/consent.ts`) — siyasət maddələri
  dəyişəndə artırılır.
- Qeydiyyatdan keçmiş istifadəçi üçün razılıq həm də DB-yə yazılır; qonaq üçün
  yalnız brauzerdə.

## 4. Versiya şüurlu razılıq (document_consents)

- Sənəd versiyaları İKİ yerdə saxlanılır və sinxron saxlanmalıdır:
  - `src/lib/legal.ts` (frontend mənbəyi: TERMS 1.1, PRIVACY 1.1, COMMUNITY 1.0,
    COOKIE 1.0, SAFETY 1.0, COPYRIGHT 1.0)
  - `document_versions` cədvəli (migration 37 seed — eyni dəyərlər)
- Sənəd mətnini maddi dəyişdirsəniz: versiyanı hər ikisində artırın → bütün
  istifadəçilər növbəti girişdə yenidən razılıq verir.
- Dərs otağı xəbərdarlığı: `CLASSROOM_NOTICE_VERSION = '1.0'` — mətn dəyişəndə
  artırılır.

## 5. PDF material yükləmə

- Bucket `lesson-files` migration 38 ilə avtomatik yaradılır (private, 10MB,
  yalnız `application/pdf`).
- Limit dəyişmək: `src/lib/uploadConfig.ts` (frontend) + bucket
  `file_size_limit` (SQL) sinxron saxlanılmalıdır. DB-də sərt CHECK limiti 25MB.
- **Antivirus**: Supabase Storage daxili AV skan etmir. Fayllar yalnız
  təsdiqlənmiş istifadəçilərdən, yalnız `application/pdf` MIME + magic-bytes
  yoxlaması ilə qəbul olunur və yalnız dərs iştirakçılarına görünür. Əlavə
  skan (məs. ClamAV Edge Function) gələcək addım kimi qeyd olunur — hazırda
  AÇIQ risk qəbuludur.

## 6. Ehtiyat nüsxə və bərpa (Feature 8)

- **Supabase PITR / daily backups**: Dashboard → Database → Backups. Free
  plan-larda gündəlik nüsxə; Pro plan-larda point-in-time recovery.
- **Əlavə SQL ixrac**: ayda bir dəfə `supabase db dump` (və ya dashboard
  Backups → Download) mühafizə edilir.
- **Bərpa planı**: 1) backup-ı yeni layihəyə bərpa et → 2) `VITE_SUPABASE_URL`
  dəyiş → 3) Render-də redeploy. Migrationlar `src/database/` sıra ilə
  idempotentdir — bərpa sonrası `35–39` arası təkrar işlətmək təhlükəsizdir.

## 7. Lazım olan API açarları (xülasə — kodda heç nə hardcode edilmir)

| Xidmət | Hanada qurulur | Bizə lazım olan |
| --- | --- | --- |
| SMS OTP | Supabase Dashboard → Auth → Phone | Provayder seçimi + provayder API açarları (dashboard-a daxil edilir) |
| Production DB icrası | Management API | **FRESH Supabase access token** (köhnəsi ləğv edilib — yeni token göndərəndə migration-ları tətbiq edib E2E testləri icra edəcəyik) |
| CAPTCHA | Cloudflare + Supabase Vault | Mövcud Turnstile açarları (əgər aktivdirsə) |

## 8. Migration-ların tətbiq sırası

`src/database/` — 35 → 36 → 37 → 38 → 39 (hər biri atomik və idempotentdir;
SQL Editor-da sıra ilə və ya bizə token verin — biz tətbiq edək).

Tətbiqdən SONRA: SMS provider konfiqurasiyası olmadan yeni qeydiyyatlar
dərs/kredit əməliyyatlarını icra edə bilməyəcək (existing istifadəçilər də
telefon əlavə edənə qədər). Bu bilərəkdən edilir (Feature 1 tələbi) — buna
görə deploy və SMS konfiqurasiyası eyni gün aparılmalıdır.
