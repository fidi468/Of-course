
import { Outlet, Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import MobileNav from '../components/MobileNav'
import Bilo from '../components/Bilo'
import BiloTour from '../components/BiloTour'
import LegalConsentModal from '../components/LegalConsentModal'
import CookieConsentBanner from '../components/CookieConsentBanner'
import { useLegalGate } from '../hooks/useLegalGate'
import { useTranslation } from 'react-i18next'

export default function MainLayout() {
  const { t } = useTranslation()
  const { needsConsent, submitting, error, missingDocs, accept, decline } = useLegalGate()

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="flex-1 container mx-auto px-4 py-6">
        <Outlet />
      </main>

      {/* Alt bilərsə — hüquqi sənədlərə keçidlər (Feature 4: 6 sənəd) */}
      <footer className="w-full border-t border-purple-100 bg-white py-4 dark:border-[#3d2f66] dark:bg-[#221840]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 text-[10px] text-[#9b8ab5] sm:text-xs">
          <span>© {new Date().getFullYear()} Of Course — {t('legal.tagline')}</span>
          <Link to="/terms" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.termsTitle')}
          </Link>
          <Link to="/privacy" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.privacyTitle')}
          </Link>
          <Link to="/cookies" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.cookiePolicyTitle')}
          </Link>
          <Link to="/community-guidelines" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.communityTitle')}
          </Link>
          <Link to="/safety" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.safetyTitle')}
          </Link>
          <Link to="/copyright" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.copyrightTitle')}
          </Link>
          <Link to="/cookie-settings" className="font-medium transition hover:text-[#9333ea]">
            {t('cookies.footerSettings')}
          </Link>
        </div>
      </footer>

      {/* Mobil alt naviqasiya paneli (<md) + footer üçün yer */}
      <div className="h-16 md:hidden" />
      <MobileNav />

      {/* Bilo — interaktiv öyrənmə köməkçisi (Feature 2) */}
      <Bilo />

      {/* Yeni ziyarətçi üçün addım-addım səyahət (bir dəfə, saxlanılan irəliləyiş) */}
      <BiloTour />

      {/* Cookie razılığı banneri (Feature 4) — ilk səfərdə, qərar qədər görünür */}
      <CookieConsentBanner />

      {/* Versiya şüurlu hüquqi razılıq qapısı (Feature 4: sənəd başına versiya) */}
      {needsConsent && (
        <LegalConsentModal
          mode="reconfirm"
          missingDocs={missingDocs}
          onAgree={() => void accept()}
          onDecline={() => void decline()}
        />
      )}
      {needsConsent && error && (
        <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-600">
          {error}
        </div>
      )}
      {needsConsent && submitting && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/30">
          <div className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#9225d8] shadow-lg">
            {t('common.loading')}
          </div>
        </div>
      )}

    </div>
  )
}
