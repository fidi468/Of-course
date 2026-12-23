
import { Outlet, Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import MobileNav from '../components/MobileNav'
import Bilo from '../components/Bilo'
import BiloTour from '../components/BiloTour'
import LegalConsentModal from '../components/LegalConsentModal'
import CookieConsentBanner from '../components/CookieConsentBanner'
import ScrollToTop from '../components/ScrollToTop'
import { useLegalGate } from '../hooks/useLegalGate'
import { useCookieConsent } from '../hooks/useCookieConsent'
import { useTranslation } from 'react-i18next'
import { useOpenOverlayCount } from '../lib/overlayBus'
import { SOCIAL_ACCOUNTS, SOCIAL_LINK_REL } from '../config/social'
import { SOCIAL_ICONS } from '../components/SocialIcons'

/**
 * MainLayout — ümumi çərçivə (token dizaynı, 1200px konteyner).
 *
 * Pəncərələrin ARDICIL göstərilməsi (UX #2 — eyni anda yalnız biri):
 *   1) Hüquqi razılıq modalları (bloklayıcı, ən yüksək prioritet)
 *   2) Cookie razılığı banneri (3 kateqoriya, Feature 4) — hüquqi həll
 *      olunandan sonra
 *   3) Onboarding turu — hər iki razılıqdan sonra
 *   4) Bilo salam qabarcığı — yuxarıdakı hər hansı açıq olanda gizli
 */
export default function MainLayout() {
  const { t } = useTranslation()
  const { needsConsent, submitting, error, missingDocs, accept, decline } =
    useLegalGate()
  const { bannerVisible: cookieOpen } = useCookieConsent()

  // Hazırda açıq həqiqi modalların sayı (tur və s.)
  const openOverlays = useOpenOverlayCount()

  /* Ardıcıllıq (UX #2): hüquqi razılıq → cookie banneri → tur */
  const legalOpen = needsConsent
  // Cookie banneri yalnız hüquqi razılıq həll olunduqdan sonra görünür
  const cookieNeeded = !legalOpen && cookieOpen
  const tourEnabled = !legalOpen && !cookieNeeded && openOverlays === 0
  const teaserSuppressed = legalOpen || cookieNeeded || openOverlays > 0

  return (
    <div className="flex min-h-screen flex-col">
      {/* Phase 6.1 — səhifələrarası keçiddə avtomatik yuxarı sürüşdür */}
      <ScrollToTop />
      <Navbar />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>

      {/* Alt bilərə — platforma + hüquqi sənədlər keçidləri (Faza 12: About/FAQ/Contact) */}
      <footer className="w-full border-t-2 border-[var(--border)] bg-[var(--bg-card)] py-4">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 text-xs text-[var(--text-secondary)] sm:text-sm">
          <span>© {new Date().getFullYear()} Of Course — {t('legal.tagline')}</span>
          <Link to="/about" className="font-medium transition hover:text-[var(--primary)]">
            {t('nav.about')}
          </Link>
          <Link to="/faq" className="font-medium transition hover:text-[var(--primary)]">
            {t('nav.faq')}
          </Link>
          <Link to="/contact" className="font-medium transition hover:text-[var(--primary)]">
            {t('nav.contact')}
          </Link>
          <Link to="/reviews" className="font-medium transition hover:text-[var(--primary)]">
            {t('nav.reviews')}
          </Link>
          <Link to="/terms" className="font-medium transition hover:text-[var(--primary)]">
            {t('legal.termsTitle')}
          </Link>
          <Link to="/privacy" className="font-medium transition hover:text-[var(--primary)]">
            {t('legal.privacyTitle')}
          </Link>
          <Link to="/cookies" className="font-medium transition hover:text-[var(--primary)]">
            {t('legal.cookiePolicyTitle')}
          </Link>
          <Link to="/community-guidelines" className="font-medium transition hover:text-[var(--primary)]">
            {t('legal.communityTitle')}
          </Link>
          <Link to="/safety" className="font-medium transition hover:text-[var(--primary)]">
            {t('legal.safetyTitle')}
          </Link>
          <Link to="/copyright" className="font-medium transition hover:text-[var(--primary)]">
            {t('legal.copyrightTitle')}
          </Link>
          <Link to="/cookie-settings" className="font-medium transition hover:text-[var(--primary)]">
            {t('cookies.footerSettings')}
          </Link>
        </div>

        {/* Rəsmi sosial hesablar — kompakt ikonlar (yeni pərdə, təhlükəsiz rel,
            ekran oxuyucular üçün lokalizə aria-label) */}
        <div className="mx-auto mt-2.5 flex max-w-[1200px] items-center justify-center gap-3 px-4">
          {SOCIAL_ACCOUNTS.map(account => {
            const Icon = SOCIAL_ICONS[account.id]
            return (
              <a
                key={account.id}
                href={account.url}
                target="_blank"
                rel={SOCIAL_LINK_REL}
                aria-label={t(account.ariaLabelKey)}
                title={account.name}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-secondary)] transition hover:-translate-y-0.5 hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                <Icon className="h-4 w-4" />
              </a>
            )
          })}
        </div>
      </footer>

      {/* Mobil alt naviqasiya paneli (<lg) + footer üçün yer */}
      <div className="h-16 lg:hidden" />
      <MobileNav />

      {/* Bilo — interaktiv öyrənmə köməkçisi (Feature 2); salam qabarcığı
          yuxarı prioritetli pəncərə açıq olanda gizlədilir (UX #2);
          Phase 6.4: cookie banneri açıq olanda FAB DA gizli — üst-üstə düşmür */}
      <Bilo suppressTeaser={teaserSuppressed} suppressFab={cookieNeeded} />

      {/* Yeni ziyarətçi üçün addım-addım səyahət — Phase 6.4: AVTOMATİK
          başlamır (bloklayıcı onboarding götürüldü); yalnız istəyənlə
          başlayır: ana səhifədəki “30 saniyəlik” düyməsi və ya Bilo paneli
          (CustomEvent: ofcourse:start-tour) */}
      <BiloTour enabled={tourEnabled} />

      {/* Cookie razılığı banneri (Feature 4: 3 kateqoriya) — hüquqi
          razılıqdan SONRA, qərar qədər görünür */}
      {cookieNeeded && <CookieConsentBanner />}

      {/* Versiya şüurlu hüquqi razılıq qapısı (sənəd başına versiya) */}
      {needsConsent && (
        <LegalConsentModal
          mode="reconfirm"
          missingDocs={missingDocs}
          onAgree={() => void accept()}
          onDecline={() => void decline()}
        />
      )}
      {needsConsent && error && (
        <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-xl border-2 border-[var(--danger-text)] bg-[var(--danger-bg)] px-4 py-2 text-xs text-[var(--danger-text)]">
          {error}
        </div>
      )}
      {needsConsent && submitting && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/30">
          <div className="rounded-full bg-[var(--bg-card)] px-5 py-3 text-sm font-semibold text-[var(--primary)] shadow-lg">
            {t('common.loading')}
          </div>
        </div>
      )}
    </div>
  )
}
