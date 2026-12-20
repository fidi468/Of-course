
import LegalDocPage from '../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { TERMS_VERSION } from '../lib/legal'

/**
 * İstifadə Şərtləri — v1.1.
 * v1.0-dan fərqlər: telefon təsdiqi (Feature 1), cookie razılığına istinad,
 * dərs otağı xəbərdarlığı, PDF material qaydaları, platforma rəyləri.
 * [⚖] — hüquqi yoxlama tələb edən maddələr (docs/legal-review-checklist.md).
 */

const SECTIONS = [
  {
    title: '1. Xidmətin mahiyyəti',
    body: [
      'Of Course — gənclərin bilik və bacarıqlarını paylaşdığı kredit əsaslı mübadilə platformasıdır. Platformada istifadəçilər həm öyrənən, həm də öyrədən rolunda iştirak edə bilərlər.',
      'Kreditlər rəsmi valyuta DEYİL, pul vahidi DEYİL və real ödəniş vasitəsi kimi qəbul olunmur. Kreditlər yalnız platforma daxilində dərs mübadiləsi üçün istifadə olunur və nağdlaşdırıla bilməz.',
    ],
  },
  {
    title: '2. Hesab, qeydiyyat və TELEFON TƏSDİQİ',
    body: [
      'Hesab yaratmaq üçün etibarlı e-poçt ünvanı və şifrə tələb olunur. E-poçt ünvanınızı təsdiqləməlisiniz.',
      'Qeydiyyat eyni zamanda Azərbaycan (+994) mobil nömrəsinin SMS OTP kodu ilə təsdiqini tələb edir. Telefon təsdiqlənməyən hesab tam aktivləşmir: dərs sorğusu yaratmaq, sorğuları qəbul etmək və kredit/abunəlik əməliyyatları aparımaq mümkün deyil. Mövcud istifadəçilər növbəti girişdə nömrələrini əlavə edib təsdiqləyirlər.',
      'Bir mobil nömrə yalnız bir hesaba bağlana bilər. Hər istifadəçi yalnız bir hesab yarada bilər; saxta, təkrar və ya başqasının adından açılmış hesablar admin tərəfindən dayandırıla bilər.',
      'Şifrənizin məxfiliyini qorumaq sizin məsuliyyətinizdir. Hesabınızdan başqa şəxs tərəfindən istifadə olunduğunu görsəniz, dərhal bizə bildirin.',
    ],
    legalReview: true,
  },
  {
    title: '3. İctimaiyyət üçün açıq profil',
    body: [
      'Adınız, profil şəkliniz, bio mətniniz, əlavə etdiyiniz bacarıqlar və aldığınız dərs rəyləri platformanın digər istifadəçilərinə görünür.',
      'Telefon nömrəniz profilinizdə GÖSTƏRİLMİR: o, yalnız təsdiq məqsədilə saxlanılır və yalnız səlahiyyətli admin tərəfindən, təhlükəsizlik insidenti və ya şikayət araşdırması zamanı, hər baxış jurnala yazılmaqla baxıla bilər (ətraflı: Məxfilik Siyasəti).',
    ],
  },
  {
    title: '4. Dərslər, dərs otağı və davranış qaydaları',
    body: [
      'Video dərslərdə iştirak edən hər iki tərəf bir-birinə hörmət göstərməlidir. Təhqir, təhdid, narahatedici davranış, diskriminasiya və uyğunsuz məzmun qadağandır (İcma Qaydaları).',
      'Dərs otağına daxil olarkən göstərilən bildirişə əsasən: platforma dərslərin və dərs otağı söhbətlərinin bütün məzmununa nəzarət etmir; davranışa, paylaşdığınız məlumata və müəllif hüquqlarına riayətə görə məsuliyyət iştirakçılara aiddir. Platformanın təhlükəsizlik öhdəlikləri və şikayət araşdırma hüququ qüvvədə qalır.',
      'Dərs otağında icazəsiz səs, video və ekran yazısı almaq qadağandır. Qaydaları pozan iştirakçılar barədə şikayət göndərilə bilər və admin müvafiq tədbir görür.',
    ],
    legalReview: true,
  },
  {
    title: '5. Dərs materialları (PDF daxil)',
    body: [
      'Müəllim dərs üçün qeydlər, keçidlər, ev tapşırıqları və PDF fayllar əlavə edə bilər. Materiallar yalnız həmin dərsin iştirakçılarına görünür; müəllif öz materialını yeniləyə və silə bilər.',
      'PDF yükləmə limiti və fayl növü yoxlamaları tətbiq olunur; müəllif hüququ ilə qorunan məzmunu icazəsiz yükləmək qadağandır (Müəllif Hüququ Siyasəti).',
    ],
  },
  {
    title: '6. Kredit sistemi',
    body: [
      'Qeydiyyatda hər istifadəçiyə başlanğıc hədiyyə olaraq 3 saatlıq kredit verilir. Dərs verdikdə kredit qazanırsınız, dərs aldığınızda xərcləyirsiniz.',
      'Kredit balansı mənfiyə düşə bilməz. Dərs sorğusu yaratmaq üçün balansınız sorğunun müddətindən az olmamalıdır.',
      'Kredit köçürməsi dərsin avtomatik tamamlanmasından sonra və yalnız bir dəfə həyata keçirilir. Mübahisəli hallarda kredit köçürməsi müvəqqəti dayandırılır və admin qərarı gözləyir.',
    ],
  },
  {
    title: '7. Abunəlik və ləğv',
    body: [
      'Platforma Freemium (pulsuz), Premium və Premium Plus paketləri təklif edir. Paketlər fərqli kredit bonusları və aktiv bacarıq limitləri verir.',
      'Abunəliyi istənilən vaxt ləğv edə bilərsiniz; ləğv cari ödəniş dövrünün sonunda qüvvəyə minir. Ödəniş uğursuz olarsa, hesab avtomatik Freemium-a keçir.',
    ],
  },
  {
    title: '8. Platforma rəyləri',
    body: [
      'Giriş etmiş istifadəçilər platforma haqqında 1-5 ulduzla qiymətləndirmə və rəy yazmaq imkanına malikdir; hər istifadəçi yalnız bir rəy saxlayır və onu redaktə edə/silə bilər.',
      'Rəylər real hesablardan gəlir; şəxsi məlumatlar rəylərdə göstərilmir. Qaydalara zidd rəylər admin tərəfindən səbəb göstərilməklə gizlədilə bilər.',
    ],
  },
  {
    title: '9. Cookie və razılıqlar',
    body: [
      'Platforma zəruri, funksional və analitik kukilərdən istifadə edir; qeyri-zəruri kateqoriyalar yalnız sizin razılığınızla aktivləşir. Ətraflı: Cookie Siyasəti və "Cookie tənzimləmələri" bölməsi.',
      'Qeydiyyat və sənəd versiyaları dəyişdikdə yeni versiyaya razılıq tələb olunur; razılıq verməmək halında hesabdan istifadə dayandırıla bilər.',
    ],
  },
  {
    title: '10. Yaş həddi və azyaşlıların qorunması',
    body: [
      'Platformadan istifadə üçün minimum yaş 13-dür. 18 yaşından kiçik istifadəçilər valideyn və ya qanuni nümayəndənin razılığı ilə platformadan istifadə etməlidirlər.',
      'Azyaşlılara qarşı hər hansı şübhəli davranış dərhal aşkarlanaraq hesab dayandırılır və müvafiq orqanlara bildirilir.',
    ],
    legalReview: true,
  },
  {
    title: '11. Şikayətlər və mübahisələr',
    body: [
      'İstifadəçi profillərini, dərs iştirakçılarını, materialları və rəyləri şikayət edə bilərsiniz. Şikayətlər admin panelində nəzərdən keçirilir; qərarlar admin qeydləri ilə saxlanılır (Şikayətlər və Təhlükəsizlik Siyasəti).',
      'Dərsin keyfiyyəti ilə bağlı mübahisə halında admin hər iki tərəfin davamiyyət məlumatlarını nəzərə alaraq kreditin köçürülməsi və ya geri qaytarılması barədə qərar verir.',
    ],
  },
  {
    title: '12. Məsuliyyətin məhdudlaşdırılması',
    body: [
      'Of Course dərslərin keyfiyyətinə, tərəflər arası razılaşmaların icrasına və istifadəçilərin bir-birlərinə qarşı davranışlarına görə məsuliyyət daşımır.',
      'Platforma "olduğu kimi" təqdim olunur; fasiləsiz işləmə təmin edilmir. Texniki nasazlıqlar nəticəsində yaranan itkilər üçün platformanın məsuliyyəti hesabınızdakı kredit həcmi ilə məhdudlaşır.',
    ],
    legalReview: true,
  },
  {
    title: '13. Şərtlərin dəyişdirilməsi',
    body: [
      'Bu şərtlər vaxtaşırı yenilənə bilər. Maddi dəyişikliklərdə versiya artırılır və növbəti girişdə yeni versiyanı qəbul etmək tələb olunur; qəbul etməyən istifadəçilər hesabdan istifadəni dayandıra bilərlər.',
      'Bu şərtlərlə bağlı suallarınız üçün platformadaxili şikayət mexanizmindən istifadə edə bilərsiniz.',
    ],
  },
]

function Terms() {
  useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.termsTitle"
      version={TERMS_VERSION}
      updatedKey="legal.termsUpdated"
      sections={SECTIONS}
      related={[
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
        { labelKey: 'legal.cookiePolicyTitle', to: '/cookies' },
        { labelKey: 'legal.communityTitle', to: '/community-guidelines' },
      ]}
    />
  )
}

export default Terms
