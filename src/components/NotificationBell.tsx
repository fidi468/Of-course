/**
 * NotificationBell — Navbar-da bildiriş zəngi (token dizaynı).
 *
 * Xüsusiyyətlər:
 * - Oxunmamış varsa 10×10 qırmızı nöqtə (sayı yox — düz dizayn spesifikasiyası)
 * - Dropdown (360px): son 30 bildiriş, tiplərə görə ikonlar (36×36 dairə),
 *   relative vaxt, oxunmamışlar var(--bg-soft) fonda
 * - Klik → bildiriş oxunmuş + uyğun səhifəyə keçid (dərs otağı / sorğular)
 * - "Hamısını oxu" başlıqda sağda
 * - "Bütün bildirişlər" → /notifications səhifəsi (UX #4)
 * - Brauzer bildirişlərinin aktivləşdirilməsi — YALNIZ istifadəçi klikləyəndə
 *   icazə istənilir (Notification.requestPermission user gesture-də)
 * - Klik xaricində / Escape → dropdown bağlanır
 */

import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useNotifications } from '../hooks/useNotifications'
import { NotificationIcon } from './NotificationBits'
import { TIME_LOCALES, formatRelativeTime } from '../lib/notificationBits'
import {
  browserNotificationsSupported,
  getBrowserNotificationPref,
  notificationLink,
  notificationTextKey,
  requestBrowserNotificationPermission,
  setBrowserNotificationPref,
} from '../lib/notifications'
import type { AppNotification } from '../lib/notifications'


export default function NotificationBell() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const {
    notifications,
    unreadCount,
    loading,
    refresh,
    markRead,
    markAllRead,
  } = useNotifications()

  const [open, setOpen] = useState(false)
  const [browserPref, setBrowserPref] = useState(() =>
    getBrowserNotificationPref()
  )
  const rootRef = useRef<HTMLDivElement>(null)

  // Klik xaricində bağla + açılan kimi təzə məlumat çək
  useEffect(() => {
    if (!open) return

    void refresh()

    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
    }
    // refresh intentionally excluded: dropdown açılışında bir dəfə çağırılır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  async function handleItemClick(item: AppNotification) {
    if (!item.is_read) void markRead(item.id)
    setOpen(false)

    const link = notificationLink(item.type, item.lesson_request_id)
    if (link) navigate(link)
  }

  async function handleBrowserToggle() {
    if (!browserNotificationsSupported()) return

    if (browserPref) {
      // Yandır — icazəni geri ala bilmərik (brauzer parametrlərində), amma
      // göstərməni dayandırırıq
      setBrowserNotificationPref(false)
      setBrowserPref(false)
      return
    }

    const granted = await requestBrowserNotificationPermission()
    if (granted) {
      setBrowserNotificationPref(true)
      setBrowserPref(true)
    } else {
      setBrowserNotificationPref(false)
      setBrowserPref(false)
    }
  }

  const showBrowserToggle =
    browserNotificationsSupported() &&
    Notification.permission !== 'denied'

  const browserGranted = browserNotificationsSupported() &&
    Notification.permission === 'granted' &&
    browserPref

  return (
    // Bug 4 — `relative` YOXDUR: panel (absolute right-0 top-full) navbar-ın
    // sağ klasterinə bağlanır (Navbar.tsx-də `relative`), zəng düyməsinə yox.
    // Nəticə: mobilde panel ekran daxilində qalır, soldan kəsilmir
    <div ref={rootRef}>
      {/* Zəng düyməsi — 40×40 dairə */}
      <button
        onClick={() => setOpen(prev => !prev)}
        aria-label={t('notifications.title')}
        title={t('notifications.title')}
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative of-btn h-8 w-8 rounded-full border-2 border-[var(--border)] bg-[var(--bg-card)] text-[var(--primary)] transition hover:bg-[var(--bg-soft)] sm:h-10 sm:w-10"
      >
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>

        {/* Oxunmamış bildiriş varsa 10×10 nöqtə */}
        {unreadCount > 0 && (
          <span
            data-testid="unread-badge"
            aria-hidden="true"
            className="absolute right-[5px] top-[5px] h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-card)] bg-[var(--danger-text)]"
          />
        )}
      </button>

      {/* Dropdown — 360px */}
      {open && (
        <div
          data-testid="notification-dropdown"
          role="menu"
          aria-label={t('notifications.title')}
          className="absolute right-0 top-full z-50 mt-2 w-[360px] max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)]"
        >
          {/* Başlıq */}
          <div className="flex items-center justify-between border-b-2 border-[var(--border)] px-4 py-3">
            <p className="text-base font-bold text-[var(--text-primary)]">
              {t('notifications.title')}
              {unreadCount > 0 && (
                <span className="ml-2 text-[13px] font-semibold text-[var(--text-secondary)]">
                  {t('notifications.unreadCount', { count: unreadCount })}
                </span>
              )}
            </p>

            {unreadCount > 0 && (
              <button
                onClick={() => void markAllRead()}
                className="text-[13px] font-semibold text-[var(--primary)] transition hover:brightness-110"
              >
                {t('notifications.markAllRead')}
              </button>
            )}
          </div>

          {/* Siyahı */}
          <div className="of-scroll-contain max-h-80 overflow-y-auto">
            {loading ? (
              <p className="px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
                {t('common.loading')}
              </p>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-semibold text-[var(--text-secondary)]">
                  {t('notifications.empty')}
                </p>
                <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                  {t('notifications.emptyHint')}
                </p>
              </div>
            ) : (
              notifications.map(item => (
                <button
                  key={item.id}
                  onClick={() => void handleItemClick(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition last:border-b-0 hover:bg-[var(--bg-soft)] ${
                    item.is_read ? '' : 'bg-[var(--bg-soft)]'
                  }`}
                >
                  <NotificationIcon type={item.type} />

                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span
                        className={`block text-sm leading-5 ${
                          item.is_read
                            ? 'font-medium text-[var(--text-secondary)]'
                            : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {t(notificationTextKey(item.type), {
                          name:
                            item.actor?.full_name?.trim() ||
                            t('notifications.unknownUser'),
                        })}
                      </span>

                      {!item.is_read && (
                        <span
                          aria-hidden
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--primary)]"
                        />
                      )}
                    </span>

                    <span className="mt-1 block text-[13px] text-[var(--text-secondary)]">
                      {formatRelativeTime(
                        item.created_at,
                        TIME_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'
                      )}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Bütün bildirişlər səhifəsinə keçid (UX #4) */}
          <button
            onClick={() => {
              setOpen(false)
              navigate('/notifications')
            }}
            data-testid="notifications-view-all"
            className="flex w-full items-center justify-center gap-1 border-t-2 border-[var(--border)] px-4 py-2.5 text-[13px] font-bold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
          >
            {t('notifications.viewAll')} →
          </button>

          {/* Brauzer bildirişləri — yalnız istifadəçi razılığı ilə */}
          {showBrowserToggle && (
            <div className="border-t-2 border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3">
              <button
                onClick={() => void handleBrowserToggle()}
                className="flex w-full items-center justify-between gap-2 text-left"
                aria-label={t('notifications.enableBrowser')}
              >
                <span className="text-[13px] leading-4 text-[var(--text-secondary)]">
                  {browserGranted
                    ? t('notifications.browserEnabled')
                    : t('notifications.enableBrowser')}
                </span>

                <span
                  aria-hidden
                  className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-full transition ${
                    browserGranted ? 'bg-[var(--primary)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white transition ${
                      browserGranted ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              {browserNotificationsSupported() &&
                Notification.permission === 'denied' && (
                  <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                    {t('notifications.browserDenied')}
                  </p>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
