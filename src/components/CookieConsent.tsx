/**
 * CookieConsent — cookie / lokal-saxlanc razılığı banneri (UX #1).
 *
 * - İlk açılışda (qərar yoxdursa, yaxud versiya köhnəlib) altda göstərilir
 * - "Hamısını qəbul et" → tema + dil seçimləri DAVAMLI yadda saxlanır
 * - "Yalnız zəruri" → tema + dil seçimləri yalnız cari sessiyada saxlanılır,
 *   brauzer bağlananda silinir — banner-də bu AYDIN Azərbaycan dilində izah
 *   olunur (istifadəçi sürpriz yaşamır)
 * - Hər HƏQİQİ MODAL (hüquqi razılıq, onboarding turu) açıq olanda banner
 *   gizlənir — pəncərələr ardıcıl göstərilir (UX #2, overlayBus)
 * - Razılıq qeydi versiyalır: COOKIE_CONSENT_VERSION artdıqda banner yenidən
 *   göstərilir; qeydin özü localStorage-da (ciddi zəruri saxlanc) durur
 */

import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  COOKIE_CONSENT_VERSION,
  getConsentSnapshot,
  parseConsent,
  saveConsent,
  subscribeConsent,
} from '../lib/consent'
import { useOpenOverlayCount } from '../lib/overlayBus'

export default function CookieConsent() {
  const { t } = useTranslation()
  // Sabit string snapshot (React #185 qorunması) + parsə
  const raw = useSyncExternalStore(subscribeConsent, getConsentSnapshot)
  const consent = parseConsent(raw)
  const openOverlays = useOpenOverlayCount()

  // Razılıq lazımdır? (qeyd yoxdur / versiya köhnəlib)
  const needed = consent === null || consent.v !== COOKIE_CONSENT_VERSION

  // Həqiqi modal açıq olanda banner gizlənir — prioritet ardıcıllığı (UX #2)
  if (!needed || openOverlays > 0) return null

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      data-testid="cookie-consent"
      className="fixed inset-x-0 bottom-0 z-[52] px-3 pb-3 sm:px-6 sm:pb-5"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-[#ecd1f6] bg-white/97 p-4 shadow-2xl backdrop-blur sm:p-5 dark:border-[#3d2f66] dark:bg-[#221840]/97">
        <div className="flex items-start gap-3">
          {/* Cookie ikon */}
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f4e1fb] text-base dark:bg-[#3b2b63]">
            <svg
              className="h-4 w-4 text-[#861bd2] dark:text-[#d3aefc]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3a9 9 0 109 9 1.5 1.5 0 01-1.5-1.5A1.5 1.5 0 0012 9a1.5 1.5 0 00-1.5-1.5A1.5 1.5 0 0012 3zM8.5 11.5h.01M13.5 15.5h.01M16.5 11h.01M10.5 16.5h.01"
              />
            </svg>
          </span>

          <div className="min-w-0 flex-1">
            <h2
              id="cookie-consent-title"
              className="text-sm font-bold text-[#24105c] dark:text-[#ece5fb]"
            >
              {t('cookie.title')}{' '}
              <span className="text-[10px] font-semibold text-[#a18bb8]">
                v{COOKIE_CONSENT_VERSION}
              </span>
            </h2>

            <p className="mt-1 text-xs leading-5 text-[#4a3a6b] dark:text-[#c4b5e4]">
              {t('cookie.message')}{' '}
              <Link
                to="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#9225d8] underline-offset-2 hover:underline dark:text-[#d3aefc]"
              >
                {t('legal.privacyTitle')} ↗
              </Link>
            </p>

            {/* "Yalnız zəruri" nə deməkdir — aydın AZ izah (UX #1) */}
            <p
              className="mt-2 rounded-xl bg-[#faf4fd] px-3 py-2 text-[11px] leading-4 text-[#604c85] dark:bg-[#2a2048] dark:text-[#c4b5e4]"
              data-testid="cookie-necessary-note"
            >
              {t('cookie.necessaryNote')}
            </p>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                onClick={() => saveConsent('all')}
                data-testid="cookie-accept-all"
                className="rounded-xl bg-[#9225d8] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#781bc0] focus:outline-none focus:ring-2 focus:ring-[#9225d8] focus:ring-offset-2"
              >
                {t('cookie.acceptAll')}
              </button>

              <button
                onClick={() => saveConsent('necessary')}
                data-testid="cookie-necessary-only"
                className="rounded-xl border border-[#ead0f6] bg-white px-5 py-2.5 text-xs font-semibold text-[#4a3a6b] transition hover:bg-[#faf4fd] focus:outline-none focus:ring-2 focus:ring-[#b6a3d8] focus:ring-offset-2 dark:border-[#3d2f66] dark:bg-[#221840] dark:text-[#c4b5e4] dark:hover:bg-[#2a2048]"
              >
                {t('cookie.necessaryOnly')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
