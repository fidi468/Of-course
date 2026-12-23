/**
 * Bilo AI köməkçisi — `bilo-chat` Supabase Edge Function çağırışı.
 *
 * TƏHLÜKƏSİZLİK:
 *   - Gemini API açarı frontend-də YOXDUR — bütün çağırışlar server tərəfli
 *     Edge Function (AI_KEY_GEMINI secret) üzərindən gedir
 *   - İstifadəçi session-u varsa onun JWT-i göndərilir (limitlər: 20/saat,
 *     60/gün); yoxsa anon key ilə qonaq kimi (limitlər: 5/saat, 15/gün, IP hash)
 *   - Rate limit / xətalar lokalizə mesajlarla göstərilir — səssizcə gizlədilmir
 */

import { supabase } from './supabaseClient'

export type BiloAiReason = 'not_configured' | 'rate_limited' | 'busy' | 'error'

export type BiloAiResult =
  | { ok: true; text: string }
  | { ok: false; reason: BiloAiReason }

export type BiloAiHistoryMessage = { role: 'user' | 'model'; text: string }

type AskOptions = {
  question: string
  lang: string
  history?: BiloAiHistoryMessage[]
  page?: string
}

/** Suallar arası tarixçə maksimum neçə mesaj göndərilir */
const MAX_HISTORY_SENT = 6

export async function askBiloAI({
  question,
  lang,
  history = [],
  page = '',
}: AskOptions): Promise<BiloAiResult> {
  try {
    // Session varsa istifadəçi JWT-i — yoxsa anon key (qonaq)
    let token = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string
    try {
      const { data } = await supabase.auth.getSession()
      if (data.session?.access_token) token = data.session.access_token
    } catch {
      // session oxunmadı — qonaq kimi davam
    }

    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bilo-chat`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          question: question.slice(0, 500),
          lang,
          page,
          history: history.slice(-MAX_HISTORY_SENT),
        }),
        signal: AbortSignal.timeout(35_000),
      },
    )

    if (res.status === 429) return { ok: false, reason: 'rate_limited' }
    if (res.status === 503) return { ok: false, reason: 'not_configured' }

    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; text?: string; reason?: string }
      | null

    if (res.ok && data?.ok && typeof data.text === 'string' && data.text.trim()) {
      return { ok: true, text: data.text.trim() }
    }

    const reason = data?.reason
    if (reason === 'rate_limited') return { ok: false, reason: 'rate_limited' }
    if (reason === 'not_configured') return { ok: false, reason: 'not_configured' }
    if (reason === 'busy') return { ok: false, reason: 'busy' }
    return { ok: false, reason: 'error' }
  } catch {
    // şəbəkə / timeout
    return { ok: false, reason: 'error' }
  }
}
