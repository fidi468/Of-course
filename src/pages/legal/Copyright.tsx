
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { COPYRIGHT_VERSION } from '../../lib/legal'
import { legalSections } from '../../lib/legalContent'

/**
 * Müəllif Hüququ və Əqli Mülkiyyət Siyasəti — Feature 4.
 * Faza 4: gövdə 4 dildə (src/lib/legalContent).
 * PDF material dəstəyi (Feature 6) ilə əlaqəli qaydaları daxil edir.
 */

function Copyright() {
  const { i18n } = useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.copyrightTitle"
      version={COPYRIGHT_VERSION}
      updatedKey="legal.copyrightUpdated"
      sections={legalSections('copyright', i18n.resolvedLanguage ?? 'az')}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.communityTitle', to: '/community-guidelines' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
      ]}
    />
  )
}

export default Copyright
