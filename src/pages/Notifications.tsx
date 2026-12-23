/**
 * Notifications — bütün bildirişlərin tam səhifəsi (UX #4).
 *
 * Route: /notifications (yalnız giriş etmiş istifadəçilər — ProtectedRoute)
 *
 * Xüsusiyyətlər:
 * - Hamısı / Oxunmamış tabları
 * - Tək-tək "oxundu" işarələmə (klik ilə) + "Hamısını oxunmuş et"
 * - Klik → bildiriş tipinə uyğun səhifəyə yönləndirmə (notificationLink)
 * - Realtime yeni bildirişlər (useNotifications hook-u — postgres_changes)
 *
 * Təhlükəsizlik (qorunub saxlanılıb):
 * - RLS server tərəfindən tətbiq olunur — istifadəçi yalnız ÖZ bildirişlərini görür
 * - UPDATE yalnız is_read sahəsinə icazə verir (lib/notifications.ts)
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useNotifications } from '../hooks/useNotifications'
import { NotificationIcon } from '../components/NotificationBits'
import { TIME_LOCALES, formatRelativeTime } from '../lib/notificationBits'
import { notificationLink, notificationTextKey } from '../lib/notifications'
import type { AppNotification } from '../lib/notifications'
import { SkeletonRow } from '../components/Skeleton'

type Tab = 'all' | 'unread'

export default function Notifications() {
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

  const [tab, setTab] = useState<Tab>('all')

  const locale = TIME_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'
  const visible =
    tab === 'unread' ? notifications.filter(n => !n.is_read) : notifications

  function handleItemClick(item: AppNotification) {
    if (!item.is_read) void markRead(item.id)

    const link = notificationLink(item.type, item.lesson_request_id)
    if (link) navigate(link)
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      {/* Başlıq */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#24105c] dark:text-[#ece5fb]">
            {t('notifications.pageTitle')}
          </h1>
          <p className="mt-0.5 text-xs text-[#8065a8] dark:text-[#a795cd]">
            {unreadCount > 0
              ? t('notifications.unreadCount', { count: unreadCount })
              : t('notifications.allRead')}
          </p>
        </div>

        <button
          onClick={() => void refresh()}
          aria-label={t('notifications.refresh')}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#ead0f6] text-[#861bd2] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#d3aefc] dark:hover:bg-[#2a2048]"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h5M20 20v-5h-5M20 9A8 8 0 006.3 6.3M4 15a8 8 0 0013.7 2.7"
            />
          </svg>
        </button>
      </div>

      {/* Tablar + "hamısını oxunmuş et" */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label={t('notifications.pageTitle')}
          className="flex rounded-full border border-[#ead0f6] bg-white p-0.5 dark:border-[#3d2f66] dark:bg-[#221840]"
        >
          {(
            [
              { id: 'all', label: t('notifications.tabAll') },
              { id: 'unread', label: t('notifications.tabUnread') },
            ] as { id: Tab; label: string }[]
          ).map(item => (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              data-testid={`notifications-tab-${item.id}`}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                tab === item.id
                  ? 'bg-[#9225d8] text-white'
                  : 'text-[#604c85] hover:bg-[#faf4fd] dark:text-[#c4b5e4] dark:hover:bg-[#2a2048]'
              }`}
            >
              {item.label}
              {item.id === 'unread' && unreadCount > 0 && (
                <span className="ml-1.5 inline-block rounded-full bg-[#e11d48] px-1.5 text-[9px] text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {unreadCount > 0 && (
          <button
            onClick={() => void markAllRead()}
            data-testid="notifications-mark-all"
            className="text-[11px] font-semibold text-[#861bd2] transition hover:text-[#7015b5] dark:text-[#d3aefc]"
          >
            {t('notifications.markAllRead')} →
          </button>
        )}
      </div>

      {/* Siyahı */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-[#ead0f6] bg-white dark:border-[#3d2f66] dark:bg-[#221840]">
        {loading ? (
          /* Bug #1 — skeleton sətirlər (mətn əvəzi) */
          <div className="space-y-2 p-3" aria-busy="true">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : visible.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f4e1fb] dark:bg-[#3b2b63]">
              <svg
                className="h-5 w-5 text-[#861bd2] dark:text-[#d3aefc]"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 17h5l-1.405-1.405A2 2 0 0118 14.158V11a6 6 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
            </span>
            <p className="mt-3 text-sm font-semibold text-[#604c85] dark:text-[#c4b5e4]">
              {tab === 'unread'
                ? t('notifications.noUnread')
                : t('notifications.empty')}
            </p>
            <p className="mt-1 text-xs text-[#a18bb8]">
              {t('notifications.emptyHint')}
            </p>
          </div>
        ) : (
          visible.map(item => (
            <button
              key={item.id}
              onClick={() => handleItemClick(item)}
              data-testid={`notification-row-${item.id}`}
              className={`flex w-full items-start gap-3 border-b border-[#f6effa] px-4 py-3.5 text-left transition last:border-b-0 hover:bg-[#faf4fd] dark:border-[#2a2048] dark:last:border-b-0 dark:hover:bg-[#2a2048] ${
                item.is_read
                  ? 'bg-white dark:bg-[#221840]'
                  : 'bg-[#fcf8fe] dark:bg-[#261e46]'
              }`}
            >
              <NotificationIcon type={item.type} />

              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span
                    className={`block text-sm leading-6 ${
                      item.is_read
                        ? 'font-normal text-[#604c85] dark:text-[#c4b5e4]'
                        : 'font-semibold text-[#291078] dark:text-[#ece5fb]'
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
                      className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#861bd2]"
                    />
                  )}
                </span>

                <span className="mt-1 block text-[10px] text-[#a18bb8]">
                  {formatRelativeTime(item.created_at, locale)}
                </span>
              </span>
            </button>
          ))
        )}
      </div>

      {/* Köməkçi izah */}
      <p className="mt-3 text-center text-[10px] text-[#a18bb8]">
        {t('notifications.clickHint')}
      </p>
    </div>
  )
}
