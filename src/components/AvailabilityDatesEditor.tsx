/**
 * AvailabilityDatesEditor — tarix üzrə müsaitlik (migrasiya 43).
 *
 * Profil səhifəsində: istifadəçi konkret günləri MÜSAİT (free) və ya
 * MƏŞĞUL (busy) kimi işarələyir. Həftəlik user_availability-dən fərqli
 * olaraq konkret tarixlər üçün: "12 yanvarda boşam" / "15 yanvarda
 * imtihanım, dərs verə bilmərəm".
 *
 * - Günə klik: sıfır → müsait → məşğul → sıfır (dövrə)
 * - Keçmiş günlər seçilə bilməz
 * - RLS: insert/update/delete yalnız ÖZ sətirləri (user_id = auth.uid())
 * - Qeydlər (free/busy) digər istifadəçilərə planlaşdırma teqvimdə
 *   göstərilir (şəxsi məlumat yoxdur — yalnız tarix + status)
 */

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { AZ_MONTHS, DATE_LOCALES, formatDMY } from '../lib/azDate'

type MarkRow = { id: number; avail_date: string; status: 'free' | 'busy' }
type MarkMap = Map<string, 'free' | 'busy'>

export default function AvailabilityDatesEditor() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'az'

  const today = useMemo(() => new Date(), [])
  const startOfToday = useMemo(
    () => new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    [today]
  )

  const [marks, setMarks] = useState<MarkMap>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingDay, setSavingDay] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [cursor, setCursor] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }))

  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  // useEffect daxilində async fetch + ignore bayrağı (react-hooks/set-state-in-effect)
  useEffect(() => {
    let ignore = false

    async function run() {
      if (!user) return
      const { data, error: qError } = await supabase
        .from('user_availability_dates')
        .select('id, avail_date, status')
        .eq('user_id', user.id)
        .order('avail_date')

      if (ignore) return

      if (qError) {
        setError(qError.message)
        setLoading(false)
        return
      }

      const map: MarkMap = new Map()
      for (const row of (data ?? []) as unknown as MarkRow[]) {
        map.set(String(row.avail_date), row.status)
      }
      setMarks(map)
      setError('')
      setLoading(false)
    }

    void run()
    return () => {
      ignore = true
    }
  }, [user, reloadTick])

  function shiftMonth(delta: number) {
    setCursor(prev => {
      const next = new Date(prev.year, prev.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  /** Dövrə: sıfır → free → busy → sıfır. Optimistic — xəta halında geri yüklə. */
  async function cycleDay(day: Date) {
    if (!user) return
    const key = ymd(day)
    if (savingDay) return
    setSavingDay(key)

    const current = marks.get(key)
    const next = current === undefined ? 'free' : current === 'free' ? 'busy' : undefined

    // optimistic
    setMarks(prev => {
      const m = new Map(prev)
      if (next === undefined) m.delete(key)
      else m.set(key, next)
      return m
    })

    // bütün qollar mütləq mənimsədir — ilkin dəyər lazım deyil (lint)
    let dbError: string | null

    if (next === undefined) {
      const { error: delError } = await supabase
        .from('user_availability_dates')
        .delete()
        .eq('user_id', user.id)
        .eq('avail_date', key)
      dbError = delError?.message ?? null
    } else if (current === undefined) {
      const { error: insError } = await supabase
        .from('user_availability_dates')
        .insert({ user_id: user.id, avail_date: key, status: next })
      if (insError?.code === '23505') {
        // unikal qarşıdurma — statusu yenilə
        const { error: updError } = await supabase
          .from('user_availability_dates')
          .update({ status: next })
          .eq('user_id', user.id)
          .eq('avail_date', key)
        dbError = updError?.message ?? null
      } else {
        dbError = insError?.message ?? null
      }
    } else {
      const { error: updError } = await supabase
        .from('user_availability_dates')
        .update({ status: next })
        .eq('user_id', user.id)
        .eq('avail_date', key)
      dbError = updError?.message ?? null
    }

    setSavingDay(null)
    if (dbError) {
      setError(dbError)
      setReloadTick(x => x + 1) // revert — serverdən yenidən yüklə
    } else {
      setError('')
    }
  }

  // Ay şəbəkəsi (Bazar ertəsindən başlayan)
  const cells = useMemo(() => {
    const monthStart = new Date(cursor.year, cursor.month, 1)
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate()
    const leadingBlanks = (monthStart.getDay() + 6) % 7
    const list: Array<Date | null> = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...Array.from(
        { length: daysInMonth },
        (_, i) => new Date(cursor.year, cursor.month, i + 1)
      ),
    ]
    return list
  }, [cursor])

  const monthLabel = useMemo(() => {
    if (lang === 'az') return `${AZ_MONTHS[cursor.month]} ${cursor.year}`
    return new Date(cursor.year, cursor.month, 1).toLocaleDateString(
      DATE_LOCALES[lang] ?? 'az-AZ',
      { month: 'long', year: 'numeric' }
    )
  }, [cursor, lang])

  // Gələcək işarəli günlər (ən yaxın 6)
  const upcoming = useMemo(() => {
    return [...marks.entries()]
      .map(([date, status]) => ({ date: new Date(`${date}T00:00:00`), status }))
      .filter(x => x.date.getTime() >= startOfToday.getTime())
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, 6)
  }, [marks, startOfToday])

  const monthMarkCount = useMemo(() => {
    let n = 0
    marks.forEach((_, key) => {
      const d = new Date(`${key}T00:00:00`)
      if (d.getFullYear() === cursor.year && d.getMonth() === cursor.month) n += 1
    })
    return n
  }, [marks, cursor])

  return (
    <div>
      {/* Təqvim */}
      <div className="overflow-hidden rounded-xl border border-[#eac8f5] dark:border-[#3d2f66]">
        {/* Ay başlığı */}
        <div className="bg-[image:var(--brand-gradient)] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-sm font-bold text-white transition hover:bg-white/35"
              aria-label={t('dateFilter.prevMonth')}
            >
              ‹
            </button>
            <span className="text-sm font-bold capitalize text-white">
              {monthLabel}
              {monthMarkCount > 0 && (
                <span className="ml-2 rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-semibold">
                  {monthMarkCount}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-sm font-bold text-white transition hover:bg-white/35"
              aria-label={t('dateFilter.nextMonth')}
            >
              ›
            </button>
          </div>
        </div>

        <div className="p-3">
          {loading ? (
            <p className="py-8 text-center text-sm text-[#89859A]">{t('common.loading')}</p>
          ) : (
            <>
              {/* Həftə günləri */}
              <div className="grid grid-cols-7 gap-1 pb-1.5 text-center">
                {Array.from({ length: 7 }, (_, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] font-bold uppercase tracking-wide text-[#c0a8d6] dark:text-[#6e5685]"
                  >
                    {t(`dateFilter.dow.${idx}`)}
                  </span>
                ))}
              </div>

              {/* Günlər — kliklə dövrə: sıfır → müsait → məşğul → sıfır */}
              <div className="grid grid-cols-7 gap-1">
                {cells.map((d, i) =>
                  d === null ? (
                    <span key={`b${i}`} />
                  ) : (
                    (() => {
                      const key = ymd(d)
                      const status = marks.get(key)
                      const isPast = d.getTime() < startOfToday.getTime()
                      const isToday = d.getTime() === startOfToday.getTime()
                      const busy = status === 'busy'

                      return (
                        <button
                          key={d.toISOString()}
                          type="button"
                          disabled={isPast || savingDay === key}
                          onClick={() => void cycleDay(d)}
                          title={
                            isPast
                              ? undefined
                              : status === 'free'
                                ? t('availDates.free')
                                : status === 'busy'
                                  ? t('availDates.busy')
                                  : t('availDates.clickHint')
                          }
                          className={`relative flex h-10 flex-col items-center justify-center rounded-lg border text-xs font-bold transition ${
                            isPast
                              ? 'cursor-default border-transparent text-[#d5c8e2] dark:text-[#4a3d75]'
                              : busy
                                ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-900/30 dark:text-rose-300'
                                : status === 'free'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-900/30 dark:text-emerald-300'
                                  : 'border-[#f0e2f7] text-[#4a3a6b] hover:border-[#d8a5ee] hover:bg-[#f8effd] dark:border-[#3d2f66] dark:text-[#c4b5e4] dark:hover:bg-[#33245e]'
                          } ${savingDay === key ? 'opacity-50' : ''}`}
                        >
                          <span className={isToday ? 'text-[#8b20d5] dark:text-[#d3aefc]' : ''}>
                            {d.getDate()}
                          </span>
                          {status && (
                            <span
                              className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${
                                busy ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                          )}
                        </button>
                      )
                    })()
                  )
                )}
              </div>

              {/* Əfsanə */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[#89859A]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                  {t('availDates.free')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
                  {t('availDates.busy')}
                </span>
                <span className="font-medium">{t('availDates.clickHint')}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-[10px] text-red-600">
          {error}
        </p>
      )}

      {/* Gələcək işarəli günlər */}
      {upcoming.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-bold text-[#24105c] dark:text-[#ece5fb]">
            {t('availDates.upcoming')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {upcoming.map(x => (
              <span
                key={x.date.toISOString()}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                  x.status === 'busy'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${x.status === 'busy' ? 'bg-rose-500' : 'bg-emerald-500'}`}
                />
                {formatDMY(x.date)} — {x.status === 'busy' ? t('availDates.busy') : t('availDates.free')}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
