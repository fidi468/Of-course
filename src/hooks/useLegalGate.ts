/**
 * useLegalGate — versiya şüurlu hüquqi razılıq qapısı (Feature 3.5).
 *
 * Giriş etmiş istifadəçi cari versiyalara razılıq veribsə — heç nə göstərilmir.
 * Verməyibsə (köhnə istifadəçi / yeni versiya buraxılıb) — yenilənmiş sənədlər
 * göstərilir və yenidən qəbul tələb olunur. Yeni razılıq AYRI sətir kimi
 * yazılır — köhnə qeydlər tarixçədə qalır.
 *
 * Cədvəl yoxdursa (migration tətbiq edilməyibsə) — səssiz deqradasiya:
 * qapı açılmır, app işləməyə davam edir.
 */

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'
import { useTranslation } from 'react-i18next'
import { TERMS_VERSION, PRIVACY_VERSION } from '../lib/legal'

export function useLegalGate() {
  const { user } = useAuth()
  const { i18n } = useTranslation()

  const [needsConsentRaw, setNeedsConsentRaw] = useState(false)
  const [checkedRaw, setCheckedRaw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Qonaq üçün törəmə vəziyyət — qapı yalnız giriş etmiş istifadəçi üçün işləyir
  const needsConsent = !!user && needsConsentRaw
  const checked = user ? checkedRaw : true

  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function checkConsent() {
      const { data, error: qError } = await supabase
        .from('user_legal_consents')
        .select('id')
        .eq('user_id', userId)
        .eq('terms_version', TERMS_VERSION)
        .eq('privacy_version', PRIVACY_VERSION)
        .eq('consent_status', 'accepted')
        .limit(1)

      if (ignore) return

      if (qError) {
        // Cədvəl yoxdursa / RLS xətası — qapını açma (deqradasiya)
        console.warn('useLegalGate check error:', qError.message)
        setNeedsConsentRaw(false)
        setCheckedRaw(true)
        return
      }

      setNeedsConsentRaw((data ?? []).length === 0)
      setCheckedRaw(true)
    }

    void checkConsent()

    return () => {
      ignore = true
    }
  }, [user])

  /** Razılığı DB-yə yaz (append-only) */
  async function accept() {
    if (!user || submitting) return

    setSubmitting(true)
    setError('')

    const { error: insError } = await supabase
      .from('user_legal_consents')
      .insert({
        user_id: user.id,
        terms_version: TERMS_VERSION,
        privacy_version: PRIVACY_VERSION,
        document_language: i18n.resolvedLanguage ?? 'az',
        consent_status: 'accepted',
      })

    setSubmitting(false)

    if (insError) {
      // Unikal index — artıq qəbul edilib (race) → ok hesab edirik
      if (insError.code === '23505') {
        setNeedsConsentRaw(false)
        return
      }
      setError(insError.message)
      return
    }

    setNeedsConsentRaw(false)
  }

  /** Razı deyil — hesabdan çıxış (platformadan istifadə etməmək seçimi) */
  async function decline() {
    setNeedsConsentRaw(false)
    await supabase.auth.signOut()
  }

  return { needsConsent, checked, submitting, error, accept, decline }
}
