
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { COOKIE_POLICY_VERSION } from '../../lib/legal'
import { legalSections } from '../../lib/legalContent'

/**
 * Cookie Siyasəti — Feature 4 (razılıq banneri ilə birgə işləyir).
 * Faza 4: gövdə 4 dildə (src/lib/legalContent).
 * [⚖] — hüquqi yoxlama tələb edən maddələr docs/legal-review-checklist.md-də.
 */

function CookiePolicy() {
  const { i18n } = useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.cookiePolicyTitle"
      version={COOKIE_POLICY_VERSION}
      updatedKey="legal.cookieUpdated"
      sections={legalSections('cookie', i18n.resolvedLanguage ?? 'az')}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
        { labelKey: 'cookies.settingsTitle', to: '/cookie-settings' },
      ]}
    />
  )
}

export default CookiePolicy
