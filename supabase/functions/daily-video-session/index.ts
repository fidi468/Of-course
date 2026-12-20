/**
 * daily-video-session — Daily.co video sessiya Edge Function (UX #5).
 *
 * VƏZİFƏSİ: dərs otağına giriş üçün MÜDDƏTLİ meeting token yaratmaq.
 * Daily API açarı (DAILY_API_KEY) yalnız BURADA — server-side secret kimi
 * saxlanılır, frontend bundle-a və GitHub-a HEÇ VAXT düşmür.
 *
 * Təhlükəsizlik:
 * - verify_jwt=true: çağırış yalnız etibarlı JWT ilə (giriş etmiş istifadəçi)
 * - İştirakçılıq yoxlaması SERVER TƏRƏFDƏN: yalnız requester_id/teacher_id
 * - Status yoxlaması: yalnız 'accepted' dərslər üçün token
 * - Otaq PRIVATE + giriş yalnız token ilə; token müddəti = dərs müddəsi + 30 dəq
 * - Müəllim = is_owner (müəllim/tələbə rolları qorunur)
 * - Yetkisiz cəhdlər log_security_event RPC-si ilə jurnala yazılır
 *
 * Konfiqurasiya (Supabase Dashboard → Edge Functions → Secrets):
 *   DAILY_API_KEY     — daily.co hesabından (CORS istifadə etməyin)
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY — avtomatik
 *
 * DAILY_API_KEY təyin edilməyibsə: 503 + DAILY_NOT_CONFIGURED — frontend
 * aydın izah göstərir, Jitsi əsas provayder olaraq qalır.
 */

// @ts-expect-error — Deno runtime (supabase edge) üçün; TS URL import-i
// tanımır, amma edge function mühitində etibarlıdır
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const DAILY_API_KEY = Deno.env.get('DAILY_API_KEY') ?? ''
const DAILY_API_BASE = 'https://api.daily.co/v1'

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      // Yalnız öz saytımızdan çağırış
      'Access-Control-Allow-Origin': 'same-origin',
    },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405)
  }

  // verify_jwt=true platform səviyyəsində token yoxlayır; burada çağıranı
  // müəyyən edirik (service role + forwarding Authorization header)
  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401)
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authHeader } },
  })

  const { data: userData, error: userError } = await admin.auth.getUser(
    authHeader.replace('Bearer ', '')
  )
  const callerId = userData?.user?.id
  if (userError || !callerId) {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401)
  }

  // Body: { request_id }
  let requestId = 0
  try {
    const body = await req.json()
    if (typeof body?.request_id === 'number') requestId = body.request_id
  } catch {
    // JSON yoxdur — aşağıda BAD_REQUEST
  }
  if (!Number.isInteger(requestId) || requestId <= 0) {
    return jsonResponse({ error: 'BAD_REQUEST' }, 400)
  }

  // Dərs sorğusu — iştirakçı + status yoxlaması (service role, RLS bypass,
  // amma yoxlama burada əl ilə aparılır)
  const { data: lesson, error: lessonError } = await admin
    .from('lesson_requests')
    .select('requester_id, teacher_id, status, duration_hours')
    .eq('id', requestId)
    .maybeSingle()

  if (lessonError || !lesson) {
    return jsonResponse({ error: 'NOT_FOUND' }, 404)
  }

  const isTeacher = callerId === lesson.teacher_id
  const isRequester = callerId === lesson.requester_id
  if (!isTeacher && !isRequester) {
    // Yetkisiz otaq girişi cəhdi — jurnala yaz (migration 11 RPC-si)
    try {
      await admin.rpc('log_security_event', {
        p_event_type: 'unauthorized_room_access',
        p_resource_type: 'daily_video_session',
        p_resource_id: String(requestId),
        p_severity: 'warning',
      })
    } catch {
      // RPC yoxdursa — icazəni BLOCK-layırıq, jurnal ikinci dərəcəlidir
    }
    return jsonResponse({ error: 'NOT_PARTICIPANT' }, 403)
  }

  if (lesson.status !== 'accepted') {
    return jsonResponse({ error: 'NOT_ACCEPTED' }, 403)
  }

  // Daily açarı konfiqurasiya edilməyibsə — aydın xəta, Jitsi qalır
  if (!DAILY_API_KEY) {
    return jsonResponse({ error: 'DAILY_NOT_CONFIGURED' }, 503)
  }

  // Çağıranın tam adı — token-də user_name kimi (Daily prejoin-da görünür)
  const { data: profile } = await admin
    .from('profiles')
    .select('full_name')
    .eq('id', callerId)
    .maybeSingle()
  const displayName =
    (profile as { full_name: string | null } | null)?.full_name?.trim() ||
    'İstifadəçi'

  const roomName = `of-course-${requestId}`
  const dailyHeaders = {
    Authorization: `Bearer ${DAILY_API_KEY}`,
    'Content-Type': 'application/json',
  }

  // 1) Otaq: mövcuddursa götür, yoxdursa xüsusi (private) yarat
  let roomUrl = ''
  const getRes = await fetch(`${DAILY_API_BASE}/rooms/${roomName}`, {
    headers: dailyHeaders,
  })
  if (getRes.ok) {
    const room = await getRes.json()
    roomUrl = room?.url ?? ''
  }

  if (!roomUrl) {
    const createRes = await fetch(`${DAILY_API_BASE}/rooms`, {
      method: 'POST',
      headers: dailyHeaders,
      body: JSON.stringify({
        name: roomName,
        privacy: 'private',
        properties: {
          // Mövcud Jitsi təcrübəsinə uyğun sadə konfiqurasiya
          enable_prejoin_ui: true,
          enable_screenshare: true,
          enable_chat: true,
          start_video_off: false,
          start_audio_muted: false,
        },
      }),
    })
    if (!createRes.ok) {
      // Eyni adla otaq artıq mövcuddursa yenidən GET et
      const retry = await fetch(`${DAILY_API_BASE}/rooms/${roomName}`, {
        headers: dailyHeaders,
      })
      if (!retry.ok) {
        return jsonResponse({ error: 'DAILY_API_ERROR' }, 502)
      }
      const room = await retry.json()
      roomUrl = room?.url ?? ''
    } else {
      const room = await createRes.json()
      roomUrl = room?.url ?? ''
    }
  }

  if (!roomUrl) {
    return jsonResponse({ error: 'DAILY_API_ERROR' }, 502)
  }

  // 2) Müddətli meeting token — dərs müddəsi + 30 dəqiqə buffer
  const durationHours =
    typeof lesson.duration_hours === 'number' && lesson.duration_hours > 0
      ? lesson.duration_hours
      : 1
  const expSec = Math.floor(Date.now() / 1000) + durationHours * 3600 + 1800

  const tokenRes = await fetch(`${DAILY_API_BASE}/meeting-tokens`, {
    method: 'POST',
    headers: dailyHeaders,
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        exp: expSec,
        is_owner: isTeacher,
        user_name: displayName,
      },
    }),
  })

  if (!tokenRes.ok) {
    return jsonResponse({ error: 'DAILY_API_ERROR' }, 502)
  }

  const { token } = await tokenRes.json()
  if (!token) {
    return jsonResponse({ error: 'DAILY_API_ERROR' }, 502)
  }

  return jsonResponse(
    {
      url: `${roomUrl}?t=${token}`,
      roomName,
      expiresAt: expSec * 1000,
      isOwner: isTeacher,
    },
    200
  )
})
