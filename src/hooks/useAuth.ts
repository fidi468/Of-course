import { useEffect, useState } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabaseClient'
import type { LegalConsentPayload } from '../lib/legal'

export type RegistrationConsentPayload = {
  legal_consent: LegalConsentPayload
  document_consents: Array<{ type: string; version: string; accepted_at: string }>
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => {
        setSession(data.session)
        setUser(data.session?.user ?? null)
        setLoading(false)
      })
      .catch(() => {
        // Şəbəkə xətası zamanı uygulama "Loading..." ekranında qalmasın
        setLoading(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession)
        setUser(newSession?.user ?? null)
      }
    )

    return () => listener.subscription.unsubscribe()
  }, [])

  const signUp = (
    email: string,
    password: string,
    full_name: string,
    legalConsent?: LegalConsentPayload,
    consent?: RegistrationConsentPayload
  ) =>
    supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name,
          // Hüquqi razılıq (Feature 3) — handle_new_user trigger-i bunu
          // user_legal_consents + document_consents cədvəllərinə yazır
          ...(legalConsent ? { legal_consent: legalConsent } : {}),
          ...(consent ? { document_consents: consent.document_consents } : {}),
        },
      },
    })

  const signIn = (email: string, password: string) =>
    supabase.auth.signInWithPassword({ email, password })

  const signOut = () => supabase.auth.signOut()

  const resetPassword = (email: string) =>
    supabase.auth.resetPasswordForEmail(email, {
      // ROOT ünvanı — /reset-password dərin keçidi Render-də 404 verir və
      // bərpa kodu itirdi. Root-dan PASSWORD_RECOVERY hadisəsi gəlir,
      // RecoveryRedirect avtomatik /reset-password formasına keçir.
      redirectTo: `${window.location.origin}/`
    })

  const updatePassword = (password: string) =>
    supabase.auth.updateUser({ password })

  return {
    user,
    session,
    loading,
    signUp,
    signIn,
    signOut,
    resetPassword,
    updatePassword
  }
}
