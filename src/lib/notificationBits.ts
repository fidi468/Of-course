/**
 * notificationBits (lib) — NotificationBell dropdown-u və /notifications
 * səhifəsi üçün ORTAK saf data/köməkçilər (UX #4): tip ikon yolları +
 * relative vaxt formatı. React komponenti YOXDUR — components/NotificationBits
 * bunları istifadə edir.
 */

import type { NotificationType } from './notifications'

// Dil kodu → relative vaxt formatı üçün locale
export const TIME_LOCALES: Record<string, string> = {
  az: 'az-AZ',
  en: 'en-GB',
  ru: 'ru-RU',
  tr: 'tr-TR',
}

export type IconStyle = { path: string; className: string }

// Tip → SVG ikon yolu + rəng (emoji yox, vektor ikonlar)
export const ICONS: Record<NotificationType, IconStyle> = {
  lesson_request: {
    path: 'M12 6v6m0 0v6m0-6h6m-6 0H6m14 6a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'text-[#861bd2] bg-[#f4e1fb]',
  },
  lesson_accepted: {
    path: 'M5 13l4 4L19 7',
    className: 'text-green-700 bg-green-50',
  },
  lesson_rejected: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'text-red-600 bg-red-50',
  },
  lesson_cancelled: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'text-gray-500 bg-gray-100',
  },
  lesson_started: {
    path: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    className: 'text-[#7022bd] bg-[#ead8ff]',
  },
  participant_joined: {
    path: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    className: 'text-blue-700 bg-blue-50',
  },
  lesson_reminder_24h: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'text-amber-700 bg-amber-50',
  },
  lesson_reminder_1h: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'text-amber-700 bg-amber-50',
  },
  lesson_reminder_10min: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'text-red-600 bg-red-50',
  },
  skill_proposal_new: {
    // "qələm + plus" təklif ikonu
    path: 'M12 4v16m8-8H4M15.5 4.5l4 4M7.5 16.5L17 7l-4-4-9.5 9.5V16.5h4z',
    className: 'text-[#8b20d5] bg-[#f4e1fb]',
  },
  skill_proposal_approved: {
    path: 'M5 13l4 4L19 7',
    className: 'text-green-700 bg-green-50',
  },
  skill_proposal_rejected: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'text-red-600 bg-red-50',
  },
  achievement_earned: {
    // kubok ikonu
    path: 'M8 21h8m-4-4v4M7 4h10v4a5 5 0 11-10 0V4zM7 5H5v1a3 3 0 003 3M17 5h2v1a3 3 0 01-3 3',
    className: 'text-amber-700 bg-amber-50',
  },
}

/** Relative vaxt: <1 dəq "indi", sonra dəq/saat/gün əvvəl */
export function formatRelativeTime(iso: string, locale: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''

  const diffMs = Date.now() - then
  const diffMinutes = Math.floor(diffMs / 60000)

  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    if (diffMinutes < 1) return rtf.format(0, 'minute')
    if (diffMinutes < 60) return rtf.format(-diffMinutes, 'minute')
    const hours = Math.floor(diffMinutes / 60)
    if (hours < 24) return rtf.format(-hours, 'hour')
    const days = Math.floor(hours / 24)
    return rtf.format(-days, 'day')
  } catch {
    return new Date(iso).toLocaleString(locale)
  }
}
