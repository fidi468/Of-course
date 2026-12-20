/**
 * MobileNav — mobil üçün alt naviqasiya paneli (yalnız <md ekranlarda).
 *
 * Əsas səhifələrə (Bacarıqlar, Təqvim, Sorğular, Sessiyalar, Pulqabı)
 * böyük toxunma hədəfləri ilə bir toxunuşda keçid. Üst navbar-dakı kiçik
 * linklər mobil üçün gizlədilir (Navbar.tsx) — cramming problemi aradan
 * qalxır. Safe-area (iPhone home bar) dəstəyi daxildir.
 */

import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'

const ITEMS = [
  { path: '/skills', labelKey: 'nav.skills', icon: 'skills' },
  { path: '/lessons', labelKey: 'nav.calendar', icon: 'calendar' },
  { path: '/requests', labelKey: 'nav.requests', icon: 'requests' },
  { path: '/sessions', labelKey: 'nav.sessions', icon: 'sessions' },
  { path: '/reviews', labelKey: 'nav.reviews', icon: 'reviews' },
  { path: '/wallet', labelKey: 'nav.wallet', icon: 'wallet' },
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
    case 'reviews':
      return (
        <svg {...common}>
          <path d="M12 3l2.5 5.4 5.9.7-4.4 4 1.2 5.9L12 16l-5.2 3 1.2-5.9-4.4-4 5.9-.7L12 3z" />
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

  // Alt naviqasiya yalnız giriş etmiş istifadəçi üçün — bütün keçidlər
  // qorunan səhifələrədir (Bilo qonaq səhifələrində də görünür)
  if (!user && !loading) return null

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-purple-100 bg-white/95 backdrop-blur md:hidden dark:border-[#3d2f66] dark:bg-[#221840]/95"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label={t('nav.mainMenu')}
    >
      <div className="mx-auto grid max-w-lg grid-cols-6 px-1">
        {ITEMS.map(item => {
          const active =
            location.pathname === item.path ||
            (item.path === '/skills' && location.pathname === '/')
          return (
            <Link
              key={item.path}
              to={item.path}
              id={`mnav-${item.icon}`}
              className={`flex flex-col items-center gap-0.5 px-1 py-2.5 text-[9px] font-semibold transition ${
                active
                  ? 'text-[#9333ea] dark:text-[#d3aefc]'
                  : 'text-[#8065a8] dark:text-[#8d7cb4]'
              }`}
            >
              <span
                className={`rounded-lg px-2.5 py-1 ${
                  active
                    ? 'bg-[#efd2fc] dark:bg-[#3b2b63]'
                    : 'bg-transparent'
                }`}
              >
                <ItemIcon icon={item.icon} />
              </span>
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
