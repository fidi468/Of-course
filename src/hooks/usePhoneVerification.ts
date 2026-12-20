/**
 * usePhoneVerification — telefon OTP təsdiqi vəziyyəti (Feature 1).
 *
 * Axın (Supabase Phone Auth, updateUser + phone_change OTP):
 *   1. start(e164)  → auth.updateUser({ phone }) — Supabase SMS göndərir
 *   2. verify(code) → auth.verifyOtp({ type: 'phone_change' })
 *                     → save_verified_phone RPC: nömrə YALNIZ auth.users-da
 *                       təsdiqlənmişsə user_phones-a köçürülür (migration 35)
 *   3. Mövcud istifadəçilər üçün: növbəti girişdə MainLayout qapısı
 *      bu hook-un `verified` state-inə baxır.
 *
 * Degradesiya: user_phones cədvəli yoxdursa (migration 35 tətbiq edilməyibsə)
 * hook səssizcə "verified" sayır — hesablar bloklanmır.
 */

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'

export type PhoneStep = 'phone' | 'code' | 'done'

export type PhoneErrorKey =
  | 'providerMissing'
  | 'inUse'
  | 'rateLimited'
  | 'badCode'
  | 'expired'
  | 'network'
  | 'unknown'

/** Supabase xətasını istifadəçi üçün açara çevirir */
function mapPhoneError(message: string, status?: number): PhoneErrorKey {
  const m = (message || '').toLowerCase()
  if (status === 429 || m.includes('rate limit') || m.includes('too many')) {
    return 'rateLimited'
  }
  if (m.includes('provider') || m.includes('sms provider') || m.includes('not enabled')) {
    return 'providerMissing'
  }
  if (m.includes('already') || m.includes('in use')) {
    return 'inUse'
  }
  if (m.includes('expired')) {
    return 'expired'
  }
  if (m.includes('invalid') || m.includes('token') || m.includes('otp') || m.includes('code')) {
    return 'badCode'
  }
  if (m.includes('network') || m.includes('fetch')) {
    return 'network'
  }
  return 'unknown'
}

export function usePhoneVerification() {
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [verified, setVerified] = useState<boolean | null>(null)
  const [phone, setPhone] = useState<string | null>(null)

  // modal daxili vəziyyət
  const [step, setStep] = useState<PhoneStep>('phone')
  const [pendingPhone, setPendingPhone] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [errorKey, setErrorKey] = useState<PhoneErrorKey | null>(null)

  // user_phones-u yoxla (yalnız giriş etmiş istifadəçi üçün)
  useEffect(() => {
    if (!user) {
      // Pattern C: inner async — await-dən SONRA setState
      async function reset() {
        await Promise.resolve()
        setLoading(false)
        setVerified(null)
      }
      void reset()
      return
    }

    let ignore = false
    const userId = user.id

    async function check() {
      const { data, error } = await supabase
        .from('user_phones')
        .select('phone')
        .eq('user_id', userId)
        .limit(1)

      if (ignore) return
      setLoading(false)

      if (error) {
        if (error.code === '42P01' || error.message.includes('does not exist')) {
          // migration 35 tətbiq edilməyib — heç kim bloklanmır
          setVerified(true)
          return
        }
        // digar xətalar: RLS və s. — yox kimi davam et, UI öz xətasını göstərir
        setVerified(null)
        return
      }

      const row = (data ?? [])[0] as { phone: string } | undefined
      setVerified(Boolean(row))
      setPhone(row?.phone ?? null)
    }

    void check()

    return () => {
      ignore = true
    }
  }, [user])

  /** 1-ci addım: nömrə daxil edildi → Supabase OTP göndərir */
  const start = useCallback(async (e164: string): Promise<boolean> => {
    setBusy(true)
    setErrorKey(null)

    try {
      const { error } = await supabase.auth.updateUser({ phone: e164 })

      if (error) {
        setErrorKey(mapPhoneError(error.message, error.status))
        return false
      }

      setPendingPhone(e164)
      setStep('code')
      return true
    } catch {
      setErrorKey('network')
      return false
    } finally {
      setBusy(false)
    }
  }, [])

  /** 2-ci addım: OTP kodu təsdiqlə → nömrəni DB-yə köçür */
  const verify = useCallback(async (code: string): Promise<boolean> => {
    if (!pendingPhone) return false

    setBusy(true)
    setErrorKey(null)

    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: pendingPhone,
        token: code,
        type: 'phone_change',
      })

      if (error) {
        setErrorKey(mapPhoneError(error.message, error.status))
        // yanlış/vaxtı bitmiş kod cəhdləri jurnala düşür
        void supabase.rpc('log_security_event', {
          p_event_type: 'phone_otp_failed',
          p_resource_type: 'user_phone',
          p_severity: 'info',
        })
        return false
      }

      // Nömrəni yalnız server tərəfdən təsdiqlənmiş halda köçür
      const { error: saveError } = await supabase.rpc('save_verified_phone')
      if (saveError) {
        const key = mapPhoneError(saveError.message)
        setErrorKey(key === 'badCode' ? 'unknown' : key)
        return false
      }

      const { data: row } = await supabase
        .from('user_phones')
        .select('phone')
        .eq('user_id', user?.id ?? '')
        .limit(1)

      const saved = (row ?? [])[0] as { phone: string } | undefined
      setPhone(saved?.phone ?? pendingPhone)
      setVerified(true)
      setStep('done')
      return true
    } catch {
      setErrorKey('network')
      return false
    } finally {
      setBusy(false)
    }
  }, [pendingPhone, user])

  /** Modalı başlanğıca qaytar (yenidən açanda) */
  const reset = useCallback(() => {
    setStep('phone')
    setPendingPhone(null)
    setErrorKey(null)
  }, [])

  /** user_phones-u yenidən yoxla (qapı üçün — təsdiq başqa yerdə bitəndə) */
  const refresh = useCallback(async () => {
    const userId = user?.id
    if (!userId) return
    try {
      const { data } = await supabase
        .from('user_phones')
        .select('phone')
        .eq('user_id', userId)
        .limit(1)
      const row = (data ?? [])[0] as { phone: string } | undefined
      setVerified(Boolean(row))
      setPhone(row?.phone ?? null)
    } catch {
      // sessiz deqradasiya
    }
  }, [user])

  return {
    loading,
    verified,
    phone,
    step,
    pendingPhone,
    busy,
    errorKey,
    start,
    verify,
    reset,
    refresh,
    setStep,
    setErrorKey,
  }
}
