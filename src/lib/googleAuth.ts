/**
 * Google OAuth girişi (Growth — 1-kliklə giriş).
 *
 * supabase.auth.signInWithOAuth({ provider: 'google' }) istifadə edir.
 * Session PKCE + detectSessionInUrl ilə İSTƏNLƏN səhifədə (redirectTo)
 * yaranır — mövcud RecoveryRedirect/Recovery axını pozulmur.
 *
 * XARİCİ KONFİQURASİYA (Supabase dashboard → Authentication → Providers):
 *   1. Google provider-i aktivləşdirin
 *   2. Google Cloud Console → OAuth Client ID yaradın
 *   3. Authorized redirect URI:
 *      https://zahacxbgfvvljaapapmw.supabase.co/auth/v1/callback
 *   4. Client ID + Secret dashboard-a yazın
 *   (kod tərəfi hazır — konfiqurasiya olmadan düymə dil-əsaslı xəta
 *    göstərir, heç nə sınıq qalmır)
 */

import { supabase } from './supabaseClient'

export async function signInWithGoogle(returnTo?: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const redirectTo = returnTo
      ? `${window.location.origin}${returnTo.startsWith('/') ? returnTo : `/${returnTo}`}`
      : `${window.location.origin}/skills`

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
      },
    })

    if (error) {
      console.error('Google OAuth error:', error.message)
      return { ok: false, error: error.message }
    }

    // Uğurlu — Supabase OAuth provider-ə yönləndirir (redirect baş verir)
    return { ok: true }
  } catch (err) {
    console.error('Google OAuth exception:', err)
    return { ok: false, error: 'network' }
  }
}
