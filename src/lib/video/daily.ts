/**
 * daily.ts — Daily.co video sessiyası üçün frontend API təbəqəsi (UX #5).
 *
 * Axın:
 * 1. Supabase Edge Function `daily-video-session` çağırılır (istifadəçinin
 *    öz JWT-si avtomatik göndərilir — supabase.functions.invoke)
 * 2. Server tərəfində: iştirakçılıq + dərs statusu yoxlanılır, xüsusi
 *    (private) otaq və MÜDDƏTLİ meeting token yaradılır
 * 3. Cavab: token-lə tam qoşulma URL-i (iframe src)
 *
 * Təhlükəsizlik:
 * - DAILY_API_KEY frontend bundle-a HEÇ VAXT daxil edilmir — yalnız Edge
 *   Function secret-i kimi server tərəfdə saxlanılır
 * - Otağa giriş üçün server tərəfli iştirakçı yoxlaması MÜTLƏQDİR
 * - Meeting token vaxtı məhduddur (dərs müddəsi + 30 dəq buffer)
 * - Müəllim = is_owner (rollar qorunub saxlanılır)
 */

import { supabase } from '../supabaseClient'

export type DailySession = {
  /** Daily otaq adı (of-course-<requestId>) */
  roomName: string
  /** Token-lə tam qoşulma URL-i — iframe src kimi istifadə olunur */
  url: string
  /** Tokenin bitmə vaxtı (epoch ms) */
  expiresAt: number
  /** Müəllim true (is_owner) */
  isOwner: boolean
}

/** Server tərəfli xəta kodları → i18n açarları */
const ERROR_KEYS: Record<string, string> = {
  UNAUTHORIZED: 'video.daily.denied',
  NOT_FOUND: 'video.daily.denied',
  NOT_PARTICIPANT: 'video.daily.denied',
  NOT_ACCEPTED: 'liveLesson.notAcceptedTitle',
  DAILY_NOT_CONFIGURED: 'video.daily.notConfigured',
  DAILY_API_ERROR: 'video.daily.error',
}

export function dailyErrorKey(code: string | null | undefined): string {
  if (!code) return 'video.daily.error'
  return ERROR_KEYS[code] ?? 'video.daily.error'
}

/**
 * Daily sessiyasını server-dən alır.
 * @param requestId lesson_requests.id
 */
export async function fetchDailySession(
  requestId: number
): Promise<{ session: DailySession | null; errorKey: string | null }> {
  const { data, error } = await supabase.functions.invoke(
    'daily-video-session',
    { body: { request_id: requestId } }
  )

  if (error) {
    // FunctionsHttpError — serverin JSON cavabından kodu çıxarmağa çalış
    const ctx = (error as { context?: Response }).context
    if (ctx) {
      try {
        const body = (await ctx.clone().json()) as { error?: string }
        if (body?.error) {
          return { session: null, errorKey: dailyErrorKey(body.error) }
        }
      } catch {
        // JSON deyilsə — aşağıdakı ümumi xəta
      }
    }
    return { session: null, errorKey: 'video.daily.error' }
  }

  const payload = data as Partial<DailySession> | null
  if (
    !payload ||
    typeof payload.url !== 'string' ||
    typeof payload.roomName !== 'string' ||
    typeof payload.expiresAt !== 'number'
  ) {
    return { session: null, errorKey: 'video.daily.error' }
  }

  return {
    session: {
      roomName: payload.roomName,
      url: payload.url,
      expiresAt: payload.expiresAt,
      isOwner: payload.isOwner === true,
    },
    errorKey: null,
  }
}
