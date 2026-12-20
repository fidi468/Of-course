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
      className="fixed inset-x-0 bottom-0 z-[75] border-t border-[#e0c8f2] bg-white/95 shadow-[0_-8px_30px_rgba(40,16,120,0.12)] backdrop-blur dark:border-[#3d2f66] dark:bg-[#1c1436]/95"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-banner-title"
    >
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 text-[#24105c] dark:text-[#ece5fb]">
            <p id="cookie-banner-title" className="text-sm font-bold">
              🍪 {t('cookies.bannerTitle')}
            </p>
            <p className="mt-1.5 text-xs leading-5 text-[#604c85] dark:text-[#a795cd]">
              {t('cookies.bannerText')}{' '}
              <Link
                to="/cookies"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#9225d8] underline dark:text-[#d3aefc]"
              >
                {t('cookies.policyLink')}
              </Link>
              {' · '}
              <Link
                to="/cookie-settings"
                className="font-semibold text-[#9225d8] underline dark:text-[#d3aefc]"
              >
                {t('cookies.changeLater')}
              </Link>
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
            <button
              onClick={() => decide({ functional: true, analytics: true })}
              className="rounded-xl bg-[#9225d8] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#781bc0]"
            >
              {t('cookies.acceptAll')}
            </button>
            <button
              onClick={() => decide({ functional: false, analytics: false })}
              className="rounded-xl border border-[#ead0f6] bg-white px-5 py-2.5 text-xs font-semibold text-[#4a3a6b] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:bg-[#221840] dark:text-[#c4b5e4]"
            >
              {t('cookies.essentialOnly')}
            </button>
            <button
              onClick={() => setExpanded(v => !v)}
              aria-expanded={expanded}
              className="rounded-xl border-2 border-[#d8b4f0] bg-white px-5 py-2.5 text-xs font-semibold text-[#9225d8] transition hover:bg-[#faf4fd] dark:border-[#4d3d78] dark:bg-[#221840] dark:text-[#d3aefc]"
            >
              {t('cookies.customize')}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-4">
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
