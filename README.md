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

- **Qeydiyyat & təhlükəsizlik** — e-poçt təsdiqi, **MƏCBURİ telefon OTP təsdiqi (SMS, +994, E.164)**, CAPTCHA (Turnstile), rate limit, RLS, trust səviyyələri, şübhəli hadisə jurnalı
- **Admin təhlükəsizliyi** — telefon nömrəsinə yalnız səbəb göstərilməklə, audit jurnalı ilə çıxış (`sensitive_access_log`)
- **Cookie razılığı** — 3 seçimli banner (hamısı / yalnız zərurilər / tənzimləmə), 3 kateqoriya, versiyalı qeyd (brauzer + DB), `/cookie-settings`
- **Hüquqi sənədlər** — İstifadə Şərtləri, Məxfilik, Cookie Siyasəti, İcma Qaydaları, Şikayət & Təhlükəsizlik, Müəllif Hüququ (`/terms`, `/privacy`, `/cookies`, `/community-guidelines`, `/safety`, `/copyright`); sənəd başına versiyalı razılıq (`document_consents`)
- **Dərs otağı xəbərdarlığı** — otağa hər girişdə versiyalı məlumatlandırma + təsdiq qeydi
- **Materiallar** — qeydlər, keçidlər, ev tapşırıqları, xülasə + **PDF yükləmə (magic-bytes yoxlaması, private bucket, imzalı URL ilə baxış/endirmə)**
- **Seanslarım** — status/fənn filtrləri + **tək tarix filtri (GG.AA.İİİİ, saat qurşağı-düzgün)**
- **Bacarıq kataloqu** — axtarış + kateqoriya filtri, top müəllimlər, admin təsdiqli yeni bacarıq təklifləri
- **Dərs sorğuları** — 1–4 saatlıq seanslar, balans yoxlanışı, qəbul/rədd/ləğv
- **Təqvim** — həftəlik görünüş, status rəngləri, Google Calendar + .ics eksportu
- **Video dərs otağı** — Jitsi, davamiyyət izləmə (heartbeat, qoşulma/çıxma vaxtı), avtomatik tamamlama (≥80% davamiyyət)
- **Kredit sistemi** — atomik köçürmə, təkrar icraya qarşı qorunan, admin yoxlamalı mübahisə axını (`pending_review`)
- **Pulqabı** — balans, tam tarixçə, filtrlər, həftəlik qazanc/xərc qrafiki, bonus kreditlər
- **Abunəlik paketləri** — Freemium (0₺, 1 bacarıq), Premium (12₺, +6 saat/ay, 2 bacarıq), Premium Plus (20₺, +12 saat/ay, 5 bacarıq); limitdən artıq bacarıqlar passivləşdirilir
- **Rəylər** — tamamlanmış dərslərdən sonra 5 ulduz + rəy, müəllim profilində orta bal
- **Platforma rəyləri** — `user_feedback` (1 istifadəçi = 1 rəy), ictimai statistika, admin moderasiyası (səbəb + audit), şikayət axını
- **Portfolio və sertifikatlar** — sertifikat, diplom, GitHub layihəsi, şəxsi portfolio və iş nümunələri (6 növ, istəyə bağlı, istifadəçi başına maks. 12 element)
- **Bildirişlər** — 14 tip, Realtime, brauzer bildirişləri, avtomatik xatırlatmalar (24h / 1h / 10min), tam /notifications səhifəsi (Hamısı/Oxunmamış tabları, hamısını oxunmuş et, kliklə bağlı səhifəyə keçid)
- **Admin paneli** — platforma statistikası, pending_review dərslər, bacarıq təklifləri, şikayətlər, istifadəçi idarəsi, **telefon baxış jurnalı**, **rəy moderasiyası**
- **Analitika** — hadisə izləmə (`sign_up`, `skill_search`, `lesson_request`, `lesson_complete`, `subscription_purchase`, `calendar_add`), şəxsi məlumat ötürülmür; **yalnız cookie razılığı ilə aktivləşir**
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
| **30** | **30_achievements_and_goals.sql** | **Nailiyyətlər (badge) + təlim məqsədləri — server tərəfli hesablama (FINAL DEFENSE)** |
| **31** | **31_wallet_history.sql** | **Kredit tarixçəsi RPC: filtrlər, tarix aralığı, balance before/after, pagination (FINAL DEFENSE)** |
| **32** | **32_reports_upgrade.sql** | **Şikayətlər: daxili admin qeydləri, filtrlər, status keçidləri + audit (FINAL DEFENSE)** |
| **33** | **33_admin_analytics.sql** | **Admin analitikası: KPI + 4 qrafik datası, tarix aralığı (FINAL DEFENSE)** |
| **34** | **34_report_admin_fixes.sql** | **E2E testlə aşkarlanan PL/pgSQL ad qeyri-müəyyənliklərinin düzəlişi: submit_report (06) + get_reports_admin (32) (PRODUCTION TESDİQLİ)** |
| **35** | **35_phone_verification.sql** | **Məcburi telefon OTP təsdiqi: user_phones (E.164, +994), save_verified_phone RPC, kredit/dərs qapısı, security_events super-seti (YENİ)** |
| **36** | **36_admin_phone_access.sql** | **Admin telefon çıxışı: səbəb məcburi, sensitive_access_log audit jurnalı, server-side admin yoxlaması (YENİ)** |
| **37** | **37_consent_documents.sql** | **Sənəd başına versiyalı razılıqlar + dərs otağı təsdiqi + cookie razılıq qeydləri + qeydiyyat trigger-i (YENİ)** |
| **38** | **38_pdf_materials.sql** | **PDF materiallar: kind='pdf', fayl sütunları + CHECK-lər, private lesson-files bucket + storage RLS (YENİ)** |
| **39** | **39_user_feedback.sql** | **Platforma rəyləri: user_feedback (1 istifadəçi=1 rəy), feedback_reports, admin moderasiyası + audit, anon üçün profiles icazəsi (YENİ)** |
| **40** | **40_disable_phone_gates.sql** | **Telefon OTP qapılarının MÜVƏQQƏTİ ləğvi: lesson_requests RLS (09), respond_to_request (09), set_user_plan (22); user_phones və RPC-lər QALIR — geri qaytarmaq asan (YENİ)** |
| **41** | **41_bilo_questions.sql** | **Bilo sualları: istifadəçi sualı → admin cavabı → hazır suallar (YENİ)** |
| **42** | **42_content_moderation.sql** | **Məzmun moderasiyası: moderation_terms/whitelist, admin_review_feedback RPC (YENİ)** |
| **43** | **43_availability_dates.sql** | **Müsaitlik günləri: user_availability_dates (YENİ)** |
| **44** | **44_admin_deletes.sql** | **Admin silmə: admin_delete_bilo_question (+FAQ kaskadı) + admin_delete_feedback (səbəb mütləq), hər ikisi audit jurnalına yazılır (YENİ)** |
| **45** | **45_name_moderation.sql** | **Ad moderasiyası: validate/precheck_display_name, guard_profile_name, admin_rename_user (YENİ)** |
| **46** | **46_public_catalog.sql** | **Açıq katalog: anon SELECT (skills, user_skills, profiles+trust_level, portfolios, approved reviews), get_teacher_public_stats anon (YENİ)** |
| **47** | **47_reviews_moderation.sql** | **Rəylər: user_feedback.is_featured + admin_toggle_feedback_featured + 15-simvol min-length trigger (feedback+reviews) (YENİ)** |
| **48** | **48_referral_starting_credits.sql** | **Referal: referral_code/referred_by + claim_referral (+1 kredit); 3 başlanğıc krediti profil tamamlamaya bağlı: claim_starting_credits; handle_new_user kredit=0 (YENİ)** |
| **49** | **49_account_deletion.sql** | **Hesab silmə: request_account_deletion — şəxsi məzmun silinir, profil anonymize, auth.users silinir (YENİ)** |
| **50** | **50_auth_hardening.sql** | **Aut təhlükəsizliyi: verify_turnstile anon grant + log_client_security_event + security_events tip superset (YENİ)** |
| **51** | **51_escrow_trial.sql** | **Kredit qorunması (ESCROW): müəllim qəbul edəndə kredit bloklanır, bitəndə buraxılır, ləğvdə qayıdır; sınaq dərsi 0.5 kredit/30 dəq (limit: 2 sınaq, müəllim başına 1); credit_balance/amount/duration numeric; check_booking_conflict numeric uyğun (YENİ)** |
| **52** | **52_qa_bugfixes_and_hardening.sql** | **QA: Turnstile Edge fallback, Contact validasiyası, i18n parite, SPA rewrite (frontend yanında)** |
| **53** | **53_bilo_ai_usage.sql** | **Bilo AI istifadə jurnalı (Edge Function bilo-chat ilə)** |
| **54** | **54_social_login_name_fix.sql** | **Sosial giriş: sanitize_signup_name + handle_new_user sanitizasiya + social_name_sanitized audit (YENİ)** |
| **55** | **55_welcome_credits_at_signup.sql** | **BUG FIX: qeydiyyatda dərhal +3 başlanğıc krediti (48-in claim-gate-i çağırılmırdı); 54-ün sanitizasiyasını qoruyur; remedia (YENİ)** |
| **56** | **56_subscription_bonus_balance_fix.sql** | **BUG FIX: set_user_plan abunəlik bonusunu balansa yazmırdı — atomik balans+tarixçə; balans≠Σtx remedia (YENİ)** |
| **57** | **57_group_learning.sql** | **QRUP DƏRSLƏRİ: app_settings, group_lessons, group_participants, group_waitlist; status maşını (draft→open→confirmed→in_progress→completed/cancelled + waiting_for_participants); qeydiyyatda kredit KESİLMİR; iştirak əsaslı idempotent köçürmə (attended ödəyir, müəllim faktiki cəmi alır); waitlist promosiyası; təkrar-vaxt (təklif+cavablar); get_group_room server tərəfli icazə; cron: deadline/təsdiq/gözləmə-ləğv/xatırlatma 24h+1h/auto-complete (YENİ)** |
| **58** | **58_email_notifications.sql** | **AĞILLI E-POÇT: notification_preferences (master+13 növ, RLS), notification_queue (idempotensiya, retry backoff), enqueue_notification_email (tercih qapısı), kredit-tx trigger (bütün kredit axınları e-poçt), group_notify/notify_request_change/send_lesson_reminders e-poçt inteqrasiyası; cron email-queue-processor (pg_net → Edge) (YENİ)** |
| **59** | **59_group_public_view.sql** | **Qrup kəşfi üçün ictimai VIEW (group_lesson_cards): yalnız saylar + ictimai sahələr; room_name/e-poçt YOXDUR (YENİ)** |
| **60** | **60_group_email_upgrade.sql** | **Qrup dərsləri və ağıllı e-poçt təkmilləşdirməsi: gözləmə siyahısı maraq bildirişi, qrup rəyləri, iştirak təsdiqi (YENİ)** |
| **61** | **61_fixes_and_secure_chat.sql** | **OAuth (Facebook/Google) icazə düzəlişi (`email_is_confirmed`), dərs otağı giriş və toqquşma düzəlişləri + TƏHLÜKƏSİZ REAL-VAXT ÇAT SİSTEMİ: Request-to-Chat (1 ilkin düz mətn mesajı, link qadağası, 24s cooldown), 3 söhbət növü (`direct`, `individual_lesson`, `group_lesson`), bloklama (`user_blocks`), moderator şikayətləri (`message_reports`), məxfilik tənzimləmələri (`chat_preferences`), RLS + Realtime (YENİ)** |

## Deploy

Render statik hostingdən istifadə edir (`npm run build` → `dist/`). SPA deep-link fallback üçün `public/_redirects` və `public/404.html` hazırdır — `/admin`, `/login` kimi birbaşa ünvanlar işləyir. `main` branch-ə push Render-də avtomatik deploy edir.

**TELEFON OTP — MÜVƏQQƏTİ LƏĞV EDİLDİ (miqrasiya 40):** İstifadəçi təlimatı ilə
SMS provayderi konfiqurasiya olunmadığı üçün telefon OTP qapıları `40_disable_phone_gates.sql`
vasitəsilə ləğv edilib — dərs və kredit əməliyyatları artıq telefon təsdiyi tələb etmir.
`user_phones` cədvəli, `phone_is_verified`, `save_verified_phone` və admin RPC-ləri saxlanılıb.
Yenidən aktivləşdirmək üçün: miqrasiya 35-in 4a/4b/4c bölmələrini təkrar işlət + frontend-də
telefon UI-ni geri qaytar (git revert). Konfiqurasiya təlimatı: `docs/configuration-guide.md`.

## Layihə sənədləri

- Ətraflı inkişaf planı: `Of_Course_Inkişaf_Plani.pdf`
- Konfiqurasiya təlimatı (SMS OTP, cookie, backup): `docs/configuration-guide.md`
- Hüquqi yoxlama siyahısı (⚖ işarəli maddələr): `docs/legal-review-checklist.md`
- Miqrasiya siyahısı və test ssenariləri: `src/database/` başlıq şərhləri
- Production E2E testi (token tələb edir): `scripts/e2e_security_legal.py`
