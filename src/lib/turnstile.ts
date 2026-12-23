/**
 * Turnstile token-inin server-side yoxlaması (Faza 1.1).
 *
 * Əsas yol: Supabase Edge Function `verify-turnstile`
 *   - secret key YALNIZ edge function-dadır (Deno.env)
 *   - frontend bundle-a heç vaxt düşmür
 * Fallback: DB-dəki `verify_turnstile` RPC (08/13 — pg_net yolu),
 *   48_auth_hardening.sql ilə anon-a açılıb.
 *
 * Qayıdış: true (etibarlı) | false (geçersiz / xəta).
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

    // Function yoxdursa (deploy olunmayıb) → RPC fallback-ə keç
    const notDeployed =
      error?.message?.includes('not found') ||
      error?.message?.includes('Function not found')
    if (!notDeployed) {
      console.error('verify-turnstile error:', error?.message ?? error)
      return false
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const notDeployed =
      message.includes('not found') || message.includes('Failed to fetch')
    if (!notDeployed) {
      console.error('verify-turnstile exception:', message)
      return false
    }
  }

  // 2) Fallback — DB RPC (pg_net). Yalnız edge function deploy olunmayıbsa.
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
