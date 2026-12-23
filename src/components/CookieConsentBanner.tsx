/**
 * CookieConsentBanner — ilk daxil olma zamanı göstərilən razılıq banneri.
 *
 * 3 seçim (eyni dərəcədə aydın):
 *   1. Bütün kukiləri qəbul et
 *   2. Yalnız zəruri kukilər   (funksional/analitik deaktiv)
 *   3. Seçimlərimi tənzimlə    (kateqoriya paneli açılır)
 *
 * Banner gizlədilmə düyməsi YOXDUR — razılıq qərarı olmadan
 * funksional/analitik yaddaş aktivləşmir (lib/consent qapısı).
 * Razılıq sonradan /cookie-settings səhifəsindən dəyişilə bilər.
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useCookieConsent } from '../hooks/useCookieConsent'
import CookieSettingsPanel from './CookieSettingsPanel'

export default function CookieConsentBanner() {
  const { t } = useTranslation()
  const { bannerVisible, decide } = useCookieConsent()
  const [expanded, setExpanded] = useState(false)

  if (!bannerVisible) return null

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[75] max-h-[85vh] overflow-y-auto border-t-2 border-[var(--border)] bg-[var(--bg-card)]/95 shadow-[0_-8px_30px_rgba(40,16,120,0.14)] backdrop-blur"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-banner-title"
    >
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 text-[var(--text-primary)]">
            <p id="cookie-banner-title" className="text-sm font-bold">
              🍪 {t('cookies.bannerTitle')}
            </p>
            <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
              {t('cookies.bannerText')}{' '}
              <Link
                to="/cookies"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--primary)] underline"
              >
                {t('cookies.policyLink')}
              </Link>
              {' · '}
              <Link
                to="/cookie-settings"
                className="font-semibold text-[var(--primary)] underline"
              >
                {t('cookies.changeLater')}
              </Link>
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
            {!expanded && (
              <>
                <button
                  type="button"
                  onClick={() => decide({ functional: true, analytics: true })}
                  className="of-btn of-btn-primary px-5 py-2.5 text-xs font-bold"
                >
                  {t('cookies.acceptAll')}
                </button>
                <button
                  type="button"
                  onClick={() => decide({ functional: false, analytics: false })}
                  className="rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
                >
                  {t('cookies.essentialOnly')}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setExpanded(v => !v)}
              aria-expanded={expanded}
              className="of-btn of-btn-outline-primary px-5 py-2.5 text-xs font-semibold"
            >
              {expanded ? t('common.close') : t('cookies.customize')}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-3">
            <CookieSettingsPanel
              compact
              onDecided={() => setExpanded(false)}
            />
          </div>
        )}
      </div>
    </div>
  )
}
