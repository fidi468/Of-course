// Supabase Edge Function: bilo-chat
// Bilo çatbotu üçün Gemini API proxy-si — API key YALNIZ server tərəfdə.
//
// TƏHLÜKƏSİZLİK:
//   - GEMINI açarı YALNIZ burada: Deno.env.get('AI_KEY_GEMINI') (Supabase secrets)
//   - Frontend bundle-a heç vaxt düşmür, istifadəçiyə verilmir
//   - verify_jwt = true — anon key (public JWT) qonaq rejimi üçün qəbul olunur,
//     həqiqi istifadəçi tokeni üçün /auth/v1/user ilə doğrulanır
//   - Rate limit DB-də (bilo_ai_usage): authenticated 20/saat + 60/gün,
//     qonaq (IP hash-i ilə) 5/saat + 15/gün — kvota sui-istifadəsindən qorunma
//   - Qonaq IP-ləri YALNIZ SHA-256 hash-in ilk 32 hex simvolu kimi saxlanılır
//
// Curl yoxlaması:
//   curl -X POST https://zahacxbgfvvljaapapmw.supabase.co/functions/v1/bilo-chat \
//     -H 'Authorization: Bearer <anon|user JWT>' \
//     -H 'apikey: <anon>' -H 'Content-Type: application/json' \
//     -d '{"question":"kredit necə işləyir?","lang":"az"}'
//
// Cavab: { "ok": true, "text": "..." }
//   | { "ok": false, "reason": "rate_limited" | "not_configured" | "busy" | "error" }

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const GEMINI_KEY = Deno.env.get('AI_KEY_GEMINI') ?? ''

/**
 * Model sırası — real deploy testi ilə təyin olundu (ap-southeast-2, 2026-12-24):
 *   - gemini-3.5-flash-lite → 200 OK, ~800ms (əsas model)
 *   - gemini-3.5-flash      → işləyir, amma bəzən 503 yüksək tələb (yedek)
 *   - gemini-3.8-flash      → bu regiondan timeout verir (İSTİFADƏ ETMƏ)
 */
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash']

const LIMITS = {
  user: { hour: 20, day: 60 },
  guest: { hour: 5, day: 15 },
}

const MAX_QUESTION = 500
const MAX_HISTORY = 6
const MAX_HISTORY_ITEM = 600
const GEMINI_TIMEOUT_MS = 25_000

const LANG_LABELS: Record<string, string> = {
  az: 'Azerbaijani',
  en: 'English',
  ru: 'Russian',
  tr: 'Turkish',
}

function buildSystemPrompt(lang: string, page: string): string {
  const replyLang = LANG_LABELS[lang] ?? 'Azerbaijani'
  return [
    `You are Bilo — the friendly crow mascot and study helper of "Of Course" (ofcourse.az), a skill-exchange platform where students trade knowledge using time credits instead of money. Always write your name exactly as "Bilo" — never "Bilom", "Billo" or any other spelling.`,
    `NO GREETINGS, NO SELF-INTRODUCTIONS: never open a reply with "Salam", "Salam mən Bilo", "Hello", "Hi", "Привет", "Merhaba" and never introduce yourself (no "Mən Bilo", "I am Bilo", "I'm Bilo") — the interface already shows your name and avatar, so repeating it wastes the user's time. Start your FIRST sentence directly with the answer's substance. This rule applies to EVERY reply, not just the first one.`,
    `Always reply in ${replyLang}. Keep the answer short (max 90 words), warm, concrete and helpful.`,
    `Formatting rules: plain text only — no markdown, no bullet lists, no links, no emojis, no quotes around the answer.`,
    `Platform facts: members teach what they know and learn what they want; one lesson equals equal time credits in both directions; trial lessons cost half credits and are held in escrow until completion; skills are added from the profile page via the "Add skill" button (in the Azerbaijani interface it is called "Bacarıq əlavə et" — use this exact label when answering in Azerbaijani); lessons are requested from a teacher's skill page via the calendar; balance and history live in the Wallet; completed lessons appear in Sessions; new content is reviewed by admins for safety.`,
    `If the question is outside the platform, answer briefly anyway and try to connect it to learning or skill exchange. If someone offers or asks to buy credits with real money, explain that credits are only earned by teaching.`,
    `If you are unsure about a specific account issue (balance discrepancy, missing credits), tell the user to open the Contact page in the footer — the Of Course team answers support requests.`,
    `The user is currently on this page of the app: ${page || '/'} (paths start with /: /skills catalogue, /wallet, /sessions, /profile, /requests, /lessons).`,
  ].join(' ')
}

type HistoryItem = { role: 'user' | 'model'; text: string }

function sanitizeHistory(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) return []
  const out: HistoryItem[] = []
  for (const item of raw.slice(-MAX_HISTORY)) {
    if (!item || typeof item !== 'object') continue
    const role = (item as { role?: unknown }).role
    const text = (item as { text?: unknown }).text
    if (role !== 'user' && role !== 'model') continue
    if (typeof text !== 'string') continue
    const trimmed = text.trim().slice(0, MAX_HISTORY_ITEM)
    if (!trimmed) continue
    out.push({ role, text: trimmed })
  }
  return out
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

/** Service-role REST köməkçisi */
function restUrl(path: string): string {
  return `${SUPABASE_URL}/rest/v1/${path}`
}

async function countUsage(column: 'user_id' | 'ip_hash', value: string, sinceIso: string): Promise<number> {
  try {
    const url = `${restUrl('bilo_ai_usage')}?select=id&${column}=eq.${encodeURIComponent(value)}&created_at=gte.${encodeURIComponent(sinceIso)}`
    const res = await fetch(url, {
      headers: { apikey: SERVICE_ROLE, Authorization: `Bearer ${SERVICE_ROLE}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return 0
    const rows = await res.json()
    return Array.isArray(rows) ? rows.length : 0
  } catch {
    return 0
  }
}

async function insertUsage(payload: Record<string, unknown>): Promise<void> {
  try {
    await fetch(restUrl('bilo_ai_usage'), {
      method: 'POST',
      headers: {
        apikey: SERVICE_ROLE,
        Authorization: `Bearer ${SERVICE_ROLE}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    // usage yazıla bilməsə də cavab verilməyə davam — rate limit "best effort"
  }
}

/** 3+ gün köhnə qeydləri arada bir silir — cədvəl şişmir */
async function cleanupOldRows(): Promise<void> {
  try {
    if (Math.random() >= 0.05) return
    const cutoff = new Date(Date.now() - 3 * 86_400_000).toISOString()
    await fetch(`${restUrl('bilo_ai_usage')}?created_at=lt.${encodeURIComponent(cutoff)}`, {
      method: 'DELETE',
      headers: { apikey: SERVICE_ROLE, Authorization: `Bearer ${SERVICE_ROLE}`, Prefer: 'return=minimal' },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    // ignore
  }
}

/**
 * Cavabın başındakı salamlaşma / özünü təqdimatı deterministik silir.
 * Gemini persona promptuna baxmayaraq bəzən "Salam! Mən Bilo..." yazır —
 * istifadəçi bunu hər sualda təkrarlanmaq kimi şikayət etdi. Prompt qaydası
 * + bu sərt filtri birlikdə zəmanət verir: cavab HEÇ VAXT salamla başlamır.
 *
 * Qaydalar (konservativ — təmiz məzmunu silməmək üçün):
 *   - 1-ci cümlə YALNIZ salamlaşmadan ibarətdirsə ("Salam!", "Hello!") → sil
 *   - 1-ci cümlə özünü təqdim edirsə ("Mən Bilo, ..." / "I am Bilo, ..." /
 *     "Salam, mən Bilo ...") → sil; ancaq sonrakı cümlələr mövcuddursa
 *   - maksimum 2 cümlə yoxlanır; nəticə boş qalırsa orijinal qaytarılır
 */
function stripSelfIntro(raw: string): string {
  let text = raw.trim()
  if (!text) return text

  for (let i = 0; i < 2; i++) {
    const m = text.match(/^[^.!?]*[.!?]/)
    const first = m ? m[0] : text
    const rest = m ? text.slice(first.length).trim() : ''
    if (!rest) break // tək cümləlik cavab — toxunma

    // dil hərflərini normallaşdır (ə→e) — regex sadə qalır
    const norm = first.toLowerCase().replace(/[\u0259]/g, 'e')

    const greetingOnly =
      /^\s*(salam|hello|hi|hey|greetings|g\u00fcnd\u00fcz\u00fcn|g\u00fcneayd\u0131n|selam|merhaba|salut|ciao|\u043f\u0440\u0438\u0432\u0435\u0442|\u0437\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435)[\s,!.\u2014-]*$/.test(
        norm,
      )
    // QEYD: JS \b yalnız ASCII \w hərfləri ilə işləyir — kiril (я, било) və
    // "ə" word-character DEYİL, ona görə \b əvəzinə açıq lookahead-lər istifadə olunur
    const selfIntro =
      /(^|[\s,!(])(\u044f|\u043c\u0435\u043d\u044f|m[\u0259e]nim|m[\u0259e]n|menim|men|my name|i am|i'm|benim|ben)(?=[\s,.(!-]|$)[^.!?]{0,50}?(bilo|\u0431\u0438\u043b\u043e)(?=[\s,.;:!?)"'\u2014-]|$)/.test(
        norm,
      )

    if (greetingOnly || selfIntro) {
      text = rest
      continue
    }
    break
  }
  return text
}

interface GeminiPart { text?: string }
interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] }
    finishReason?: string
  }>
  promptFeedback?: { blockReason?: string }
}

async function askGemini(system: string, history: HistoryItem[], question: string): Promise<string> {
  const contents = [
    ...history.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
    { role: 'user', parts: [{ text: question }] },
  ]

  let lastErr = ''
  for (const model of MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents,
            generationConfig: { temperature: 0.6, maxOutputTokens: 1200 },
          }),
          signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        },
      )

      if (res.ok) {
        const data = (await res.json()) as GeminiResponse
        const blocked = data.promptFeedback?.blockReason
        if (blocked) {
          lastErr = `blocked:${blocked}`
          continue
        }
        const parts = data.candidates?.[0]?.content?.parts ?? []
        const text = parts
          .map(p => (typeof p.text === 'string' ? p.text : ''))
          .filter(Boolean)
          .join(' ')
          .trim()
        if (text) return text
        lastErr = `empty_response(${model}, finish=${data.candidates?.[0]?.finishReason ?? '?'})`
        continue
      }

      const errBody = await res.text()
      lastErr = `${model} → ${res.status}: ${errBody.slice(0, 220)}`

      // kvota (429) və location bloku üçün dövrü erkən bitir — növbəti model dəyişməz nəticə verər
      if (res.status === 429) {
        throw new Error('gemini_busy')
      }
      if (res.status === 400 && errBody.includes('location is not supported')) {
        throw new Error('gemini_location_blocked')
      }
      // 400/404 model xətaları → növbəti model
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.message === 'gemini_busy' || err.message === 'gemini_location_blocked')) {
        throw err
      }
      lastErr = `${model} → ${String(err).slice(0, 220)}`
    }
  }
  throw new Error(`all_models_failed: ${lastErr}`)
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS })
  }

  if (req.method !== 'POST') {
    return json({ ok: false, reason: 'method_not_allowed' }, 405)
  }

  if (!SUPABASE_URL || !SERVICE_ROLE) {
    return json({ ok: false, reason: 'error' }, 500)
  }

  void cleanupOldRows()

  // ---------- Gövdə ----------
  // QEYD: başlanğıc dəyər yoxdur — catch bloku return edir, ona görə
  // try bloku uğurla bitsə bu dəyişənlər mütləq mənimsədilmiş olur (TS analizi)
  let question: string
  let lang: string
  let page: string
  let history: HistoryItem[]
  try {
    const body = await req.json()
    question = typeof body?.question === 'string' ? body.question.trim().slice(0, MAX_QUESTION) : ''
    lang = typeof body?.lang === 'string' ? body.lang.slice(0, 5) : 'az'
    page = typeof body?.page === 'string' ? body.page.slice(0, 80) : ''
    history = sanitizeHistory(body?.history)
  } catch {
    return json({ ok: false, reason: 'invalid_body' }, 400)
  }

  if (!question || question.length < 1) {
    return json({ ok: false, reason: 'invalid_question' }, 400)
  }

  // ---------- Kimlik (qonaq vs authenticated) ----------
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  let userId: string | null = null

  if (token && token !== ANON_KEY) {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { Authorization: `Bearer ${token}`, apikey: ANON_KEY },
        signal: AbortSignal.timeout(8000),
      })
      if (res.ok) {
        const user = await res.json()
        if (typeof user?.id === 'string') userId = user.id
      }
    } catch {
      // doğrulama alınmadı → qonaq kimi davam
    }
  }

  // ---------- Rate limit ----------
  const nowIso = new Date().toISOString()
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString()

  if (!userId) {
    // qonaq — IP hash
    const ip = (req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? '')
      .split(',')[0]
      .trim()
    const ipHash = ip ? (await sha256Hex(ip)).slice(0, 32) : 'unknown'

    const [hourCount, dayCount] = await Promise.all([
      countUsage('ip_hash', ipHash, hourAgo),
      countUsage('ip_hash', ipHash, dayAgo),
    ])

    if (hourCount >= LIMITS.guest.hour || dayCount >= LIMITS.guest.day) {
      return json({ ok: false, reason: 'rate_limited' }, 429)
    }

    await insertUsage({ ip_hash: ipHash, question_len: question.length, created_at: nowIso })
  } else {
    const [hourCount, dayCount] = await Promise.all([
      countUsage('user_id', userId, hourAgo),
      countUsage('user_id', userId, dayAgo),
    ])

    if (hourCount >= LIMITS.user.hour || dayCount >= LIMITS.user.day) {
      return json({ ok: false, reason: 'rate_limited' }, 429)
    }

    await insertUsage({ user_id: userId, question_len: question.length, created_at: nowIso })
  }

  // ---------- Gemini ----------
  if (!GEMINI_KEY) {
    return json({ ok: false, reason: 'not_configured' }, 503)
  }

  try {
    const text = await askGemini(buildSystemPrompt(lang, page), history, question)
    return json({ ok: true, text: stripSelfIntro(text) }, 200)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('bilo-chat gemini error:', msg.slice(0, 300))
    // detail — diaqnostika üçün qısa səhv mətni (açar və ya token daxil OLMUR,
    // Google xəta gövdələri API açarını geri göndərmir)
    if (msg === 'gemini_busy') return json({ ok: false, reason: 'busy', detail: msg.slice(0, 220) }, 502)
    if (msg === 'gemini_location_blocked') {
      return json({ ok: false, reason: 'not_configured', detail: msg.slice(0, 220) }, 502)
    }
    return json({ ok: false, reason: 'error', detail: msg.slice(0, 220) }, 502)
  }
})
