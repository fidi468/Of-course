
import LegalDocPage from '../../components/LegalDocPage'
import { useTranslation } from 'react-i18next'
import { COMMUNITY_GUIDELINES_VERSION } from '../../lib/legal'
import { legalSections } from '../../lib/legalContent'

/**
 * İcma Qaydaları (Community Guidelines) — Feature 4.
 * Faza 4: gövdə 4 dildə (src/lib/legalContent).
 * Qeydiyyatda məcburi razılıq tələb edən üç sənəddən biridir.
 */

function CommunityGuidelines() {
  const { i18n } = useTranslation()
  return (
    <LegalDocPage
      titleKey="legal.communityTitle"
      version={COMMUNITY_GUIDELINES_VERSION}
      updatedKey="legal.communityUpdated"
      sections={legalSections('community', i18n.resolvedLanguage ?? 'az')}
      related={[
        { labelKey: 'legal.termsTitle', to: '/terms' },
        { labelKey: 'legal.safetyTitle', to: '/safety' },
        { labelKey: 'legal.privacyTitle', to: '/privacy' },
      ]}
    />
  )
}

export default CommunityGuidelines
