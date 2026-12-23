/**
 * LanguageSelect — dil seçici düyməsi ("AZ ▾") + açılan panel.
 *
 * - Mövcud i18next mexanizmi istifadə olunur (setManualLanguage —
 *   consent qaydalarına görə yadda yazılır, UX #3)
 * - Panel: 160px, radius 12, token rəngləri; seçilmiş sətir ✓ işarəli
 * - Xarici klik / Escape → bağlanır; klaviatura ilə idarə olunur
 */

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setManualLanguage } from '../i18n'

const LANGS = [
  { code: 'az', label: 'Azərbaycan' },
  { code: 'en', label: 'English' },
  { code: 'ru', label: 'Русский' },
  { code: 'tr', label: 'Türkçe' },
] as const

export default function LanguageSelect() {
  const { i18n, t } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const current = (i18n.resolvedLanguage ?? 'az').split('-')[0]

  // Xarici klik və Escape → paneli bağla
  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  function selectLang(code: string) {
    if (code !== current) void setManualLanguage(code)
    setOpen(false)
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id="tour-lang"
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('nav.language')}
        title={t('nav.language')}
        className="of-btn h-8 rounded-lg border-2 border-[var(--border)] bg-[var(--bg-card)] px-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)] sm:h-10 sm:px-3 sm:text-sm"
      >
        {current.toUpperCase()}
        <span aria-hidden="true" className="text-[10px] leading-none">
          ▾
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('nav.language')}
          className="absolute right-0 top-full z-50 mt-2 w-40 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-1 shadow-[var(--shadow-popover)]"
        >
          {LANGS.map(lang => {
            const selected = lang.code === current
            return (
              <button
                key={lang.code}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => selectLang(lang.code)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[15px] transition ${
                  selected
                    ? 'bg-[var(--bg-soft)] font-semibold text-[var(--primary)]'
                    : 'font-normal text-[var(--text-primary)] hover:bg-[var(--bg-soft)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="text-xs font-semibold">{lang.code.toUpperCase()}</span>
                  <span>{lang.label}</span>
                </span>
                {selected && <span aria-hidden="true">✓</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
