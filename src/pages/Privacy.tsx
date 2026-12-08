
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PRIVACY_VERSION } from '../lib/legal'

/**
 * Məxfilik Siyasəti — İnkişaf Planı X.1.
 * Şəxsi məlumatların emalı qaydaları, analitikanın məxfilik prinsipi
 * (telefon/e-poçt analitikaya ötürülmür) və istifadəçi hüquqları.
 */

const SECTIONS: Array<{ title: string; body: string[] }> = [
  {
    title: '1. Topladığımız məlumatlar',
    body: [
      'Hesab məlumatları: ad və soyad, e-poçt ünvanı, universitet, bio mətn, könüllü əlavə etdiyiniz profil şəkli.',
      'Platforma məlumatları: əlavə etdiyiniz bacarıqlar, yaratdığınız dərs sorğuları, dərs davamiyyəti qeydləri (qoşulma/çıxma vaxtı), aldığınız və yazdığınız rəylər, kredit əməliyyatları.',
      'Texniki məlumatlar: dil seçimi, giriş sessiyası. Qeydiyyatda CAPTCHA yoxlaması üçün Cloudflare Turnstile istifadə olunur.',
    ],
  },
  {
    title: '2. Məlumatları necə istifadə edirik',
    body: [
      'Məlumatlar hesabın işləməsi, dərslərin təşkili, kredit əməliyyatlarının aparılması, bildirişlərin göndərilməsi və platformanın təhlükəsizliyinin təmin edilməsi üçün istifadə olunur.',
      'E-poçt ünvanınız hesabın təsdiqlənməsi, şifrə bərpası və dərs xatırlatmaları üçün istifadə olunur — reklam göndərilmir.',
    ],
  },
  {
    title: '3. Analitika və məxfilik',
    body: [
      'Platformanın inkişafı üçün ümumi hadisə statistikası toplanır: qeydiyyatlar, bacarıq axtarışları, dərs sorğuları, tamamlanan dərslər, abunəlik alışları və təqvimə əlavə etmələr.',
      'Analitikada ad, e-poçt, telefon və digər şəxsi məlumatlar ÖTÜRÜLMÜR — yalnız hadisə növü və tarixi saxlanılır.',
      'Analitika ilə bağlı istifadəçi razılığı tələb olunan hallarda bildiriş göstərilir.',
    ],
  },
  {
    title: '4. Üçüncü tərəf xidmətləri',
    body: [
      'Verilənlər bazası və autentifikasiya Supabase, video dərslər Jitsi Meet, insan yoxlanışı Cloudflare Turnstile və yerləşdirmə Render xidmətləri ilə təmin olunur. Bu xidmətlər yalnız platformanın işləməsi üçün zəruri olan məlumatları alır.',
      'Video dərs otaqları yalnız həmin dərsin iştirakçıları üçün yaradılır; dərs linki digər istifadəçilərə açıq deyil.',
    ],
  },
  {
    title: '5. Məlumatların saxlanması və təhlükəsizliyi',
    body: [
      'Məlumatlar şifrəli bağlantı (HTTPS) üzərindən ötürülür və Supabase verilənlər bazasında sətir səviyyəli təhlükəsizlik (RLS) qaydaları ilə qorunur.',
      'Bildiriş tarixçəsi avtomatik təmizlənir (oxunmuşlar 7 gün, oxunmamışlar 30 gün sonra). Şübhəli hadisələrin qeydləri təhlükəsizlik auditi üçün saxlanılır.',
    ],
  },
  {
    title: '6. Sizin hüquqlarınız',
    body: [
      'Profil məlumatlarınızı istənilən vaxt profil səhifəsindən dəyişə bilərsiniz.',
      'Hesabın silinməsi və ya üzərinizdə saxlanan məlumatlar barədə məlumat almaq istəyiniz üçün platformadaxili şikayət mexanizmindən istifadə edin. Sorğular 30 gün ərzində cavablandırılır.',
    ],
  },
  {
    title: '7. Uşaqların məxfiliyi',
    body: [
      'Platforma 13 yaşdan kiçik istifadəçilər üçün nəzərdə tutulmayıb. Bu yaş qrupuna aid hesabların aşkarlanması halında məlumatlar silinir.',
    ],
  },
  {
    title: '8. Siyasətin yenilənməsi',
    body: [
      'Bu siyasət vaxtaşırı yenilənə bilər. Əhəmiyyətli dəyişikliklər platformada dərc olunur.',
    ],
  },
]

function Privacy() {
  const { t } = useTranslation()

  return (
    <main className="min-h-[calc(100vh-80px)] bg-white px-4 py-10 text-[#291078]">
      <article className="mx-auto max-w-[760px]">
        <Link to="/" className="text-2xl font-bold text-[#281078]">Of Course</Link>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{t('legal.privacyTitle')}</h1>
          <span className="rounded-full bg-[#f4e1fb] px-3 py-1 text-[10px] font-semibold text-[#8b20d5]">
            {t('legal.versionBadge', { version: PRIVACY_VERSION })}
          </span>
        </div>
        <p className="mt-2 text-xs text-[#796b9e]">{t('legal.privacyUpdated')}</p>
        <p className="mt-3 rounded-xl border border-[#ead0f6] bg-[#faf4fd] px-4 py-3 text-[11px] leading-5 text-[#604c85]">
          {t('legal.reviewDisclaimer')}
        </p>

        <div className="mt-8 space-y-7">
          {SECTIONS.map(section => (
            <section key={section.title}>
              <h2 className="text-base font-bold">{section.title}</h2>
              {section.body.map((paragraph, i) => (
                <p key={i} className="mt-2 text-sm leading-6 text-[#4a3a6b]">{paragraph}</p>
              ))}
            </section>
          ))}
        </div>

        <p className="mt-10 text-sm text-[#8065a8]">
          {t('legal.relatedTerms')}{' '}
          <Link to="/terms" className="font-semibold text-[#8b20d5] underline">
            {t('legal.termsTitle')}
          </Link>
        </p>
      </article>
    </main>
  )
}

export default Privacy
