/**
 * CookieSettingsPanel — kateqoriya seçimləri paneli (banner-də açılan və
 * ayrıca /cookie-settings səhifəsində istifadə olunur).
 *
 * Essential cookies DEAKTİV EDİLƏ BİLƏMZ (çəkilmiş kilid) — sessiya,
 * təhlükəsizlik və razılıq qeydinin özü bu kateqoriyadadır.
 * Qəbul və imtina seçimləri eyni dərəcədə aydındır: hər iki düymə eyni
 * görünüşə malikdir, "Yalnız zərurilər" rədd etmək deməkdir.
 */

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCookieConsent } from '../hooks/useCookieConsent'
import { CONSENT_VERSION } from '../lib/consent'

type Props = {
  /** Qərar verildikdə (panelin istifadə olunduğu kontekstdən asılı) */
  onDecided?: () => void
  /** Current seçimləri ilə başlat (səhifə rejimi) */
  showCurrentState?: boolean
  compact?: boolean
}

export default function CookieSettingsPanel({ onDecided, showCurrentState = false, compact = false }: Props) {
  const { t } = useTranslation()
  const { record, decide } = useCookieConsent()

  const [functional, setFunctional] = useState(
    showCurrentState ? (record?.categories.functional ?? false) : false
  )
  const [analytics, setAnalytics] = useState(
    showCurrentState ? (record?.categories.analytics ?? false) : false
  )

  function save(acceptAll: boolean) {
    decide({
      functional: acceptAll ? true : functional,
      analytics: acceptAll ? true : analytics,
    })
    onDecided?.()
  }

  const rows = [
    {
      key: 'essential' as const,
      checked: true,
      locked: true,
      onChange: () => undefined,
    },
    {
      key: 'functional' as const,
      checked: functional,
      locked: false,
      onChange: () => setFunctional(v => !v),
    },
    {
      key: 'analytics' as const,
      checked: analytics,
      locked: false,
      onChange: () => setAnalytics(v => !v),
    },
  ]

  return (
    <div
      className={
        compact
          ? 'rounded-xl border border-[#ead0f6] bg-[#faf4fd] p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]'
          : 'rounded-2xl border border-[#ead0f6] bg-[#faf4fd] p-5 dark:border-[#3d2f66] dark:bg-[#2a2048] sm:p-6'
      }
      role="group"
      aria-label={t('cookies.settingsTitle')}
    >
      <p className="text-sm font-bold text-[#24105c] dark:text-[#ece5fb]">
        {t('cookies.settingsTitle')}
      </p>

      <div className="mt-4 space-y-2.5">
        {rows.map(row => (
          <label
            key={row.key}
            className={`flex cursor-${row.locked ? 'not-allowed' : 'pointer'} items-start gap-3 rounded-xl border border-[#f0e2fa] bg-white px-3.5 py-3 dark:border-[#3d2f66] dark:bg-[#221840]`}
          >
            <input
              type="checkbox"
              checked={row.checked}
              disabled={row.locked}
              onChange={row.onChange}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#9225d8]"
              aria-label={t(`cookies.categories.${row.key}`)}
            />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-[#24105c] dark:text-[#ece5fb]">
                {t(`cookies.categories.${row.key}`)}
                {row.locked && (
                  <span className="ml-1.5 rounded-full bg-[#f4e1fb] px-1.5 py-0.5 text-[9px] font-bold text-[#8b20d5] dark:bg-[#3b2b63] dark:text-[#d3aefc]">
                    {t('cookies.alwaysOn')}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-[11px] leading-4 text-[#8065a8] dark:text-[#a795cd]">
                {t(`cookies.categoriesDesc.${row.key}`)}
              </span>
            </span>
          </label>
        ))}
      </div>

      <div className="mt-5 space-y-2.5">
        <button
          onClick={() => save(true)}
          className="w-full rounded-xl bg-[#9225d8] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#781bc0]"
        >
          {t('cookies.acceptAll')}
        </button>
        <button
          onClick={() => decide({ functional, analytics })}
          className="w-full rounded-xl border-2 border-[#d8b4f0] bg-white px-4 py-3 text-sm font-semibold text-[#9225d8] transition hover:bg-[#faf4fd] dark:border-[#4d3d78] dark:bg-[#221840] dark:text-[#d3aefc] dark:hover:bg-[#2a2048]"
        >
          {t('cookies.saveChoices')}
        </button>
        <button
          onClick={() => decide({ functional: false, analytics: false })}
          className="w-full rounded-xl border border-[#ead0f6] bg-white px-4 py-3 text-sm font-semibold text-[#4a3a6b] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:bg-[#221840] dark:text-[#c4b5e4] dark:hover:bg-[#2a2048]"
        >
          {t('cookies.essentialOnly')}
        </button>
      </div>

      <p className="mt-4 text-[10px] leading-4 text-[#a18bb8]">
        {t('cookies.versionNote', { version: CONSENT_VERSION })}
        {record && (
          <>
            {' · '}
            {t('cookies.lastUpdated', {
              date: new Date(record.updatedAt).toLocaleDateString(undefined, {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              }),
            })}
          </>
        )}
      </p>
    </div>
  )
}
