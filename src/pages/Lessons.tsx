
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { logEvent } from '../lib/analytics'

/**
 * Təqvim — İnkişaf Planı IV (Təqvim və dərs planlaşdırılması).
 * Həftəlik görünüş (BE→B), status rəngləri, Google Calendar + .ics eksportu.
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

const DATE_LOCALES: Record<string, string> = {
  az: 'az-AZ',
  en: 'en-GB',
  ru: 'ru-RU',
  tr: 'tr-TR',
}

// Bazar ertəsindən başlayan həftənin indeksləri (JS: bazar=0)
function mondayIndex(day: number) {
  return (day + 6) % 7
}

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

// "Təqvimə əlavə et" helper-ləri (plan IV.2)
function toIcsStamp(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  )
}

function downloadIcs(event: CalendarEvent, title: string, labelWith: string) {
  if (!event.scheduled_at) return
  const start = new Date(event.scheduled_at)
  const end = new Date(start.getTime() + event.duration_hours * 60 * 60 * 1000)

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Of Course//Lesson Calendar//AZ',
    'BEGIN:VEVENT',
    `UID:of-course-lesson-${event.id}@ofcourse`,
    `DTSTAMP:${toIcsStamp(new Date())}`,
    `DTSTART:${toIcsStamp(start)}`,
    `DTEND:${toIcsStamp(end)}`,
    `SUMMARY:${title.replace(/([,;\\])/g, '\\$1')}`,
    `DESCRIPTION:Of Course - ${labelWith}`.replace(/([,;\\])/g, '\\$1'),
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `of-course-ders-${event.id}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function openGoogleCalendar(event: CalendarEvent, title: string, labelWith: string) {
  if (!event.scheduled_at) return
  const start = new Date(event.scheduled_at)
  const end = new Date(start.getTime() + event.duration_hours * 60 * 60 * 1000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toIcsStamp(start)}/${toIcsStamp(end)}`,
    details: `Of Course — ${labelWith}`,
  })
  window.open(`https://calendar.google.com/calendar/render?${params.toString()}`, '_blank', 'noopener,noreferrer')
}

type CalendarView = 'day' | 'week' | 'month'

function Lessons() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  const dateLocale = DATE_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'

  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [view, setView] = useState<CalendarView>('week')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [anchor, setAnchor] = useState(() => new Date())
  const [selected, setSelected] = useState<CalendarEvent | null>(null)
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

  function isPast(event: CalendarEvent) {
    if (!event.scheduled_at || !nowTs) return false
    return new Date(event.scheduled_at).getTime() + event.duration_hours * 60 * 60 * 1000 < nowTs
  }

  function weekLabel() {
    const from = weekDays[0]
    const to = weekDays[6]
    const sameMonth = from.getMonth() === to.getMonth()
    const fmtOpts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }
    if (!sameMonth) {
      return `${from.toLocaleDateString(dateLocale, fmtOpts)} — ${to.toLocaleDateString(dateLocale, { ...fmtOpts, year: 'numeric' })}`
    }
    return `${from.toLocaleDateString(dateLocale, fmtOpts)} — ${to.getDate()} ${to.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })}`
  }

  function periodLabel() {
    if (view === 'week') return weekLabel()
    if (view === 'month') {
      return anchor.toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })
    }
    return anchor.toLocaleDateString(dateLocale, {
      day: '2-digit', month: 'long', year: 'numeric', weekday: 'long',
    })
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

  if (loading) {
    return (
      <main className="min-h-screen bg-white px-4 py-8 text-[#291078] sm:py-12">
        <div className="mx-auto max-w-[1100px]">
          <p className="text-center text-sm text-[#8065a8]">{t('common.loading')}</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-[#291078] sm:py-12">
      <div className="mx-auto max-w-[1100px]">

        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold sm:text-3xl">{t('calendar.title')}</h1>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#796b9e] sm:text-sm">
            {t('calendar.subtitle')}
          </p>
        </div>

        {pageError && (
          <div className="mx-auto mb-6 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs text-red-600">
            {pageError}
          </div>
        )}

        {/* Növbəti dərs — xatırlatma paneli */}
        {nextLesson && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ecd1f6] bg-gradient-to-r from-[#faf4fd] to-[#fbf0fd] px-5 py-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8b20d5]">
                {t('calendar.nextLesson')}
              </p>
              <p className="mt-1 truncate text-sm font-bold">{lessonTitle(nextLesson)}</p>
              <p className="text-[11px] text-[#604c85]">
                {new Date(nextLesson.scheduled_at ?? '').toLocaleString(dateLocale, {
                  day: '2-digit', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit',
                })}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => handleExport(nextLesson, 'google')}
                className="rounded-full border border-[#ecd1f6] bg-white px-3 py-2 text-[11px] font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
              >
                {t('calendar.addToGoogle')}
              </button>
              <button
                onClick={() => navigate(`/lessons/${nextLesson.id}/room`)}
                className="rounded-full bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2 text-[11px] font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                {t('liveLesson.join')}
              </button>
            </div>
          </div>
        )}

        {/* Görünüş seçicisi: Gün / Həftə / Ay */}
        <div className="mb-4 flex justify-center">
          <div className="flex gap-1 rounded-xl bg-[#f8effd] p-1 dark:bg-[#2a2048]">
            {(['day', 'week', 'month'] as CalendarView[]).map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  view === v
                    ? 'bg-white text-[#861bd2] shadow-sm dark:bg-[#3b2b63] dark:text-[#d3aefc]'
                    : 'text-[#8065a8] hover:text-[#861bd2] dark:text-[#8d7cb4]'
                }`}
              >
                {t(`calendar.view.${v}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Dövr naviqasiyası */}
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={() => navigatePeriod(-1)}
            className="rounded-full border border-[#ecd1f6] px-3 py-1.5 text-xs font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
            aria-label={t('calendar.prevWeek')}
          >
            ←
          </button>
          <div className="text-center">
            <p className="text-sm font-bold">{periodLabel()}</p>
            <button
              onClick={goToday}
              className="mt-0.5 text-[11px] font-semibold text-[#8b20d5] underline"
            >
              {t('calendar.thisWeek')}
            </button>
          </div>
          <button
            onClick={() => navigatePeriod(1)}
            className="rounded-full border border-[#ecd1f6] px-3 py-1.5 text-xs font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
            aria-label={t('calendar.nextWeek')}
          >
            →
          </button>
        </div>

        {/* GÜN GÖRÜNÜŞÜ */}
        {view === 'day' && (
          <div className="rounded-2xl border border-[#ecd1f6] bg-[#fdf9fe] p-4 dark:bg-[#2a2048]">
            {dayEvents.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#8065a8]">{t('calendar.emptyDay')}</p>
            ) : (
              <div className="space-y-3">
                {dayEvents.map(event => {
                  const done = event.status === 'completed'
                  return (
                    <button
                      key={event.id}
                      onClick={() => setSelected(event)}
                      className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition hover:brightness-95 ${
                        done
                          ? 'bg-[#eef7ee] text-[#2f6b34]'
                          : isPast(event)
                            ? 'bg-[#f3e8fa] text-[#7a6a92]'
                            : 'bg-[#f4e1fb] text-[#6b1fb0]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{event.skill?.name ?? t('sessions.session')}</p>
                        <p className="mt-0.5 text-[11px] opacity-80">
                          {otherName(event)} · {roleLabel(event)}
                        </p>
                      </div>
                      <div className="text-right text-[11px] font-semibold">
                        {new Date(event.scheduled_at ?? '').toLocaleTimeString(dateLocale, {
                          hour: '2-digit', minute: '2-digit',
                        })}
                        {' · '}
                        {t('calendar.durationShort', { count: event.duration_hours })}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* HƏFTƏLİK GİRİD */}
        {view === 'week' && (
        <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#ecd1f6] bg-[#fdf9fe] p-2 sm:grid-cols-7 sm:gap-1.5">
          {weekDays.map((day, i) => {
            const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`
            const dayEvents = eventsByDay.get(key) ?? []
            return (
              <div key={key} className="min-h-[110px] rounded-xl bg-white p-1.5 sm:min-h-[150px]">
                <div className={`mb-1.5 rounded-lg px-2 py-1 text-center text-[10px] font-bold ${
                  isToday(day) ? 'bg-[#8b20d5] text-white' : 'bg-[#f4e1fb] text-[#5b3a8f]'
                }`}>
                  <div>{t(`calendar.days.${i}`)}</div>
                  <div className="mt-0.5 text-[11px]">{day.getDate()}</div>
                </div>

                <div className="space-y-1">
                  {dayEvents.length === 0 && (
                    <p className="py-2 text-center text-[9px] text-[#c9b8dd]">—</p>
                  )}
                  {dayEvents.map(event => {
                    const done = event.status === 'completed'
                    return (
                      <button
                        key={event.id}
                        onClick={() => setSelected(event)}
                        className={`w-full rounded-lg px-1.5 py-1.5 text-left transition hover:brightness-95 ${
                          done
                            ? 'bg-[#eef7ee] text-[#2f6b34]'
                            : isPast(event)
                              ? 'bg-[#f3e8fa] text-[#7a6a92]'
                              : 'bg-[#f4e1fb] text-[#6b1fb0]'
                        }`}
                      >
                        <span className="block text-[10px] font-bold">
                          {new Date(event.scheduled_at ?? '').toLocaleTimeString(dateLocale, {
                            hour: '2-digit', minute: '2-digit',
                          })}
                          {' · '}
                          {t('calendar.durationShort', { count: event.duration_hours })}
                        </span>
                        <span className="block truncate text-[10px]">
                          {event.skill?.name ?? t('sessions.session')}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        )}

        {/* AY GÖRÜNÜŞÜ */}
        {view === 'month' && (
          <div className="rounded-2xl border border-[#ecd1f6] bg-[#fdf9fe] p-2 dark:bg-[#2a2048]">
            {/* Həftə günü başlıqları */}
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, i) => (
                <div
                  key={`hdr-${i}`}
                  className="rounded-lg bg-[#f4e1fb] px-1 py-1.5 text-center text-[9px] font-bold text-[#5b3a8f]"
                >
                  {t(`calendar.days.${i}`)}
                </div>
              ))}
            </div>

            {/* 6 həftəlik şəbəkə */}
            <div className="mt-1 grid grid-cols-7 gap-1">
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
                    className={`min-h-[52px] rounded-lg p-1 text-left transition hover:brightness-95 sm:min-h-[72px] ${
                      today
                        ? 'bg-[#f4e1fb] ring-2 ring-[#8b20d5]'
                        : inMonth
                          ? 'bg-white'
                          : 'bg-white/50'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold ${
                        inMonth ? 'text-[#3b3155]' : 'text-[#c9b8dd]'
                      } ${today ? 'text-[#8b20d5]' : ''}`}
                    >
                      {day.getDate()}
                    </span>
                    <span className="mt-0.5 block space-y-0.5">
                      {cellEvents.slice(0, 2).map(event => (
                        <span
                          key={event.id}
                          className={`block truncate rounded px-1 text-[8px] leading-4 ${
                            event.status === 'completed'
                              ? 'bg-[#eef7ee] text-[#2f6b34]'
                              : 'bg-[#f4e1fb] text-[#6b1fb0]'
                          }`}
                        >
                          {new Date(event.scheduled_at ?? '').toLocaleTimeString(dateLocale, {
                            hour: '2-digit', minute: '2-digit',
                          })}
                        </span>
                      ))}
                      {cellEvents.length > 2 && (
                        <span className="block px-1 text-[8px] font-semibold text-[#8b20d5]">
                          +{cellEvents.length - 2}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-center text-[10px] text-[#a18bb8]">
              {t('calendar.monthHint')}
            </p>
          </div>
        )}

        {/* Status əfsanəsi */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[10px] text-[#796b9e]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#d9aef0]" /> {t('calendar.legendPlanned')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#bfe3c3]" /> {t('calendar.legendCompleted')}
          </span>
        </div>

        {events.length === 0 && (
          <div className="mt-6 rounded-2xl border border-[#ecd1f6] bg-[#fbf0fd] px-6 py-8 text-center">
            <p className="text-sm text-[#8065a8]">{t('calendar.empty')}</p>
          </div>
        )}

        {/* Dərs detalları modalı */}
        {selected && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
            onClick={() => setSelected(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-bold">{lessonTitle(selected)}</h3>
                <button
                  onClick={() => setSelected(null)}
                  className="rounded-full px-2 text-xl leading-none text-[#9b8ab5] hover:text-[#6b1fb0]"
                  aria-label={t('common.close')}
                >
                  ×
                </button>
              </div>

              <div className="mt-4 space-y-2 text-sm text-[#4a3a6b]">
                <p>
                  <span className="font-semibold">{t('calendar.when')}:</span>{' '}
                  {new Date(selected.scheduled_at ?? '').toLocaleString(dateLocale, {
                    day: '2-digit', month: 'long', year: 'numeric',
                    weekday: 'long', hour: '2-digit', minute: '2-digit',
                  })}
                </p>
                <p>
                  <span className="font-semibold">{t('sessions.durationOf', { count: selected.duration_hours })}</span>
                  {' · '}
                  <span className="font-semibold">{t('calendar.yourRole')}:</span> {roleLabel(selected)}
                </p>
                <p>
                  <span className={`inline-block rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                    selected.status === 'completed'
                      ? 'bg-[#dcfce7] text-green-700'
                      : 'bg-[#f4e1fb] text-[#8b20d5]'
                  }`}>
                    {selected.status === 'completed'
                      ? t('sessions.badgeCompleted')
                      : t('sessions.badgeScheduled')}
                  </span>
                </p>
              </div>

              {/* Təqvimə əlavə et (plan IV.2) */}
              <div className="mt-6 space-y-2">
                <button
                  onClick={() => handleExport(selected, 'google')}
                  className="w-full rounded-xl border-2 border-[#edc4fa] px-4 py-2.5 text-sm font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
                >
                  {t('calendar.addToGoogle')}
                </button>
                <button
                  onClick={() => handleExport(selected, 'ics')}
                  className="w-full rounded-xl border-2 border-[#edc4fa] px-4 py-2.5 text-sm font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
                >
                  {t('calendar.downloadIcs')}
                </button>
                {selected.status === 'accepted' && (
                  <button
                    onClick={() => navigate(`/lessons/${selected.id}/room`)}
                    className="w-full rounded-xl bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    {t('liveLesson.join')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

export default Lessons
