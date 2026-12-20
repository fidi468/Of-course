/**
 * useLegalGate — versiya şüurlu hüquqi razılıq qapısı.
 *
 * v2 (migration 37): hər sənəd AYRI versiyası ilə document_consents-də
 * yoxlanır. Sənədlərdən biri dəyişəndə YALNIZ həmin sənəd üçün yenidən
 * razılıq tələb olunur.
 *
 * Degradesiya: document_consents cədvəli yoxdursa (migration 37 tətbiq
 * edilməyibsə) köhnə user_legal_consents yoxlamasına qayıdılır (26);
 * o da yoxdursa qapı açılmır, app işləməyə davam edir.
 */

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'
import { useTranslation } from 'react-i18next'
import {
  TERMS_VERSION,
  PRIVACY_VERSION,
  REQUIRED_CONSENT_DOCS,
  getDocumentVersion,
  type DocumentType,
} from '../lib/legal'

export function useLegalGate() {
  const { user } = useAuth()
  const { i18n } = useTranslation()

  const [needsConsentRaw, setNeedsConsentRaw] = useState(false)
  const [missingDocs, setMissingDocs] = useState<DocumentType[]>([])
  const [checkedRaw, setCheckedRaw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const needsConsent = !!user && needsConsentRaw
  const checked = user ? checkedRaw : true

  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function checkConsent() {
      // Yeni sistem: sənəd başına razılıqlar (migration 37)
      const { data: docs, error: docsError } = await supabase
        .from('document_consents')
        .select('document_type, document_version, consent_status')
        .eq('user_id', userId)

      if (ignore) return

      if (!docsError) {
        const accepted = new Set(
          (docs ?? [])
            .filter((row: { consent_status: string }) => row.consent_status === 'accepted')
            .map((row: { document_type: string; document_version: string }) =>
              `${row.document_type}@${row.document_version}`
            )
        )
        const missing = REQUIRED_CONSENT_DOCS.filter(
          doc => !accepted.has(`${doc}@${getDocumentVersion(doc)}`)
        )
        setMissingDocs(missing)
        setNeedsConsentRaw(missing.length > 0)
        setCheckedRaw(true)
        return
      }

      if (docsError.code !== '42P01' && !docsError.message.includes('does not exist')) {
        // gözlənilməyən xəta — qapını açma (deqradasiya)
        console.warn('useLegalGate document check:', docsError.message)
      }

      // Köhnə sistem: user_legal_consents (26) — cütlük yoxlaması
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
        console.warn('useLegalGate legacy check:', qError.message)
        setMissingDocs([])
        setNeedsConsentRaw(false)
        setCheckedRaw(true)
        return
      }

      setMissingDocs([])
      setNeedsConsentRaw((data ?? []).length === 0)
      setCheckedRaw(true)
    }

    void checkConsent()

    return () => {
      ignore = true
    }
  }, [user])

  /** Razılıqları DB-yə yaz (append-only) */
  async function accept() {
    if (!user || submitting) return

    setSubmitting(true)
    setError('')

    const acceptedAt = new Date().toISOString()
    const docsToWrite =
      missingDocs.length > 0 ? missingDocs : [...REQUIRED_CONSENT_DOCS]

    const { error: docError } = await supabase
      .from('document_consents')
      .insert(
        docsToWrite.map(doc => ({
          user_id: user.id,
          document_type: doc,
          document_version: getDocumentVersion(doc),
          accepted_at: acceptedAt,
          consent_status: 'accepted',
        }))
      )

    if (docError) {
      // Unikal index — artıq qəbul edilib (race) → ok
      if (docError.code === '23505') {
        setNeedsConsentRaw(false)
        setSubmitting(false)
        return
      }
      // Cədvəl yoxdursa — köhnə sistəmə yazışı cəhd et
      if (docError.code === '42P01' || docError.message.includes('does not exist')) {
        const { error: legacyError } = await supabase
          .from('user_legal_consents')
          .insert({
            user_id: user.id,
            terms_version: TERMS_VERSION,
            privacy_version: PRIVACY_VERSION,
            document_language: i18n.resolvedLanguage ?? 'az',
            consent_status: 'accepted',
          })
        setSubmitting(false)
        if (legacyError && legacyError.code !== '23505') {
          setError(legacyError.message)
          return
        }
        setNeedsConsentRaw(false)
        return
      }
      setError(docError.message)
      setSubmitting(false)
      return
    }

    // 26 uyğunluğu: cütlük razılığı da yazılır (append-only)
    await supabase.from('user_legal_consents').insert({
      user_id: user.id,
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      document_language: i18n.resolvedLanguage ?? 'az',
      consent_status: 'accepted',
    })

    setSubmitting(false)
    setNeedsConsentRaw(false)
  }

  /** Razı deyil — hesabdan çıxış (platformadan istifadə etməmək seçimi) */
  async function decline() {
    setNeedsConsentRaw(false)
    await supabase.auth.signOut()
  }

  return { needsConsent, checked, submitting, error, missingDocs, accept, decline }
}
