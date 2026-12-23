/**
 * CookieSettingsPanel — kateqoriya seçimləri paneli (banner-də açılan və
 * ayrıca /cookie-settings səhifəsində istifadə olunur).
 *
 * Essential cookies DEAKTİV EDİLƏ BİLMƏZ (çəkilmiş kilid) — sessiya,
 * təhlükəsizlik və razılıq qeydinin özü bu kateqoriyadadır.
 * Qəbul və imtina seçimləri eyni dərəcədə aydındır: hər iki düymə eyni
 * görünüşə malikdir, "Yalnız zərurilər" rədd etmək deməkdir.
 */

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCookieConsent } from '../hooks/useCookieConsent'
import { CONSENT_VERSION } from '../lib/consent'
import { formatDMY } from '../lib/azDate'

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
          ? 'rounded-xl border-2 border-[var(--border)] bg-[var(--bg-soft)] p-3.5'
          : 'rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-soft)] p-5 sm:p-6'
      }
      role="group"
      aria-label={t('cookies.settingsTitle')}
    >
      <p className="text-sm font-bold text-[var(--text-primary)]">
        {t('cookies.settingsTitle')}
      </p>

      <div className={compact ? 'mt-3 grid gap-2 sm:grid-cols-3' : 'mt-4 space-y-2.5'}>
        {rows.map(row => (
          <label
            key={row.key}
            className={`flex ${row.locked ? 'cursor-not-allowed' : 'cursor-pointer'} items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2.5`}
          >
            <input
              type="checkbox"
              checked={row.checked}
              disabled={row.locked}
              onChange={row.onChange}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
              aria-label={t(`cookies.categories.${row.key}`)}
            />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">
                {t(`cookies.categories.${row.key}`)}
                {row.locked && (
                  <span className="ml-1.5 rounded-full bg-[var(--bg-soft)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--primary)]">
                    {t('cookies.alwaysOn')}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-[11px] leading-4 text-[var(--text-secondary)]">
                {t(`cookies.categoriesDesc.${row.key}`)}
              </span>
            </span>
          </label>
        ))}
      </div>

      <div className={compact ? 'mt-3 flex flex-col gap-2 sm:flex-row' : 'mt-5 space-y-2.5'}>
        <button
          type="button"
          onClick={() => save(true)}
          className="of-btn of-btn-primary flex-1 px-4 py-2.5 text-xs sm:text-sm font-bold"
        >
          {t('cookies.acceptAll')}
        </button>
        <button
          type="button"
          onClick={() => {
            decide({ functional, analytics })
            onDecided?.()
          }}
          className="of-btn of-btn-outline-primary flex-1 px-4 py-2.5 text-xs sm:text-sm font-semibold"
        >
          {t('cookies.saveChoices')}
        </button>
        <button
          type="button"
          onClick={() => {
            decide({ functional: false, analytics: false })
            onDecided?.()
          }}
          className="flex-1 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
        >
          {t('cookies.essentialOnly')}
        </button>
      </div>

      <p className="mt-3 text-[10px] leading-4 text-[var(--text-secondary)]">
        {t('cookies.versionNote', { version: CONSENT_VERSION })}
        {record && (
          <>
            {' · '}
            {t('cookies.lastUpdated', {
              date: formatDMY(new Date(record.updatedAt)),
            })}
          </>
        )}
      </p>
    </div>
  )
}
