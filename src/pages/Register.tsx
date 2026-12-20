import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { authErrorKey } from '../lib/authErrors'
import { logEvent } from '../lib/analytics'
import Turnstile from '../components/Turnstile'
import LegalConsentModal from '../components/LegalConsentModal'
import PhoneVerificationModal from '../components/PhoneVerificationModal'
import { buildConsentPayload } from '../lib/legal'

function Register() {
  const { signUp } = useAuth()
  const { t, i18n } = useTranslation()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  // Hüquqi razılıq modalı (Feature 3) — forma göndərilmədən ÖNCƏ açılır
  const [showConsent, setShowConsent] = useState(false)
  // Uğurlu qeydiyyatdan sonra telefon OTP addımı (Feature 1)
  const [phoneStep, setPhoneStep] = useState(false)

  async function doRegister() {
    setError('')
    setMessage('')

    setLoading(true)

    try {
      // Razılıq metadata ilə göndərilir → trigger DB-yə yazır (audit qeydi)
      const consent = buildConsentPayload(i18n.resolvedLanguage ?? 'az')
      const result = await signUp(
        email.trim(),
        password,
        fullName.trim(),
        consent.legal_consent,
        consent
      )

      if (result.error) {
        console.error('Registration error:', result.error)
        setError(t(authErrorKey(result.error)))
      } else if (
        result.data.user &&
        result.data.user.identities?.length === 0
      ) {
        setError(t('errors.alreadyRegistered'))
      } else {
        // Uğurlu qeydiyyat + razılığın qeydə alındığı kiçik təsdiq (Feature 3.2)
        setMessage(`${t('register.success')} ${t('legal.consent.recordedNotice')}`)
        // Analitika: sign_up (İnkişaf Planı IX)
        void logEvent('sign_up')

        // Sessiya dərhal açılıbsa — telefon OTP addımına keç (Feature 1);
        // e-poçt təsdiqi rejimində bu qapı növbəti girişdə MainLayout-da açılır
        const { data: sess } = await supabase.auth.getSession()
        if (sess.session?.user) {
          setMessage('')
          setPhoneStep(true)
        }
      }
    } catch (err) {
      console.error('Unexpected registration error:', err)
      setError(t('errors.network'))
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setError('')
    setMessage('')

    if (password !== confirmPassword) {
      setError(t('register.passwordMismatch'))
      return
    }

    // CAPTCHA token yoxla (əgər aktivdirsə)
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && !turnstileToken) {
      setError(t('register.captchaRequired'))
      return
    }

    // Server-side CAPTCHA verification (əgər token varsa)
    if (turnstileToken) {
      const { data: captchaValid, error: captchaErr } = await supabase.rpc('verify_turnstile', {
        p_token: turnstileToken,
      })
      if (captchaErr || !captchaValid) {
        setError(t('register.captchaFailed'))
        setLoading(false)
        return
      }
    }

    // Hüquqi razılıq modalı — qeydiyyat YALNIZ "Razıyam"-dan sonra davam edir
    setShowConsent(true)
  }

  return (
    <main className="min-h-[calc(100vh-80px)] grid grid-cols-1 lg:grid-cols-2">
      <section className="bg-white flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">

          <Link to="/" className="text-3xl font-bold text-[#281078]">
            Of Course
          </Link>

          <h1 className="text-4xl font-bold text-[#281078] mt-10 mb-2">
            {t('register.title')}
          </h1>

          <p className="text-lg text-[#281078] mb-9">
            {t('register.subtitle')}
          </p>

          <form onSubmit={handleSubmit} className="space-y-7">

            <div>
              <label className="block text-sm mb-2">
                {t('register.name')}
              </label>

              <input
                type="text"
                placeholder={t('register.namePlaceholder')}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full h-[60px] px-5 rounded-xl border-2 border-[#edc4fa] focus:outline-none focus:border-[#9225d8]"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">
                {t('register.email')}
              </label>

              <input
                type="email"
                placeholder={t('common.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full h-[60px] px-5 rounded-xl border-2 border-[#edc4fa] focus:outline-none focus:border-[#9225d8]"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">
                {t('register.password')}
              </label>

              <input
                type="password"
                placeholder={t('register.passwordPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
                className="w-full h-[60px] px-5 rounded-xl border-2 border-[#edc4fa] focus:outline-none focus:border-[#9225d8]"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">
                {t('register.confirmPassword')}
              </label>

              <input
                type="password"
                placeholder={t('register.confirmPlaceholder')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full h-[60px] px-5 rounded-xl border-2 border-[#edc4fa] focus:outline-none focus:border-[#9225d8]"
              />
            </div>

            {/* Hüquqi razılıq — İstifadə şərtləri, Məxfilik siyasəti və
                İcma Qaydaları. Qeydiyyat düyməsi basılanda LegalConsentModal açılır. */}
            <p className="text-[11px] leading-4 text-[#4a3a6b]">
              {t('register.termsRequired')}{' '}
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#9225d8] hover:underline">
                {t('legal.termsTitle')}
              </a>
              {', '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#9225d8] hover:underline">
                {t('legal.privacyTitle')}
              </a>
              {' və '}
              <a href="/community-guidelines" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#9225d8] hover:underline">
                {t('legal.communityTitle')}
              </a>
            </p>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-[60px] rounded-xl bg-[#9225d8] hover:bg-[#781bc0] text-white font-semibold transition disabled:opacity-60"
            >
              {loading ? t('register.loading') : t('register.submit')}
            </button>

          </form>

          {/* CAPTCHA — Cloudflare Turnstile */}
          <div className="mt-4">
            <Turnstile onToken={setTurnstileToken} />
          </div>

          {error && (
            <p role="alert" className="text-red-600 mt-4 text-sm">
              {error}
            </p>
          )}

          {message && (
            <p role="status" className="text-green-600 mt-4 text-sm">
              {message}
            </p>
          )}

          <p className="text-center text-sm mt-9">
            {t('register.hasAccount')}{' '}
            <Link
              to="/login"
              className="text-[#9225d8] font-semibold hover:underline"
            >
              {t('register.login')}
            </Link>
          </p>

        </div>
      </section>

      <section className="hidden lg:flex items-center justify-center px-12 py-16 bg-gradient-to-br from-[#321080] via-[#7615b9] to-[#9d16d8]">
        <div className="max-w-xl text-white">

          <h2 className="text-5xl font-bold leading-tight mb-10">
            {t('login.sideTitle')}
          </h2>

          <p className="text-4xl text-purple-100 leading-snug mb-10">
            {t('login.sideDescription')}
          </p>

          <div className="inline-block bg-[#a5ff9e] text-[#281078] rounded-full px-6 py-4 font-semibold">
            {t('login.gift')}
          </div>

        </div>
      </section>

      {/* Hüquqi razılıq modalı (Feature 3) — forma məlumatları saxlanılır */}
      {showConsent && (
        <LegalConsentModal
          mode="register"
          onAgree={() => {
            setShowConsent(false)
            void doRegister()
          }}
          onDecline={() => setShowConsent(false)}
        />
      )}

      {/* Telefon OTP təsdiqi (Feature 1) — uğurlu qeydiyyatdan dərhal sonra */}
      {phoneStep && (
        <PhoneVerificationModal
          canClose={false}
          onClose={() => {
            setPhoneStep(false)
            setMessage(`${t('register.success')} ${t('phone.postRegisterNotice')}`)
          }}
          onVerified={() => {
            setPhoneStep(false)
            setMessage(`${t('register.success')} ${t('phone.verifiedNotice')}`)
          }}
        />
      )}
    </main>
  )
}

export default Register
