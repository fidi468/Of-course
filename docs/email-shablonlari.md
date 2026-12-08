# E-poçt şablonları — Supabase Dashboard quraşdırması

## Şifrə bərpası: həm LINK, həm 6 rəqəmli KOD

Tətbiqin şifrə bərpası iki kanalı dəstəkləyir:

1. **Link kanalı** — e-poçtdakı link `/reset-password` ünvanına gedir (SPA deep-link
   fallback düzəlişindən sonra birbaşa linklər də açılır: `404.html` handoff).
2. **Kod kanalı** — e-poçtdakı 6 rəqəmli kod `/reset-password?mode=code`
   səhifəsində e-poçt ünvanı ilə birlikdə daxil edilir (`verifyOtp` type `recovery`).

### Quraşdırma addımları

1. Supabase Dashboard → **Authentication → Emails → Templates**
2. **Reset Password** şablonunu aç
3. Məzmunu aşağıdakı şablonla əvəz et → **Save**

### Reset Password şablonu (yapışdır)

```html
<h2 style="margin:0 0 16px;font-family:Arial,sans-serif;color:#24105c;">Şifrə bərpası — Of Course</h2>
<p style="font-family:Arial,sans-serif;color:#4a3a6b;">Salam!</p>
<p style="font-family:Arial,sans-serif;color:#4a3a6b;">Hesabının şifrəsini dəyişmək üçün <strong>iki yol</strong> var:</p>

<div style="border:1px solid #ecd1f6;border-radius:12px;padding:16px;margin:16px 0;background:#fbf0fd;">
  <p style="margin:0 0 8px;font-family:Arial,sans-serif;color:#24105c;"><strong>1. Link ilə:</strong></p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#8520d0;color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;padding:12px 24px;border-radius:12px;">Şifrəni bərpa et</a>
  <p style="margin:8px 0 0;font-family:Arial,sans-serif;color:#8065a8;font-size:12px;">Link açılmırsa, bu ünvanı kopyala-bura ed:<br>{{ .ConfirmationURL }}</p>
</div>

<div style="border:1px solid #ecd1f6;border-radius:12px;padding:16px;margin:16px 0;background:#ffffff;">
  <p style="margin:0 0 8px;font-family:Arial,sans-serif;color:#24105c;"><strong>2. Kod ilə (link işləməsə):</strong></p>
  <p style="margin:0 0 12px;font-family:Arial,sans-serif;color:#4a3a6b;">Bu 6 rəqəmli kodu tətbiqdə «Kodla davam et» səhifəsində e-poçt ünvanınla birlikdə daxil et:</p>
  <p style="margin:0 0 12px;font-family:'Courier New',monospace;font-size:32px;letter-spacing:8px;color:#281078;text-align:center;"><strong>{{ .Token }}</strong></p>
  <a href="https://of-course-l5fh.onrender.com/reset-password?mode=code" style="display:inline-block;border:2px solid #edc4fa;color:#8520d0;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;padding:12px 24px;border-radius:12px;">Kodla davam et</a>
</div>

<p style="font-family:Arial,sans-serif;color:#8065a8;font-size:12px;">Kod 60 dəqiqə ərzində etibarlıdır. Bu istəği siz tələb etməmisinizsə, bu e-poçtu görməzdən gəlin — hesabınız dəyişməz qalır.</p>

<p style="font-family:Arial,sans-serif;color:#c0a8d6;font-size:12px;">Of Course — Share Knowledge. Earn Credits. Learn Together.</p>
```

> **Vacib:** `{{ .ConfirmationURL }}` və `{{ .Token }}` Supabase-in yerləşdirilməli dəyişənləridir —
> onları dəyişməyin. `{{ .Token }}` məhz OTP kodunu (6 rəqəm) verir.

### Alternativ: tətbiq linki fərqlidirsə

Şablonda `https://of-course-l5fh.onrender.com` ünvanı tətbiqin canlı ünvanıdır.
Başqa domenə köçürsən, həmin sətri yenilə.

### İstifadəçi axını

```
E-poçt → link klik (YOL 1: birbaşa forma)   → /reset-password (PASSWORD_RECOVERY hadisəsi → forma)
       → link açılmır (YOL 2: kod)          → /reset-password?mode=code → kod + e-poçt → forma
       → heç nə işləmir (YOL 3: yardım)     → /reset-password → «Kodla davam et» düyməsi
```

## Qeydiyyat təsdiq e-poçtu (ixtiyari)

Eyni prinsiplə **Confirm signup** şablonuna da `{{ .Token }}` əlavə edilə bilər.
Qeyd: tətbiq hazırda qeydiyyat təsdiqi üçün yalnız link axınını dəstəkləyir
(kod axını üçün `/register`-ə OTP modul lazımdır) — ona görə Confirm signup
şablonunda yalnız link saxlanması tövsiyə olunur.
