/**
 * AvailabilityCalendar — müəllimin müsaitlik teqvimi (ay görünüşü).
 *
 * Tələbə üçün: müəllimin həftəlik müsait vaxtları (user_availability)
 * və məşğul dərs saatları (get_teacher_busy_slots RPC — yalnız vaxt
 * aralıqları, şəxsi məlumat yoxdur) bir ay təqvimində göstərilir.
 *
 * CANLI YENİLƏNMƏ:
 *  - user_availability Supabase Realtime üzərindən dinlənilir —
 *    müəllim profilində vaxt əlavə edib-sildikdə teqvim DƏRHAL yenilənir.
 *  - Məşğul saatlar (lesson_requests RLS-i iştirakçılara bağlıdır) 45
 *    saniyədən bir yenilənir + ay dəyişəndə + modal açılanda yenidən çəkilir.
 *
 * Slot seçimi: onPickSlot verilirsə müsait çipə klikləmək tarix+saatı
 * (YYYY-MM-DDTHH:mm) valideyn formaya qaytarır. Məşğul aralıqla
 * üst-üstə düşən seçim client-də bloklanır.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useTranslation } from 'react-i18next'
import { AZ_MONTHS, AZ_WEEKDAYS_SHORT } from '../lib/azDate'
import type { AvailabilityRow } from './AvailabilityEditor'

type Props = {
  teacherId: string
  /** Kliklənən müsait slota görə "YYYY-MM-DDTHH:mm" qaytarır */
  onPickSlot?: (localIso: string) => void
  /** Rezervasiya modalı üçün kompakt ölçü */
  compact?: boolean
  /** İstifadəçinin ÖZ teqvimi (məşğul saatlar sorğulanmır) */
  selfView?: boolean
}

type BusySlot = { scheduled_at: string; duration_hours: number; status: string }
type DateMarkRow = { avail_date: string; status: 'free' | 'busy' }
type MarkMap = Map<string, 'free' | 'busy'>

const POLL_MS = 45_000
const MAX_MONTHS_AHEAD = 4

// Həftə Bazar ertəsindən başlayır — JS getDay() indeksləri (1..6, 0=Bazar)
const WEEK_HEADER = [1, 2, 3, 4, 5, 6, 0]

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function ymdOf(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function hhmm(hhmmss: string) {
  return hhmmss.slice(0, 5)
}

/** Slot keçmişdirmi? (modul səviyyəsində — render zamanı Date.now çağırılmır) */
function isSlotInPast(slotDate: Date): boolean {
  return slotDate.getTime() < Date.now()
}

export default function AvailabilityCalendar({
  teacherId,
  onPickSlot,
  compact = false,
  selfView = false,
}: Props) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'az'

  const today = useMemo(() => new Date(), [])
  const [cursor, setCursor] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }))

  const [availability, setAvailability] = useState<AvailabilityRow[]>([])
  const [busy, setBusy] = useState<BusySlot[]>([])
  // Tarix üzrə işarələr (migrasiya 43): free = əlavə müsait gün, busy = tam məşğul
  const [dateMarks, setDateMarks] = useState<MarkMap>(new Map())
  const [loading, setLoading] = useState(true)
  const [pickedFeedback, setPickedFeedback] = useState('')

  const loadTimer = useRef<number | null>(null)

  /* ---------------- Məlumat yükləmə ---------------- */

  const loadAvailability = useCallback(async () => {
    const { data, error } = await supabase
      .from('user_availability')
      .select('id, user_id, weekday, start_time, end_time')
      .eq('user_id', teacherId)
      .order('weekday')
      .order('start_time')

    if (!error) setAvailability((data ?? []) as unknown as AvailabilityRow[])
    setLoading(false)
  }, [teacherId])

  const loadDateMarks = useCallback(async () => {
    const { data, error } = await supabase
      .from('user_availability_dates')
      .select('avail_date, status')
      .eq('user_id', teacherId)

    if (!error) {
      const map: MarkMap = new Map()
      for (const row of (data ?? []) as unknown as DateMarkRow[]) {
        map.set(String(row.avail_date), row.status)
      }
      setDateMarks(map)
    }
  }, [teacherId])

  const loadBusy = useCallback(async () => {
    if (selfView) return

    // Görünən ay üçün pəncərə (ayın 1-i − 1 gün ... ayın sonu + 1 gün)
    const from = new Date(cursor.year, cursor.month, 0, 0, 0, 0)
    const to = new Date(cursor.year, cursor.month + 2, 0, 23, 59, 59)

    const { data, error } = await supabase.rpc('get_teacher_busy_slots', {
      p_teacher_id: teacherId,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    })

    if (!error) setBusy((data ?? []) as unknown as BusySlot[])
  }, [teacherId, cursor, selfView])

  // İlkin yükləmə + ay dəyişdikdə (Pattern A — setState effect gövdəsində deyil)
  useEffect(() => {
    async function start() {
      await Promise.resolve()
      setLoading(true)
      void loadAvailability()
      void loadDateMarks()
      void loadBusy()
    }
    void start()
  }, [loadAvailability, loadDateMarks, loadBusy])

  // Realtime: müsaitlik dərhal; məşğul saatlar üçün dövri yeniləmə.
  // Kanal adı hər mount-da təkrarsız — eyni adlı kanal subscribe-dən sonra
  // `.on()` ilə genişləndirilirsə "cannot add postgres_changes callbacks
  // after subscribe()" xətası bütün app-i çökdirir. Qurulum try/catch-də —
  // realtime heç vaxt UI-ni çökdürmür.
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null

    try {
      channel = supabase
      .channel(`avail-cal-${teacherId}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_availability',
          filter: `user_id=eq.${teacherId}`,
        },
        () => void loadAvailability()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_availability_dates',
          filter: `user_id=eq.${teacherId}`,
        },
        () => void loadDateMarks()
      )
      .subscribe()
    } catch (err) {
      console.warn('availability realtime setup:', err)
    }

    return () => {
      if (channel) void supabase.removeChannel(channel)
    }
  }, [teacherId, loadAvailability])

  // Məşğul saatların dövri yenilənməsi (realtime RLS səbəbi ilə iştirakçı
  // olmayan tələbəyə çatmır) — 45s interval + sekmiyə qayıtdıqda
  useEffect(() => {
    if (selfView) return

    const schedule = () => {
      if (loadTimer.current) window.clearInterval(loadTimer.current)
      loadTimer.current = window.setInterval(() => void loadBusy(), POLL_MS)
    }
    schedule()

    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadBusy()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      if (loadTimer.current) window.clearInterval(loadTimer.current)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [loadBusy, selfView])

  /* ---------------- Teqvim hesablamaları ---------------- */

  const monthLabel = useMemo(() => {
    // AZ ICU bug-i: '2026 M12' → manual ay adı (azDate.ts)
    if (locale === 'az') return `${AZ_MONTHS[cursor.month]} ${cursor.year}`
    return new Date(cursor.year, cursor.month, 1).toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
    })
  }, [cursor, locale])

  // Ayın həftələri — B.e başlıqlı 7 sütunlu grid (maksimum 6 sıra)
  const weeks = useMemo(() => {
    const first = new Date(cursor.year, cursor.month, 1)
    // Bazar ertəsi başlanğıcı: (getDay()+6) % 7 gün geriyə
    const start = new Date(first)
    start.setDate(first.getDate() - ((first.getDay() + 6) % 7))

    const rows: Date[][] = []
    const d = new Date(start)
    do {
      const row: Date[] = []
      for (let i = 0; i < 7; i += 1) {
        row.push(new Date(d))
        d.setDate(d.getDate() + 1)
      }
      rows.push(row)
    } while (d.getMonth() === cursor.month)

    return rows
  }, [cursor])

  const weekdayHeaders = useMemo(
    () =>
      WEEK_HEADER.map((_, idx) =>
        locale === 'az'
          ? AZ_WEEKDAYS_SHORT[idx]
          : new Date(2024, 0, 8 + idx).toLocaleDateString(locale, { weekday: 'short' })
      ),
    [locale]
  )

  // Tarix üzrə status: busy → bütün həftəlik slotlar bloklanır
  const dateStatus = useCallback(
    (date: Date): 'free' | 'busy' | null => dateMarks.get(ymdOf(date)) ?? null,
    [dateMarks]
  )

  // Tarixə görə müsaitlik pəncərələri (məşğul tarixdə gizlədilir)
  const availabilityForDate = useCallback(
    (date: Date) => {
      if (dateStatus(date) === 'busy') return []
      const weekday = date.getDay()
      return availability.filter(a => a.weekday === weekday)
    },
    [availability, dateStatus]
  )

  // Tarixə görə məşğul dərslər
  const busyForDate = useCallback(
    (date: Date) => {
      const key = ymdOf(date)
      return busy.filter(b => {
        const bDate = new Date(b.scheduled_at)
        return ymdOf(bDate) === key
      })
    },
    [busy]
  )

  // Seçilmiş slota görə konflikt yoxlaması (klient ön yoxlaması)
  function slotOverlapsBusy(date: Date, startHHmm: string, minutes: number) {
    const [h, m] = startHHmm.split(':').map(Number)
    const start = new Date(date)
    start.setHours(h, m, 0, 0)
    const startMs = start.getTime()
    const endMs = startMs + minutes * 60_000

    return busy.some(b => {
      const ls = new Date(b.scheduled_at).getTime()
      const le = ls + b.duration_hours * 3_600_000
      return ls < endMs && le > startMs
    })
  }

  function handlePick(date: Date, row: AvailabilityRow) {
    if (!onPickSlot) return

    if (dateStatus(date) === 'busy') {
      setPickedFeedback(t('availCal.dateBusy'))
      return
    }

    const [h, m] = row.start_time.slice(0, 5).split(':').map(Number)
    const slotDate = new Date(date)
    slotDate.setHours(h, m, 0, 0)

    if (isSlotInPast(slotDate)) {
      setPickedFeedback(t('availCal.slotInPast'))
      return
    }
    if (slotOverlapsBusy(date, row.start_time.slice(0, 5), 60)) {
      setPickedFeedback(t('availCal.slotBusy'))
      return
    }

    setPickedFeedback('')
    onPickSlot(`${ymdOf(date)}T${hhmm(row.start_time)}`)
  }

  function shiftMonth(delta: number) {
    setPickedFeedback('')
    setCursor(prev => {
      const next = new Date(prev.year, prev.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  const atEarliest =
    cursor.year === today.getFullYear() && cursor.month === today.getMonth()
  const atLatest =
    cursor.year === today.getFullYear() &&
    cursor.month >= today.getMonth() + MAX_MONTHS_AHEAD

  const todayKey = ymdOf(today)
  const hasAnyAvailability = availability.length > 0

  /* ---------------- Render ---------------- */

  return (
    <div className="rounded-xl border border-[#eac8f5] bg-white p-3 dark:border-[#3d2f66] dark:bg-[#2a2048] sm:p-4">
      {/* Başlıq — ay naviqasiyası */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          disabled={atEarliest}
          aria-label={t('availCal.prevMonth')}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e0d5f5] text-sm text-[#604c85] transition hover:bg-[#f4e1fb] disabled:opacity-40 dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#3b2b63]"
        >
          ‹
        </button>

        <p className="text-xs font-bold capitalize text-[#24105c] dark:text-[#ece5fb]">
          {monthLabel}
        </p>

        <button
          type="button"
          onClick={() => shiftMonth(1)}
          disabled={atLatest}
          aria-label={t('availCal.nextMonth')}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e0d5f5] text-sm text-[#604c85] transition hover:bg-[#f4e1fb] disabled:opacity-40 dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#3b2b63]"
        >
          ›
        </button>
      </div>

      {/* Həftə günləri başlığı */}
      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {weekdayHeaders.map(name => (
          <span
            key={name}
            className="text-[9px] font-bold uppercase tracking-wide text-[#a18bb8] dark:text-[#8d7cb4]"
          >
            {name}
          </span>
        ))}
      </div>

      {/* Gün hüceyrələri */}
      {loading ? (
        <p className="py-6 text-center text-xs text-[#a58ab9]">
          {t('common.loading')}
        </p>
      ) : (
        <div className="mt-1 space-y-1">
          {weeks.map((row, ri) => (
            <div key={ri} className="grid grid-cols-7 gap-1">
              {row.map(date => {
                const inMonth = date.getMonth() === cursor.month
                const isPast = date.getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
                const isToday = ymdOf(date) === todayKey

                const avail = availabilityForDate(date)
                const busyItems = busyForDate(date)
                const dateMark = dateStatus(date)
                const isBusyDate = dateMark === 'busy'
                const isFreeDate = dateMark === 'free'

                return (
                  <div
                    key={ymdOf(date)}
                    className={`min-h-14 rounded-lg border p-1 sm:min-h-16 ${
                      inMonth
                        ? isBusyDate
                          ? 'border-rose-300 bg-rose-50/70 dark:border-rose-500/40 dark:bg-rose-900/20'
                          : isToday
                            ? 'border-[#c084fc] bg-[#faf0fe] dark:border-[#c084fc] dark:bg-[#3b2b63]'
                            : 'border-[#f0e2f7] bg-[#faf9fd] dark:border-[#3d2f66] dark:bg-[#2a2048]'
                        : 'border-transparent bg-white/50 dark:bg-transparent'
                    } ${isPast && inMonth ? 'opacity-45' : ''}`}
                  >
                    <p
                      className={`text-[9px] font-bold leading-3 ${
                        isToday
                          ? 'text-[#9225d8] dark:text-[#d3aefc]'
                          : inMonth
                            ? 'text-[#604c85] dark:text-[#c4b5e4]'
                            : 'text-[#c9b8dd] dark:text-[#5a4d80]'
                      }`}
                    >
                      {date.getDate()}
                    </p>

                    {/* Müsait çiplər — məşğul tarixdə göstərilmir */}
                    {isBusyDate ? (
                      <span className="mt-0.5 block truncate rounded bg-rose-100 px-1 py-0.5 text-[8px] font-semibold leading-3 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                        {t('availCal.busy')}
                      </span>
                    ) : (
                      isFreeDate && avail.length === 0 ? (
                        <span className="mt-0.5 block truncate rounded bg-emerald-100 px-1 py-0.5 text-[8px] font-semibold leading-3 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                          {t('availDates.free')}
                        </span>
                      ) : null
                    )}
                    {!isBusyDate &&
                      avail.slice(0, compact ? 1 : 3).map(item => {
                      const pickable = Boolean(onPickSlot) && !isPast
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!pickable}
                          onClick={() => handlePick(date, item)}
                          className={`mt-0.5 block w-full truncate rounded bg-[#f4e1fb] px-1 py-0.5 text-left text-[8px] font-semibold leading-3 text-[#8b20d5] transition dark:bg-[#4b3177] dark:text-[#e2c2fb] ${
                            pickable
                              ? 'hover:bg-[#ecd0fa] dark:hover:bg-[#5b3a8f]'
                              : 'cursor-default'
                          }`}
                          title={`${hhmm(item.start_time)}–${hhmm(item.end_time)}`}
                        >
                          {hhmm(item.start_time)}–{hhmm(item.end_time)}
                        </button>
                      )
                    })}
                    {!isBusyDate && avail.length > (compact ? 1 : 3) && (
                      <span className="mt-0.5 block text-[8px] font-semibold text-[#a18bb8] dark:text-[#8d7cb4]">
                        +{avail.length - (compact ? 1 : 3)}
                      </span>
                    )}

                    {/* Məşğul çiplər */}
                    {!selfView &&
                      busyItems.slice(0, compact ? 1 : 2).map((b, bi) => (
                        <span
                          key={`${ymdOf(date)}-busy-${bi}`}
                          className={`mt-0.5 block truncate rounded px-1 py-0.5 text-[8px] font-semibold leading-3 ${
                            b.status === 'accepted'
                              ? 'bg-[#e3e0ea] text-[#55496b] dark:bg-[#463c60] dark:text-[#cfc6e2]'
                              : 'bg-[#fdf0dd] text-[#a16207] dark:bg-[#4a3a1e] dark:text-[#f3c26b]'
                          }`}
                          title={t('availCal.busyTitle', {
                            time: new Date(b.scheduled_at).toLocaleTimeString(locale, {
                              hour: '2-digit',
                              minute: '2-digit',
                            }),
                            duration: b.duration_hours,
                          })}
                        >
                          {b.status === 'accepted'
                            ? t('availCal.busy')
                            : t('availCal.pending')}
                          {' '}
                          {new Date(b.scheduled_at).toLocaleTimeString(locale, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      ))}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}

      {/* Əfsanə */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-[#8065a8] dark:text-[#a795cd]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-[#f4e1fb] ring-1 ring-[#d5a8ec]" />
          {t('availCal.legendFree')}
        </span>
        {!selfView && (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#e3e0ea]" />
              {t('availCal.legendBusy')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#fdf0dd] ring-1 ring-[#f3c26b]" />
              {t('availCal.legendPending')}
            </span>
          </>
        )}
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-emerald-400" />
          {t('availDates.legendDateFree')}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-rose-400" />
          {t('availDates.legendDateBusy')}
        </span>
        {onPickSlot && hasAnyAvailability && (
          <span className="ml-auto font-medium">
            {t('availCal.pickHint')}
          </span>
        )}
      </div>

      {!loading && !hasAnyAvailability && (
        <p className="mt-2 rounded-lg bg-[#faf4fd] px-3 py-2 text-[10px] text-[#8065a8] dark:bg-[#2a2048] dark:text-[#a795cd]">
          {t('availCal.noAvailability')}
        </p>
      )}

      {/* Klik geribildirimi / xəbərdarlığı */}
      {pickedFeedback && (
        <p
          role="status"
          className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-700 dark:border-[#4a3a1e] dark:bg-[#4a3a1e] dark:text-[#f3c26b]"
        >
          {pickedFeedback}
        </p>
      )}
    </div>
  )
}

