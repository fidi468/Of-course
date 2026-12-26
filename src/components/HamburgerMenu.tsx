/**
 * HamburgerMenu — mobil üçün açılan menyu (Phase 3).
 *
 * PROBLEM: mobil (<640px) qaq istifadəçi üçün "Bacarıqlar" (md-dən) və
 * "Daxil ol" (sm-dən) keçidləri görünmürdü; MobileNav isə qaqda gizlidir.
 *
 * HƏLL: <md ekranlarda hamburger düyməsi — bütün əsas keçidlər bir yerdə:
 *   qaq: Bacarıqlar · Rəylər · Haqqımızda · Suallar · Əlaqə · Daxil ol · Qeydiyyat
 *   istifadəçi: bütün navbar menyu keçidləri + Profil
 *
 * - Keçiddən sonra avtomatik bağlanır (useLocation)
 * - Escape ilə bağlanır; body scroll kilidlənir
 * - aria-expanded / aria-label / görünün focus halı (WCAG)
 * - Klaviatura ilə tam idarə olunur
 */

import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { useUnreadChat } from '../hooks/useUnreadChat'

export default function HamburgerMenu() {
  const { t } = useTranslation()
  const { user, loading } = useAuth()
  const { totalBadge: unreadChatCount } = useUnreadChat()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  // Keçid baş verdikdə menyu bağlanır — render zamanı vəziyyət düzəlişi
  // (react-hooks/set-state-in-effect qaydasına uyğun, effekt yoxdur)
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setOpen(false)
  }

  // Escape ilə bağla + body scroll kilidi (menyu açıq olanda)
  useEffect(() => {
    if (!open) return

    const triggerBtn = buttonRef.current

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)

    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
      triggerBtn?.focus()
    }
  }, [open])

  const guestLinks: Array<{ to: string; label: string; badge?: number }> = [
    { to: '/skills', label: t('nav.skills') },
    { to: '/reviews', label: t('nav.reviews') },
    { to: '/about', label: t('nav.about') },
    { to: '/faq', label: t('nav.faq') },
    { to: '/contact', label: t('nav.contact') },
  ]

  const userLinks: Array<{ to: string; label: string; badge?: number }> = [
    { to: '/skills', label: t('nav.skills') },
    { to: '/lessons', label: t('nav.calendar') },
    { to: '/requests', label: t('nav.requests') },
    { to: '/sessions', label: t('nav.sessions') },
    { to: '/messages', label: t('nav.messages'), badge: unreadChatCount },
    { to: '/reviews', label: t('nav.reviews') },
    { to: '/wallet', label: t('nav.wallet') },
    { to: '/profile', label: t('nav.profile') },
  ]

  const links = user && !loading ? userLinks : guestLinks

  return (
    <div className="md:hidden">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-controls="mobile-hamburger-panel"
        aria-label={open ? t('nav.closeMenu') : t('nav.menu')}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)] sm:h-9 sm:w-9"
      >
        {/* İkon: 3 xətt / X (vəziyyətə görə) */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          {open ? (
            <>
              <path d="M6 6l12 12" />
              <path d="M18 6L6 18" />
            </>
          ) : (
            <>
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </>
          )}
        </svg>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 top-[72px] z-[60] bg-black/25"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            id="mobile-hamburger-panel"
            className="fixed inset-x-0 top-[72px] z-[65] mx-4 max-h-[calc(100vh-88px)] overflow-y-auto rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)]"
          >
          <nav aria-label={t('nav.mainMenu')} className="flex flex-col p-2">
            {links.map(item => {
              const active = location.pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-between rounded-xl px-4 py-3 text-base font-semibold transition ${
                    active
                      ? 'bg-[var(--nav-active-bg)] text-[var(--primary)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {Boolean(item.badge && item.badge > 0) && (
                    <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--primary)] px-2 py-0.5 text-xs font-bold text-[var(--primary-contrast)]">
                      {item.badge! > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </Link>
              )
            })}

            {!user && !loading && (
              <>
                <div className="my-2 h-px bg-[var(--border)]" role="separator" />
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-3 text-base font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  to="/register"
                  className="of-btn of-btn-primary mx-2 my-2 h-11 px-4 text-sm"
                >
                  {t('nav.register')}
                </Link>
              </>
            )}
            </nav>
          </div>
        </>
      )}
    </div>
  )
}
