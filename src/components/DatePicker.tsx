/**
 * DatePicker — dizaynlı tək-tarix seçici (GG/AA/İİİİ format).
 *
 * SingleDateFilter-in yerinə umumi komponent: Wallet, Sessions və s.
 * - Trigger düymə: seçilmiş tarix GG/AA/İİİİ formada; boş halda placeholder
 * - Popover təqvim: qradiyent ay başlığı, həftə günləri (B.e başlıqlı),
 *   seçilmiş gün qradiyent çip, bu gün rinq, hover vəziyyətləri, dark rejim
 * - Mobil: popover tam en (fixed), trigger 44px tap target
 * - disablePast: keçmiş günlər seçilə bilməz (müsaitlik kimi ssenarilər)
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AZ_MONTHS, DATE_LOCALES, formatDMY } from '../lib/azDate'

type Props = {
  /** Seçilmiş gün (lokal vaxtın gecəyarısı) və ya null = filtr deaktiv */
  value: Date | null
  onChange: (date: Date | null) => void
  /** Boş halda göstərilən mətn (standart: dateFilter.any) */
  placeholder?: string
  /** Keçmiş günlər seçilə bilməz */
  disablePast?: boolean
  /** Trigger tam en (grid/flex içində) */
  fullWidth?: boolean
}

const WEEKDAYS_COUNT = 7 // dow.0=B.e ... dow.6=Baz (Mon başlıqlı grid)

export default function DatePicker({
  value,
  onChange,
  placeholder,
  disablePast = false,
  fullWidth = true,
}: Props) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'az'
  const [open, setOpen] = useState(false)
  const [openCount, setOpenCount] = useState(0)
  const [viewMonth, setViewMonth] = useState(() => {
    const base = value ?? new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })
  const rootRef = useRef<HTMLDivElement>(null)

  /** Popover hər açılanda görünüşü seçilmiş aya qaytarır —
   *  açılış sayğacı render zamanı yoxlanır (react-hooks/set-state-in-effect)
   *  + xarici klik effektini bir dəfə işə salır. */
  function toggle() {
    setOpen(prev => !prev)
    setOpenCount(c => c + 1)
  }

  const [lastSyncKey, setLastSyncKey] = useState('')
  const syncKey = open && value ? String(openCount) : ''
  if (open && value && syncKey !== lastSyncKey) {
    setLastSyncKey(syncKey)
    setViewMonth(new Date(value.getFullYear(), value.getMonth(), 1))
  }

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

  // Ay şəbəkəsi (Bazar ertəsindən başlayan)
  const cells = useMemo(() => {
    const monthStart = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1)
    const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate()
    const leadingBlanks = (monthStart.getDay() + 6) % 7
    const list: Array<Date | null> = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...Array.from(
        { length: daysInMonth },
        (_, i) => new Date(viewMonth.getFullYear(), viewMonth.getMonth(), i + 1)
      ),
    ]
    return list
  }, [viewMonth])

  const today = useMemo(() => new Date(), [])
  const startOfToday = useMemo(
    () => new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  )

  const isSelected = (d: Date) =>
    value !== null &&
    d.getDate() === value.getDate() &&
    d.getMonth() === value.getMonth() &&
    d.getFullYear() === value.getFullYear()

  const isToday = (d: Date) =>
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear()

  const monthLabel = useMemo(() => {
    if (lang === 'az') {
      return `${AZ_MONTHS[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`
    }
    return new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1).toLocaleDateString(
      DATE_LOCALES[lang] ?? 'az-AZ',
      { month: 'long', year: 'numeric' }
    )
  }, [viewMonth, lang])

  return (
    <div className={`relative ${fullWidth ? 'w-full' : ''}`} ref={rootRef}>
      {/* Trigger */}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`flex h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 text-sm transition ${
          fullWidth ? 'w-full' : ''
        } ${
          value
            ? 'border-[#c084fc] bg-[#faf3fe] font-bold text-[#321078] shadow-sm dark:bg-[#33245e] dark:text-[#ece5fb]'
            : 'border-[#e8b9f7] bg-white text-[#89859A] hover:border-[#d8a5ee] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#a795cd] dark:hover:border-[#5b3a8f]'
        } focus:outline-none focus:ring-2 focus:ring-[#c084fc]/50`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <svg
            viewBox="0 0 24 24"
            className={`h-4 w-4 shrink-0 ${value ? 'text-[#9225d8] dark:text-[#d3aefc]' : 'text-[#c0a8d6] dark:text-[#6e5685]'}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="3" y="5" width="18" height="16" rx="3" />
            <path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
          </svg>
          <span className="truncate">
            {value ? formatDMY(value) : (placeholder ?? t('dateFilter.any'))}
          </span>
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
            className="shrink-0 rounded-full px-1.5 text-base leading-none text-[#c0a8d6] transition hover:text-red-500 dark:text-[#6e5685]"
          >
            ×
          </span>
        )}
      </button>

      {/* Popover təqvim */}
      {open && (
        <div
          role="dialog"
          className="absolute left-0 z-40 mt-2 w-[300px] overflow-hidden rounded-2xl border border-[#ead0f6] bg-white shadow-2xl max-sm:fixed max-sm:left-4 max-sm:right-4 max-sm:w-auto dark:border-[#3d2f66] dark:bg-[#221840]"
        >
          {/* Ay başlığı — qradiyent */}
          <div className="bg-[image:var(--brand-gradient)] px-3 py-2.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-sm font-bold text-white transition hover:bg-white/35"
                aria-label={t('dateFilter.prevMonth')}
              >
                ‹
              </button>
              <span className="text-sm font-bold capitalize text-white">{monthLabel}</span>
              <button
                type="button"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-sm font-bold text-white transition hover:bg-white/35"
                aria-label={t('dateFilter.nextMonth')}
              >
                ›
              </button>
            </div>
          </div>

          <div className="p-3">
            {/* Həftə günləri */}
            <div className="grid grid-cols-7 gap-1 pb-1.5 text-center">
              {Array.from({ length: WEEKDAYS_COUNT }, (_, idx) => (
                <span key={idx} className="text-[10px] font-bold uppercase tracking-wide text-[#c0a8d6] dark:text-[#6e5685]">
                  {t(`dateFilter.dow.${idx}`)}
                </span>
              ))}
            </div>

            {/* Günlər */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((d, i) =>
                d === null ? (
                  <span key={`b${i}`} />
                ) : (
                  (() => {
                    const isPastDay = disablePast && d.getTime() < startOfToday.getTime()
                    const selected = isSelected(d)
                    return (
                      <button
                        key={d.toISOString()}
                        type="button"
                        disabled={isPastDay}
                        onClick={() => pick(d)}
                        className={`flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition ${
                          selected
                            ? 'bg-[image:var(--brand-gradient)] text-white shadow-md'
                            : isPastDay
                              ? 'cursor-not-allowed text-[#d5c8e2] dark:text-[#4a3d75]'
                              : isToday(d)
                                ? 'text-[#8b20d5] ring-1 ring-[#c084fc] hover:bg-[#f8effd] dark:text-[#d3aefc] dark:hover:bg-[#33245e]'
                                : 'text-[#4a3a6b] hover:bg-[#f4e1fb] dark:text-[#c4b5e4] dark:hover:bg-[#33245e]'
                        }`}
                      >
                        {d.getDate()}
                      </button>
                    )
                  })()
                )
              )}
            </div>

            {/* Aksiyalar */}
            <div className="mt-2.5 flex items-center justify-between border-t border-[#f0e2fa] pt-2.5 dark:border-[#3d2f66]">
              <button
                type="button"
                onClick={goToday}
                className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#8b20d5] transition hover:bg-[#f8effd] dark:text-[#d3aefc] dark:hover:bg-[#33245e]"
              >
                {t('dateFilter.today')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(null)
                  setOpen(false)
                }}
                className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#89859A] transition hover:bg-[#f8effd] dark:text-[#a795cd] dark:hover:bg-[#33245e]"
              >
                {t('dateFilter.clear')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
