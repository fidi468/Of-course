
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { REPORTING_SAFETY_VERSION } from '../../lib/legal'
import { legalSections } from '../../lib/legalContent'

/**
 * Şikayətlər və Təhlükəsizlik Siyasəti (Reporting & Safety) — Feature 4.
 * Faza 4: gövdə 4 dildə (src/lib/legalContent).
 * Mövcud report sistemi (migration 06/32) ilə birgə işləyir.
 */

function ReportingSafety() {
  const { i18n } = useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.safetyTitle"
      version={REPORTING_SAFETY_VERSION}
      updatedKey="legal.safetyUpdated"
      sections={legalSections('safety', i18n.resolvedLanguage ?? 'az')}
      related={[
        { labelKey: 'legal.communityTitle', to: '/community-guidelines' },
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
      ]}
    />
  )
}

export default ReportingSafety
