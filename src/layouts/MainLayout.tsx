
import { Outlet, Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { useTranslation } from 'react-i18next'

export default function MainLayout() {
  const { t } = useTranslation()

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1 container mx-auto px-4 py-6">
        <Outlet />
      </main>

      {/* Alt bilərsə — hüquqi sənədlərə keçidlər (İnkişaf Planı X.1) */}
      <footer className="w-full border-t border-purple-100 bg-white py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 text-[10px] text-[#9b8ab5] sm:text-xs">
          <span>© {new Date().getFullYear()} Of Course — {t('legal.tagline')}</span>
          <Link to="/terms" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.termsTitle')}
          </Link>
          <Link to="/privacy" className="font-medium transition hover:text-[#9333ea]">
            {t('legal.privacyTitle')}
          </Link>
        </div>
      </footer>
    </div>
  )
}
