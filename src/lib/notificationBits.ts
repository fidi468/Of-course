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
    className: 'ntf-purple',
  },
  lesson_accepted: {
    path: 'M5 13l4 4L19 7',
    className: 'ntf-success',
  },
  lesson_rejected: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'ntf-danger',
  },
  lesson_cancelled: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'ntf-neutral',
  },
  lesson_started: {
    path: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    className: 'ntf-purple',
  },
  participant_joined: {
    path: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    className: 'ntf-neutral',
  },
  lesson_reminder_24h: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  lesson_reminder_1h: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  lesson_reminder_10min: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-danger',
  },
  skill_proposal_new: {
    // "qələm + plus" təklif ikonu
    path: 'M12 4v16m8-8H4M15.5 4.5l4 4M7.5 16.5L17 7l-4-4-9.5 9.5V16.5h4z',
    className: 'ntf-purple',
  },
  skill_proposal_approved: {
    path: 'M5 13l4 4L19 7',
    className: 'ntf-success',
  },
  skill_proposal_rejected: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'ntf-danger',
  },
  achievement_earned: {
    // kubok ikonu
    path: 'M8 21h8m-4-4v4M7 4h10v4a5 5 0 11-10 0V4zM7 5H5v1a3 3 0 003 3M17 5h2v1a3 3 0 01-3 3',
    className: 'ntf-warning',
  },
  goal_completed: {
    // bayraq ikonu — təlim məqsədi tamamlandı
    path: 'M5 21V4m0 1h11l-2 4 2 4H5',
    className: 'ntf-success',
  },
  bilo_question_new: {
    // sual baloncuğu ikonu — Bilo-ya yeni sual gəldi
    path: 'M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 21l1.9-3.8A7.32 7.32 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    className: 'ntf-purple',
  },
  bilo_question_answered: {
    // check baloncuğu — sualın cavablandırıldı
    path: 'M5 13l4 4L19 7m-8 13a9 9 0 110-18 9 9 0 010 18z',
    className: 'ntf-success',
  },
  referral_bonus: {
    path: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V7m0 10v-1m9-4a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-success',
  },
  starting_credits: {
    path: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V7m0 10v-1m9-4a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-success',
  },
  group_participant_joined: {
    path: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    className: 'ntf-purple',
  },
  group_participant_left: {
    path: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    className: 'ntf-neutral',
  },
  group_reached_min: {
    path: 'M5 13l4 4L19 7',
    className: 'ntf-success',
  },
  group_confirmed: {
    path: 'M5 13l4 4L19 7',
    className: 'ntf-success',
  },
  group_waiting: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  group_cancelled: {
    path: 'M6 18L18 6M6 6l12 12',
    className: 'ntf-danger',
  },
  group_reschedule_proposed: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  group_reschedule_applied: {
    path: 'M5 13l4 4L19 7',
    className: 'ntf-purple',
  },
  group_reminder_24h: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  group_reminder_1h: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  group_seat_available: {
    path: 'M12 6v6m0 0v6m0-6h6m-6 0H6m14 6a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-success',
  },
  group_interest_ready: {
    path: 'M12 6v6m0 0v6m0-6h6m-6 0H6m14 6a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-success',
  },
  group_completed: {
    path: 'M5 13l4 4L19 7',
    className: 'ntf-success',
  },
  group_deadline_warning: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  lesson_rescheduled: {
    path: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    className: 'ntf-warning',
  },
  message_request: {
    path: 'M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 21l1.9-3.8A7.32 7.32 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    className: 'ntf-purple',
  },
  message_request_new: {
    path: 'M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 21l1.9-3.8A7.32 7.32 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    className: 'ntf-purple',
  },
  message_request_accepted: {
    path: 'M5 13l4 4L19 7m-8 13a9 9 0 110-18 9 9 0 010 18z',
    className: 'ntf-success',
  },
  message_new: {
    path: 'M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 21l1.9-3.8A7.32 7.32 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    className: 'ntf-purple',
  },
  lesson_message_new: {
    path: 'M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4-.8L3 21l1.9-3.8A7.32 7.32 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    className: 'ntf-purple',
  },
}

/** Relative vaxt: <1 dəq "indi", sonra dəq/saat/gün əvvəl.
 *  AZ dilində MANUAL format — bəzi brauzerlərin (Safari) ICU-sunda
 *  'az-AZ' data-sı yoxdur və "-16 d" tipli xətorlar çıxarır. */
export function formatRelativeTime(iso: string, locale: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''

  const diffMs = Date.now() - then
  const diffMinutes = Math.floor(diffMs / 60000)

  // Azərbaycan dili — manual
  if (locale.toLowerCase().startsWith('az')) {
    if (diffMinutes < 1) return 'indi'
    if (diffMinutes < 60) return `${diffMinutes} dəqiqə əvvəl`
    const hours = Math.floor(diffMinutes / 60)
    if (hours < 24) return `${hours} saat əvvəl`
    return `${Math.floor(hours / 24)} gün əvvəl`
  }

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
