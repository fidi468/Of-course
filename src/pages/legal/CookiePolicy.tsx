
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { COOKIE_POLICY_VERSION } from '../../lib/legal'

/**
 * Cookie Siyasəti — Feature 4 (razılıq banneri ilə birgə işləyir).
 * Versiya COOKIE_POLICY_VERSION ilə sinxrondur.
 *
 * [⚖] — hüquqi yoxlama tələb edən maddələr docs/legal-review-checklist.md-də.
 */

const SECTIONS = [
  {
    title: '1. Kukilər nədir?',
    body: [
      'Kuki — veb-saytın brauzerinizdə (və ya brauzerin yerli yaddaşında) saxladığı kiçik mətn fayllarıdır. Onlar saytın düzgün işləməsini, seçimlərinizi xatırlamasını və istifadə təcrübəsini yaxşılaşdırmasını təmin edir.',
      'Of Course daxil ola bilməyiniz üçün mütləq zəruri olan kukilərdən başqa heç bir qeyri-zəruri kuki sizin razılığınız olmadan aktivləşdirilmir. Bu razılığı ilk səfərdə göstərilən bannerdə verirsiniz və istənilən vaxt "Cookie tənzimləmələri" bölməsindən dəyişə bilərsiniz.',
    ],
  },
  {
    title: '2. Kateqoriyalar',
    body: [
      'Zəruri (Essential) kukilər — deaktiv edilə bilməz. Bunlar: giriş sessiyasının idarə olunması (Supabase Auth), təhlükəsizlik yoxlamaları (CAPTCHA, sürə limiti), hüquqi razılıq qeydlərinizin saxlanması və səhifədaxili yönləndirmələrin yadda saxlanması.',
      'Funksional (Functional) yaddaş — razılıq verəndə aktivləşir: aydın/qaranlıq tema seçimi, dil seçimi, Bilo köməkçisinin irəliləyişi, brauzer bildirişləri üstünlüyü. Razılıq olmadan bu seçimləri istifadə etsəniz, onlar yalnız cari sessiya üçün yadda saxlanılır və brauzeri bağlayan kimi silinir.',
      'Analitik (Analytics) — razılıq verəndə aktivləşir: saytın hansı bölmələrinin istifadə olunduğunu öyrənmək üçün hadisə sayğları (məsələn, qeydiyyat, axtarış). Analitikada telefon, e-poçt və digər şəxsi məlumatlar işlənmir.',
    ],
  },
  {
    title: '3. Yadda saxlanan elementlərin tam siyahısı',
    body: [
      'ofcourse-cookie-consent (zəruri) — razılıq qeydiniz: versiya, seçilmiş kateqoriyalar, qərar vaxtı. Sizin seçimlərinizi tətbiq etmək üçün lazımdır; silinərsə banner yenidən göstərilir.',
      'Supabase Auth sessiya kukiləri (zəruri) — hesabınıza daxil olma vəziyyətini qoruyur, yalnız icazə verilmiş əməliyyatların icrasına imkan verir.',
      'Tema və dil seçimi (funksional) — ofcourse-theme və i18next_lng elementləri seçimlərinizi xatırlayır; razılıq verəndə brauzerdə saxlanılır.',
      'Bilo və səyahət irəliləyişi (funksional) — köməkçi məsləhətləri bir dəfə göstərməmək üçün irəliləyiş qeydi.',
      'ofcourse-spa-dest (zəruri, sessiya bitəndə silinir) — daxil keçid linklərinin düzgün açılması üçün yönləndirmə yaddaşı.',
    ],
  },
  {
    title: '4. Razılığın idarə olunması',
    body: [
      'İlk səfərdə 3 seçim təklif olunur: bütün kukiləri qəbul etmək, yalnız zəruriləri saxlamaq və ya kateqoriyaları bir-bir seçmək. "Yalnız zəruri" seçimi qeyri-zəruri kateqoriyaları deaktiv etməklə bərabər tutulur — imtina heç vaxt gizli variant deyil.',
      'Seçiminizi sonradan dəyişmək üçün istənilən vaxt "Cookie tənzimləmələri" səhifəsindən istifadə edin. Razılığın versiyası, vaxtı və seçilmiş kateqoriyalar hesabınızda da saxlanılır (giriş etmişsinizsə) — bu qeydlər Məxfilik Siyasətimizə uyğun işlənir.',
      'Bu siyasət dəyişəndə versiya nömrəsi artırılır və qeyri-zəruri kukilərin istifadəsi üçün lazımi hallarda yenidən razılıq istənilir.',
    ],
    legalReview: true,
  },
  {
    title: '5. Üçüncü tərəf kukiləri',
    body: [
      'Video dərs otaqları Jitsi Meet (meet.jit.si) tərəfindən təmin olunur. Dərs otağına qoşulanda Jitsi öz texniki kukilərini və yerli yaddaş elementlərini istifadə edə bilər — bunlar Of Course-un nəzarətində deyil, Jitsi-nin öz məxfilik qaydalarına tabedir.',
      'CAPTCHA (aktivdirsə) Cloudflare Turnstile tərəfindən təmin olunur və avtomatik istifadəni ayırd etmək üçün zəruri texniki məlumatlar ötürülür.',
    ],
    legalReview: true,
  },
  {
    title: '6. Bu siyasətin dəyişdirilməsi',
    body: [
      'Bu sənəd vaxtaşırı yenilənə bilər. Hazırkı versiya həmişə bu səhifədə yayımlanır. Suallarınız üçün platformadaxili şikayət və əlaqə kanallarından istifadə edə bilərsiniz.',
    ],
  },
]

function CookiePolicy() {
  useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.cookiePolicyTitle"
      version={COOKIE_POLICY_VERSION}
      updatedKey="legal.cookieUpdated"
      sections={SECTIONS}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
        { labelKey: 'cookies.settingsTitle', to: '/cookie-settings' },
      ]}
    />
  )
}

export default CookiePolicy
