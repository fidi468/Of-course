
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { COPYRIGHT_VERSION } from '../../lib/legal'

/**
 * Müəllif Hüququ və Əqli Mülkiyyət Siyasəti — Feature 4.
 * PDF material dəstəyi (Feature 6) ilə əlaqəli qaydaları daxil edir.
 */

const SECTIONS = [
  {
    title: '1. Sizin məzmununuz',
    body: [
      'Platformaya yüklədiyiniz materialların (qeydlər, PDF fayllar, profil mətnləri, portfoliolar) müəllif hüququ sizə qalır. Yükləməklə siz platformaya bu materialları dərs iştirakçılarına göstərmək və texniki saxlama üçün məhdud lisenziya verirsiniz — materialın özü heç vaxt platformanın mülkiyyətinə keçmir.',
    ],
    legalReview: true,
  },
  {
    title: '2. Yalnız sizə məxsus məzmun yükləyin',
    body: [
      'Dərs materiallarını yükləyərkən müəllif hüququ ilə qorunan başqa şəxslərin əsərlərini (kitablar, tədris materialları, ödənişli kursların məzmunu və s.) icazəsiz yükləmək qadağandır.',
      'Maraqlarınızı pozan materiallar barədə bildiriş (takedown) göndərə bilərsiniz: şikayət mexanizmi vasitəsilə materialın URL-i, əsərin təsviri və səlahiyyətinizi əks etdirən məlumatları göndərin.',
    ],
    legalReview: true,
  },
  {
    title: '3. Bildirişlərin (takedown) icrası',
    body: [
      'Etibarlı bildiriş daxil olanda material araşdırılma müddətinə gizlədilə bilər və yükləyən istifadəçidən izahat tələb olunur. Araşdırma nəticəsində material silinir və ya bərpa olunur.',
      'Əsassız bildirişlər (rəqibi sıxışdırmaq məqsədilə) İcma Qaydalarının pozuntusu kimi qiymətləndirilir.',
    ],
    legalReview: true,
  },
  {
    title: '4. Platformanın məzmunu',
    body: [
      'Of Course adı, loqosu, dizayn elementləri və platformanın öz tərtibatları platformanın əqli mülkiyyətidir; onları icazəsız kommersiya məqsədilə istifadə etmək qadağandır.',
      'Video dərs otaqlarında aparılan söhbətlərin və dərslərin məzmunu istifadəçilərə aiddir; platforma bu məzmuna nəzarət etmir və onun üçün cavabdeh deyil.',
    ],
  },
  {
    title: '5. Dərs otağı xəbərdarlığı',
    body: [
      'Dərs otağına hər daxil olma zamanı xatırladılır: platforma dərslərin və söhbətlərin bütün məzmununa nəzarət etmir; davranışa, paylaşdığınız məlumata və müəllif hüquqlarına riayətə görə məsuliyyət iştirakçılara aiddir. Platformanın təhlükəsizlik öhdəlikləri və şikayət araşdırma hüququ qüvvədə qalır.',
    ],
  },
  {
    title: '6. Bu siyasətin dəyişdirilməsi',
    body: [
      'Bu siyasət dəyişəndə versiya nömrəsi artırılır və yeni versiya bu səhifədə dərc olunur. Bu sənəd İstifadə Şərtlərinin tərkib hissəsidir.',
    ],
  },
]

function Copyright() {
  useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.copyrightTitle"
      version={COPYRIGHT_VERSION}
      updatedKey="legal.copyrightUpdated"
      sections={SECTIONS}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.communityTitle', to: '/community-guidelines' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
      ]}
    />
  )
}

export default Copyright
