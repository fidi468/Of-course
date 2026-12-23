import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { authErrorKey } from '../lib/authErrors'
import { logEvent } from '../lib/analytics'
import Turnstile from '../components/Turnstile'
import LegalConsentModal from '../components/LegalConsentModal'
import { buildConsentPayload } from '../lib/legal'
import {
  precheckDisplayName,
  nameRejectedMessage,
  nameModerationErrorText,
} from '../lib/moderationClient'

// Yenidən kod göndərmələri arasındaki gözləmə (san)
const RESEND_COOLDOWN = 60

function Register() {
  const { signUp } = useAuth()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  const [step, setStep] = useState<'form' | 'code'>('form')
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

  // Təsdiq kodu addımı — qeydiyyatdan sonra e-poçta gələn 6 rəqəmli kod
  const [codeToken, setCodeToken] = useState('')
  const [codeLoading, setCodeLoading] = useState(false)
  const [codeError, setCodeError] = useState('')
  const [codeMessage, setCodeMessage] = useState('')
  const [cooldown, setCooldown] = useState(0)

  // Geri sayım — yenidən göndərmə düyməsi üçün
  useEffect(() => {
    if (cooldown <= 0) return

    const timer = window.setInterval(() => {
      setCooldown(seconds => (seconds > 0 ? seconds - 1 : 0))
    }, 1000)

    return () => window.clearInterval(timer)
  }, [cooldown])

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
        // Ad moderasiyası guard xətası → aydın lokalizə mesaj (migrasiya 45)
        const serverMsg =
          typeof result.error.message === 'string' ? result.error.message : ''
        if (serverMsg.includes('ofcourse_name_rejected')) {
          setError(nameModerationErrorText(serverMsg, t))
        } else {
          setError(t(authErrorKey(result.error)))
        }
      } else if (
        result.data.user &&
        result.data.user.identities?.length === 0
      ) {
        setError(t('errors.alreadyRegistered'))
      } else {
        // Uğurlu qeydiyyat → təsdiq KODU addımı (Feature: kodla təsdiq).
        // İstifadəçi e-poçtdakı 6 rəqəmli kodu daxil edir → dərhal daxil olur.
        void logEvent('sign_up')
        setStep('code')
        setCodeError('')
        setCodeMessage('')
        setCooldown(RESEND_COOLDOWN)
      }
    } catch (err) {
      console.error('Unexpected registration error:', err)
      setError(t('errors.network'))
    } finally {
      setLoading(false)
    }
  }

  // 6 rəqəmli kodu təsdiqlə → sessiya yaranır → Bacarıqlar səhifəsinə
  async function handleVerifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCodeError('')
    setCodeLoading(true)

    try {
      const { error: otpError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: codeToken.trim(),
        type: 'signup',
      })

      if (otpError) {
        setCodeError(t(authErrorKey(otpError)))
        return
      }

      // Kod təsdiqləndi + sessiya quruldu → bacarıqlar səhifəsinə
      navigate('/skills', { replace: true })
    } catch (err) {
      console.error('OTP verification error:', err)
      setCodeError(t('errors.network'))
    } finally {
      setCodeLoading(false)
    }
  }

  // Yeni təsdiq kodu göndər (Supabase resend — signup tipi)
  async function handleResendCode() {
    if (cooldown > 0) return

    setCodeError('')
    setCodeMessage('')

    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
      })

      if (resendError) {
        const errorKey = authErrorKey(resendError)
        setCodeError(t(errorKey))
        if (errorKey === 'errors.rateLimit') setCooldown(RESEND_COOLDOWN)
        return
      }

      setCodeMessage(t('register.codeResent'))
      setCooldown(RESEND_COOLDOWN)
    } catch (err) {
      console.error('Resend confirmation error:', err)
      setCodeError(t('errors.network'))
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

    // AD MODERASİYASI ÖNBAXIŞI (45_name_moderation.sql):
    // qərar server tərəfindədir (guard trigger); burada yalnız istifadəçiyə
    // rədd ediləcək adı formu göndərmədən aydın mesaj göstərilir.
    const nameVerdict = await precheckDisplayName(fullName)
    if (nameVerdict && nameVerdict.status === 'rejected') {
      setError(nameRejectedMessage(nameVerdict, t))
      // Xəta mesajı formanın altında olduğundan görüntüyə gətir
      // (setTimeout — React DOM-u yeniləyəndən SONRA çağrılsın)
      window.setTimeout(() => {
        document
          .querySelector('p[role="alert"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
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

          {step === 'form' && (
            <>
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
                  <p className="text-[11px] leading-4 text-[#8065a8] mt-2">
                    {t('register.nameHelper')}
                  </p>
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
            </>
          )}

          {/* TƏSDİQ KODU ADDIMI — qeydiyyatdan sonra e-poçta gələn 6 rəqəm */}
          {step === 'code' && (
            <>
              <h1 className="text-4xl font-bold text-[#281078] mt-10 mb-2">
                {t('register.codeTitle')}
              </h1>

              <p className="text-lg text-[#281078] mb-9">
                {t('register.codeSubtitle', { email: email.trim() })}
              </p>

              <form onSubmit={handleVerifyCode} className="space-y-7">
                <div>
                  <label className="block text-sm mb-2">
                    {t('register.codeLabel')}
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={codeToken}
                    onChange={(e) => setCodeToken(e.target.value.replace(/\D/g, ''))}
                    required
                    className="w-full h-[60px] px-5 rounded-xl border-2 border-[#edc4fa] focus:outline-none focus:border-[#9225d8] tracking-[0.4em] text-center text-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={codeLoading}
                  className="w-full h-[60px] rounded-xl bg-[#9225d8] hover:bg-[#781bc0] text-white font-semibold transition disabled:opacity-60"
                >
                  {codeLoading ? t('register.codeVerifying') : t('register.codeVerify')}
                </button>
              </form>

              {/* Yeni kod göndər — 60 san gözləmə ilə */}
              <button
                type="button"
                onClick={() => void handleResendCode()}
                disabled={cooldown > 0}
                className="w-full h-[58px] mt-4 rounded-xl border-2 border-[#edc4fa] text-[#9225d8] font-semibold hover:bg-[#faf4fd] transition disabled:opacity-60"
              >
                {cooldown > 0
                  ? t('errors.cooldown', { seconds: cooldown })
                  : t('register.codeResend')}
              </button>

              {codeError && (
                <p role="alert" className="text-red-600 mt-4 text-sm">
                  {codeError}
                </p>
              )}

              {codeMessage && (
                <p role="status" className="text-green-600 mt-4 text-sm">
                  {codeMessage}
                </p>
              )}

              <p className="text-center text-sm mt-9">
                {t('register.wrongEmail')}{' '}
                <Link
                  to="/register"
                  onClick={() => setStep('form')}
                  className="text-[#9225d8] font-semibold hover:underline"
                >
                  {t('register.codeBackToForm')}
                </Link>
              </p>
            </>
          )}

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

    </main>
  )
}

export default Register
