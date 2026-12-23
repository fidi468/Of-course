// ---------------------------------------------------------------------------
// SMOKE TEST MOCK — yalnız vite.smoke.config.ts alias-ı ilə istifadə olunur.
// Real supabaseClient.ts ilə eyni interfeysi təqlid edir: chainable query
// builder + auth API. Heç bir şəbəkə çağırışı etmir.
// ---------------------------------------------------------------------------

import type { SupabaseClient } from '@supabase/supabase-js'

type Row = Record<string, unknown>

type MockResult = {
  data: unknown
  error: { message: string; code?: string; status?: number } | null
}

const mockUser = {
  id: 'a0000000-0000-4000-8000-000000000001',
  email: 'fidan@example.com',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: { full_name: 'Fidan Məmmədova' },
  created_at: '2026-01-01T00:00:00Z',
}

const DB = {
  profiles: [
    {
      id: mockUser.id,
      full_name: 'Fidan Məmmədova',
      bio: 'Kompyuter mühəndisliyi tələbəsi',
      avatar_url: null as string | null,
      university: 'Bakı Dövlət Universiteti',
      credit_balance: 35,
      plan: 'free',
    },
    {
      id: 'u2-0000-0000-0000-000000000002',
      full_name: 'Lalə Əliyeva',
      bio: null,
      avatar_url: null as string | null,
      university: 'ADA Universiteti',
      credit_balance: 12,
      plan: 'go',
    },
  ],
  user_skills: [
    {
      id: 101,
      type: 'teach',
      level: 'advanced',
      description: 'React, hooks və komponent arxitekturası',
      is_active: true,
      skills: { id: 11, name: 'React Development', category: 'Proqramlaşdırma' },
      profiles: { id: mockUser.id, full_name: 'Fidan Məmmədova', avatar_url: null },
    },
    {
      id: 102,
      type: 'teach',
      level: 'intermediate',
      description: 'Başlanğıc səviyyədə Python dərsləri',
      is_active: false,
      skills: { id: 12, name: 'Python', category: 'Proqramlaşdırma' },
      profiles: { id: mockUser.id, full_name: 'Fidan Məmmədova', avatar_url: null },
    },
    {
      id: 103,
      type: 'learn',
      level: 'beginner',
      description: 'Figma ilə prototip qurmaq',
      is_active: true,
      skills: { id: 13, name: 'UI/UX dizayn', category: 'Dizayn' },
      profiles: { id: mockUser.id, full_name: 'Fidan Məmmədova', avatar_url: null },
    },
  ],
  skills: [
    { id: 11, name: 'React Development', category: 'Proqramlaşdırma' },
    { id: 12, name: 'Python', category: 'Proqramlaşdırma' },
    { id: 13, name: 'UI/UX dizayn', category: 'Dizayn' },
  ],
  credit_transactions: [
    { id: 1, type: 'lesson_earned', amount: 24, created_at: '2026-11-20T10:00:00Z' },
    { id: 2, type: 'lesson_spent', amount: -18, created_at: '2026-12-01T10:00:00Z' },
    { id: 3, type: 'signup_bonus', amount: 3, created_at: '2026-11-10T09:00:00Z' },
    { id: 4, type: 'lesson_earned', amount: 12, created_at: '2026-12-03T15:00:00Z' },
    { id: 5, type: 'lesson_spent', amount: -6, created_at: '2026-12-02T11:00:00Z' },
  ],
  subscription_plans: [
    { key: 'free', name: 'Freemium', price_azn: 0, monthly_bonus: 0, skill_limit: 1, description: 'Başlanğıc' },
    { key: 'go', name: 'Premium', price_azn: 12, monthly_bonus: 6, skill_limit: 2, description: 'Hər ay +6 saat' },
    { key: 'plus', name: 'Premium Plus', price_azn: 20, monthly_bonus: 12, skill_limit: 5, description: 'Hər ay +12 saat' },
  ],
  lesson_requests: {
    completedCount: 12,
    list: [
      {
        id: 9001,
        requester_id: 'a0000000-0000-4000-8000-000000000001',
        teacher_id: 'u2-0000-0000',
        duration_hours: 2,
        scheduled_at: new Date(Date.now() + 36 * 3600 * 1000).toISOString(),
        completed_at: null,
        status: 'accepted',
        requester: { id: mockUser.id, full_name: 'Fidan Məmmədova', avatar_url: null },
        teacher: { id: 'u2-0000-0000', full_name: 'Lalə Əliyeva', avatar_url: null },
        skill: { id: 11, name: 'React Development', category: 'Proqramlaşdırma' },
      },
      {
        id: 9002,
        requester_id: 'a0000000-0000-4000-8000-000000000001',
        teacher_id: 'u3-0000-0000',
        duration_hours: 1,
        scheduled_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
        completed_at: new Date(Date.now() - 47 * 3600 * 1000).toISOString(),
        status: 'completed',
        requester: { id: mockUser.id, full_name: 'Fidan Məmmədova', avatar_url: null },
        teacher: { id: 'u3-0000-0000', full_name: 'Elvin Kərimov', avatar_url: null },
        skill: { id: 12, name: 'Python', category: 'Proqramlaşdırma' },
      },
      {
        id: 9003,
        requester_id: 'a0000000-0000-4000-8000-000000000001',
        teacher_id: 'u2-0000-0000',
        duration_hours: 1,
        scheduled_at: new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString(),
        completed_at: new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString(),
        status: 'completed',
        requester: { id: mockUser.id, full_name: 'Fidan Məmmədova', avatar_url: null },
        teacher: { id: 'u2-0000-0000', full_name: 'Lalə Əliyeva', avatar_url: null },
        skill: { id: 11, name: 'React Development', category: 'Proqramlaşdırma' },
      },
    ],
  },
  reviews: [
    {
      id: 201,
      lesson_request_id: 9002,
      reviewer_id: mockUser.id,
      rating: 5,
      comment: 'Əla izah edir',
      created_at: '2026-11-01T10:00:00Z',
      reviewer: { id: 'u2', full_name: 'Lalə Əliyeva', avatar_url: null },
      skill: { id: 11, name: 'React Development' },
    },
    {
      id: 202,
      lesson_request_id: 9010,
      reviewer_id: 'u9-0000-0000',
      rating: 4,
      comment: 'Çox faydalı seans idi',
      created_at: '2026-10-20T10:00:00Z',
      reviewer: { id: 'u3', full_name: 'Elvin Kərimov', avatar_url: null },
      skill: { id: 12, name: 'Python' },
    },
  ],
  // /notifications səhifəsi üçün (UX #4) — 1 oxunmamış + 2 oxunmuş
  notifications: [
    {
      id: 301,
      user_id: mockUser.id,
      lesson_request_id: 9001,
      actor_id: 'u2-0000-0000',
      type: 'lesson_accepted',
      is_read: false,
      created_at: new Date(Date.now() - 25 * 60000).toISOString(),
      actor: { full_name: 'Lalə Əliyeva' },
    },
    {
      id: 302,
      user_id: mockUser.id,
      lesson_request_id: 9001,
      actor_id: null,
      type: 'lesson_reminder_24h',
      is_read: true,
      created_at: new Date(Date.now() - 3 * 3600000).toISOString(),
      actor: null,
    },
    {
      id: 303,
      user_id: mockUser.id,
      lesson_request_id: null,
      actor_id: null,
      type: 'achievement_earned',
      is_read: true,
      created_at: new Date(Date.now() - 2 * 24 * 3600000).toISOString(),
      actor: null,
    },
  ],
}

// Testlər üçün tutulan son yazılar
export const captured = {
  profileUpdate: null as Row | null,
  lastOldPassword: null as string | null,
  lastResetEmail: null as string | null,
}

// ---- YENİ FUNKSİYALAR ÜÇÜN MOCK DATA (security/legal/UX phase) ----
const userFeedbackRows = [
  {
    id: 1,
    user_id: 'u2-0000-0000-0000-000000000002',
    rating: 5,
    comment: 'Platforma sayəsində gitara öyrəndim, kredit sistemi əladır!',
    status: 'published',
    hidden_reason: null,
    created_at: '2026-12-18T10:00:00Z',
    author: { id: 'u2', full_name: 'Lalə Əliyeva', avatar_url: null },
  },
  {
    id: 2,
    user_id: 'u3-0000-0000-0000-000000000003',
    rating: 4,
    comment: 'Dərs otaqları rahatdır, rəylər kömək edir.',
    status: 'published',
    hidden_reason: null,
    created_at: '2026-12-19T12:30:00Z',
    author: { id: 'u3', full_name: 'Elvin Kərimov', avatar_url: null },
  },
]

// user_phones: BOŞ → telefon qapısı banneri görünür (smoke test üçün)
const userPhoneRows: Row[] = []

const documentConsentRows: Row[] = [
  { user_id: mockUser.id, document_type: 'terms', document_version: '1.1', consent_status: 'accepted' },
  { user_id: mockUser.id, document_type: 'privacy', document_version: '1.1', consent_status: 'accepted' },
  { user_id: mockUser.id, document_type: 'community_guidelines', document_version: '1.0', consent_status: 'accepted' },
]

// classroom_acknowledgments: BOŞ → dərs otağı xəbərdarlığı görünür
const classroomAckRows: Row[] = []

const lessonMaterialsRows: Row[] = [
  {
    id: 9001,
    lesson_request_id: 9010,
    author_id: 'a0000000-0000-4000-8000-000000000001',
    kind: 'note',
    title: 'Dərs qeydləri',
    content: 'React hooks əsasları',
    url: null,
    homework_done: false,
    file_path: null,
    file_name: null,
    file_size: null,
    file_mime: null,
    created_at: '2026-12-15T09:00:00Z',
  },
  {
    id: 9002,
    lesson_request_id: 9010,
    author_id: 'a0000000-0000-4000-8000-000000000001',
    kind: 'pdf',
    title: 'Prezentasiya',
    content: '',
    url: null,
    homework_done: false,
    file_path: '9010/9002.pdf',
    file_name: 'react-essentials.pdf',
    file_size: 1048576,
    file_mime: 'application/pdf',
    created_at: '2026-12-15T09:05:00Z',
  },
]

const sensitiveAccessLogRows: Row[] = []

function tableResult(table: string): MockResult {
  switch (table) {
    case 'profiles':
      return { data: DB.profiles, error: null }
    case 'user_skills':
      return { data: DB.user_skills, error: null }
    case 'skills':
      return { data: DB.skills, error: null }
    case 'credit_transactions':
      return { data: DB.credit_transactions, error: null }
    case 'reviews':
      return { data: DB.reviews, error: null }
    case 'lesson_requests':
      return { data: DB.lesson_requests.list, error: null }
    case 'subscription_plans':
      return { data: DB.subscription_plans, error: null }
    case 'notifications':
      return { data: DB.notifications, error: null }
    // ---- yeni cədvəllər (security/legal/UX phase) ----
    case 'user_phones':
      return { data: userPhoneRows, error: null }
    case 'user_feedback':
      return { data: userFeedbackRows, error: null }
    case 'document_consents':
      return { data: documentConsentRows, error: null }
    case 'classroom_acknowledgments':
      return { data: classroomAckRows, error: null }
    case 'lesson_materials':
      return { data: lessonMaterialsRows, error: null }
    case 'feedback_reports':
      return { data: [], error: null }
    case 'sensitive_access_log':
      return { data: sensitiveAccessLogRows, error: null }
    case 'cookie_consents':
      return { data: [], error: null }
    default:
      return { data: [], error: null }
  }
}

// Chainable query builder — eq/order/limit/or/in/single kimi bütün metodlar
// özünü qaytarır, await ediləndə hazır nəticəni resolve edir
function makeQuery(table: string, result: MockResult): unknown {
  const api: Record<PropertyKey, unknown> = {
    single: () => {
      const d = result.data
      return makeQuery(table, {
        data: Array.isArray(d) ? (d[0] ?? null) : d,
        error: null,
      })
    },
    maybeSingle: () => {
      const d = result.data
      return makeQuery(table, {
        data: Array.isArray(d) ? (d[0] ?? null) : d,
        error: null,
      })
    },
    select: (...args: unknown[]) => {
      const opts = args[1]
      if (
        table === 'lesson_requests' &&
        opts &&
        typeof opts === 'object' &&
        ('head' in (opts as Row) || 'count' in (opts as Row))
      ) {
        // head:true + count:'exact' sorğusu üçün count qaytar
        return makeQuery(table, {
          data: null,
          error: null,
          count: DB.lesson_requests.completedCount,
        } as unknown as MockResult)
      }
      return proxy
    },
    update: (patch: Row) => {
      if (table === 'profiles') captured.profileUpdate = patch
      return proxy
    },
  }

  const proxy = new Proxy(api, {
    get(target, prop: string | symbol) {
      if (prop in target) return target[prop]

      if (prop === 'then') {
        return (
          onFulfilled?: ((value: MockResult) => unknown) | null,
          onRejected?: ((reason: unknown) => unknown) | null
        ) => Promise.resolve(result).then(onFulfilled, onRejected)
      }

      if (prop === 'catch') {
        return (onRejected?: (reason: unknown) => unknown) =>
          Promise.resolve(result).catch(onRejected)
      }

      if (prop === 'finally') {
        return (onFinally?: (() => void) | null) =>
          Promise.resolve(result).finally(onFinally)
      }

      if (prop === Symbol.toStringTag) return 'Promise'

      // eq, order, limit, or, in, single, maybeSingle, range, insert, delete...
      return () => proxy
    },
  })

  return proxy
}

// Smoke-test üçün anonim rejim: sessionStorage 'smoke-anon' = '1' → sessiya yoxdur
// (ana səhifə, qeydiyyat səhifəsi və cookie banner-in qonaq görünüşünü test etmək üçün)
function smokeAnon(): boolean {
  try {
    return sessionStorage.getItem('smoke-anon') === '1'
  } catch {
    return false
  }
}

const auth = {
  getSession: async () => ({
    data: smokeAnon() ? { session: null } : { session: { user: mockUser, access_token: 'mock-token' } },
    error: null,
  }),
  onAuthStateChange: () => ({
    data: { subscription: { unsubscribe: () => {} } },
  }),
  signInWithPassword: async (opts: { email: string; password: string }) => {
    captured.lastOldPassword = opts.password
    if (opts.password === 'correctOld123') {
      return { data: { user: mockUser }, error: null }
    }
    return {
      data: { user: null },
      error: {
        code: 'invalid_credentials',
        message: 'Invalid login credentials',
        status: 400,
      },
    }
  },
  updateUser: async () => ({ data: { user: mockUser }, error: null }),
  resetPasswordForEmail: async (email: string) => {
    captured.lastResetEmail = email
    return {
      data: {},
      error: {
        code: 'over_email_send_rate_limit',
        message: 'Email rate limit exceeded',
        status: 429,
      },
    }
  },
  verifyOtp: async () => ({ data: {}, error: null }),
  signOut: async () => ({ error: null }),
}

const supabaseMock = {
  auth,
  from: (table: string) => makeQuery(table, tableResult(table)),
  // Bildiriş sistemi və digər RPC-lər üçün no-op rpc
  rpc: async (fn?: string, args?: Row) => {
    // AD MODERASİYASI smoke mock-u (migrasiya 45_name_moderation.sql):
    // qəbahətli/rəqəmli test adları rədd, digərləri təsdiqlənir
    // (precheck_display_name = validate_display_name + qalıcı rədd auditi)
    if (fn === 'validate_display_name' || fn === 'precheck_display_name') {
      const name = String(args?.p_name ?? '').toLowerCase()
      const banned = ['siktir', 'nigger', 'sik ', 'amk', 'donuz', 'user123', 'spam.com']
      if (banned.some(b => name.includes(b))) {
        return {
          data: {
            status: 'rejected',
            reason: 'moderation:profanity:az_tr:sik',
            category: 'profanity',
          },
          error: null,
        }
      }
      if (/[0-9]/.test(name)) {
        return {
          data: { status: 'rejected', reason: 'format:chars', category: 'format' },
          error: null,
        }
      }
      return { data: { status: 'approved', reason: null, category: null }, error: null }
    }
    // Dərs otağı smoke axını (UX #5 — Daily test provayderi daxil)
    if (fn === 'ensure_lesson_room') {
      return { data: 'of-course-9001-smoke-room', error: null }
    }
    if (fn === 'get_lesson_timing') {
      return {
        data: [
          {
            status: 'accepted',
            lesson_started_at: new Date().toISOString(),
            lesson_ended_at: null,
            duration_hours: 2,
            elapsed_seconds: 300,
            remaining_seconds: 6900,
          },
        ],
        error: null,
      }
    }
    if (fn === 'get_attendance_confirmations') {
      return { data: [], error: null }
    }
    if (fn === 'get_platform_stats') {
      return {
        data: {
          users_total: 12,
          users_suspended: 1,
          users_verified: 4,
          signups_last_30d: 5,
          lessons_total: 26,
          lessons_pending: 3,
          lessons_accepted: 4,
          lessons_completed: 17,
          lessons_cancelled: 2,
          lessons_pending_review: 1,
          credits_granted: 120,
          credits_spent: 84,
          credits_in_circulation: 36,
          reports_open: 2,
          proposals_pending: 1,
          plans_breakdown: { free: 8, go: 3, plus: 1 },
          top_skills: [
            { name: 'React Development', category: 'Proqramlaşdırma', teachers: 4 },
            { name: 'Python', category: 'Proqramlaşdırma', teachers: 3 },
          ],
          top_events_30d: [
            { event: 'skill_search', count: 58 },
            { event: 'lesson_request', count: 22 },
          ],
          generated_at: '2026-12-04 13:00',
        },
        error: null,
      }
    }
    // ---- yeni RPC-lər (security/legal/UX phase) ----
    if (fn === 'get_feedback_stats') {
      return {
        data: [{ avg_rating: 4.5, total: 2, per_star: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 1 } }],
        error: null,
      }
    }
    if (fn === 'admin_get_feedback') {
      return {
        data: userFeedbackRows.map(r => ({
          id: r.id,
          user_id: r.user_id,
          author_name: (r.author as { full_name: string }).full_name,
          rating: r.rating,
          comment: r.comment,
          status: r.status,
          hidden_reason: r.hidden_reason,
          created_at: r.created_at,
          updated_at: r.created_at,
          report_count: 0,
        })),
        error: null,
      }
    }
    if (fn === 'get_sensitive_access_log') {
      return { data: sensitiveAccessLogRows, error: null }
    }
    if (fn === 'admin_view_user_phone') {
      sensitiveAccessLogRows.push({
        id: sensitiveAccessLogRows.length + 1,
        admin_name: 'Fidan Məmmədova',
        target_name: 'Lalə Əliyeva',
        access_type: 'phone_view',
        reason: 'security_incident',
        note: null,
        created_at: new Date().toISOString(),
      })
      return { data: '+994501234567', error: null }
    }
    if (fn === 'ensure_lesson_room') {
      return { data: 'of-course-9001-smoke', error: null }
    }
    if (fn === 'get_lesson_timing') {
      return {
        data: [{ remaining_seconds: 3600, lesson_started_at: null, status: 'accepted' }],
        error: null,
      }
    }
    return { data: null, error: null }
  },
  // Realtime channel mock — chainable .on().subscribe()
  channel: () => {
    const channel = {
      on: () => channel,
      subscribe: (cb?: (status: string) => void) => {
        void cb?.('SUBSCRIBED')
        return channel
      },
    }
    return channel
  },
  removeChannel: async () => 'ok',
  functions: { invoke: async () => ({ data: null, error: null }) },
  storage: {
    from: () => ({
      upload: async () => ({ data: null, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
      remove: async () => ({ data: null, error: null }),
      createSignedUrl: async (path: string) => ({
        data: { signedUrl: `blob:mock-signed-${encodeURIComponent(path)}` , path },
        error: null,
      }),
    }),
  },
} as unknown as SupabaseClient

export const supabase = supabaseMock
