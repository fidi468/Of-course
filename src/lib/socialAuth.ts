/**
 * Sosial OAuth girişi — Google + Facebook (Growth — 1-kliklə giriş).
 *
 * PKCE axını (supabaseClient.ts → flowType: 'pkce') + detectSessionInUrl
 * ilə İSTƏNLƏN səhifədə (redirectTo) session yaranır — mövcud
 * RecoveryRedirect/Recovery axını pozulmur.
 *
 * Provider bağlıdırsa aydın mesaj: brauzer DƏRHAL yönləndirilmir
 * (skipBrowserRedirect). Əvvəlcə Supabase /authorize sorğusu ilə provider
 * statusu yoxlanılır:
 *   - bağlıdırsa → 400 "Unsupported provider" → UI-da aydın lokalizə mesaj
 *     (errors.googleAuthNotConfigured / errors.facebookAuthNotConfigured)
 *     — xam JSON xəta səhifəsinə düşülmür
 *   - açıqdırsa → 200 (skip_http_redirect) → yönləndirmə kod tərəfindən
 * PKCE verifier skipBrowserRedirect rejimində DƏ yönləndirmədən ƏVVƏL
 * localStorage-a yazılır — callback-də kod dəyişimi işləyir.
 *
 * XARİCİ KONFİQURASİYA (Supabase dashboard → Authentication → Providers):
 *
 *   GOOGLE:
 *     1. Google provider-i aktivləşdirin
 *     2. Google Cloud Console → OAuth Client ID yaradın (Web application)
 *     3. Authorized redirect URI:
 *        https://zahacxbgfvvljaapapmw.supabase.co/auth/v1/callback
 *     4. Client ID + Secret dashboard-a yazın
 *
 *   FACEBOOK:
 *     1. Facebook provider-i aktivləşdirin
 *     2. developers.facebook.com → App yaradın (tip: Consumer/Business)
 *        → Facebook Login məhsulu əlavə edin
 *     3. Valid OAuth Redirect URIs:
 *        https://zahacxbgfvvljaapapmw.supabase.co/auth/v1/callback
 *     4. App ID + App Secret dashboard-a yazın
 *     5. App Review-dən keçməyən app üçün yalnız "Advanced Access" rolundakı
 *        (developer/tester) hesablar daxil ola bilər — canlı rejim üçün
 *        App Mode: Live olmalıdır
 */

import { supabase } from './supabaseClient'

export type SocialProvider = 'google' | 'facebook'

export type SocialAuthResult =
  | { ok: true }
  | { ok: false; reason: 'notConfigured' | 'error'; error?: string }

/** Google üçün xüsusi parametr — hesab seçimi pəncərəsi hər dəfə açılsın */
const PROVIDER_QUERY_PARAMS: Record<SocialProvider, Record<string, string> | undefined> = {
  google: { prompt: 'select_account' },
  // Facebook `prompt` parametrini dəstəkləmir — əlavə parametr göndərilmir
  facebook: undefined,
}

export async function signInWithSocial(
  provider: SocialProvider,
  returnTo?: string
): Promise<SocialAuthResult> {
  try {
    // Default: ROOT ünvanı ("/") — Render statik hosting-də SPA rewrite
    // aktiv deyil, dərin keçidlər (/skills ...) 404.html handoff-una düşür.
    // Root həmişə 200 qaytarır → OAuth callback birbaşa app-ə düşür,
    // supabase-js URL-dəki ?code= ilə sessiya qurur (404 handoff və
    // sessionStorage asılılığı YOXDUR — in-app brauzerlərdə də işləyir).
    // Explicit returnTo verilirsə saxlanılır (spaHandoff restore-u ilə işləyir).
    const redirectTo = returnTo
      ? `${window.location.origin}${returnTo.startsWith('/') ? returnTo : `/${returnTo}`}`
      : `${window.location.origin}/`

    // 1) OAuth URL-i al — brauzer hələ yönləndirilmir (PKCE verifier
    //    bu çağırış daxilində localStorage-a yazılır)
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        queryParams: PROVIDER_QUERY_PARAMS[provider],
        skipBrowserRedirect: true,
      },
    })

    if (error) {
      console.error(`${provider} OAuth error:`, error.message)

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
    console.error(`${provider} OAuth exception:`, err)
    return { ok: false, reason: 'error', error: 'network' }
  }
}

/** Google girişi (mövcud API — Login/Register istifadə edir) */
export function signInWithGoogle(returnTo?: string): Promise<SocialAuthResult> {
  return signInWithSocial('google', returnTo)
}

/** Facebook girişi (yeni — Login/Register istifadə edir) */
export function signInWithFacebook(returnTo?: string): Promise<SocialAuthResult> {
  return signInWithSocial('facebook', returnTo)
}
