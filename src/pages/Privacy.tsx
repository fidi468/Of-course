
import LegalDocPage from '../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { PRIVACY_VERSION } from '../lib/legal'

/**
 * Məxfilik Siyasəti — v1.1.
 * v1.0-dan fərqlər: telefon nömrəsinin saxlanma/çıkış/silinmə qaydaları,
 * admin baxış auditinin izahı, cookie razılıq qeydləri, ehtiyat nüsxələr.
 * [⚖] — hüquqi yoxlama tələb edən maddələr (docs/legal-review-checklist.md).
 */

const SECTIONS = [
  {
    title: '1. Topladığımız məlumatlar',
    body: [
      'Hesab məlumatları: ad və soyad, e-poçt ünvanı, təsdiqlənmiş mobil telefon nömrəsi (+994, SMS OTP ilə), universitet, bio mətn, könüllü əlavə etdiyiniz profil şəkli.',
      'Platforma məlumatları: əlavə etdiyiniz bacarıqlar, yaratdığınız dərs sorğuları, dərs davamiyyəti qeydləri (qoşulma/çıxma vaxtı), aldığınız və yazdığınız rəylər, dərs materiallarınız, kredit əməliyyatları, hüquqi razılıq qeydləri (sənəd, versiya, tarix).',
      'Texniki məlumatlar: dil seçimi, giriş sessiyası, cookie razılıq seçiminiz. Qeydiyyat və OTP göndərmə zamanı CAPTCHA yoxlaması üçün Cloudflare Turnstile istifadə olunur.',
    ],
  },
  {
    title: '2. TELEFON NÖMRƏSİ — saxlanma və çıxış qaydaları',
    body: [
      'Telefon nömrəniz profilde YOX, ayrıca məxfi cədvəldə saxlanılır. Onu yalnız siz və səlahiyyətli admin görə bilər; başqa istifadəçilər üçün o, heç bir sorğuda görünmür.',
      'Admin nömrənizə YALNIZ üç səbəblə baxa bilər: təhlükəsizlik insidenti, şikayət araşdırması və ya əsaslandırılmış əlaqə ehtiyacı. Hər baxış avtomatik olaraq audit jurnalına yazılır: kim, hansı səbəblə, nə vaxt baxıb. Bu jurnalın özü də yalnız adminlərə açıqdır.',
      'Nömrəniz e-poçt təsdiqi, hesabın təhlükəsizliyi və spamın qarşısının alınması üçün istifadə olunur. Nömrəniz heç vaxt ictimai profildə, rəylərdə və ya analitikada göstərilmir.',
    ],
    legalReview: true,
  },
  {
    title: '3. Məlumatları necə istifadə edirik',
    body: [
      'Məlumatlar hesabın işləməsi, dərslərin təşkili, kredit əməliyyatlarının aparılması, bildirişlərin göndərilməsi və platformanın təhlükəsizliyinin təmin edilməsi üçün istifadə olunur.',
      'E-poçt ünvanınız hesabın təsdiqlənməsi, şifrə bərpası və dərs xatırlatmaları üçün istifadə olunur — reklam göndərilmir.',
      'Hüquqi razılıq qeydləriniz (hansı sənədin hansı versiyasını nə vaxt qəbul etmisiniz) qanuni sübut dəyəri daşıdığı üçün dəyişilməz şəkildə saxlanılır.',
    ],
  },
  {
    title: '4. Analitika və məxfilik',
    body: [
      'Platformanın inkişafı üçün ümumi hadisə statistikası toplanır: qeydiyyatlar, bacarıq axtarışları, dərs sorğuları, tamamlanan dərslər, abunəlik alışları və təqvimə əlavə etmələr.',
      'Analitikada ad, e-poçt, telefon və digər şəxsi məlumatlar ÖTÜRÜLMÜR — yalnız hadisə növü və tarixi saxlanılır.',
      'Analitik hadisələri yalnız cookie razılığında aktivləşir; razılığı geri çəksəniz, yeni hadisələr yazılmır.',
    ],
  },
  {
    title: '5. Cookie razılıq qeydləri',
    body: [
      'Cookie seçiminizin vaxtı, versiyası və seçilmiş kateqoriyalar brauzerinizdə və (giriş etmişsinizsə) hesabınızda saxlanılır. Ətraflı siyahı Cookie Siyasətindədir.',
    ],
  },
  {
    title: '6. Üçüncü tərəf xidmətləri',
    body: [
      'Verilənlər bazası, autentifikasiya və fayl saxlama Supabase; SMS OTP ötürülməsi Supabase-in qoşduğu SMS provayderi (o cümlədən Twilio/Vonage/MessageBird/Textlocal); video dərslər Jitsi Meet; insan yoxlanışı Cloudflare Turnstile; yerləşdirmə Render tərəfindən təmin olunur. Bu xidmətlər yalnız platformanın işləməsi üçün zəruri olan məlumatları alır.',
      'Bu xidmətlərin bir qismi Azərbaycan sərhədlərindən kənarda yerləşə bilər; nömrəniz yalnız OTP çatdırılma məqsədilə onlara ötürülür.',
    ],
    legalReview: true,
  },
  {
    title: '7. Məlumatların saxlanması və təhlükəsizliyi',
    body: [
      'Məlumatlar şifrəli bağlantı (HTTPS) üzərindən ötürülür və Supabase verilənlər bazasında sətir səviyyəli təhlükəsizlik (RLS) qaydaları ilə qorunur.',
      'Bildiriş tarixçəsi avtomatik təmizlənir (oxunmuşlar 7 gün, oxunmamışlar 30 gün sonra). Şübhəli hadisələrin qeydləri təhlükəsizlik auditi üçün saxlanılır.',
      'Verilənlər bazasının müntəzəm ehtiyat nüsxələri saxlanılır; fəlakət halında bərpa planı tətbiq olunur (bax: README — Ehtiyat nüsxə).',
    ],
    legalReview: true,
  },
  {
    title: '8. Sizin hüquqlarınız',
    body: [
      'Profil məlumatlarınızı istənilən vaxt profil səhifəsindən dəyişə bilərsiniz; rəylərinizi redaktə və silə bilərsiniz.',
      'Hesabın silinməsi, telefon nömrənizin silinməsi və ya üzərinizdə saxlanan məlumatlar barədə məlumat almaq istəyiniz üçün platformadaxili şikayət mexanizmindən istifadə edin. Sorğular 30 gün ərzində cavablandırılır. Hesab silinəndə profil, bacarıqlar, rəylər və nömrə qeydləri birlikdə silinir; qanuni qeydlərin (razılıq tarixçəsi, təhlükəsizlik jurnalı) bir qismi qanuni öhdəliklərə uyğun saxlanıla bilər.',
    ],
    legalReview: true,
  },
  {
    title: '9. Uşaqların məxfiliyi',
    body: [
      'Platforma 13 yaşdan kiçik istifadəçilər üçün nəzərdə tutulmayıb. Bu yaş qrupuna aid hesabların aşkarlanması halında məlumatlar silinir.',
    ],
    legalReview: true,
  },
  {
    title: '10. Siyasətin yenilənməsi',
    body: [
      'Bu siyasət vaxtaşırı yenilənir. Maddi dəyişikliklərdə versiya artır və növbəti girişdə yeni versiyanı qəbul etmək tələb olunur.',
    ],
  },
]

function Privacy() {
  useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.privacyTitle"
      version={PRIVACY_VERSION}
      updatedKey="legal.privacyUpdated"
      sections={SECTIONS}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.cookiePolicyTitle', to: '/cookies' },
        { labelKey: 'legal.safetyTitle', to: '/safety' },
      ]}
    />
  )
}

export default Privacy
