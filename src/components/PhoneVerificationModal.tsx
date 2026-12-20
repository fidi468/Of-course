/**
 * PhoneVerificationModal — telefon nömrəsi OTP təsdiqi pəncərəsi.
 *
 * İstifadə yerləri:
 *  - MainLayout qapısı: növbəti girişdə telefon əlavə etməyən köhnə
 *    istifadəçilər üçün (Feature 1 — mövcud istifadəçilər axını)
 *  - Register: uğurlu qeydiyyatdan sonra (sessiya dərhal açıldıbsa)
 *  - Profile: "Telefon təsdiqlənməyib" xəttindən açılan düymə
 *
 * Təhlükəsizlik:
 *  - Nömrə E.164-ə çevrilir və serverdə DB CHECK ilə yenidən yoxlanılır
 *  - OTP göndərmə CAPTCHA (Turnstile) arxasından keçir (aktivdirsə)
 *  - Yanlış kod cəhdləri security_events-ə yazılır (usePhoneVerification)
 */

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { usePhoneVerification } from '../hooks/usePhoneVerification'
import {
  normalizeAzPhone,
  sanitizePhoneInput,
  formatAzPhone,
  OTP_RESEND_COOLDOWN_SECONDS,
} from '../lib/phone'
import Turnstile from './Turnstile'

type Props = {
  /** Uğurlu təsdiqdən sonra çağırılır (modal özü "done" ekranı göstərir) */
  onVerified?: () => void
  /** Bağlama düyməsini göstər (qapı axınında gizlədilə bilər) */
  canClose?: boolean
  onClose?: () => void
}

export default function PhoneVerificationModal({ onVerified, canClose = true, onClose }: Props) {
  const { t } = useTranslation()
  const {
    step, pendingPhone, busy, errorKey, start, verify, setStep, setErrorKey,
  } = usePhoneVerification()

  const [input, setInput] = useState('')
  const [code, setCode] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [resendIn, setResendIn] = useState(0)

  // OTP göndərildikdən sonra geri sayım
  useEffect(() => {
    if (resendIn <= 0) return
    const timer = setTimeout(() => setResendIn(v => v - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendIn])

  const norm = normalizeAzPhone(input)

  async function handleSend() {
    if (!norm.ok || busy || resendIn > 0) return

    // CAPTCHA aktivdirsə — server tərəfdə yoxla (8: verify_turnstile)
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrorKey('unknown')
      return
    }

    const ok = await start(norm.e164)
    if (ok) {
      setResendIn(OTP_RESEND_COOLDOWN_SECONDS)
      setCode('')
    }
  }

  async function handleVerify() {
    if (code.length < 6 || busy) return
    const ok = await verify(code.trim())
    if (ok) {
      onVerified?.()
    }
  }

  async function handleResend() {
    if (resendIn > 0 || !pendingPhone || busy) return
    const { error } = await supabase.auth.updateUser({ phone: pendingPhone })
    if (!error) setResendIn(OTP_RESEND_COOLDOWN_SECONDS)
  }

  const errorText = errorKey ? t(`phone.errors.${errorKey}`) : null

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/50 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-verify-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-[#221840] sm:p-8">
        {step === 'done' ? (
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#dcfce7] text-2xl">
              ✓
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#24105c] dark:text-[#ece5fb]">
              {t('phone.doneTitle')}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#4a3a6b] dark:text-[#c4b5e4]">
              {t('phone.doneText')}
            </p>
            {canClose && (
              <button
                onClick={onClose}
                className="mt-6 w-full rounded-xl bg-[#9225d8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#781bc0]"
              >
                {t('common.close')}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <h2
                id="phone-verify-title"
                className="text-xl font-bold text-[#24105c] dark:text-[#ece5fb]"
              >
                {t('phone.title')}
              </h2>
              {canClose && (
                <button
                  onClick={onClose}
                  className="rounded-full px-2 text-xl leading-none text-[#9b8ab5] hover:text-[#6b1fb0]"
                  aria-label={t('common.close')}
                >
                  ×
                </button>
              )}
            </div>

            <p className="mt-3 text-sm leading-6 text-[#4a3a6b] dark:text-[#c4b5e4]">
              {t('phone.intro')}
            </p>

            {step === 'phone' && (
              <>
                <label className="mt-5 block text-xs font-semibold text-[#604c85] dark:text-[#a795cd]">
                  {t('phone.numberLabel')}
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <span className="rounded-xl border border-[#edc4fa] bg-[#faf4fd] px-3.5 py-3 text-sm font-semibold text-[#604c85] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#c4b5e4]">
                    +994
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={input}
                    onChange={e => setInput(sanitizePhoneInput(e.target.value).slice(0, 15))}
                    placeholder="50 123 45 67"
                    className="h-[46px] w-full rounded-xl border-2 border-[#edc4fa] px-4 text-sm text-[#291078] focus:border-[#9225d8] focus:outline-none dark:border-[#3d2f66] dark:text-[#ece5fb]"
                  />
                </div>

                {input && !norm.ok && (
                  <p className="mt-1.5 text-[10px] text-red-600">
                    {t(`phone.inputErrors.${norm.reason}`)}
                  </p>
                )}

                {/* CAPTCHA — yalnız site key təyin edilibsə görünür */}
                {import.meta.env.VITE_TURNSTILE_SITE_KEY && (
                  <div className="mt-3">
                    <Turnstile onToken={setTurnstileToken} />
                  </div>
                )}

                {errorText && (
                  <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-600">
                    {errorText}
                  </p>
                )}

                <button
                  onClick={() => void handleSend()}
                  disabled={!norm.ok || busy || resendIn > 0}
                  className="mt-5 w-full rounded-xl bg-[#9225d8] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#781bc0] disabled:opacity-60"
                >
                  {busy
                    ? t('common.loading')
                    : resendIn > 0
                      ? t('phone.resendIn', { seconds: resendIn })
                      : t('phone.sendCode')}
                </button>
              </>
            )}

            {step === 'code' && (
              <>
                <p className="mt-5 text-xs text-[#604c85] dark:text-[#a795cd]">
                  {t('phone.codeSent', {
                    phone: pendingPhone ? formatAzPhone(pendingPhone) : '',
                  })}
                </p>

                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={e => {
                    if (e.key === 'Enter') void handleVerify()
                  }}
                  placeholder="••••••"
                  className="mt-3 h-[52px] w-full rounded-xl border-2 border-[#edc4fa] text-center text-xl tracking-[0.5em] text-[#291078] focus:border-[#9225d8] focus:outline-none dark:border-[#3d2f66] dark:text-[#ece5fb]"
                  aria-label={t('phone.codeLabel')}
                />

                {errorText && (
                  <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-600">
                    {errorText}
                  </p>
                )}

                <button
                  onClick={() => void handleVerify()}
                  disabled={code.length < 6 || busy}
                  className="mt-5 w-full rounded-xl bg-[#9225d8] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#781bc0] disabled:opacity-60"
                >
                  {busy ? t('common.loading') : t('phone.verify')}
                </button>

                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <button
                    onClick={() => {
                      setStep('phone')
                      setErrorKey(null)
                      setInput('')
                    }}
                    className="font-semibold text-[#9225d8] hover:underline dark:text-[#d3aefc]"
                  >
                    ← {t('phone.changeNumber')}
                  </button>
                  <button
                    onClick={() => void handleResend()}
                    disabled={resendIn > 0 || busy}
                    className="font-semibold text-[#9225d8] hover:underline disabled:opacity-50 dark:text-[#d3aefc]"
                  >
                    {resendIn > 0
                      ? t('phone.resendIn', { seconds: resendIn })
                      : t('phone.resend')}
                  </button>
                </div>
              </>
            )}

            <p className="mt-4 text-[10px] leading-4 text-[#a18bb8]">
              {t('phone.privacyNote')}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
