/**
 * Google OAuth girişi (Growth — 1-kliklə giriş).
 *
 * PKCE axını (supabaseClient.ts → flowType: 'pkce') + detectSessionInUrl
 * ilə İSTƏNLƏN səhifədə (redirectTo) session yaranır — mövcud
 * RecoveryRedirect/Recovery axını pozulmur.
 *
 * Bug #9 — provider bağlıdırsa aydın mesaj: brauzer DƏRHAL yönləndirilmir
 * (skipBrowserRedirect). Əvvəlcə Supabase /authorize sorğusu ilə provider
 * statusu yoxlanılır:
 *   - bağlıdırsa → 400 "Unsupported provider" → UI-da aydın lokalizə mesaj
 *     (errors.googleAuthNotConfigured) — xam JSON xəta səhifəsinə düşülmür
 *   - açıqdırsa → 200 (skip_http_redirect) → yönləndirmə kod tərəfindən
 * PKCE verifier skipBrowserRedirect rejimində DƏ yönləndirmədən ƏVVƏL
 * localStorage-a yazılır — callback-də kod dəyişimi işləyir.
 *
 * XARİCİ KONFİQURASİYA (Supabase dashboard → Authentication → Providers):
 *   1. Google provider-i aktivləşdirin
 *   2. Google Cloud Console → OAuth Client ID yaradın (Web application)
 *   3. Authorized redirect URI:
 *      https://zahacxbgfvvljaapapmw.supabase.co/auth/v1/callback
 *   4. Client ID + Secret dashboard-a yazın
 */

import { supabase } from './supabaseClient'

export type GoogleAuthResult =
  | { ok: true }
  | { ok: false; reason: 'notConfigured' | 'error'; error?: string }

export async function signInWithGoogle(returnTo?: string): Promise<GoogleAuthResult> {
  try {
    const redirectTo = returnTo
      ? `${window.location.origin}${returnTo.startsWith('/') ? returnTo : `/${returnTo}`}`
      : `${window.location.origin}/skills`

    // 1) OAuth URL-i al — brauzer hələ yönləndirilmir (PKCE verifier
    //    bu çağırış daxilində localStorage-a yazılır)
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
        skipBrowserRedirect: true,
      },
    })

    if (error) {
      console.error('Google OAuth error:', error.message)

      const msg = (error.message ?? '').toLowerCase()
      if (
        msg.includes('provider is not enabled') ||
        msg.includes('unsupported provider')
      ) {
        return { ok: false, reason: 'notConfigured' }
      }

      return { ok: false, reason: 'error', error: error.message }
    }

    if (!data?.url) {
      return { ok: false, reason: 'error', error: 'no_url' }
    }

    // 2) Provider statusu — bağlıdırsa /authorize 400 qaytarır
    let status: number
    try {
      const res = await fetch(data.url, { redirect: 'manual' })
      status = res.status
    } catch {
      // şəbəkə xətası — yenə yoxlamaq olmur, yönləndirməni cəhd et
      window.location.assign(data.url)
      return { ok: true }
    }

    if (status === 400) {
      return { ok: false, reason: 'notConfigured' }
    }

    if (status >= 400) {
      return { ok: false, reason: 'error', error: `authorize_${status}` }
    }

    // 3) Provider açıqdır — yönləndir (session callback-də qurulur)
    window.location.assign(data.url)
    return { ok: true }
  } catch (err) {
    console.error('Google OAuth exception:', err)
    return { ok: false, reason: 'error', error: 'network' }
  }
}
