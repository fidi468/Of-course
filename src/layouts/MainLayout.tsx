
import { useEffect, useState } from 'react'
import { Outlet, Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import MobileNav from '../components/MobileNav'
import Bilo from '../components/Bilo'
import BiloTour from '../components/BiloTour'
import LegalConsentModal from '../components/LegalConsentModal'
import CookieConsentBanner from '../components/CookieConsentBanner'
import PhoneVerificationModal from '../components/PhoneVerificationModal'
import { useLegalGate } from '../hooks/useLegalGate'
import { usePhoneVerification } from '../hooks/usePhoneVerification'
import { useTranslation } from 'react-i18next'

const PHONE_PROMPT_KEY = 'ofcourse-phone-prompt-shown'

export default function MainLayout() {
  const { t } = useTranslation()
  const { needsConsent, submitting, error, missingDocs, accept, decline } = useLegalGate()
  const { loading: phoneLoading, verified: phoneVerified, refresh } = usePhoneVerification()

  const [phoneModalOpen, setPhoneModalOpen] = useState(false)

  // Sessiyada bir dəfə avtomatik açılan telefon qapısı (Feature 1)
  useEffect(() => {
    if (phoneLoading || phoneVerified !== false) return

    // Pattern C: inner async — await-dən SONRA setState
    async function maybeOpen() {
      await Promise.resolve()
      try {
        if (sessionStorage.getItem(PHONE_PROMPT_KEY) !== '1') {
          sessionStorage.setItem(PHONE_PROMPT_KEY, '1')
          setPhoneModalOpen(true)
        }
      } catch {
        // sessionStorage yoxdursa — banner hələ də görünür
      }
    }

    void maybeOpen()
  }, [phoneLoading, phoneVerified])

  const showPhoneGate = !phoneLoading && phoneVerified === false

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      {/* Telefon təsdiqi qapısı — köhnə istifadəçilər üçün növbəti girişdə
          görünür; kredit/dərs əməliyyatları server tərəfdən də bloklanır */}
      {showPhoneGate && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 dark:border-[#5b4a1f] dark:bg-[#33290f]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold leading-5 text-amber-800 dark:text-amber-200">
              📱 {t('phone.gateBanner')}
            </p>
            <button
              onClick={() => setPhoneModalOpen(true)}
              className="shrink-0 rounded-full bg-amber-500 px-4 py-1.5 text-[11px] font-bold text-white transition hover:bg-amber-600"
            >
              {t('phone.gateButton')}
            </button>
          </div>
        </div>
      )}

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

      {/* Telefon OTP təsdiqi (Feature 1) */}
      {phoneModalOpen && (
        <PhoneVerificationModal
          onClose={() => {
            setPhoneModalOpen(false)
            void refresh()
          }}
          onVerified={() => void refresh()}
        />
      )}
    </div>
  )
}
