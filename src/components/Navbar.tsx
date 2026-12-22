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
import { useTranslation } from 'react-i18next'
import NotificationBell from './NotificationBell'
import ThemeToggle from './ThemeToggle'
import LanguageSelect from './LanguageSelect'

export default function Navbar() {
  const { user, loading } = useAuth()
  const { balance, loading: creditsLoading } = useCredits()
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()

  const userInitial = user?.email
    ? user.email.charAt(0).toUpperCase()
    : 'U'

  const navLinks = [
    { path: '/skills', label: t('nav.skills') },
    { path: '/lessons', label: t('nav.calendar') },
    { path: '/requests', label: t('nav.requests') },
    { path: '/sessions', label: t('nav.sessions') },
    { path: '/reviews', label: t('nav.reviews') },
    { path: '/wallet', label: t('nav.wallet') },
  ]

  return (
    <nav
      className="w-full border-b-2 border-[var(--border)] bg-[var(--bg-card)]"
      aria-label={t('nav.mainMenu')}
    >
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">

        {/* Loqo — ağ fonlu şəkil qaranlıqda .logo-wrap örtüyü ilə qalır */}
        <Link
          to={user ? '/skills' : '/'}
          className="flex shrink-0 items-center gap-2"
          aria-label="Of Course"
        >
          <span className="logo-wrap">
            <img
              src="/logo.png"
              alt="Of Course"
              className="h-7 w-7 object-contain"
            />
          </span>

          <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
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
                  className={`rounded-lg px-4 py-2 text-base transition-colors ${
                    active
                      ? 'bg-[var(--nav-active-bg)] font-semibold text-[var(--primary)]'
                      : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </div>
        )}

        {/* Qonaq — kataloqa baxmaq üçün Bacarıqlar düyməsi (giriş pəncərəsinə yönəlir) */}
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

        {/* Sağ tərəf — ardıcıllıq: tema, zəng, balans, paylaş, avatar, dil.
            Mobil (<sm): balans çipi və "paylaş" gizlidir (MobilNav/Pulqabı və
            Profil səhifəsindən çatdır) — 390px-ə sığır, üfüqi daşma yoxdur */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:gap-3">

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

              {/* 3) Kredit balansı həbi — mobil ekranlarda gizlidir
                  (MobilNav-da Pulqabı düyməsi var) */}
              <Link
                to="/wallet"
                id="tour-balance"
                title={t('nav.wallet')}
                className="hidden rounded-full bg-[var(--success-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--success-text)] transition hover:brightness-95 sm:block"
              >
                {creditsLoading ? (
                  <span className="text-xs">…</span>
                ) : (
                  <span className="whitespace-nowrap">
                    <span className="hidden sm:inline">{t('common.balance')}: </span>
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
                className="of-btn of-btn-primary h-10 w-10 p-0 text-xl sm:w-auto sm:px-4 sm:text-sm"
              >
                <span aria-hidden="true" className="sm:hidden">+</span>
                <span className="hidden sm:inline">{t('nav.addSkill')}</span>
              </Link>

              {/* 5) Profil avatarı */}
              <button
                id="tour-profile-btn"
                onClick={() => navigate('/profile')}
                title={t('nav.profile')}
                aria-label={t('nav.profile')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-sm font-bold text-[var(--primary-contrast)] transition hover:brightness-110"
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
