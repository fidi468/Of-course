/**
 * Navbar — qlobal naviqasiya (72px, token əsaslı).
 *
 * Sol: loqo + əsas menyu (Bacarıqlar · Təqvim · İstəklər · Seanslarım · Rəylər · Pulqabı)
 * Sağ (gap 12px): tema düyməsi · bildiriş zəngi · balans həbi ·
 * "Bacarıq əlavə et" · avatar · dil seçicisi
 *
 * - Aktiv menyu elementi cari marşrutdan törəyir (route-a görə)
 * - Loqo ağ fona malikdir — qaranlıqda .logo-wrap örtüyü ilə oxunaqlı qalır
 * - Hər düymədə aria-label var; klaviatura ilə ardıcıl idarə
 */

import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useCredits } from '../hooks/useCredits'
import { useUnreadChat } from '../hooks/useUnreadChat'
import { useTranslation } from 'react-i18next'
import NotificationBell from './NotificationBell'
import ThemeToggle from './ThemeToggle'
import LanguageSelect from './LanguageSelect'
import HamburgerMenu from './HamburgerMenu'

export default function Navbar() {
  const { user, loading } = useAuth()
  const { balance, loading: creditsLoading } = useCredits()
  const { totalBadge: unreadChatCount } = useUnreadChat()
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()

  const rawNameOrEmail =
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    (typeof user?.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
    user?.email ||
    'U'
  const userInitial = rawNameOrEmail.trim().charAt(0).toUpperCase() || 'U'

  const navLinks = [
    { path: '/skills', label: t('nav.skills') },
    { path: '/lessons', label: t('nav.calendar') },
    { path: '/requests', label: t('nav.requests') },
    { path: '/sessions', label: t('nav.sessions') },
    { path: '/messages', label: t('nav.messages'), badge: unreadChatCount },
    { path: '/reviews', label: t('nav.reviews') },
    { path: '/wallet', label: t('nav.wallet') },
  ]

  return (
    <nav
      className="w-full border-b-2 border-[var(--border)] bg-[var(--bg-card)]"
      aria-label={t('nav.mainMenu')}
    >
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-2 px-2 sm:gap-3 sm:px-6">

        {/* Loqo — ağ fonlu şəkil qaranlıqda .logo-wrap örtüyü ilə qalır.
            <sm: kompakt (h-6 + text-sm) — 390px ekranda sağ klasterə yer qazanır */}
        <Link
          to={user ? '/skills' : '/'}
          className="flex shrink-0 items-center gap-2"
          aria-label="Of Course"
        >
          <span className="logo-wrap">
            <img
              src="/logo.png"
              alt="Of Course"
              className="h-6 w-6 object-contain sm:h-7 sm:w-7"
            />
          </span>

          <span className="text-sm font-bold tracking-tight text-[var(--text-primary)] max-[360px]:hidden sm:text-base">
            Of Course
          </span>
        </Link>

        {/* Əsas menyu — desktop (lg+); mobil üçün alt panel (MobileNav) */}
        {user && !loading && (
          <div className="hidden items-center gap-1 lg:flex">
            {navLinks.map(item => {
              const active =
                location.pathname === item.path ||
                (item.path === '/skills' && location.pathname === '/')

              const tourId =
                item.path === '/skills'
                  ? 'tour-nav-skills'
                  : item.path === '/lessons'
                    ? 'tour-nav-calendar'
                    : item.path === '/requests'
                      ? 'tour-nav-requests'
                      : item.path === '/wallet'
                        ? 'tour-nav-wallet'
                        : undefined

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  id={tourId}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                    active
                      ? 'bg-[var(--nav-active-bg)] font-semibold text-[var(--primary)]'
                      : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {Boolean(item.badge && item.badge > 0) && (
                    <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--primary-contrast)]">
                      {item.badge! > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        )}

        {/* Qonaq — açıq kataloq keçidi: Bacarıqlar (fərdi + qrup birgə) */}
        {!user && !loading && (
          <div className="hidden items-center gap-1 md:flex">
            <Link
              to="/skills"
              aria-current={location.pathname === '/skills' ? 'page' : undefined}
              className={`rounded-lg px-4 py-2 text-base transition-colors ${
                location.pathname === '/skills'
                  ? 'bg-[var(--nav-active-bg)] font-semibold text-[var(--primary)]'
                  : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              {t('nav.skills')}
            </Link>
          </div>
        )}

        {/* Sağ tərəf — ardıcıllıq: HAMBURGER (mobil, Phase 3), tema, zəng, balans,
            paylaş, avatar, dil. Mobil (<sm): kiçik ikonlar (h-9) + sıx aralıqlar
            — 390px-ə sığır, üfüqi daşma yoxdur; sm+ ölçülər bərpa olunur */}
        <div className="relative flex shrink-0 items-center gap-1 sm:gap-1.5 lg:gap-3">

          {/* 0) Hamburger — yalnız <md: mobil qaqda Skills/Login görünmürdü (Phase 3) */}
          <HamburgerMenu />

          {/* 1) Aydın/Qaranlıq rejim */}
          <ThemeToggle />

          {loading ? (
            <span className="text-xs text-[var(--text-secondary)]">
              {t('common.loading')}
            </span>
          ) : user ? (
            <>
              {/* 2) Bildiriş zəngi */}
              <NotificationBell />

              {/* 3) Kredit balansı həbi — yalnız xl-dən (≥1280px) görünür; lg
                  aralığında Pulqabı menyu keçidi balansı əvəz edir */}
              <Link
                to="/wallet"
                id="tour-balance"
                title={t('nav.wallet')}
                className="hidden rounded-full bg-[var(--success-bg)] px-3 py-2 text-xs font-semibold text-[var(--success-text)] transition hover:brightness-95 xl:block"
              >
                {creditsLoading ? (
                  <span className="text-xs">…</span>
                ) : (
                  <span className="whitespace-nowrap">
                    <span className="hidden xl:inline">{t('common.balance')}: </span>
                    {balance ?? 0} {t('common.hours')}
                  </span>
                )}
              </Link>

              {/* 4) Bacarıq əlavə et — hər ekranda görünür: mobildə kompakt "×" əvəzinə
                  "+" ikonu (390px-ə sığır), ≥sm tam mətnli düymə. Profil səhifəsinin
                  "Bacarıq əlavə et" formasını açır (?add=1). Qeyd: .of-btn qatlanmamış
                  (unlayered) `display:inline-flex` qoyur → gizlətmək olsaydı
                  `hidden!` lazım olardı, burada hər zaman görünür */}
              <Link
                to="/profile?add=1"
                title={t('nav.addSkill')}
                aria-label={t('nav.addSkill')}
                className="of-btn of-btn-primary h-8 w-8 p-0 text-xl sm:h-10 sm:w-auto sm:px-4 sm:text-sm"
              >
                <span aria-hidden="true" className="sm:hidden">+</span>
                <span className="hidden sm:inline">{t('nav.addSkill')}</span>
              </Link>

              {/* 5) Profil avatarı — mobildə h-9, sm+ h-10 */}
              <button
                id="tour-profile-btn"
                onClick={() => navigate('/profile')}
                title={t('nav.profile')}
                aria-label={t('nav.profile')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-sm font-bold text-[var(--primary-contrast)] transition hover:brightness-110 sm:h-10 sm:w-10"
              >
                {userInitial}
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-3 text-sm">
              {/* "Daxil ol" keçidi mobilde gizlidir — /login formasının
                  özü açıqdır və qeydiyyat səhifəsindən keçid var */}
              <Link
                to="/login"
                className="hidden font-medium text-[var(--text-primary)] transition hover:text-[var(--primary)] sm:inline"
              >
                {t('nav.login')}
              </Link>

              <Link
                id="tour-register"
                to="/register"
                className="of-btn of-btn-primary h-10 px-4 text-sm sm:px-5"
              >
                {t('nav.register')}
              </Link>
            </div>
          )}

          {/* 6) Dil seçicisi */}
          <LanguageSelect />

        </div>
      </div>
    </nav>
  )
}
