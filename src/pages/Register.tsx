import { useEffect, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { authErrorKey } from '../lib/authErrors'
import { logEvent } from '../lib/analytics'
import { verifyTurnstileToken } from '../lib/turnstile'
import { signInWithGoogle, signInWithFacebook } from '../lib/socialAuth'
import { consumeOAuthUrlError } from '../lib/oauthErrorCapture'
import {
  precheckDisplayName,
  nameRejectedMessage,
  nameModerationErrorText,
} from '../lib/moderationClient'
import Turnstile from '../components/Turnstile'
import PasswordInput from '../components/PasswordInput'
import LegalConsentModal from '../components/LegalConsentModal'
import Seo from '../components/Seo'
import { buildConsentPayload } from '../lib/legal'

// Yenidən kod göndərmələri arasındaki gözləmə (san)
const RESEND_COOLDOWN = 60

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#EA4335" d="M12 5.28c1.6 0 3.03.55 4.16 1.63l3.1-3.1C17.36 2.05 14.87 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.62 2.81C6.63 7.02 9.1 5.28 12 5.28z" />
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#FBBC05" d="M5.8 14.71c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1L2.18 7.7C1.43 9.24 1 10.94 1 12.61s.43 3.37 1.18 4.91l3.62-2.81z" />
      <path fill="#34A853" d="M12 24c2.87 0 5.35-.95 7.14-2.56l-3.86-3c-1.07.72-2.44 1.16-3.28 1.16-2.9 0-5.37-1.74-6.2-4.61l-3.62 2.81C3.99 21.53 7.7 24 12 24z" />
    </svg>
  )
}

/** Facebook — rəsmi marka rəngi (#1877F2), ağ "f" konturu */
function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#1877F2" d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  )
}

function Register() {
  const { signUp, user } = useAuth()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  // Girişdən sonra qayıdış ünvanı (açıq katalogdan gələn axın)
  const returnTo =
    (location.state as { from?: string } | null)?.from ?? '/skills'

  const [step, setStep] = useState<'form' | 'code'>('form')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  // Şərtlər checkbox-ı (Faza 1.2) — açıq razılıq olmadan qeydiyyat YOX
  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [captchaSiteKey] = useState(import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '')
  // Hüquqi razılıq modalı (Feature 3) — forma göndərilmədən ÖNCƏ açılır
  const [showConsent, setShowConsent] = useState(false)

  // Referal — ?ref=KOD dərin keçid (dost linki) + istəyə bağlı daxil etmə
  // Lazy initializer — URL parametri ilk renderdə oxunur (sync effect yoxdu)
  const [refCode, setRefCode] = useState(() => {
    try {
      return (new URLSearchParams(window.location.search).get('ref') ?? '')
        .toUpperCase()
        .slice(0, 8)
    } catch {
      return ''
    }
  })

  // Təsdiq kodu addımı — qeydiyyatdan sonra e-poçta gələn 6 rəqəmli kod
  const [codeToken, setCodeToken] = useState('')
  const [codeLoading, setCodeLoading] = useState(false)
  const [codeError, setCodeError] = useState('')
  const [codeMessage, setCodeMessage] = useState('')
  const [cooldown, setCooldown] = useState(0)

  // OAuth callback xətası — URL parametrləri SİNXRON oxunur (supabase-js
  // onları səssizcə silir; lazy initializer race-i udur)
  const [oauthError] = useState(() => consumeOAuthUrlError())

  // OAuth callback / kod təsdiqi — session yarandığı DƏRHAL qayıdış ünvanına
  // yönləndir (əvvəl istifadəçi /register-də formada "yalnız" qalırdı)
  useEffect(() => {
    if (user) navigate(returnTo, { replace: true })
  }, [user, navigate, returnTo])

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
        // Ad moderasiyası guard xətası → aydın lokalizə mesaj (miqrasiya 45)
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

  // 6 rəqəmli kodu təsdiqlə → sessiya yaranır → qayıdış ünvanına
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

      // Referal kodu — sessiya açıldıqdan SONRA tələb olunur (+1 kredit).
      // Uğursuzluq girişi bloklamır (fail-open, yalnız log).
      if (refCode.trim()) {
        const { error: refError } = await supabase.rpc('claim_referral', {
          p_code: refCode.trim().toUpperCase(),
        })
        if (refError) console.error('Referral claim error:', refError.message)
      }

      navigate(returnTo, { replace: true })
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

  async function handleGoogle() {
    setError('')
    const result = await signInWithGoogle(returnTo)
    if (!result.ok) {
      setError(
        result.reason === 'notConfigured'
          ? t('errors.googleAuthNotConfigured')
          : t('errors.googleAuth')
      )
    }
  }

  async function handleFacebook() {
    setError('')
    const result = await signInWithFacebook(returnTo)
    if (!result.ok) {
      setError(
        result.reason === 'notConfigured'
          ? t('errors.facebookAuthNotConfigured')
          : t('errors.facebookAuth')
      )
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

    if (password.length < 6) {
      setError(t('register.passwordHint'))
      return
    }

    // ŞƏRTLƏR CHECKBOX-I — açıq razılıq olmadan qeydiyyat YOX (Faza 1.2)
    if (!agreed) {
      setError(t('register.termsRequired'))
      return
    }

    // CAPTCHA token yoxla (əgər site key konfiqurasiya olunubsa)
    if (captchaSiteKey && !turnstileToken) {
      setError(t('register.captchaRequired'))
      return
    }

    // Server-side CAPTCHA verification (token varsa — Edge Function → RPC)
    if (turnstileToken) {
      const captchaValid = await verifyTurnstileToken(turnstileToken)
      if (!captchaValid) {
        void supabase.rpc('log_client_security_event', {
          p_event_type: 'captcha_failed',
        })
        setError(t('register.captchaFailed'))
        setLoading(false)
        return
      }
    }

    // AD MODERASİYASI ÖNBAXIŞI (45_name_moderation.sql):
    // qərar server tərəfindədir (guard trigger); burada yalnız istifadəçiyə
    // rədd ediləcək adı formu göndərmədən aydın mesaj göstərilir.
    const nameVerdict = await precheckDisplayName(fullName)
    if (nameVerdict && nameVerdict.status === 'rejected') {
      setError(nameRejectedMessage(nameVerdict, t))
      window.setTimeout(() => {
        document
          .querySelector('p[role="alert"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
      return
    }

    // Hüquqi razılıq modalı — qeydiyyat YALNIZ "Razıyam"-dan sonra davam edir
    setShowConsent(true)
  }

  return (
    <div className="min-h-[calc(100vh-80px)] grid grid-cols-1 lg:grid-cols-2">
      <section className="bg-[var(--bg-card)] flex items-center justify-center px-6 py-12">
        <Seo titleKey="seo.registerTitle" path="/register" />
        <div className="w-full max-w-md">

          <Link to="/" className="text-3xl font-bold text-[var(--text-primary)]">
            Of Course
          </Link>

          {step === 'form' && (
            <>
              <h1 className="text-4xl font-bold text-[var(--text-primary)] mt-10 mb-2">
                {t('register.title')}
              </h1>

              <p className="text-lg text-[var(--text-secondary)] mb-9">
                {t('register.subtitle')}
              </p>

              <form onSubmit={handleSubmit} className="space-y-6">

                <div>
                  <label htmlFor="reg-name" className="block text-sm mb-2 text-[var(--text-primary)]">
                    {t('register.name')}
                  </label>

                  <input
                    id="reg-name"
                    type="text"
                    placeholder={t('register.namePlaceholder')}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    autoComplete="name"
                    className="of-input w-full h-[60px] px-5 text-base"
                  />
                  <p className="mt-2 text-[11px] leading-4 text-[var(--text-secondary)]">
                    {t('register.nameHelper')}
                  </p>
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-sm mb-2 text-[var(--text-primary)]">
                    {t('register.email')}
                  </label>

                  <input
                    id="reg-email"
                    type="email"
                    placeholder={t('common.emailPlaceholder')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="of-input w-full h-[60px] px-5 text-base"
                  />
                </div>

                <div>
                  <label htmlFor="reg-password" className="block text-sm mb-2 text-[var(--text-primary)]">
                    {t('register.password')}
                  </label>

                  <PasswordInput
                    value={password}
                    onChange={setPassword}
                    placeholder={t('register.passwordPlaceholder')}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    ariaLabel={t('register.password')}
                  />
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    {t('register.passwordHint')}
                  </p>
                </div>

                <div>
                  <label htmlFor="reg-confirm" className="block text-sm mb-2 text-[var(--text-primary)]">
                    {t('register.confirmPassword')}
                  </label>

                  <PasswordInput
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    placeholder={t('register.confirmPlaceholder')}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    ariaLabel={t('register.confirmPassword')}
                  />
                  {confirmPassword && password !== confirmPassword && (
                    <p role="alert" className="mt-1.5 text-xs text-[var(--danger-text)]">
                      {t('register.passwordMismatch')}
                    </p>
                  )}
                </div>

                {/* ŞƏRTLƏR CHECKBOX-I (Faza 1.2) — keçidlərlə birlikdə.
                    Tərcümə <t>/<p>/<c> tag-ları dildən-dilə düzgün qoyulur
                    (AZ "və", EN "and", RU "и", TR "ve" — hardcoded dil yoxdur) */}
                <div className="flex items-start gap-3">
                  <input
                    id="reg-agree"
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    required
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[var(--primary)]"
                  />
                  <label htmlFor="reg-agree" className="text-xs leading-5 text-[var(--text-secondary)]">
                    <Trans
                      i18nKey="register.termsCheckbox"
                      components={{
                        t: <Link to="/terms" className="font-semibold text-[var(--primary)] hover:underline" />,
                        p: <Link to="/privacy" className="font-semibold text-[var(--primary)] hover:underline" />,
                        c: <Link to="/community-guidelines" className="font-semibold text-[var(--primary)] hover:underline" />,
                      }}
                    />{' '}
                    {t('register.termsAccepted')}
                  </label>
                </div>

                {/* Referal kodu — istəyə bağlı (dost linki avtomatik doldurur) */}
                <div>
                  <label htmlFor="reg-ref" className="block text-sm mb-2 text-[var(--text-primary)]">
                    {t('register.refLabel')}
                  </label>
                  <input
                    id="reg-ref"
                    type="text"
                    maxLength={8}
                    placeholder={t('register.refPlaceholder')}
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    className="of-input w-full h-[52px] px-5 text-base uppercase tracking-widest"
                  />
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {t('register.refHint')}
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="of-btn of-btn-primary w-full h-[60px] text-base"
                >
                  {loading ? t('register.loading') : t('register.submit')}
                </button>

                {/* Sosial giriş (Growth) — Google + Facebook, PKCE OAuth.
                    Dar ekranda üst-üstə, sm+ düz sırada. */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleGoogle()}
                    disabled={loading}
                    className="of-btn of-btn-outline-primary w-full h-[56px] gap-2"
                  >
                    <GoogleIcon />
                    {t('auth.googleContinue')}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleFacebook()}
                    disabled={loading}
                    className="of-btn of-btn-outline-primary w-full h-[56px] gap-2"
                  >
                    <FacebookIcon />
                    {t('auth.facebookContinue')}
                  </button>
                </div>

              </form>

              {/* CAPTCHA — Cloudflare Turnstile (site key yoxdursa gizli) */}
              <div className="mt-4">
                <Turnstile onToken={setTurnstileToken} />
              </div>

              {error && (
                <p role="alert" className="text-[var(--danger-text)] mt-4 text-sm">
                  {error}
                </p>
              )}

              {/* OAuth callback xətası — səssizcə itmirdi, indi göstərilir */}
              {!error && oauthError && (
                <p role="alert" className="text-[var(--danger-text)] mt-4 text-sm">
                  {t(
                    oauthError.error === 'access_denied'
                      ? 'errors.socialAccessDenied'
                      : 'errors.socialAuthFailed'
                  )}
                </p>
              )}

              {message && (
                <p role="status" className="text-[var(--success-text)] mt-4 text-sm">
                  {message}
                </p>
              )}

              <p className="text-center text-sm mt-9 text-[var(--text-secondary)]">
                {t('register.hasAccount')}{' '}
                <Link
                  to="/login"
                  className="text-[var(--primary)] font-semibold hover:underline"
                >
                  {t('register.login')}
                </Link>
              </p>
            </>
          )}

          {/* TƏSDİQ KODU ADDIMI — qeydiyyatdan sonra e-poçta gələn 6 rəqəm */}
          {step === 'code' && (
            <>
              <h1 className="text-4xl font-bold text-[var(--text-primary)] mt-10 mb-2">
                {t('register.codeTitle')}
              </h1>

              <p className="text-lg text-[var(--text-secondary)] mb-9">
                {t('register.codeSubtitle', { email: email.trim() })}
              </p>

              <form onSubmit={handleVerifyCode} className="space-y-6">
                <div>
                  <label htmlFor="reg-code" className="block text-sm mb-2 text-[var(--text-primary)]">
                    {t('register.codeLabel')}
                  </label>

                  <input
                    id="reg-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={codeToken}
                    onChange={(e) => setCodeToken(e.target.value.replace(/\D/g, ''))}
                    required
                    className="of-input w-full h-[60px] px-5 tracking-[0.4em] text-center text-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={codeLoading}
                  className="of-btn of-btn-primary w-full h-[60px] text-base"
                >
                  {codeLoading ? t('register.codeVerifying') : t('register.codeVerify')}
                </button>
              </form>

              {/* Yeni kod göndər — 60 san gözləmə ilə */}
              <button
                type="button"
                onClick={() => void handleResendCode()}
                disabled={cooldown > 0}
                className="of-btn of-btn-outline-primary w-full h-[58px] mt-4"
              >
                {cooldown > 0
                  ? t('errors.cooldown', { seconds: cooldown })
                  : t('register.codeResend')}
              </button>

              {codeError && (
                <p role="alert" className="text-[var(--danger-text)] mt-4 text-sm">
                  {codeError}
                </p>
              )}

              {codeMessage && (
                <p role="status" className="text-[var(--success-text)] mt-4 text-sm">
                  {codeMessage}
                </p>
              )}

              <p className="text-center text-sm mt-9 text-[var(--text-secondary)]">
                {t('register.wrongEmail')}{' '}
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  className="text-[var(--primary)] font-semibold hover:underline"
                >
                  {t('register.codeBackToForm')}
                </button>
              </p>
            </>
          )}

        </div>
      </section>

      <section className="hidden lg:flex items-center justify-center px-12 py-16 bg-[image:var(--brand-gradient)]">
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

    </div>
  )
}

export default Register
