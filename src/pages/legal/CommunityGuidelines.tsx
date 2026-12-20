
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { COMMUNITY_GUIDELINES_VERSION } from '../../lib/legal'

/**
 * İcma Qaydaları (Community Guidelines) — Feature 4.
 * Qeydiyyatda məcburi razılıq tələb edən üç sənəddən biridir.
 */

const SECTIONS = [
  {
    title: '1. Hansı mühit yaradırıq?',
    body: [
      'Of Course — tələbələrin bir-birinə bacarıq öyrətdiyi, qarşılıqlı hörmətə əsaslanan bir icmadır. Hər istifadəçi eyni zamanda həm öyrənən, həm öyrədəndir; ona görə də buradakı qaydalar hər iki rola eyni şəkildə aiddir.',
      'Bu qaydalar dərs otaqları, materiallar, rəylər, bildirişlər, profil məzmunu və platformanın bütün ünsiyyət kanallarına aiddir.',
    ],
  },
  {
    title: '2. Hörmət və davranış',
    body: [
      'Təhqir, zorakılıq, təhdid, diskriminasiya (irq, din, cins, yaşayış yeri, əlillik və s. üzrə), qorxutma və alçaldıcı şərhlər qadağandır.',
      'Başqa istifadəçilərin şəxsi məlumatlarını (telefon, ünvan, şəxsi sosial hesablar) icazəsiz yaymaq, reklam məqsədilə təzyiq etmək qadağandır.',
      'Spam, təkrar mesajlar, eyni məzmunu kütləvi şəkildə göndərmək, saxta hesablar yaratmaq və sistemdən avtomatik istifadə etmək qadağandır.',
    ],
  },
  {
    title: '3. Dərslərdə gözləntilər',
    body: [
      'Dərsə razılaşdırılmış vaxtda qoşulun. Qarşı tərəfə əvvəlcədən xəbər vermədən dərsə gecikmək və ya dərsə qoşulmamaq, o tərəfin vaxtını israf edir — belə davranışlar təkrarlandıqda inam balınızın aşağı düşməsinə səbəb ola bilər.',
      'Dərs otağında icazəsiz səs, video və ya ekran yazısı almaq qadağandır. Yazı yalnız hər iki tərəfin açıq razılığı ilə aparıla bilər.',
      'Dərs materialları (o cümlədən PDF fayllar) yalnız həmin dərsin iştirakçıları üçündür; materialları icazəsiz paylaşmaq Müəllif Hüququ Siyasətimizin pozuntusudur.',
      'Dərs otağında paylaşdığınız hər hansı məzmun üçün məsuliyyət sizə aiddir — platforma dərs məzmununa nəzarət etmir.',
    ],
  },
  {
    title: '4. Rəylər və qiymətləndirmələr',
    body: [
      'Rəyləriniz real təcrübənizə əsaslanmalıdır. Şəxsi məlumat, reklam və ya başqa istifadəçiləri alçaldan məzmun rəy kimi qəbul edilmir və moderatorlar tərəfindən gizlədilə bilər.',
      'Saxta rəy və qiymətləndirmələr (özünü və ya dostunu süni şişirtmək, rəqibi qaraşimalamaq) qadağandır.',
    ],
  },
  {
    title: '5. Nəticələr',
    body: [
      'Bu qaydaların pozuntusu barədə şikayətlər admin tərəfindən araşdırılır. Pozuntunun ağırlığından asılı olaraq: xəbərdarlıq, materialın gizlədilməsi, müəyyən müddətə hesabın dayandırılması və ağır təkrar pozuntularda hesabın birdəfəlik bağlanması tətbiq oluna bilər.',
      'Dayandırma qərarı barədə bildiriş hesab sahibinə çatdırılır; qərardan şikayət etmək mümkündür.',
    ],
    legalReview: true,
  },
  {
    title: '6. Qaydaların dəyişdirilməsi',
    body: [
      'Qaydalar yenilənəndə versiya nömrəsi artırılır və yeni versiya növbəti girişdə yenidən qəbul tələb olunur. Davam etmək üçün yeni versiyanı qəbul etmək lazımdır; qəbul etməyənlər hesabından istifadəni dayandırmaq seçiminə malikdir.',
    ],
  },
]

function CommunityGuidelines() {
  useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.communityTitle"
      version={COMMUNITY_GUIDELINES_VERSION}
      updatedKey="legal.communityUpdated"
      sections={SECTIONS}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.safetyTitle', to: '/safety' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
      ]}
    />
  )
}

export default CommunityGuidelines
