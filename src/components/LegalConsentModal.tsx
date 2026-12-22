/**
 * LegalConsentModal — məcburi hüquqi sənədlərə razılıq pəncərəsi.
 *
 * Qeydiyyat axınında və versiya yenilənməsində istifadə olunur.
 * Məcburi sənədlər (REQUIRED_CONSENT_DOCS): İstifadə Şərtləri,
 * Məxfilik Siyasəti, İcma Qaydaları. Cookie razılığı ayrıca banner
 * üzərindən idarə olunur.
 *
 * - "Razıyam" — vizual olaraq vurğulanır
 * - "Razı deyiləm" — eyni dərəcədə anlaşılan ikinci düymə
 * - Sənədlər YENİ tab-da açılır → forma məlumatları itmir
 */

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  LEGAL_DOCUMENTS,
  REQUIRED_CONSENT_DOCS,
  getDocumentVersion,
  type DocumentType,
} from '../lib/legal'

type Props = {
  /** Razılıq verildikdə çağırılır */
  onAgree: () => void
  /** Razı olmadıqda çağırılır (modal bağlanır / istifadəçi çıxış edir) */
  onDecline: () => void
  /** Registrasiya modu: rədd edildikdə izah göstərilir */
  mode: 'register' | 'reconfirm'
  /** Yenidən qəbul tələb edən sənədlər (yalnız reconfirm üçün) */
  missingDocs?: DocumentType[]
}

const DOC_TITLE_KEYS: Record<DocumentType, string> = {
  terms: 'legal.termsTitle',
  privacy: 'legal.privacyTitle',
  cookie_policy: 'legal.cookiePolicyTitle',
  community_guidelines: 'legal.communityTitle',
  reporting_safety: 'legal.safetyTitle',
  copyright: 'legal.copyrightTitle',
}

export default function LegalConsentModal({
  onAgree,
  onDecline,
  mode,
  missingDocs,
}: Props) {
  const { t, i18n } = useTranslation()
  const [declined, setDeclined] = useState(false)

  const required = REQUIRED_CONSENT_DOCS.map(type => {
    const doc = LEGAL_DOCUMENTS.find(d => d.type === type)!
    return {
      type,
      path: doc.path,
      version: getDocumentVersion(type),
      changed: mode === 'reconfirm' && (missingDocs?.includes(type) ?? true),
    }
  })

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-consent-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl sm:p-8 dark:bg-[#221840]">
        {declined ? (
          /* Razı olmadıqda — nəzakətli izah + qayıtma imkanı */
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f4e1fb] text-2xl dark:bg-[#3b2b63]">
              ✕
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#24105c] dark:text-[#ece5fb]">
              {t('legal.consent.declinedTitle')}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#4a3a6b] dark:text-[#c4b5e4]">
              {t('legal.consent.declinedMessage')}
            </p>
            <button
              onClick={onDecline}
              className="mt-6 w-full rounded-xl bg-[#9225d8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#781bc0]"
            >
              {mode === 'register'
                ? t('legal.consent.backToRegister')
                : t('legal.consent.logout')}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2
                id="legal-consent-title"
                className="text-xl font-bold text-[#24105c] dark:text-[#ece5fb]"
              >
                {mode === 'register'
                  ? t('legal.consent.title')
                  : t('legal.consent.reconfirmTitle')}
              </h2>
            </div>

            <p className="mt-4 text-sm leading-6 text-[#4a3a6b] dark:text-[#c4b5e4]">
              {mode === 'register'
                ? t('legal.consent.message')
                : t('legal.consent.reconfirmMessage')}
            </p>

            {/* Sənədlər — yeni tab-da açılır, qeydiyyat məlumatları itmir */}
            <div className="mt-4 space-y-2 rounded-xl border border-[#ead0f6] bg-[#faf4fd] p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]">
              {required.map(doc => (
                <a
                  key={doc.type}
                  href={doc.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between text-sm font-semibold text-[#9225d8] hover:underline dark:text-[#d3aefc]"
                >
                  <span>
                    {t(DOC_TITLE_KEYS[doc.type])}
                    <span className="ml-1.5 text-[10px] font-normal text-[#a18bb8]">
                      v{doc.version}
                    </span>
                    {doc.changed && (
                      <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                        {t('legal.consent.updatedBadge')}
                      </span>
                    )}
                  </span>
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
              <p className="pt-1 text-[10px] leading-4 text-[#8065a8] dark:text-[#a795cd]">
                {t('legal.consent.docsHint', {
                  lng: (i18n.resolvedLanguage ?? 'az').toUpperCase(),
                })}
              </p>
            </div>

            {/* Razılıq düymələri */}
            <div className="mt-6 space-y-3">
              <button
                onClick={onAgree}
                className="w-full rounded-xl bg-[#9225d8] px-4 py-3.5 text-sm font-bold text-white transition hover:bg-[#781bc0] focus:outline-none focus:ring-2 focus:ring-[#9225d8] focus:ring-offset-2"
              >
                {t('legal.consent.agree')}
              </button>
              <button
                onClick={() => setDeclined(true)}
                className="w-full rounded-xl border border-[#ead0f6] bg-white px-4 py-3 text-sm font-semibold text-[#4a3a6b] transition hover:bg-[#faf4fd] focus:outline-none focus:ring-2 focus:ring-[#b6a3d8] focus:ring-offset-2 dark:border-[#3d2f66] dark:bg-[#221840] dark:text-[#c4b5e4] dark:hover:bg-[#2a2048]"
              >
                {t('legal.consent.disagree')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
