/**
 * SingleDateFilter — tək tarix seçim filtri (Feature 7).
 *
 * - Yalnız BİR tarix seçilir: başlanğıc/bitiş sahəsi YOXDUR
 * - Format: GG.AA.İİİİ (məs. 20.12.2026)
 * - Qrafik: ay navigasiyalı mini təqvim popover
 * - Saat qurşağı: seçilmiş gün brauzerin LOKAL qurşağında
 *   hesablanır (00:00 → 23:59:59.999); session UTC-də saxlanılır —
 *   müqayisə Date obyektləri ilə aparılır (string slice YOX)
 * - Mobil: popover tam en, düymə tappable (44px)
 */

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDayMonthYear } from '../lib/dateFilter'

type Props = {
  /** Seçilmiş gün (lokal vaxtın gecəyarısı) və ya null = filtr deaktiv */
  value: Date | null
  onChange: (date: Date | null) => void
}

const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] // key: dateFilter.dow.*

export default function SingleDateFilter({ value, onChange }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const base = value ?? new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })
  const rootRef = useRef<HTMLDivElement>(null)

  // xarici klik → bağla
  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  function pick(day: Date) {
    onChange(new Date(day.getFullYear(), day.getMonth(), day.getDate()))
    setOpen(false)
  }

  function goToday() {
    const now = new Date()
    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1))
    pick(now)
  }

  // Ay şəbəkəsi (bazar ertəsi başlayan)
  const monthStart = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1)
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate()
  const leadingBlanks = (monthStart.getDay() + 6) % 7
  const cells: Array<Date | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => new Date(viewMonth.getFullYear(), viewMonth.getMonth(), i + 1)
    ),
  ]

  const today = new Date()
  const isSelected = (d: Date) =>
    value !== null &&
    d.getDate() === value.getDate() &&
    d.getMonth() === value.getMonth() &&
    d.getFullYear() === value.getFullYear()

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => {
          setOpen(v => !v)
          if (!open && value) setViewMonth(new Date(value.getFullYear(), value.getMonth(), 1))
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`flex h-[44px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-xs text-[#291078] transition focus:border-[#8b20d5] focus:outline-none ${
          value ? 'border-[#9225d8] font-bold' : 'border-[#e8b9f7]'
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">
          📅 {value ? formatDayMonthYear(value) : t('dateFilter.any')}
        </span>
        {value && (
          <span
            role="button"
            tabIndex={0}
            aria-label={t('dateFilter.clear')}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation()
                onChange(null)
              }
            }}
            onClick={e => {
              e.stopPropagation()
              onChange(null)
            }}
            className="shrink-0 rounded-full px-1.5 text-sm leading-none text-[#c0a8d6] hover:text-red-500"
          >
            ×
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          className="absolute left-0 z-40 mt-1 w-[280px] rounded-xl border border-[#ead0f6] bg-white p-3 shadow-xl max-sm:fixed max-sm:left-4 max-sm:right-4 max-sm:top-auto max-sm:mt-2"
        >
          {/* ay başlığı */}
          <div className="flex items-center justify-between px-1 pb-2">
            <button
              type="button"
              onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
              className="rounded-md px-2 py-1 text-xs text-[#8065a8] hover:bg-[#f8effd]"
              aria-label={t('dateFilter.prevMonth')}
            >
              ‹
            </button>
            <span className="text-xs font-bold text-[#24105c]">
              {monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
              className="rounded-md px-2 py-1 text-xs text-[#8065a8] hover:bg-[#f8effd]"
              aria-label={t('dateFilter.nextMonth')}
            >
              ›
            </button>
          </div>

          {/* həftə günləri */}
          <div className="grid grid-cols-7 gap-0.5 pb-1 text-center">
            {WEEKDAYS_SHORT.map((_, idx) => (
              <span key={idx} className="text-[9px] font-bold text-[#c0a8d6]">
                {t(`dateFilter.dow.${idx}`)}
              </span>
            ))}
          </div>

          {/* günlər */}
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((d, i) =>
              d === null ? (
                <span key={`b${i}`} />
              ) : (
                <button
                  key={d.toISOString()}
                  type="button"
                  onClick={() => pick(d)}
                  className={`h-8 rounded-md text-[11px] font-semibold transition ${
                    isSelected(d)
                      ? 'bg-[#9225d8] text-white'
                      : d.toDateString() === today.toDateString()
                        ? 'bg-[#f4e1fb] text-[#8b20d5] hover:bg-[#ead2f7]'
                        : 'text-[#4a3a6b] hover:bg-[#f8effd]'
                  }`}
                >
                  {d.getDate()}
                </button>
              )
            )}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-[#f0e2fa] pt-2">
            <button
              type="button"
              onClick={goToday}
              className="rounded-md px-2.5 py-1 text-[10px] font-bold text-[#8b20d5] hover:bg-[#f8effd]"
            >
              {t('dateFilter.today')}
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
              className="rounded-md px-2.5 py-1 text-[10px] font-semibold text-[#8065a8] hover:bg-[#f8effd]"
            >
              {t('dateFilter.clear')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
