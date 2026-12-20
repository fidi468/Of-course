
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import CookieSettingsPanel from '../components/CookieSettingsPanel'

/**
 * Cookie tənzimləmələri səhifəsi (Feature 4).
 * İstifadəçi seçimini sonradan dəyişə bilər — footer-dən hər zaman açıqdır.
 */

export default function CookieSettings() {
  const { t } = useTranslation()

  return (
    <main className="min-h-[calc(100vh-80px)] bg-white px-4 py-10 text-[#291078]">
      <article className="mx-auto max-w-[680px]">
        <Link to="/" className="text-2xl font-bold text-[#281078]">Of Course</Link>
        <h1 className="mt-6 text-3xl font-bold">{t('cookies.settingsTitle')}</h1>
        <p className="mt-3 text-sm leading-6 text-[#4a3a6b]">
          {t('cookies.settingsIntro')}
        </p>

        <div className="mt-6">
          <CookieSettingsPanel showCurrentState />
        </div>

        <p className="mt-6 text-xs text-[#8065a8]">
          {t('cookies.settingsFooter')}{' '}
          <Link to="/cookies" className="font-semibold text-[#8b20d5] underline">
            {t('cookies.policyLink')}
          </Link>
        </p>
      </article>
    </main>
  )
}
