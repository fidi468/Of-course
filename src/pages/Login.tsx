import { useEffect, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { authErrorKey } from '../lib/authErrors'
import { verifyTurnstileToken } from '../lib/turnstile'
import { signInWithGoogle, signInWithFacebook } from '../lib/socialAuth'
import { consumeOAuthUrlError } from '../lib/oauthErrorCapture'
import Turnstile from '../components/Turnstile'
import PasswordInput from '../components/PasswordInput'
import Seo from '../components/Seo'

// Bu sayıdan çox uğursuz cəhddən sonra CAPTCHA tələb olunur (Faza 1.3)
const CAPTCHA_THRESHOLD = 3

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

/** Uğursuz login cəhdlərinin sayğacı (sessiya boyu — sessionStorage) */
function getFailedAttempts(): number {
  try {
    return Number(sessionStorage.getItem('ofcourse-login-fails') ?? '0')
  } catch {
    return 0
  }
}

function setFailedAttempts(n: number) {
  try {
    sessionStorage.setItem('ofcourse-login-fails', String(n))
  } catch {
    // ignore
  }
}

function Login() {
  const { signIn, user } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  // Login olanda gələn ünvan: /reviews-dan, açıq katalogdan və s. (Faza 6.2)
  const returnTo =
    (location.state as { from?: string } | null)?.from ?? '/skills'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // OAuth callback xətası — URL parametrləri SİNXRON oxunur. supabase-js
  // (?error=...) parametrlərini konsole-yə yazıb səssizcə silir — buradakı
  // lazy initializer race-i udur və xəta istifadəçiyə lokalizə edilərək göstərilir.
  // URL-də xəta yoxdursa, App-dəki OAuthErrorBridge başqa səhifədən buraya
  // state ilə daşımış ola bilər (OAuth xətası redirect_to üzərinə düşür).
  const [oauthError] = useState(
    () =>
      consumeOAuthUrlError() ??
      (location.state as { oauthError?: { error: string } } | null)?.oauthError ??
      null,
  )

  // OAuth callback — session yarandığı DƏRHAL qayıdış ünvanına yönləndir.
  // Əvvəl: PKCE dəyişimi uğurla bitirdikdən sonra istifadəçi /login-də
  // formada "yalnız" qalırdı → "sosial giriş işləmir" kimi görünürdü.
  useEffect(() => {
    if (user) navigate(returnTo, { replace: true })
  }, [user, navigate, returnTo])

  // Brute-force qoruması: 3+ uğursuz cəhd → CAPTCHA məcburidir
  const [fails, setFails] = useState(getFailedAttempts())
  const needCaptcha = fails >= CAPTCHA_THRESHOLD
  const [turnstileToken, setTurnstileToken] = useState('')

  // E-poçt təsdiq kodu — hesab təsdiqlənməyibsə ("email not confirmed")
  // istifadəçi saytdan ÇIXMADAN kodu daxil edib daxil ola bilir
  const [showCode, setShowCode] = useState(false)
  const [codeToken, setCodeToken] = useState('')
  const [codeLoading, setCodeLoading] = useState(false)
  const [codeError, setCodeError] = useState('')

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setError('')
    setLoading(true)

    try {
      // CAPTCHA eskalasiyası — limit aşılıbsa token məcburidir
      if (needCaptcha && !turnstileToken) {
        setError(t('login.captchaRequired'))
        setLoading(false)
        return
      }

      if (needCaptcha && turnstileToken) {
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

      const result = await signIn(email.trim(), password)

      if (result.error) {
        const nextFails = fails + 1
        setFails(nextFails)
        setFailedAttempts(nextFails)

        // Uğursuz cəhd — security_events-a qeyd (anon RPC, limitli)
        void supabase.rpc('log_client_security_event', {
          p_event_type: 'login_suspicious_activity',
        })

        // "Invalid login credentials" / "Email not confirmed" və s. — dilə çevrilir
        setError(t(authErrorKey(result.error)))

        // Hesab var, amma e-poçt təsdiqlənməyib → kod təsdiq paneli aç
        if (
          authErrorKey(result.error) === 'errors.emailNotConfirmed' &&
          password
        ) {
          setShowCode(true)
          setCodeError('')
        }
        return
      }

      setFailedAttempts(0)
      navigate(returnTo, { replace: true })
    } catch (err) {
      console.error('Login error:', err)
      setError(t('errors.network'))
    } finally {
      setLoading(false)
    }
  }

  // 6 rəqəmli təsdiq kodunu yoxla (signup tipi — qeydiyyat e-poçtundakı kod)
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

      // Kod təsdiqləndi + sessiya quruldu → qayıdış ünvanına
      setFailedAttempts(0)
      navigate(returnTo, { replace: true })
    } catch (err) {
      console.error('OTP verification error:', err)
      setCodeError(t('errors.network'))
    } finally {
      setCodeLoading(false)
    }
  }

  // Qeydiyyat e-poçtunu yenidən göndər (signup tipi)
  async function handleResendCode() {
    setCodeError('')

    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
      })

      if (resendError) {
        setCodeError(t(authErrorKey(resendError)))
        return
      }

      setCodeError('')
      setError('')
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

  return (
    <div className="min-h-[calc(100vh-80px)] grid grid-cols-1 lg:grid-cols-2">

      {/* SOL — giriş forması (token əsaslı — light/dark hər ikisində oxunaqlı) */}
      <section className="bg-[var(--bg-card)] flex items-center justify-center px-6 py-12">
        <Seo titleKey="seo.loginTitle" path="/login" />
        <div className="w-full max-w-md">

          <Link to="/" className="text-3xl font-bold text-[var(--text-primary)]">
            Of Course
          </Link>

          <h1 className="text-4xl font-bold text-[var(--text-primary)] mt-10 mb-2">
            {t('login.title')}
          </h1>

          <p className="text-lg text-[var(--text-secondary)] mb-9">
            {t('login.subtitle')}
          </p>

          <form onSubmit={handleSubmit} className="space-y-6">

            <div>
              <label htmlFor="login-email" className="block text-sm mb-2 text-[var(--text-primary)]">
                {t('login.email')}
              </label>

              <input
                id="login-email"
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
              <label htmlFor="login-password" className="block text-sm mb-2 text-[var(--text-primary)]">
                {t('login.password')}
              </label>

              <PasswordInput
                value={password}
                onChange={setPassword}
                placeholder={t('login.passwordPlaceholder')}
                required
                ariaLabel={t('login.password')}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="of-btn of-btn-primary w-full h-[60px] text-base"
            >
              {loading ? t('login.loading') : t('login.submit')}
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

          {/* Brute-force eskalasiyası — 3+ uğursuz cəhd → CAPTCHA */}
          {needCaptcha && (
            <div className="mt-4 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-soft)] p-4">
              <p className="mb-3 text-xs font-semibold text-[var(--warning-text)]">
                {t('login.captchaEscalated')}
              </p>
              <Turnstile onToken={setTurnstileToken} />
            </div>
          )}

          {error && (
            <p role="alert" className="text-[var(--danger-text)] mt-4 text-sm">
              {error}
            </p>
          )}

          {/* OAuth callback xətası (access_denied / server_error və s.) —
              səssizcə itmirdi, indi aydın lokalizə mesajla göstərilir */}
          {!error && oauthError && (
            <p role="alert" className="text-[var(--danger-text)] mt-4 text-sm">
              {t(
                oauthError.error === 'access_denied'
                  ? 'errors.socialAccessDenied'
                  : 'errors.socialAuthFailed'
              )}
            </p>
          )}

          {/* TƏSDİQ KODU PANELİ — hesab təsdiqlənməyibsə açılır */}
          {showCode && (
            <div className="mt-6 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-soft)] p-5">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                {t('login.verifyTitle')}
              </h2>

              <p className="mt-1.5 text-sm leading-5 text-[var(--text-secondary)]">
                {t('login.verifySubtitle', { email: email.trim() })}
              </p>

              <form onSubmit={handleVerifyCode} className="mt-4 space-y-4">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  value={codeToken}
                  onChange={(e) => setCodeToken(e.target.value.replace(/\D/g, ''))}
                  required
                  aria-label={t('register.codeLabel')}
                  className="of-input w-full h-[54px] px-5 tracking-[0.4em] text-center text-lg"
                />

                <button
                  type="submit"
                  disabled={codeLoading}
                  className="of-btn of-btn-primary w-full h-[54px]"
                >
                  {codeLoading ? t('register.codeVerifying') : t('register.codeVerify')}
                </button>
              </form>

              <button
                type="button"
                onClick={() => void handleResendCode()}
                className="of-btn of-btn-outline-primary w-full h-[50px] mt-3"
              >
                {t('register.codeResend')}
              </button>

              {codeError && (
                <p role="alert" className="text-[var(--danger-text)] mt-3 text-sm">
                  {codeError}
                </p>
              )}
            </div>
          )}

          <p className="text-center text-sm mt-9 text-[var(--text-secondary)]">
            {t('login.noAccount')}{' '}
            <Link
              to="/register"
              className="text-[var(--primary)] font-semibold hover:underline"
            >
              {t('login.register')}
            </Link>
          </p>

          <p className="text-center text-sm mt-3">
            <Link
              to="/forgot-password"
              className="text-[var(--primary)] hover:underline"
            >
              {t('login.forgotPassword')}
            </Link>
          </p>

        </div>
      </section>

      {/* SAĞ — brend paneli (hər iki temada sabit grad) */}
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

    </div>
  )
}

export default Login
