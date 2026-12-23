
import LegalDocPage from '../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { PRIVACY_VERSION } from '../lib/legal'
import { legalSections } from '../lib/legalContent'

/**
 * Məxfilik Siyasəti — v1.1 (Faza 4: gövdə 4 dildə — src/lib/legalContent).
 * v1.0-dan fərqlər: telefon nömrəsinin saxlanma/çıxış/silmə qaydaları,
 * admin baxış auditinin izahı, cookie razılıq qeydləri, ehtiyat nüsxələr.
 * [⚖] — hüquqi yoxlama tələb edən maddələr (docs/legal-review-checklist.md).
 */

function Privacy() {
  const { i18n } = useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.privacyTitle"
      version={PRIVACY_VERSION}
      updatedKey="legal.privacyUpdated"
      sections={legalSections('privacy', i18n.resolvedLanguage ?? 'az')}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.cookiePolicyTitle', to: '/cookies' },
        { labelKey: 'legal.safetyTitle', to: '/safety' },
      ]}
    />
  )
}

export default Privacy
