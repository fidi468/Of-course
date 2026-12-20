/**
 * LegalConsentModal — İstifadə Şərtləri və Məxfilik Siyasəti razılığı pəncərəsi
 * (Feature 3). Qeydiyyat axınında və versiya yenilənməsində istifadə olunur.
 *
 * - "Razıyam" — vizual olaraq vurğulanır (ağ fon üzərində bənövşəyi düymə)
 * - "Razı deyiləm" — eyni dərəcədə anlaşılan və əlçatan ikinci düymə
 * - Sənədlər YENİ tab-da açılır → qeydiyyat formasının məlumatları itmir
 * - Modal overlayBus-a qeyd olunur → başqa pəncərələr (cookie banner, tur)
 *   eyni anda üst-üstə düşmür (UX #2 — ardıcıl modallar)
 */

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setOverlayOpen } from '../lib/overlayBus'

type Props = {
  /** Razılıq verildikdə çağırılır */
  onAgree: () => void
  /** Razı olmadıqda çağırılır (modal bağlanır / istifadəçi çıxış edir) */
  onDecline: () => void
  /** Registrasiya modu: rədd edildikdə izah göstərilir */
  mode: 'register' | 'reconfirm'
  /** Versiya məlumatı (yalnız reconfirm üçün mənalıdır) */
  termsVersion: string
  privacyVersion: string
}

export default function LegalConsentModal({
  onAgree,
  onDecline,
  mode,
  termsVersion,
  privacyVersion,
}: Props) {
  const { t, i18n } = useTranslation()
  const [declined, setDeclined] = useState(false)

  // Modal açıq olduğu müddətə overlayBus-da qeydli — cookie banner kimi
  // digər pəncərələr bu müddətdə gizlədilir (UX #2)
  useEffect(() => {
    setOverlayOpen('legal-consent', true)
    return () => setOverlayOpen('legal-consent', false)
  }, [])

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
                {t('legal.consent.title')}
              </h2>
              <span className="shrink-0 rounded-full bg-[#f4e1fb] px-2.5 py-1 text-[10px] font-semibold text-[#8b20d5] dark:bg-[#3b2b63] dark:text-[#d3aefc]">
                v{termsVersion} / v{privacyVersion}
              </span>
            </div>

            <p className="mt-4 text-sm leading-6 text-[#4a3a6b] dark:text-[#c4b5e4]">
              {t('legal.consent.message')}
            </p>

            {/* Sənədlər — yeni tab-da açılır, qeydiyyat məlumatları itmir */}
            <div className="mt-4 space-y-2 rounded-xl border border-[#ead0f6] bg-[#faf4fd] p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]">
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-sm font-semibold text-[#9225d8] hover:underline dark:text-[#d3aefc]"
              >
                <span>{t('legal.consent.termsLink')}</span>
                <span aria-hidden="true">↗</span>
              </a>
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between text-sm font-semibold text-[#9225d8] hover:underline dark:text-[#d3aefc]"
              >
                <span>{t('legal.consent.privacyLink')}</span>
                <span aria-hidden="true">↗</span>
              </a>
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
