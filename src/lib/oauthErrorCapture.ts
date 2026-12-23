/**
 * OAuth callback xətalarının səssizcə itməsinin qarşısı.
 *
 * Supabase OAuth callback-də xəta olarsa (Google/Facebook razılaşması
 * rədd edildi, token dəyişimi uğursuz oldu və s.), GoTrue istifadəçini
 * app-ə `?error=...&error_code=...&error_description=...` parametrləri ilə
 * qaytarır. supabase-js bu parametrləri konsole.log edib URL-dən SİNNİ
 * SİLİR — istifadəçi heç nə görmür ("giriş işləmir" kimi görünür).
 *
 * Bu modul SİNXRON olaraq (useState lazy initializer və ya createClient-
 dan ƏVVƏL import olunmaqla) parametrləri oxuyub URL-i təmizləyir —
 * library race şərtindən asılı olmayaraq xəta itmir.
 */

export type OAuthUrlError = {
  error: string
  code: string
  description: string
}

const ERROR_PARAMS = ['error', 'error_code', 'error_description'] as const

/** URL-dən OAuth xətasını oxu və parametrləri sil. Sinxron — bir dəfə çağırılır. */
export function consumeOAuthUrlError(): OAuthUrlError | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const error = params.get('error')
    if (!error) return null

    const code = params.get('error_code') ?? ''
    const description = params.get('error_description') ?? ''

    // URL-i təmizlə — history səssiz dəyişir (yenidən yüklənmir)
    const clean = new URL(window.location.href)
    ERROR_PARAMS.forEach(p => clean.searchParams.delete(p))
    window.history.replaceState({}, '', clean.pathname + clean.search)

    return { error, code, description }
  } catch {
    return null
  }
}
