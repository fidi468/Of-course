/**
 * NotificationBits — NotificationBell dropdown-u və /notifications səhifəsi
 * üçün ORTAK React komponenti (UX #4): tip ikonu. Saf data və köməkçilər
 * lib/notificationBits.ts-dədir — bu fayl yalnız komponent ixrac edir.
 */

import type { NotificationType } from '../lib/notifications'
import { ICONS } from '../lib/notificationBits'

export function NotificationIcon({ type }: { type: NotificationType }) {
  const icon = ICONS[type] ?? ICONS.lesson_started
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${icon.className}`}
    >
      <svg
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d={icon.path} />
      </svg>
    </span>
  )
}
