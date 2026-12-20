/**
 * calendarExport — "Kalendara əlavə et" (Google Calendar / .ics) helper-ləri.
 * Təqvim səhifəsi (Lessons) və Seanslarım (Sessions) tərəfindən ortaq istifadə
 * olunur — məntik Təqvim səhifəsindən (plan IV.2) gəlir, dəyişməyib.
 */

export type CalendarExportEvent = {
  id: number
  duration_hours: number
  scheduled_at: string | null
}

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

export function downloadIcs(event: CalendarExportEvent, title: string, labelWith: string) {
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

export function openGoogleCalendar(event: CalendarExportEvent, title: string, labelWith: string) {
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
