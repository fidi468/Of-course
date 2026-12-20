
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { logEvent } from '../lib/analytics'
import CrowAvatar from '../components/CrowAvatar'
import {
  AZ_MONTHS,
  AZ_WEEKDAYS_LONG,
  AZ_WEEKDAYS_SHORT,
  DATE_LOCALES,
  formatTimeHM,
  formatTimeRange,
  mondayIndex,
} from '../lib/azDate'
import { downloadIcs, openGoogleCalendar } from '../lib/calendarExport'

/**
 * Təqvim — İnkişaf Planı IV (Təqvim və dərs planlaşdırılması).
 * Gün / Həftə / Ay görünüşləri, status rəngləri (mətn + forma ilə),
 * sağ panel, Google Calendar + .ics eksportu.
 * Azərbaycan dili üçün tarixlər manual formatda (M12 bug-i düzəldilib).
 */

type CalendarEvent = {
  id: number
  requester_id: string
  teacher_id: string
  duration_hours: number
  scheduled_at: string | null
  status: 'accepted' | 'completed'
  requester: { id: string; full_name: string; avatar_url: string | null } | null
  teacher: { id: string; full_name: string; avatar_url: string | null } | null
  skill: { id: number; name: string; category: string } | null
}

/* Günü 08:00–22:00 strukturuna salan timeline sabitləri */
const DAY_START_HOUR = 8
const DAY_END_HOUR = 22
const HOUR_PX = 64

function startOfWeek(date: Date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - mondayIndex(d.getDay()))
  return d
}

function addDays(date: Date, days: number) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

function startOfMonth(date: Date) {
  const d = new Date(date)
  d.setDate(1)
  d.setHours(0, 0, 0, 0)
  return d
}

function addMonths(date: Date, months: number) {
  const d = new Date(date)
  d.setMonth(d.getMonth() + months)
  return d
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

type CalendarView = 'day' | 'week' | 'month'

function Lessons() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  const lang = i18n.resolvedLanguage ?? 'az'
  const dateLocale = DATE_LOCALES[lang] ?? 'az-AZ'

  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [view, setView] = useState<CalendarView>('week')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [anchor, setAnchor] = useState(() => new Date())
  const [selected, setSelected] = useState<CalendarEvent | null>(null)
  const [copied, setCopied] = useState(false)
  const [loggedAdds, setLoggedAdds] = useState<Set<number>>(new Set())
  // "İndi" vaxtı — render daxilində Date.now() çağırılmaması üçün effect-də yazılır
  // (React Compiler purity qaydası) və 60 san.-də bir yenilənir
  const [nowTs, setNowTs] = useState(0)

  useEffect(() => {
    // İlk dəyəri frame-dən sonra yazırıq (sync set-state-in-effect qaydasına uyğun)
    const raf = requestAnimationFrame(() => setNowTs(Date.now()))
    const timer = setInterval(() => setNowTs(Date.now()), 60_000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function loadEvents() {
      const { data, error } = await supabase
        .from('lesson_requests')
        .select(`
          id,
          requester_id,
          teacher_id,
          duration_hours,
          scheduled_at,
          status,
          requester:profiles!lesson_requests_requester_id_fkey (
            id,
            full_name,
            avatar_url
          ),
          teacher:profiles!lesson_requests_teacher_id_fkey (
            id,
            full_name,
            avatar_url
          ),
          skill:skills (
            id,
            name,
            category
          )
        `)
        .or(`requester_id.eq.${userId},teacher_id.eq.${userId}`)
        .in('status', ['accepted', 'completed'])
        .not('scheduled_at', 'is', null)
        .order('scheduled_at', { ascending: true })

      if (ignore) return

      if (error) {
        setPageError(error.message)
        setLoading(false)
        return
      }

      setEvents(((data ?? []) as unknown) as CalendarEvent[])
      setLoading(false)
    }

    void loadEvents()

    return () => {
      ignore = true
    }
  }, [user])

  // Seçilmiş həftənin 7 günü
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  )

  // Ay görünüşü — həftənin bazar ertəsindən başlayan 6 həftəlik şəbəkə
  const monthCells = useMemo(() => {
    const first = startOfMonth(anchor)
    const gridStart = startOfWeek(first)
    return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  }, [anchor])

  // Gün başına hadisələr
  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const ev of events) {
      if (!ev.scheduled_at) continue
      const d = new Date(ev.scheduled_at)
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
      const list = map.get(key) ?? []
      list.push(ev)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''))
    }
    return map
  }, [events])

  // Gün görünüşü — seçilmiş günün hadisələri
  const dayEvents = useMemo(() => {
    const key = `${anchor.getFullYear()}-${anchor.getMonth()}-${anchor.getDate()}`
    return eventsByDay.get(key) ?? []
  }, [eventsByDay, anchor])

  // Növbəti dərs (indi + gələcək, accepted)
  const nextLesson = useMemo(() => {
    const now = nowTs || 0
    return (
      events
        .filter(e => e.status === 'accepted' && e.scheduled_at && new Date(e.scheduled_at).getTime() >= now - 60 * 60 * 1000)
        .sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''))[0] ?? null
    )
  }, [events, nowTs])

  /* ---------------- AZ tarix formatı (M12 bug fix) ---------------- */

  function weekdayShort(day: Date) {
    if (lang === 'az') return AZ_WEEKDAYS_SHORT[mondayIndex(day.getDay())]
    return t(`calendar.days.${mondayIndex(day.getDay())}`)
  }

  function weekLabel() {
    const from = weekDays[0]
    const to = weekDays[6]

    if (lang === 'az') {
      if (from.getMonth() === to.getMonth()) {
        return `${from.getDate()}–${to.getDate()} ${AZ_MONTHS[to.getMonth()]} ${to.getFullYear()}`
      }
      return `${from.getDate()} ${AZ_MONTHS[from.getMonth()]} – ${to.getDate()} ${AZ_MONTHS[to.getMonth()]} ${to.getFullYear()}`
    }

    const fmtOpts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }
    if (from.getMonth() !== to.getMonth()) {
      return `${from.toLocaleDateString(dateLocale, fmtOpts)} — ${to.toLocaleDateString(dateLocale, { ...fmtOpts, year: 'numeric' })}`
    }
    return `${from.toLocaleDateString(dateLocale, fmtOpts)} — ${to.getDate()} ${to.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })}`
  }

  function monthLabel() {
    if (lang === 'az') return `${AZ_MONTHS[anchor.getMonth()]} ${anchor.getFullYear()}`
    return anchor.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })
  }

  function dayLabel() {
    if (lang === 'az') {
      return `${AZ_WEEKDAYS_LONG[anchor.getDay()]}, ${anchor.getDate()} ${AZ_MONTHS[anchor.getMonth()]} ${anchor.getFullYear()}`
    }
    return anchor.toLocaleDateString(dateLocale, {
      day: '2-digit', month: 'long', year: 'numeric', weekday: 'long',
    })
  }

  function periodLabel() {
    if (view === 'week') return weekLabel()
    if (view === 'month') return monthLabel()
    return dayLabel()
  }

  function fullDateTime(date: Date) {
    if (lang === 'az') {
      return `${AZ_WEEKDAYS_LONG[date.getDay()]}, ${date.getDate()} ${AZ_MONTHS[date.getMonth()]} ${date.getFullYear()}, ${formatTimeHM(date)}`
    }
    return date.toLocaleString(dateLocale, {
      day: '2-digit', month: 'long', year: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit',
    })
  }

  function otherName(event: CalendarEvent) {
    const other = event.teacher_id === user?.id ? event.requester : event.teacher
    return other?.full_name || t('sessions.user')
  }

  function roleLabel(event: CalendarEvent) {
    return event.teacher_id === user?.id ? t('sessions.roleTeacher') : t('sessions.roleStudent')
  }

  function lessonTitle(event: CalendarEvent) {
    return `${event.skill?.name ?? t('sessions.session')} — ${otherName(event)}`
  }

  function handleExport(event: CalendarEvent, way: 'google' | 'ics') {
    const title = lessonTitle(event)
    const withWhom = t('calendar.exportWith', {
      role: roleLabel(event),
      name: otherName(event),
    })

    if (way === 'google') openGoogleCalendar(event, title, withWhom)
    else downloadIcs(event, title, withWhom)

    // Analitika: calendar_add (plan IX) — hər dərs üçün bir dəfə
    if (!loggedAdds.has(event.id)) {
      setLoggedAdds(prev => new Set(prev).add(event.id))
      void logEvent('calendar_add', { lesson_id: event.id, way })
    }
  }

  function isToday(date: Date) {
    return sameDay(date, new Date())
  }

  function navigatePeriod(direction: -1 | 1) {
    if (view === 'week') setWeekStart(s => addDays(s, direction * 7))
    else if (view === 'month') setAnchor(d => addMonths(d, direction))
    else setAnchor(d => addDays(d, direction))
  }

  function goToday() {
    const today = new Date()
    setAnchor(today)
    setWeekStart(startOfWeek(today))
  }

  /* Dərs bloğu — həftə görünüşündə (Planlaşdırılıb / Tamamlandı) */
  function renderLessonBlock(event: CalendarEvent, compact = false) {
    const done = event.status === 'completed'
    const start = new Date(event.scheduled_at ?? '')

    return (
      <button
        key={event.id}
        onClick={() => setSelected(event)}
        className={`w-full rounded-[10px] border-l-4 px-2.5 py-2 text-left transition hover:brightness-95 ${
          done
            ? 'bg-success-50 border-[var(--success-text)]'
            : 'bg-[var(--bg-soft)] border-[var(--primary)]'
        }`}
        aria-label={`${event.skill?.name ?? t('sessions.session')}, ${formatTimeHM(start)}`}
      >
        <span className={`block text-[13px] font-semibold text-[var(--text-primary)]`}>
          {done && <span aria-hidden className="mr-1 text-[var(--success-text)]">✓</span>}
          {formatTimeHM(start)}
        </span>
        <span className="block truncate text-[13px] text-[var(--text-primary)]">
          {event.skill?.name ?? t('sessions.session')}
        </span>
        {!compact && (
          <span className="block truncate text-[13px] text-[var(--text-secondary)]">
            {otherName(event)}
          </span>
        )}
      </button>
    )
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[var(--bg-page)] px-4 py-8 text-[var(--text-primary)] sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <p className="text-center text-sm text-[var(--text-secondary)]">{t('common.loading')}</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[var(--bg-page)] px-4 py-8 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-[1200px]">

        {/* Başlıq */}
        <header>
          <h1 className="text-[40px] font-bold leading-tight">{t('calendar.title')}</h1>
          <p className="mt-2 max-w-2xl text-lg text-[var(--text-secondary)]">
            {t('calendar.subtitle')}
          </p>
        </header>

        {pageError && (
          <div className="of-chip of-chip-danger mt-5 w-full justify-start !rounded-xl !text-sm">
            {pageError}
          </div>
        )}

        {/* Növbəti dərs — xatırlatma kartı */}
        {nextLesson && (
          <div className="of-grad-card mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-white/80">
                {t('calendar.nextLesson')}
              </p>
              <p className="mt-1 truncate text-xl font-bold text-white">
                {lessonTitle(nextLesson)}
              </p>
              <p className="mt-0.5 text-sm text-white/90">
                {fullDateTime(new Date(nextLesson.scheduled_at ?? ''))}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => handleExport(nextLesson, 'google')}
                className="of-btn h-10 bg-white px-4 text-sm text-[var(--primary)] transition hover:brightness-95"
              >
                {t('sessions.addToCalendar')}
              </button>
              <button
                onClick={() => navigate(`/lessons/${nextLesson.id}/room`)}
                className="of-btn h-10 px-4 text-sm font-semibold text-white ring-2 ring-white/70 transition hover:bg-white/15"
              >
                {t('liveLesson.joinShort')}
              </button>
            </div>
          </div>
        )}

        {/* İdarə sətri: görünüş | ← dövr → | bu həftəyə qayıt */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="of-tabs" role="tablist" aria-label={t('calendar.title')}>
            {(['day', 'week', 'month'] as CalendarView[]).map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                role="tab"
                aria-selected={view === v}
                className={`of-tab ${view === v ? 'of-tab-active' : ''}`}
              >
                {t(`calendar.view.${v}`)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => navigatePeriod(-1)}
              className="of-btn h-10 w-10 rounded-full border-2 border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
              aria-label={t('calendar.prevWeek')}
            >
              ←
            </button>

            <p className="min-w-48 text-center text-lg font-bold text-[var(--text-primary)]">
              {periodLabel()}
            </p>

            <button
              onClick={() => navigatePeriod(1)}
              className="of-btn h-10 w-10 rounded-full border-2 border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
              aria-label={t('calendar.nextWeek')}
            >
              →
            </button>
          </div>

          <button
            onClick={goToday}
            className="of-btn of-btn-outline-primary h-10 px-4 text-sm"
          >
            {t('calendar.thisWeek')}
          </button>
        </div>

        {/* GÜN GÖRÜŞÜ — şaquli taymlayn 08:00–22:00 */}
        {view === 'day' && (
          <div className="of-card mt-6 p-4">
            {dayEvents.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
                {t('calendar.emptyDay')}
              </p>
            ) : (
              <div className="relative flex" style={{ height: (DAY_END_HOUR - DAY_START_HOUR) * HOUR_PX }}>
                {/* Saat şkalası */}
                <div className="w-14 shrink-0">
                  {Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, i) => (
                    <div key={i} className="text-[13px] text-[var(--text-secondary)]" style={{ height: HOUR_PX }}>
                      {String(DAY_START_HOUR + i).padStart(2, '0')}:00
                    </div>
                  ))}
                </div>

                {/* Hadisələr sahəsi */}
                <div className="relative flex-1 border-l-2 border-[var(--border)]">
                  {/* Saat xətləri */}
                  {Array.from({ length: DAY_END_HOUR - DAY_START_HOUR }, (_, i) => (
                    <div
                      key={i}
                      className="border-t border-[var(--border)]"
                      style={{ height: HOUR_PX }}
                      aria-hidden
                    />
                  ))}

                  {/* Dərs blokları — mütləq mövqe */}
                  {dayEvents.map(event => {
                    const start = new Date(event.scheduled_at ?? '')
                    const startHour = start.getHours() + start.getMinutes() / 60
                    const clampedStart = Math.max(startHour, DAY_START_HOUR)
                    const clampedEnd = Math.min(startHour + event.duration_hours, DAY_END_HOUR)
                    const top = (clampedStart - DAY_START_HOUR) * HOUR_PX
                    const height = Math.max((clampedEnd - clampedStart) * HOUR_PX, HOUR_PX / 2)

                    return (
                      <div key={event.id} className="absolute inset-x-2" style={{ top, height }}>
                        {renderLessonBlock(event, true)}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* HƏFTƏLİK ŞƏBƏKƏ — 7 bərabər sütun */}
        {view === 'week' && (
          <div className="of-card mt-6 p-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
              {weekDays.map(day => {
                const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                const dayEventList = eventsByDay.get(key) ?? []
                const today = isToday(day)

                return (
                  <div key={key} className="flex min-h-[120px] flex-col gap-1.5">
                    {/* Sütun başlığı — qısa gün + gün nömrəsi */}
                    <div
                      className={`rounded-lg px-2 py-1.5 text-center ${
                        today
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-[var(--bg-soft)] text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="text-[13px] font-medium">{weekdayShort(day)}</div>
                      <div className="text-xl font-bold leading-tight">{day.getDate()}</div>
                    </div>

                    {/* Dərs blokları */}
                    {dayEventList.length === 0 ? (
                      <p className="py-2 text-center text-sm text-[var(--text-secondary)]" aria-hidden>
                        —
                      </p>
                    ) : (
                      dayEventList.map(event => renderLessonBlock(event, true))
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* AY GÖRÜNÜŞÜ — 7 sütun, nöqtələrlə */}
        {view === 'month' && (
          <div className="of-card mt-6 p-4">
            {/* Həftə günü başlıqları */}
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, i) => (
                <div
                  key={`hdr-${i}`}
                  className="rounded-lg bg-[var(--bg-soft)] px-1 py-1.5 text-center text-[13px] font-semibold text-[var(--text-primary)]"
                >
                  {lang === 'az' ? AZ_WEEKDAYS_SHORT[i] : t(`calendar.days.${i}`)}
                </div>
              ))}
            </div>

            {/* 6 həftəlik şəbəkə */}
            <div className="mt-2 grid grid-cols-7 gap-1">
              {monthCells.map(day => {
                const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
                const cellEvents = eventsByDay.get(key) ?? []
                const inMonth = day.getMonth() === anchor.getMonth()
                const today = isToday(day)

                return (
                  <button
                    key={key}
                    onClick={() => {
                      setAnchor(day)
                      setView('day')
                    }}
                    aria-label={fullDateTime(day).split(',')[0] + ', ' + day.getDate()}
                    className={`flex min-h-[72px] flex-col items-start gap-1 rounded-lg border-2 p-1.5 text-left transition hover:bg-[var(--bg-soft)] ${
                      today
                        ? 'border-[var(--primary)]'
                        : 'border-transparent'
                    } ${inMonth ? '' : 'opacity-50'}`}
                  >
                    <span
                      className={`text-[13px] font-bold ${
                        today
                          ? 'text-[var(--primary)]'
                          : inMonth
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {day.getDate()}
                    </span>

                    {/* Nöqtələr — maksimum 3 (status rəngi + forma) */}
                    <span className="flex flex-wrap gap-1" aria-hidden>
                      {cellEvents.slice(0, 3).map(event => (
                        <span
                          key={event.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            event.status === 'completed'
                              ? 'bg-[var(--success-text)]'
                              : 'bg-[var(--primary)]'
                          }`}
                        />
                      ))}
                      {cellEvents.length > 3 && (
                        <span className="text-[11px] font-semibold text-[var(--primary)]">
                          +{cellEvents.length - 3}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-center text-[13px] text-[var(--text-secondary)]">
              {t('calendar.monthHint')}
            </p>
          </div>
        )}

        {/* Əfsanə — forma + mətn (yalnız rəng yox) */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-6 text-sm text-[var(--text-secondary)]">
          <span className="flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[var(--primary)]" />
            {t('calendar.legendPlanned')}
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden className="text-[var(--success-text)]">✓</span>
            {t('calendar.legendCompleted')}
          </span>
        </div>

        {/* Boş hal — bütün təqvəmdə dərs yoxdursa */}
        {events.length === 0 && (
          <div className="of-soft mt-6 flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--border)] px-6 py-12 text-center">
            <CrowAvatar size={72} />
            <p className="max-w-md text-sm leading-6 text-[var(--text-secondary)]">
              {t('calendar.empty')}
            </p>
            <Link to="/skills" className="of-btn of-btn-primary h-11 px-6 text-sm">
              {t('requests.emptyAction')}
            </Link>
          </div>
        )}

        {/* Dərs detalları — SAĞ PANEL (modal əvəzinə) */}
        {selected && (
          <>
            {/* Panelin xaricində klikləri tut */}
            <button
              aria-hidden
              tabIndex={-1}
              className="fixed inset-0 z-40 cursor-default"
              onClick={() => setSelected(null)}
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={t('calendar.details')}
              className="fixed inset-y-0 right-0 z-50 flex w-[360px] max-w-[calc(100vw-1.5rem)] flex-col border-l-2 border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)]"
            >
              {/* Panel başlığı */}
              <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--border)] p-5">
                <div>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    {t('calendar.details')}
                  </p>
                  <h3 className="mt-1 text-xl font-bold leading-tight text-[var(--text-primary)]">
                    {selected.skill?.name ?? t('sessions.session')}
                  </h3>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  className="rounded-full px-2 text-xl leading-none text-[var(--text-secondary)] hover:text-[var(--primary)]"
                  aria-label={t('common.close')}
                >
                  ×
                </button>
              </div>

              {/* Detallar */}
              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm text-[var(--text-secondary)]">
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {t('calendar.when')}:
                  </span>{' '}
                  {fullDateTime(new Date(selected.scheduled_at ?? ''))}
                  {' · '}
                  {formatTimeRange(
                    new Date(selected.scheduled_at ?? ''),
                    selected.duration_hours
                  )}
                </p>
                <p>
                  {t('sessions.durationOf', { count: selected.duration_hours })}{' · '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {t('calendar.yourRole')}:
                  </span>{' '}
                  {roleLabel(selected)} · {otherName(selected)}
                </p>
                <p>
                  {t('sessions.personRole', {
                    role: selected.teacher_id === user?.id
                      ? t('sessions.roleStudent')
                      : t('sessions.roleTeacher'),
                    name: otherName(selected),
                  })}
                </p>
                <p>
                  <span
                    className={
                      selected.status === 'completed'
                        ? 'of-chip of-chip-success'
                        : 'of-chip of-chip-info'
                    }
                  >
                    {selected.status === 'completed'
                      ? t('sessions.badgeCompleted')
                      : t('sessions.badgeScheduled')}
                  </span>
                </p>
              </div>

              {/* Hərəkət düymələri */}
              <div className="flex flex-col gap-2 border-t-2 border-[var(--border)] p-5">
                {selected.status === 'accepted' && (
                  <button
                    onClick={() => navigate(`/lessons/${selected.id}/room`)}
                    className="of-btn of-btn-primary h-11 w-full text-sm"
                  >
                    {t('liveLesson.joinShort')}
                  </button>
                )}

                <button
                  onClick={() => handleExport(selected, 'google')}
                  className="of-btn of-btn-outline-primary h-11 w-full text-sm"
                >
                  {t('calendar.addToGoogle')}
                </button>

                <button
                  onClick={() => handleExport(selected, 'ics')}
                  className="of-btn of-btn-outline-primary h-11 w-full text-sm"
                >
                  {t('calendar.downloadIcs')}
                </button>

                <button
                  onClick={() => {
                    const url = `${window.location.origin}/lessons/${selected.id}/room`
                    if (navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(url)
                    }
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 2000)
                  }}
                  className="of-btn of-btn-outline-primary h-11 w-full text-sm"
                >
                  {copied ? t('sessions.copied') : t('sessions.copyLink')}
                </button>
              </div>
            </aside>
          </>
        )}
      </div>
    </main>
  )
}

export default Lessons
