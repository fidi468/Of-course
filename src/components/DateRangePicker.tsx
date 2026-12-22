/**
 * DateRangePicker — analytics üçün hazır filtrlər + xüsusi aralıq.
 *
 * - Hazır filtrlər: bu gün, dünən, 7/30 gün, bu/əvvəlki ay, bu il, hər zaman
 * - Xüsusi: başlanğıc + bitiş (manual yazma daxil), bitiş günü DAXİL
 * - Validasiya: bitiş ≥ başlanğıc; yanlış aralıq düyməni sıradan çıxarır
 * - Çıxış: { from: Date, to: Date } — `to` həmişə günün SONUNA qədər
 */

import { useState } from 'react'
import { formatDMY } from '../lib/azDate'
import { useTranslation } from 'react-i18next'

export type Range = { from: Date; to: Date }

type PresetCode =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'prevMonth'
  | 'thisYear'
  | 'allTime'

const PRESETS: PresetCode[] = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisMonth',
  'prevMonth',
  'thisYear',
  'allTime',
]

function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function endOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

function presetRange(code: PresetCode, now: Date): Range {
  switch (code) {
    case 'today':
      return { from: startOfDay(now), to: endOfDay(now) }
    case 'yesterday': {
      const y = new Date(now)
      y.setDate(y.getDate() - 1)
      return { from: startOfDay(y), to: endOfDay(y) }
    }
    case 'last7': {
      const s = new Date(now)
      s.setDate(s.getDate() - 6)
      return { from: startOfDay(s), to: endOfDay(now) }
    }
    case 'last30': {
      const s = new Date(now)
      s.setDate(s.getDate() - 29)
      return { from: startOfDay(s), to: endOfDay(now) }
    }
    case 'thisMonth':
      return {
        from: startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: endOfDay(now),
      }
    case 'prevMonth':
      return {
        from: startOfDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: endOfDay(new Date(now.getFullYear(), now.getMonth(), 0)),
      }
    case 'thisYear':
      return {
        from: startOfDay(new Date(now.getFullYear(), 0, 1)),
        to: endOfDay(now),
      }
    case 'allTime':
      return { from: new Date('2020-01-01T00:00:00'), to: endOfDay(now) }
  }
}

function toInput(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function DateRangePicker({
  initialPreset = 'last30',
  onChange,
}: {
  initialPreset?: PresetCode
  onChange: (range: Range) => void
}) {
  const { t } = useTranslation()
  const now = new Date()

  const [preset, setPreset] = useState<PresetCode | 'custom'>(initialPreset)
  const [fromStr, setFromStr] = useState(toInput(presetRange(initialPreset, now).from))
  const [toStr, setToStr] = useState(toInput(now))
  const [applied, setApplied] = useState<Range>(presetRange(initialPreset, now))

  function applyPreset(code: PresetCode) {
    const range = presetRange(code, now)
    setPreset(code)
    setFromStr(toInput(range.from))
    setToStr(toInput(range.to))
    setApplied(range)
    onChange(range)
  }

  function applyCustom() {
    const from = startOfDay(new Date(`${fromStr}T00:00:00`))
    const to = endOfDay(new Date(`${toStr}T00:00:00`))

    if (isNaN(from.getTime()) || isNaN(to.getTime())) return
    if (to < from) return

    const range = { from, to }
    setPreset('custom')
    setApplied(range)
    onChange(range)
  }

  const customValid =
    fromStr &&
    toStr &&
    !isNaN(new Date(`${fromStr}T00:00:00`).getTime()) &&
    !isNaN(new Date(`${toStr}T00:00:00`).getTime()) &&
    startOfDay(new Date(`${toStr}T00:00:00`)) >=
      startOfDay(new Date(`${fromStr}T00:00:00`))

  return (
    <div className="rounded-2xl border border-[#ead0f6] bg-white p-4 dark:border-[#3d2f66] dark:bg-[#221840]">
      {/* Hazır filtrlər */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(code => (
          <button
            key={code}
            onClick={() => applyPreset(code)}
            className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
              preset === code
                ? 'bg-[#861bd2] text-white dark:bg-[#8b5cf6]'
                : 'border border-[#e8b9f7] text-[#8065a8] hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]'
            }`}
          >
            {t(`analytics.presets.${code}`)}
          </button>
        ))}
      </div>

      {/* Xüsusi aralıq */}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#8065a8] dark:text-[#a795cd]">
            {t('analytics.from')}
          </label>
          <input
            type="date"
            value={fromStr}
            onChange={e => setFromStr(e.target.value)}
            className="rounded-lg border border-[#edc4fa] bg-white px-2.5 py-1.5 text-xs text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#8065a8] dark:text-[#a795cd]">
            {t('analytics.to')}
          </label>
          <input
            type="date"
            value={toStr}
            min={fromStr}
            onChange={e => setToStr(e.target.value)}
            className="rounded-lg border border-[#edc4fa] bg-white px-2.5 py-1.5 text-xs text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
          />
        </div>
        <button
          onClick={applyCustom}
          disabled={!customValid}
          className="rounded-lg bg-[#9225d8] px-4 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#781bc0] disabled:opacity-50 dark:bg-[#8b5cf6] dark:hover:bg-[#7c4aec]"
        >
          {t('analytics.apply')}
        </button>
        <span
          className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${
            preset === 'custom'
              ? 'bg-[#f4e1fb] text-[#8b20d5] dark:bg-[#3b2b63] dark:text-[#d3aefc]'
              : 'text-[#a18bb8] dark:text-[#8d7cb4]'
          }`}
        >
          {t('analytics.activeRange')}: {formatDMY(applied.from)} → {formatDMY(applied.to)}
        </span>
      </div>
    </div>
  )
}
