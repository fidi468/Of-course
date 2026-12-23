
import LegalDocPage from '../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { TERMS_VERSION } from '../lib/legal'
import { legalSections } from '../lib/legalContent'

/**
 * İstifadə Şərtləri — v1.1 (Faza 4: gövdə 4 dildə — src/lib/legalContent).
 * v1.0-dan fərqlər: telefon təsdiqi (Feature 1), cookie razılığına istinad,
 * dərs otağı xəbərdarlığı, PDF material qaydaları, platforma rəyləri.
 * [⚖] — hüquqi yoxlama tələb edən maddələr (docs/legal-review-checklist.md).
 */

function Terms() {
  const { i18n } = useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.termsTitle"
      version={TERMS_VERSION}
      updatedKey="legal.termsUpdated"
      sections={legalSections('terms', i18n.resolvedLanguage ?? 'az')}
      related={[
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
        { labelKey: 'legal.cookiePolicyTitle', to: '/cookies' },
        { labelKey: 'legal.communityTitle', to: '/community-guidelines' },
      ]}
    />
  )
}

export default Terms
