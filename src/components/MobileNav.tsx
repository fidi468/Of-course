/**
 * MobileNav — mobil üçün alt naviqasiya paneli (yalnız <lg ekranlarda).
 *
 * Əsas səhifələrə (Bacarıqlar, Təqvim, Sorğular, Seanslar, Pulqabı)
 * böyük toxunma hədəfləri ilə bir toxunuşda keçid. Üst navbar-dakı
 * menyu lg-dən yuxarı görünür — burada lg-nin altını örtür.
 * Safe-area (iPhone home bar) dəstəyi daxildir. Rənglər token əsaslıdır.
 */

import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { useUnreadChat } from '../hooks/useUnreadChat'

const USER_ITEMS = [
  { path: '/skills', labelKey: 'nav.skills', icon: 'skills' },
  { path: '/lessons', labelKey: 'nav.calendar', icon: 'calendar' },
  { path: '/requests', labelKey: 'nav.requests', icon: 'requests' },
  { path: '/sessions', labelKey: 'nav.sessions', icon: 'sessions' },
  { path: '/messages', labelKey: 'nav.messages', icon: 'messages' },
  { path: '/wallet', labelKey: 'nav.wallet', icon: 'wallet' },
] as const

/* Qonaq üçün yalnız İCTİMAİ keçidlər (vahid kataloq + rəylər) */
const GUEST_ITEMS = [
  { path: '/skills', labelKey: 'nav.skills', icon: 'skills' },
  { path: '/reviews', labelKey: 'nav.reviews', icon: 'reviews' },
] as const

function ItemIcon({ icon }: { icon: string }) {
  const common = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'h-5 w-5',
    'aria-hidden': true,
  }

  switch (icon) {
    case 'skills':
      return (
        <svg {...common}>
          <path d="M12 3l2.2 4.9L19 8.6l-3.6 3.4.9 5-4.3-2.5L7.7 17l.9-5L5 8.6l4.8-.7L12 3z" />
        </svg>
      )
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      )
    case 'requests':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="M3 7l9 6 9-6" />
        </svg>
      )
    case 'sessions':
      return (
        <svg {...common}>
          <rect x="2" y="6" width="13" height="12" rx="3" />
          <path d="M15 10.5l6-3.5v10l-6-3.5" />
        </svg>
      )
    case 'messages':
      return (
        <svg {...common}>
          <path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-5.5A8 8 0 1 1 21 12z" />
        </svg>
      )
    case 'reviews':
      return (
        <svg {...common}>
          <path d="M12 3l2.5 5.4 5.9.7-4.4 4 1.2 5.9L12 16l-5.2 3 1.2-5.9-4.4-4 5.9-.7L12 3z" />
        </svg>
      )
    case 'groups':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <circle cx="16" cy="9" r="2.5" />
          <path d="M4 19c0-2.8 2.2-5 5-5s5 2.2 5 5" />
          <path d="M14.5 14.5c2.2 0 4 1.8 4 4.5" />
        </svg>
      )
    default: /* wallet */
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="13" rx="3" />
          <path d="M3 10h18" />
          <circle cx="17" cy="14.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      )
  }
}

export default function MobileNav() {
  const location = useLocation()
  const { t } = useTranslation()
  const { user, loading } = useAuth()
  const { totalBadge: unreadChatCount } = useUnreadChat()

  // Qaq üçün yalnız ictimai səhifələr; istifadəçi üçün tam panel.
  // Qaqda “Qeydiyyat” düyməsi navbar-da, digər keçidlər hamburgerdədir (Phase 3).
  if (loading) return null // auth yüklənərkən göstərmə — qaq↔istifadəçi “flicker”nin qarşısını alır
  const items = user ? USER_ITEMS : GUEST_ITEMS

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--border)] bg-[var(--bg-card)]/95 backdrop-blur lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label={t('nav.mainMenu')}
    >
      <div
        className={`mx-auto grid px-1 ${
          items.length >= 4
            ? 'max-w-lg grid-cols-6'
            : 'max-w-xs grid-cols-2'
        }`}
      >
        {items.map(item => {
          const active =
            location.pathname === item.path ||
            (item.path === '/skills' && location.pathname === '/')
          return (
            <Link
              key={item.path}
              to={item.path}
              id={`mnav-${item.icon}`}
              className={`flex flex-col items-center gap-0.5 px-0.5 py-2.5 text-[8.5px] font-semibold transition-colors ${
                active
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <span
                className={`relative rounded-lg px-2.5 py-1 ${
                  active
                    ? 'bg-[var(--nav-active-bg)]'
                    : 'bg-transparent'
                }`}
              >
                <ItemIcon icon={item.icon} />
                {item.path === '/messages' && unreadChatCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[9px] font-bold text-[var(--primary-contrast)]">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center">{t(item.labelKey)}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
