# Of Course — Bacarıq Mübadilə Platforması

**Share Knowledge. Earn Credits. Learn Together.**

Gənclərin bilik və bacarıqlarını paylaşmasını asanlaşdıran, kredit əsaslı mübadilə platforması. Həm öyrənən, həm öyrədən ol!

- **Canlı demo:** https://of-course-l5fh.onrender.com
- **Admin panel:** `/admin` (yalnız admin hesabları üçün)

## Texnologiya

| Lay | Texnologiya |
| --- | --- |
| Frontend | React 19 + TypeScript + Vite |
| Dizayn | Tailwind CSS 4 |
| Backend | Supabase (PostgreSQL, Auth, RLS, RPC, pg_cron) |
| Video dərslər | Jitsi Meet (əsas) + Daily.co (test provayderi) |
| İnsan yoxlanışı | Cloudflare Turnstile |
| Hosting | Render (statik, SPA fallback) |

## Əsas funksiyalar

- **Qeydiyyat & təhlükəsizlik** — e-poçt təsdiqi, CAPTCHA (Turnstile), rate limit, RLS, trust səviyyələri, şübhəli hadisə jurnalı
- **Bacarıq kataloqu** — axtarış + kateqoriya filtri, top müəllimlər, admin təsdiqli yeni bacarıq təklifləri
- **Dərs sorğuları** — 1–4 saatlıq seanslar, balans yoxlanışı, qəbul/rədd/ləğv
- **Təqvim** — həftəlik görünüş, status rəngləri, Google Calendar + .ics eksportu
- **Video dərs otağı** — Jitsi, davamiyyət izləmə (heartbeat, qoşulma/çıxma vaxtı), avtomatik tamamlama (≥80% davamiyyət)
- **Kredit sistemi** — atomik köçürmə, təkrar icraya qarşı qorunan, admin yoxlamalı mübahisə axını (`pending_review`)
- **Pulqabı** — balans, tam tarixçə, filtrlər, həftəlik qazanc/xərc qrafiki, bonus kreditlər
- **Abunəlik paketləri** — Freemium (0₺, 1 bacarıq), Premium (12₺, +6 saat/ay, 2 bacarıq), Premium Plus (20₺, +12 saat/ay, 5 bacarıq); limitdən artıq bacarıqlar passivləşdirilir
- **Rəylər** — tamamlanmış dərslərdən sonra 5 ulduz + rəy, müəllim profilində orta bal
- **Portfolio və sertifikatlar** — sertifikat, diplom, GitHub layihəsi, şəxsi portfolio və iş nümunələri (6 növ, istəyə bağlı, istifadəçi başına maks. 12 element)
- **Bildirişlər** — 14 tip, Realtime, brauzer bildirişləri, avtomatik xatırlatmalar (24h / 1h / 10min), tam `/notifications` səhifəsi (Hamısı/Oxunmamış tabları, hamısını oxunmuş et, kliklə bağlı səhifəyə keçid)
- **Cookie razılığı** — versiyalı banner (v1.0): "Yalnız zəruri" seçimində tema və dil seçimləri davamlı yadda saxlanmır (yalnız sessionStorage); "Hamısını qəbul et" — localStorage. Ardıcıl modal prioriteti: hüquqi razılıq → cookie banner → onboarding turu
- **Dil aşkarlanması** — ilk ziyarətdə brauzer dili (az/en/ru/tr, fallback az); manual seçim brauzer dilindən üstün və razılığa bağlı yadda saxlanılır
- **Admin paneli** — platforma statistikası, pending_review dərslər, bacarıq təklifləri, şikayətlər, istifadəçi idarəsi
- **Analitika** — hadisə izləmə (`sign_up`, `skill_search`, `lesson_request`, `lesson_complete`, `subscription_purchase`, `calendar_add`), şəxsi məlumat ötürülmür
- **Hüquqi sənədlər** — İstifadə şərtləri (`/terms`), Məxfilik siyasəti (`/privacy`), qeydiyyatda razılıq

## Quraşdırma

```bash
npm install
cp .env.example .env   # dəyərləri Supabase Dashboard → API bölməsindən doldur
npm run dev
```

### Mühit dəyişənləri (`.env`)

```ini
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<anon key>

# İxtiyari:
VITE_JITSI_DOMAIN=meet.jit.si           # xüsusi Jitsi serveri (default: meet.jit.si)
VITE_TURNSTILE_SITE_KEY=                # Cloudflare Turnstile (yazmasan CAPTCHA gizlənir)
VITE_VIDEO_PROVIDER=                    # 'jitsi' (default) | 'daily' — yalnız TEST üçün
```

## Verilənlər bazası

Miqrasiyalar `src/database/` qovluğundadır və **Supabase Dashboard → SQL Editor**-da sıra ilə işlədilir. Hər fayl idempotentdir (təkrar işlətmək təhlükəsizdir).

| # | Fayl | Təyinat |
| --- | --- | --- |
| 01–02 | 01_tables.sql, 02_security_functions.sql | Əsas cədvəllər, RPC-lər, RLS, qeydiyyat bonusu |
| 03 | 03_reviews.sql | Rəy cədvəli (ixtiyari) |
| 04–05 | 04_lesson_rooms.sql, 05_live_lesson_timing.sql | Video otaqlar, dərs vaxtı |
| 06–08 | 06–08 | Moderasiya, davamiyyət, Turnstile |
| 09–10 | 09–10 | E-poçt təsdiqi məcburiyyəti, avtomatik tamamlama |
| 11–15 | 11–15 | Təhlükəsizlik audit jurnalı, rəy yoxlanışı, davamiyyət hardening |
| 16–17 | 16–17 | Atomik otaq yaradılması, bildirişlər + xatırlatmalar |
| 18–19 | 18–19 | Bacarıq təklifləri |
| 20–21 | 20–21 | reviews.skill_id, admin RPC düzəlişləri |
| **22** | **22_subscriptions.sql** | **Abunəlik paketləri, bacarıq limitləri (YENİ)** |
| **23** | **23_analytics.sql** | **Analitika hadisələri (YENİ)** |
| **24** | **24_admin_stats.sql** | **Admin platforma statistikası (YENİ)** |
| **25** | **25_teacher_portfolios.sql** | **Portfolio və sertifikatlar (YENİ)** |
| **26** | **26_user_legal_consents.sql** | **Qeydiyyat hüquqi razılığı, versiyalı uçot (YENİ)** |
| **27** | **27_lesson_experience.sql** | **Dərs təcrübəsi / üst-üstə düşmə qorunması (YENİ)** |
| **28** | **28_attendance_confirmation_split.sql** | **İki tərəfli davamiyyət təsdiqi (YENİ)** |
| **29** | **29_calendar_and_profile.sql** | **Canlı teqvim: Realtime yayımı + açıq profil RPC-ləri (YENİ)** |

### Daily.co test provayderi (SQL tələb etmir — Edge Function)

Mövcud Jitsi inteqrasiyası saxlanılır; Daily.co AYRI provayder kimi əlavə olundu
(`src/lib/video/`, `src/components/DailyRoom.tsx`). Aktivləşdirmə addımları:

1. **Daily.co hesabı** → daily.co → API açarı yarat (server-side secret!)
2. **Edge Function deploy:** `supabase/functions/daily-video-session/` faylı:
   ```bash
   supabase functions deploy daily-video-session --project-ref zahacxbgfvvljaapapmw
   # yaxud Dashboard → Edge Functions → New function → fayl məzmununu köçür
   ```
3. **Secret təyini:** Dashboard → Edge Functions → Secrets:
   `DAILY_API_KEY=<daily.co açarı>` (SUPABASE_URL / SERVICE_ROLE avtomatik)
4. **Test rejimi:** brauzer konsolunda
   `sessionStorage.setItem('ofcourse-video-provider', 'daily')` → dərs otağı Daily ilə açılır
5. Müqayisəli test keçəndən sonra production-a keçid: `.env` → `VITE_VIDEO_PROVIDER=daily`

Açar frontend bundle-a və GitHub-a yerləşdirilmir — yalnız server secret-i kimi.

## Deploy

Render statik hostingdən istifadə edir (`npm run build` → `dist/`). SPA deep-link fallback üçün `public/_redirects` və `public/404.html` hazırdır — `/admin`, `/login` kimi birbaşa ünvanlar işləyir. `main` branch-ə push Render-də avtomatik deploy edir.

## Layihə sənədləri

- Ətraflı inkişaf planı: `Of_Course_Inkişaf_Plani.pdf`
- Miqrasiya siyahısı və test ssenariləri: `src/database/` başlıq şərhləri
