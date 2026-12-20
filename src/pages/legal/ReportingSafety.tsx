
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { REPORTING_SAFETY_VERSION } from '../../lib/legal'

/**
 * Şikayətlər və Təhlükəsizlik Siyasəti (Reporting & Safety) — Feature 4.
 * Mövcud report sistemi (migration 06/32) ilə birgə işləyir.
 */

const SECTIONS = [
  {
    title: '1. Təhlükəsizlik prinsiplərimiz',
    body: [
      'Platformanın təhlükəsizliyi üç əsas prinsipə dayanır: proaktiv qorunma (telefon təsdiqi, CAPTCHA, inam sistemi), sürətli müdaxilə (şikayətlərin ən qısa vaxtda araşdırılması) və şəffaflıq (hər qərarın qeydə alınması).',
      'Hesabınızın təhlükəsizliyi üçün şifrənizi heç kimlə paylaşmayın, şübhəli linklərə klikləməyin. Hesabınızdan şübhəli fəaliyyət görsəniz, dərhal bizə bildirin.',
    ],
  },
  {
    title: '2. Nəyi şikayət etmək olar?',
    body: [
      'İstifadəçilər başqa istifadəçiləri, dərs otağındakı davranışı, materialları və platforma rəylərini (spam, saxta məzmun, təhqir və s.) şikayət edə bilər.',
      'Şikayət səbəbləri: spam, saxta hesab, təqib/narahatedici davranış, uyğunsuz məzmun, aldadıcılıq, platformadan kənar ödəniş təklifi və digər.',
      'Yanlış məlumatla qəsdən şikayət etmək (məsələn, rəqib istifadəçini sıxışdırmaq məqsədilə) özü qayda pozuntusudur.',
    ],
  },
  {
    title: '3. Şikayət necə göndərilir?',
    body: [
      'Seanslar səhifəsində dərs kartındakı "Şikayət et" düyməsindən, rəylər bölməsində rəy kartındakı şikayət düyməsindən və ya istifadəçi profilindən şikayət göndərə bilərsiniz.',
      'Şikayət zamanı səbəb seçmək və qısa izah yazmaq kifayətdir — şahid materialları (ekran görüntüsü və s.) sistem tələb etmir, lakin araşdırma daha sürətlə aparılır.',
    ],
  },
  {
    title: '4. Araşdırma prosesi',
    body: [
      'Şikayət göndərilən kimi statusu "gözləmədə" olur və admin panelinə düşür. Admin şikayəti "baxılır" statusuna keçirir, daxili qeydlər aparır və tərəflərin platformadaxili məlumatlarını (davamiyyət, bildirişlər, əməliyyat tarixçəsi) yoxlayır.',
      'Araşdırma zamanı adminin istifadəçinin telefon nömrəsinə baxması yalnız təhlükəsizlik insidenti və ya şikayət araşdırması səbəbi ilə mümkündür; hər baxış avtomatik jurnala yazılır.',
      'Nəticə: şikayət "həll edildi" (tədbir görüldü) və ya "əsassız" elan olunur. Qərar hər iki halda qeydə alınır və saxlanılır.',
    ],
    legalReview: true,
  },
  {
    title: '5. Tədbirlər və inam sistemi',
    body: [
      'Tədbirlər: xəbərdarlıq, məzmunun gizlədilməsi, inam səviyyəsinin azaldılması, müvəqqəti dayandırma (suspension), ağır hallarda hesabın bağlanması. Azyaşlılara qarşı istənilən şübhəli hadisə dərhal müvafiq orqanlara bildirilir.',
      'Dayandırılmış istifadəçi dərs sorğusu yarada və qəbul edə bilmir; dayandırma müddəti bitdikdə avtomatik qüvvədən düşür.',
    ],
    legalReview: true,
  },
  {
    title: '6. Hüquqi öhdəliklər',
    body: [
      'Qanun tələb etdiyi hallarda (o cümlədən cinayət təhlükəsi daşıyan məzmun) biz məlumatı müvafiq səlahiyyətli orqanlara təqdim etmək hüququnu saxlayırıq.',
      'Bu siyasət İstifadə Şərtləri və İcma Qaydalarının tərkib hissəsidir.',
    ],
    legalReview: true,
  },
]

function ReportingSafety() {
  useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.safetyTitle"
      version={REPORTING_SAFETY_VERSION}
      updatedKey="legal.safetyUpdated"
      sections={SECTIONS}
      related={[
        { labelKey: 'legal.communityTitle', to: '/community-guidelines' },
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
      ]}
    />
  )
}

export default ReportingSafety
