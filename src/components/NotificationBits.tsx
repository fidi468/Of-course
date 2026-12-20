/**
 * NotificationBits — NotificationBell dropdown-u və /notifications səhifəsi
 * üçün ORTAK React komponenti (UX #4): tip ikonu (36×36 dairə).
 * Saf data və köməkçilər lib/notificationBits.ts-dədir — bu fayl yalnız
 * komponent ixrac edir. Rənglər index.css-dəki .ntf-* token sinifləridir.
 */

import type { NotificationType } from '../lib/notifications'
import { ICONS } from '../lib/notificationBits'

export function NotificationIcon({ type }: { type: NotificationType }) {
  const icon = ICONS[type] ?? ICONS.lesson_started
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${icon.className}`}
      aria-hidden="true"
    >
      <svg
        className="h-4.5 w-4.5"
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
