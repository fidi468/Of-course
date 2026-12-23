/**
 * Turnstile token-inin server-side yoxlaması (Faza 1.1).
 *
 * Əsas yol: Supabase Edge Function `verify-turnstile`
 *   - secret key YALNIZ edge function-dadır (Deno.env)
 *   - frontend bundle-a heç vaxt düşmür
 * Fallback: DB-dəki `verify_turnstile` RPC,
 *   50_auth_hardening.sql ilə anon-a açılıb.
 *
 * Qayıdış: true (etibarlı) | false (etibarsız / rədd edildi).
 */

import { supabase } from './supabaseClient'

export async function verifyTurnstileToken(token: string): Promise<boolean> {
  if (!token) return false

  // 1) Edge Function — birinci seçim
  try {
    const { data, error } = await supabase.functions.invoke('verify-turnstile', {
      body: { token },
    })

    if (!error && data && typeof data.success === 'boolean') {
      return data.success
    }

    if (error) {
      // @supabase/supabase-js FunctionsHttpError mesajı həmişə ümumidir
      // ("Edge Function returned a non-2xx status code"), real HTTP kodu isə
      // error.context (Response) içindədir:
      //   404 = funksiya deploy olunmayıb
      //   503 = TURNSTILE_SECRET_KEY hələ təyin edilməyib (server_not_configured)
      const ctx = (error as { context?: Response; name?: string }).context
      const status = typeof ctx?.status === 'number' ? ctx.status : undefined
      const errName = (error as { name?: string }).name ?? ''
      const msg = error.message ?? ''

      const shouldFallback =
        status === 404 ||
        status === 503 ||
        errName === 'FunctionsFetchError' ||
        errName === 'FunctionsRelayError' ||
        msg.includes('not found') ||
        msg.includes('Function not found') ||
        msg.includes('Failed to send a request')

      if (!shouldFallback) {
        console.error('verify-turnstile error:', status ?? msg)
        return false
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const shouldFallback =
      message.includes('not found') ||
      message.includes('Failed to fetch') ||
      message.includes('Failed to send a request')
    if (!shouldFallback) {
      console.error('verify-turnstile exception:', message)
      return false
    }
  }

  // 2) Fallback — DB RPC. Edge function deploy olunmayıbsa və ya secret yoxdursa.
  try {
    const { data, error } = await supabase.rpc('verify_turnstile', {
      p_token: token,
    })
    if (error) {
      console.error('verify_turnstile RPC error:', error.message)
      return false
    }
    return data === true
  } catch (err) {
    console.error('verify_turnstile RPC exception:', err)
    return false
  }
}
