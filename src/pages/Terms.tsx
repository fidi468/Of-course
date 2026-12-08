
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { TERMS_VERSION } from '../lib/legal'

/**
 * İstifadə Şərtləri — İnkişaf Planı X.1.
 * Kredit sisteminin pul olmadığını, davranış qaydalarını, yaş həddini və
 * abunəlik/ləğv qaydalarını izah edən sənəd.
 */

const SECTIONS: Array<{ title: string; body: string[] }> = [
  {
    title: '1. Xidmətin mahiyyəti',
    body: [
      'Of Course — gənclərin bilik və bacarıqlarını paylaşdığı kredit əsaslı mübadilə platformasıdır. Platformada istifadəçilər həm öyrənən, həm də öyrədən rolunda iştirak edə bilərlər.',
      'Kreditlər rəsmi valyuta DEYİL, pul vahidi DEYİL və real ödəniş vasitəsi kimi qəbul olunmur. Kreditlər yalnız platforma daxilində dərs mübadiləsi üçün istifadə olunur və nağdlaşdırıla bilməz.',
    ],
  },
  {
    title: '2. Hesab və qeydiyyat',
    body: [
      'Hesab yaratmaq üçün etibarlı e-poçt ünvanı tələb olunur. Qeydiyyatdan sonra e-poçt ünvanınızı təsdiqləməlisiniz; təsdiqlənməmiş hesablarla dərs sorğusu yaratmaq və bacarıq əlavə etmək məhdudlaşdırılır.',
      'Hər istifadəçi yalnız bir hesab yarada bilər. Saxta, təkrar və ya başqasının adından açılmış hesablar admin tərəfindən dayandırıla bilər.',
      'Şifrənizin məxfiliyini qorumaq sizin məsuliyyətinizdir. Hesabınızdan başqa şəxs tərəfindən istifadə olunduğunu görsəniz, dərhal bizə bildirin.',
    ],
  },
  {
    title: '3. İctimaiyyət üçün açıq profil',
    body: [
      'Adınız, profil şəkliniz, bio mətniniz, əlavə etdiyiniz bacarıqlar və aldığınız rəylər platformanın digər istifadəçilərinə görünür. Bu məlumatları yerləşdirərkən şəxsi əlaqə vasitələrinizi (telefon, ünvan) paylaşmamağınız tövsiyə olunur.',
    ],
  },
  {
    title: '4. Dərslər və davranış qaydaları',
    body: [
      'Video dərslərdə iştirak edən hər iki tərəf bir-birinə hörmət göstərməlidir. Təhqir, təhdid, narahatedici davranış, diskriminasiya və uyğunsuz məzmun qadağandır.',
      'Dərs otağında icazəsiz səs, video və ekran yazısı almaq qadağandır. Qaydaları pozan iştirakçılar barədə şikayət göndərilə bilər və admin müvafiq tədbir görür.',
      'Dərsin başlamasından əvvəl tərəflərə göstərilən davranış qaydalarını qəbul etmək dərsə qoşulmanın şərtidir.',
    ],
  },
  {
    title: '5. Kredit sistemi',
    body: [
      'Qeydiyyatda hər istifadəçiyə başlanğıc hədiyyə olaraq 3 saatlıq kredit verilir. Dərs verdikdə kredit qazanırsınız, dərs aldığınızda xərcləyirsiniz.',
      'Kredit balansı mənfiyə düşə bilməz. Dərs sorğusu yaratmaq üçün balansınız sorğunun müddətindən az olmamalıdır.',
      'Kredit köçürməsi dərsin avtomatik tamamlanmasından sonra və yalnız bir dəfə həyata keçirilir. Mübahisəli hallarda kredit köçürməsi müvəqqəti dayandırılır və admin qərarı gözləyir.',
    ],
  },
  {
    title: '6. Abunəlik və ləğv',
    body: [
      'Platforma Freemium (pulsuz), Premium və Premium Plus paketləri təklif edir. Paketlər fərqli kredit bonusları və aktiv bacarıq limitləri verir.',
      'Ödənişli paketə keçid üçün müvafiq ödəniş həyata keçirilir. Abunəliyi istənilən vaxt ləğv edə bilərsiniz; ləğv cari ödəniş dövrünün sonunda qüvvəyə minir.',
      'Ödəniş uğursuz olarsa, paketin üstünlükləri növbəti dövr üçün aktivləşmir və hesab avtomatik Freemium-a keçir.',
    ],
  },
  {
    title: '7. Yaş həddi və azyaşlıların qorunması',
    body: [
      'Platformadan istifadə üçün minimum yaş 13-dür. 18 yaşından kiçik istifadəçilər valideyn və ya qanuni nümayəndənin razılığı ilə platformadan istifadə etməlidirlər.',
      'Azyaşlılara qarşı hər hansı şübhəli davranış dərhal aşkarlanaraq hesab dayandırılır və müvafiq orqanlara bildirilir.',
    ],
  },
  {
    title: '8. Şikayətlər və mübahisələr',
    body: [
      'İstifadəçi profillərini və ya dərs iştirakçılarını şikayət edə bilər. Şikayətlər admin panelində nəzərdən keçirilir; qərarlar admin qeydləri ilə saxlanılır.',
      'Dərsin keyfiyyəti ilə bağlı mübahisə halında admin hər iki tərəfin davamiyyət məlumatlarını nəzərə alaraq kreditin köçürülməsi və ya geri qaytarılması barədə qərar verir.',
    ],
  },
  {
    title: '9. Məsuliyyətin məhdudlaşdırılması',
    body: [
      'Of Course dərslərin keyfiyyətinə, tərəflər arası razılaşmaların icrasına və istifadəçilərin bir-birlərinə qarşı davranışlarına görə məsuliyyət daşımır.',
      'Platforma "olduğu kimi" təqdim olunur; fasiləsiz işləmə təmin edilmir. Texniki nasazlıqlar nəticəsində yaranan itkilər üçün platformanın məsuliyyəti hesabınızdakı kredit həcmi ilə məhdudlaşır.',
    ],
  },
  {
    title: '10. Şərtlərin dəyişdirilməsi',
    body: [
      'Bu şərtlər vaxtaşırı yenilənə bilər. Dəyişikliklər platformada dərc olunduqdan sonra qüvvəyə minir və platformadan istifadə etməyə davam etməklə yenilənmiş şərtləri qəbul etmiş sayılırsınız.',
      'Bu şərtlərlə bağlı suallarınız üçün platformadaxili şikayət mexanizmindən istifadə edə bilərsiniz.',
    ],
  },
]

function Terms() {
  const { t } = useTranslation()

  return (
    <main className="min-h-[calc(100vh-80px)] bg-white px-4 py-10 text-[#291078]">
      <article className="mx-auto max-w-[760px]">
        <Link to="/" className="text-2xl font-bold text-[#281078]">Of Course</Link>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{t('legal.termsTitle')}</h1>
          <span className="rounded-full bg-[#f4e1fb] px-3 py-1 text-[10px] font-semibold text-[#8b20d5]">
            {t('legal.versionBadge', { version: TERMS_VERSION })}
          </span>
        </div>
        <p className="mt-2 text-xs text-[#796b9e]">{t('legal.termsUpdated')}</p>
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
          {t('legal.relatedPrivacy')}{' '}
          <Link to="/privacy" className="font-semibold text-[#8b20d5] underline">
            {t('legal.privacyTitle')}
          </Link>
        </p>
      </article>
    </main>
  )
}

export default Terms
