
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import LessonMaterials from '../components/LessonMaterials'
import CrowAvatar from '../components/CrowAvatar'
import { formatDMY, formatTimeHM, formatTimeRange } from '../lib/azDate'
import { downloadIcs, openGoogleCalendar } from '../lib/calendarExport'
import { skillName } from '../lib/skillI18n'
import DatePicker from '../components/DatePicker'
import { dayRange } from '../lib/dateFilter'
import { fmtDuration } from '../lib/duration'
import { dbErrorText } from '../lib/formValidation'
import {
  moderationPendingMessage,
  moderationRejectedMessage,
  precheckModeration,
} from '../lib/moderationClient'

/**
 * Seanslarım — planlaşdırılan və tamamlanan dərs SEANSLARI.
 * İnkişaf Planı II.4: tamamlanmış dərslərdən sonra 5 ulduzlu qiymətləndirmə + rəy.
 * İnkişaf Planı V.4: təhlükəsiz ünsiyyət — şikayət göndərmək imkanı.
 *
 * Ağıllı dərs idarəetməsi (Feature 1) əlavələri:
 *  - Tarixçə tabı: tamamlanan + ləğv edilmiş seanslar, status/rol pil filtrləri
 *    + dərsə bağlı kredit əməliyyatları + rəy göstəricisi
 *  - Materiallar modalı (dərs qeydləri, linklər, ev tapşırıqları, xülasə)
 *  - İştirak təsdiqi (hər iki tərəf öz iştirakını təsdiqləyir)
 */

type SessionRow = {
  id: number
  requester_id: string
  teacher_id: string
  duration_hours: number
  scheduled_at: string | null
  completed_at: string | null
  status: 'pending' | 'accepted' | 'completed' | 'cancelled'
  /** Migrasiya 51: sınaq dərsi (0.5 kredit / 30 dəq) */
  is_trial: boolean
  /** Migrasiya 51: kredit qorunması vəziyyəti */
  escrow_status: 'none' | 'held' | 'released' | 'refunded'
  requester: {
    id: string
    full_name: string
    avatar_url: string | null
  } | null
  teacher: {
    id: string
    full_name: string
    avatar_url: string | null
  } | null
  skill: {
    id: number
    name: string
    category: string
  } | null
}

type HistoryStatus = 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled' | 'pending_review'

type HistoryRow = {
  id: number
  requester_id: string
  teacher_id: string
  duration_hours: number
  scheduled_at: string | null
  completed_at: string | null
  created_at: string
  status: HistoryStatus
  is_trial: boolean
  escrow_status: 'none' | 'held' | 'released' | 'refunded'
  requester: { id: string; full_name: string; avatar_url: string | null } | null
  teacher: { id: string; full_name: string; avatar_url: string | null } | null
  skill: { id: number; name: string; category: string } | null
}

type CreditTx = {
  id: number
  lesson_request_id: number | null
  amount: number
  type: string
}

type AttendanceConf = {
  user_id: string
  confirmed_at: string
}

type MyReview = {
  lesson_request_id: number
  rating: number
  comment: string | null
}

type DashboardGroupRow = {
  id: string
  lesson_type: 'group'
  teacher_id: string
  teacher_name: string | null
  teacher_avatar: string | null
  title: string
  category: string
  skill_name: string
  difficulty: string
  language: string
  duration_hours: number
  scheduled_at: string
  registration_deadline: string
  min_participants: number
  max_participants: number
  credit_cost: number
  status: 'draft' | 'open' | 'waiting_for_participants' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled'
  participant_count: number
  waitlist_count: number
  myRelation: 'teacher' | 'participant' | 'waitlist'
  myParticipantStatus?: string
}

type DashboardFilter = 'all' | 'individual' | 'group' | 'upcoming' | 'completed' | 'cancelled'

const REPORT_REASONS = [
  'spam',
  'fake_account',
  'harassment',
  'inappropriate_content',
  'scam',
  'off_platform_payment',
  'other',
] as const

// Supabase sorğu helper-i (setState yoxdur — komponent xaricində təmiz funksiya)
function fetchSessions(userId: string) {
  return supabase
    .from('lesson_requests')
    .select(`
      id,
      requester_id,
      teacher_id,
      duration_hours,
      scheduled_at,
      completed_at,
      status,
      is_trial,
      escrow_status,
      requester:profiles!lesson_requests_requester_id_fkey (
        id,
        full_name,
        avatar_url
      ),
      teacher:profiles!lesson_requests_teacher_id_fkey (
        id,
        full_name,
        avatar_url
      ),
      skill:skills (
        id,
        name,
        category
      )
    `)
    .or(`requester_id.eq.${userId},teacher_id.eq.${userId}`)
    .in('status', ['pending', 'accepted', 'completed', 'cancelled'])
    .order('created_at', { ascending: false })
}

// Tarixçə — BÜTÜN statuslar
function fetchHistory(userId: string) {
  return supabase
    .from('lesson_requests')
    .select(`
      id,
      requester_id,
      teacher_id,
      duration_hours,
      scheduled_at,
      completed_at,
      created_at,
      status,
      is_trial,
      escrow_status,
      requester:profiles!lesson_requests_requester_id_fkey (
        id,
        full_name,
        avatar_url
      ),
      teacher:profiles!lesson_requests_teacher_id_fkey (
        id,
        full_name,
        avatar_url
      ),
      skill:skills (
        id,
        name,
        category
      )
    `)
    .or(`requester_id.eq.${userId},teacher_id.eq.${userId}`)
    .order('created_at', { ascending: false })
}

// Tək tarix filtri üçün GG.AA.İİİİ formatı (Feature 7)
function formatFilterDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${d.getFullYear()}`
}

function Sessions() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()


  const [view, setView] = useState<'sessions' | 'history'>('sessions')
  const [dashFilter, setDashFilter] = useState<DashboardFilter>('all')

  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [myGroups, setMyGroups] = useState<DashboardGroupRow[]>([])
  const [myReviews, setMyReviews] = useState<Map<number, MyReview>>(new Map())
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [noticeMessage, setNoticeMessage] = useState('')

  // "Kalendara əlavə et" menyusu — hansı kartda açıqdır
  const [calendarMenuId, setCalendarMenuId] = useState<number | null>(null)
  // "Linki kopyala" — 2 saniyə "Kopyalandı ✓" göstərilən kart
  const [copiedId, setCopiedId] = useState<number | null>(null)

  // İştirak təsdiqi — dərs ID → təsdiq siyahısı
  const [attendance, setAttendance] = useState<Map<number, AttendanceConf[]>>(new Map())
  const [confirmingId, setConfirmingId] = useState<number | null>(null)

  // Tək tarix filtri (Feature 7) — GG.AA.İİİİ, hər iki tabda görünür
  const [dateFilter, setDateFilter] = useState<Date | null>(null)

  // Tarixçə
  const [historyRows, setHistoryRows] = useState<HistoryRow[] | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [creditTx, setCreditTx] = useState<Map<number, CreditTx[]>>(new Map())
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'completed' | 'cancelled'>('all')
  const [historyRoleFilter, setHistoryRoleFilter] = useState<'all' | 'teacher' | 'student'>('all')
  const [historyError, setHistoryError] = useState('')

  // Materiallar modalı — dərs sətri (SessionRow və ya HistoryRow)
  const [materialsTarget, setMaterialsTarget] = useState<{
    id: number
    teacher_id: string
    requester_id: string
    skillName: string
  } | null>(null)

  // Rəy modalı vəziyyəti
  const [reviewTarget, setReviewTarget] = useState<SessionRow | null>(null)
  const [reviewRating, setReviewRating] = useState(0)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const [reviewDone, setReviewDone] = useState(false)
  // Server trigger-in qərarı (modalın təşəkkür mətni buna görə dəyişir)
  const [reviewModeration, setReviewModeration] = useState<'approved' | 'pending_review' | 'rejected'>('approved')

  // Şikayət modalı vəziyyəti
  const [reportTarget, setReportTarget] = useState<SessionRow | null>(null)
  const [reportReason, setReportReason] = useState<string>('other')
  const [reportText, setReportText] = useState('')
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState('')
  const [reportOk, setReportOk] = useState(false)

  // Əməliyyat gedən kart (kilidləmə üçün)
  const [processingId, setProcessingId] = useState<number | null>(null)

  // "İndi" vaxtı — render daxilində Date.now() çağırılmaması üçün effect-də yazılır
  // (React Compiler purity qaydası) və 60 san.-də bir yenilənir
  const [nowTs, setNowTs] = useState(0)

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNowTs(Date.now()))
    const timer = setInterval(() => setNowTs(Date.now()), 60_000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(timer)
    }
  }, [])

  // react.dev tövsiyəsi: fetch funksiyası effect daxilində,
  // bütün setState çağırışları await-dən SONRA olur
  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function loadSessions() {
      const [{ data, error }, { data: pRows }, { data: wRows }, { data: allGroupCards }] = await Promise.all([
        fetchSessions(userId),
        supabase
          .from('group_participants')
          .select('group_lesson_id, status')
          .eq('user_id', userId)
          .neq('status', 'withdrawn'),
        supabase
          .from('group_waitlist')
          .select('group_lesson_id')
          .eq('user_id', userId),
        supabase
          .from('group_lesson_cards')
          .select('*')
          .order('scheduled_at', { ascending: true })
          .limit(200),
      ])

      if (ignore) return

      if (error) {
        setPageError(dbErrorText(error, t))
        setLoading(false)
        return
      }

      const rows = ((data ?? []) as unknown) as SessionRow[]
      setSessions(rows)

      const partMap = new Map<string, string>()
      for (const p of (pRows ?? []) as { group_lesson_id: string; status: string }[]) {
        partMap.set(p.group_lesson_id, p.status)
      }
      const waitSet = new Set<string>(
        ((wRows ?? []) as { group_lesson_id: string }[]).map(w => w.group_lesson_id)
      )

      const relatedGroups: DashboardGroupRow[] = []
      for (const g of ((allGroupCards ?? []) as unknown) as Omit<DashboardGroupRow, 'myRelation'>[]) {
        if (g.teacher_id === userId) {
          relatedGroups.push({ ...g, myRelation: 'teacher' })
        } else if (partMap.has(g.id)) {
          relatedGroups.push({
            ...g,
            myRelation: 'participant',
            myParticipantStatus: partMap.get(g.id),
          })
        } else if (waitSet.has(g.id)) {
          relatedGroups.push({ ...g, myRelation: 'waitlist' })
        }
      }
      setMyGroups(relatedGroups)

      // Öz yazdığım rəylər (tamamlanmış dərslər üçün "Qiymətləndir" düyməsinin vəziyyəti)
      const completedIds = rows
        .filter(r => r.status === 'completed')
        .map(r => r.id)

      if (completedIds.length > 0) {
        const { data: reviews, error: revError } = await supabase
          .from('reviews')
          .select('lesson_request_id, rating, comment')
          .eq('reviewer_id', userId)
          .in('lesson_request_id', completedIds)

        if (ignore) return

        if (!revError && reviews) {
          const map = new Map<number, MyReview>()
          for (const r of reviews as MyReview[]) map.set(r.lesson_request_id, r)
          setMyReviews(map)
        }
      }

      // İştirak təsdiqləri — yalnız planlaşdırılan (accepted) dərslər üçün
      const upcomingIds = rows
        .filter(r => r.status === 'accepted')
        .map(r => r.id)

      const attMap = new Map<number, AttendanceConf[]>()
      for (const id of upcomingIds) {
        const { data: confs } = await supabase.rpc('get_attendance_confirmations', {
          p_request_id: id,
        })
        if (ignore) return
        if (confs) attMap.set(id, confs as AttendanceConf[])
      }
      setAttendance(attMap)

      setLoading(false)
    }

    void loadSessions()

    return () => {
      ignore = true
    }
  }, [user])

  // Tarixçə tabı ilk dəfə açılanda yüklə (lazy — lazımsız sorğu yoxdur)
  useEffect(() => {
    if (!user || view !== 'history' || historyRows !== null) return

    let ignore = false
    const userId = user.id

    async function loadHistory() {
      setHistoryLoading(true)
      setHistoryError('')

      const [{ data: rows, error: histError }, { data: txs, error: txError }] =
        await Promise.all([fetchHistory(userId), loadCreditTx(userId)])

      if (ignore) return

      if (histError) {
        setHistoryError(histError.message)
        setHistoryLoading(false)
        return
      }

      setHistoryRows(((rows ?? []) as unknown) as HistoryRow[])

      if (!txError && txs) {
        const map = new Map<number, CreditTx[]>()
        for (const tx of txs as CreditTx[]) {
          if (tx.lesson_request_id === null) continue
          const list = map.get(tx.lesson_request_id) ?? []
          list.push(tx)
          map.set(tx.lesson_request_id, list)
        }
        setCreditTx(map)
      }

      setHistoryLoading(false)
    }

    async function loadCreditTx(userId: string) {
      return supabase
        .from('credit_transactions')
        .select('id, lesson_request_id, amount, type')
        .eq('user_id', userId)
        .not('lesson_request_id', 'is', null)
    }

    void loadHistory()

    return () => {
      ignore = true
    }
  }, [user, view, historyRows])

  // "Kopyalandı ✓" 2 saniyə sonra yox olsun
  useEffect(() => {
    if (copiedId === null) return
    const timer = window.setTimeout(() => setCopiedId(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copiedId])

  const showIndividual = dashFilter === 'all' || dashFilter === 'individual' || dashFilter === 'upcoming' || dashFilter === 'completed' || dashFilter === 'cancelled'
  const showGroup = dashFilter === 'all' || dashFilter === 'group' || dashFilter === 'upcoming' || dashFilter === 'completed' || dashFilter === 'cancelled'

  const upcoming = showIndividual && dashFilter !== 'completed' && dashFilter !== 'cancelled'
    ? sessions
        .filter(session => (session.status === 'pending' || session.status === 'accepted') && matchesDateFilter(session))
        .sort((a, b) => {
          if (!a.scheduled_at) return 1
          if (!b.scheduled_at) return -1
          return a.scheduled_at.localeCompare(b.scheduled_at)
        })
    : []

  const past = showIndividual && dashFilter !== 'upcoming' && dashFilter !== 'cancelled'
    ? sessions.filter(session => session.status === 'completed' && matchesDateFilter(session))
    : []

  const cancelledIndividual = showIndividual && dashFilter === 'cancelled'
    ? sessions.filter(session => session.status === 'cancelled' && matchesDateFilter(session))
    : []

  const activeGroups = showGroup
    ? myGroups.filter(g => matchesDateFilter({ scheduled_at: g.scheduled_at, completed_at: null }))
    : []

  const upcomingGroups = dashFilter !== 'completed' && dashFilter !== 'cancelled'
    ? activeGroups.filter(
        g =>
          g.myRelation !== 'waitlist' &&
          (g.status === 'open' || g.status === 'confirmed' || g.status === 'in_progress' || g.status === 'draft')
      )
    : []

  const waitingGroups = dashFilter !== 'completed' && dashFilter !== 'cancelled'
    ? activeGroups.filter(g => g.myRelation !== 'waitlist' && g.status === 'waiting_for_participants')
    : []

  const waitlistGroups = dashFilter !== 'completed' && dashFilter !== 'cancelled'
    ? activeGroups.filter(g => g.myRelation === 'waitlist' && g.status !== 'cancelled' && g.status !== 'completed')
    : []

  const completedGroups = dashFilter !== 'upcoming' && dashFilter !== 'cancelled'
    ? activeGroups.filter(g => g.myRelation !== 'waitlist' && g.status === 'completed')
    : []

  const cancelledGroups = dashFilter === 'cancelled'
    ? activeGroups.filter(g => g.status === 'cancelled')
    : []

  // Növbəti seans — sidebar üçün
  const nextSession = useMemo(() => {
    const now = nowTs || 0
    return (
      sessions
        .filter(
          s =>
            s.status === 'accepted' &&
            s.scheduled_at &&
            new Date(s.scheduled_at).getTime() >= now - 60 * 60 * 1000
        )
        .sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''))[0] ?? null
    )
  }, [sessions, nowTs])

  /* Tək tarix filtrinə uyğunluq — LOKAL gün aralığı ilə (saat qurşağı düzgün) */
  function matchesDateFilter(row: { scheduled_at: string | null; completed_at: string | null }) {
    if (!dateFilter) return true
    const ts = row.scheduled_at ?? row.completed_at
    if (!ts) return false
    const { start, end } = dayRange(dateFilter)
    const d = new Date(ts)
    return d >= start && d < end
  }

  // "Bu ay" statistikası — tamamlanan seanslar üzrə
  const monthStats = useMemo(() => {
    const now = new Date()
    let completedCount = 0
    let taughtHours = 0
    let learnedHours = 0

    for (const s of sessions) {
      if (s.status !== 'completed') continue
      const ref = s.completed_at ?? s.scheduled_at
      if (!ref) continue
      const d = new Date(ref)
      if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) continue

      completedCount += 1
      if (s.teacher_id === user?.id) taughtHours += s.duration_hours
      if (s.requester_id === user?.id) learnedHours += s.duration_hours
    }

    for (const g of myGroups) {
      if (g.status !== 'completed' || g.myRelation === 'waitlist') continue
      const d = new Date(g.scheduled_at)
      if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) continue
      if (g.myRelation === 'teacher') {
        completedCount += 1
        taughtHours += g.duration_hours
      } else if (g.myParticipantStatus === 'attended') {
        completedCount += 1
        learnedHours += g.duration_hours
      }
    }

    return { completedCount, taughtHours, learnedHours }
  }, [sessions, myGroups, user])

  // Tarixçə filtrləri: yalnız tamamlanan + ləğv edilmiş sətirlər göstərilir
  const filteredHistory = (historyRows ?? []).filter(row => {
    if (row.status !== 'completed' && row.status !== 'cancelled') return false
    if (historyStatusFilter !== 'all' && row.status !== historyStatusFilter) return false
    if (historyRoleFilter === 'teacher' && row.teacher_id !== user?.id) return false
    if (historyRoleFilter === 'student' && row.requester_id !== user?.id) return false
    if (!matchesDateFilter(row)) return false
    return true
  })

  function getOtherPerson(session: {
    teacher_id: string
    requester_id: string
    requester: { full_name: string; avatar_url: string | null } | null
    teacher: { full_name: string; avatar_url: string | null } | null
  }) {
    return session.teacher_id === user?.id
      ? session.requester
      : session.teacher
  }

  function isUserTeacher(session: { teacher_id: string }) {
    return session.teacher_id === user?.id
  }

  async function refreshAttendance(requestId: number) {
    const { data: confs } = await supabase.rpc('get_attendance_confirmations', {
      p_request_id: requestId,
    })
    if (confs) {
      setAttendance(prev => {
        const next = new Map(prev)
        next.set(requestId, confs as AttendanceConf[])
        return next
      })
    }
  }

  async function confirmAttendance(requestId: number) {
    if (confirmingId !== null) return

    setConfirmingId(requestId)

    const { error } = await supabase.rpc('confirm_attendance', {
      p_request_id: requestId,
    })

    setConfirmingId(null)

    if (error) {
      setPageError(dbErrorText(error, t))
      return
    }

    void refreshAttendance(requestId)
  }

  /* Gözləyir statusda cavab (müəllim) — Requests səhifəsi ilə eyni RPC */
  async function respondToSession(requestId: number, accept: boolean) {
    if (processingId !== null) return

    setProcessingId(requestId)
    setPageError('')

    try {
      const { error } = await supabase.rpc('respond_to_request', {
        p_request_id: requestId,
        p_accept: accept,
      })

      if (error) {
        setPageError(dbErrorText(error, t))
      } else {
        await reloadSessions()
      }
    } finally {
      setProcessingId(null)
    }
  }

  /* Seansın ləğvi — Requests səhifəsi ilə eyni RPC */
  async function cancelSession(requestId: number) {
    if (processingId !== null) return

    const confirmed = window.confirm(t('requests.confirmCancel'))
    if (!confirmed) return

    setProcessingId(requestId)
    setPageError('')

    try {
      const { error } = await supabase.rpc('cancel_request', {
        p_request_id: requestId,
      })

      if (error) {
        setPageError(dbErrorText(error, t))
      } else {
        await reloadSessions()
      }
    } finally {
      setProcessingId(null)
    }
  }

  async function reloadSessions() {
    if (!user) return
    const { data } = await fetchSessions(user.id)
    setSessions(((data ?? []) as unknown) as SessionRow[])
  }

  /**
   * "Seansı tamamla" — server avtomatik köçürməni yoxlayır:
   * kreditlər YALNIZ server tərəfindən (pg_cron) keçirilir, manual
   * köçürmə API-si təhlükəsizlik səbəbi ilə bağlıdır (SECURITY-AUDIT).
   * Düymə siyahını yeniləyir və istifadəçiyə izahat göstərir.
   */
  function handleCompleteCheck() {
    void reloadSessions()
    setNoticeMessage(t('liveLesson.waitingForServer'))
    window.setTimeout(() => setNoticeMessage(''), 6000)
  }

  async function submitReview() {
    if (!reviewTarget || !user) return
    if (reviewRating < 1) {
      setReviewError(t('sessions.review.needRating'))
      return
    }

    setReviewLoading(true)
    setReviewError('')

    // Önbaxış (UX): rədd ediləcək mətn bazaya yazılmadan lokalizə mesaj.
    // RPC xətası → null → davam: server trigger yenə mütləq qərar verir.
    const verdict = await precheckModeration(reviewComment)
    if (verdict?.status === 'rejected') {
      setReviewLoading(false)
      setReviewError(moderationRejectedMessage(verdict.reason, t))
      return
    }

    // .select() — BEFORE trigger moderation_status-u hesablayır; RETURNING dəqiq qərarı verir
    const { data, error } = await supabase
      .from('reviews')
      .insert({
        lesson_request_id: reviewTarget.id,
        reviewer_id: user.id,
        teacher_id: reviewTarget.teacher_id,
        rating: reviewRating,
        comment: reviewComment.trim() || null,
        skill_id: reviewTarget.skill?.id ?? null,
      })
      .select('moderation_status, moderation_reason')
      .maybeSingle()

    setReviewLoading(false)

    if (error) {
      // Cədvəl yoxdursa (03_reviews.sql işlədilməyibsə) başa düşülən mesaj
      if (error.code === '42P01' || error.message.includes('does not exist')) {
        setReviewError(t('sessions.review.tableMissing'))
      } else {
        setReviewError(t('sessions.review.saveError'))
      }
      return
    }

    const st = (data?.moderation_status ?? verdict?.status ?? 'approved') as
      'approved' | 'pending_review' | 'rejected'
    if (st === 'rejected') {
      // Trigger rədd etdi — rəy yayımlanmayacaq; formada lokalizə mesaj
      setReviewError(moderationRejectedMessage(data?.moderation_reason ?? null, t))
      return
    }

    setReviewModeration(st)
    setMyReviews(prev => {
      const next = new Map(prev)
      next.set(reviewTarget.id, {
        lesson_request_id: reviewTarget.id,
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      })
      return next
    })
    setReviewDone(true)
  }

  async function submitReport() {
    if (!reportTarget || !user) return

    setReportLoading(true)
    setReportError('')

    const { error } = await supabase.rpc('submit_report', {
      p_reported_id: reportTarget.teacher_id === user.id
        ? reportTarget.requester_id
        : reportTarget.teacher_id,
      p_reason: reportReason,
      p_description: reportText.trim() || null,
    })

    setReportLoading(false)

    if (error) {
      setReportError(error.message)
      return
    }

    setReportOk(true)
    setReportText('')
  }

  function renderStars(rating: number, interactive: boolean) {
    return (
      <div className="flex gap-1" role={interactive ? 'radiogroup' : undefined}>
        {[1, 2, 3, 4, 5].map(star => (
          <button
            key={star}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && setReviewRating(star)}
            className={`text-xl leading-none transition ${
              interactive ? 'hover:scale-110 cursor-pointer' : 'cursor-default'
            } ${star <= rating ? 'text-[var(--warning-text)]' : 'text-[var(--border)]'}`}
            aria-label={`${star} ★`}
          >
            ★
          </button>
        ))}
      </div>
    )
  }

  /* Görüş linki — dərs otağının tam URL-i */
  function roomUrl(id: number) {
    return `${window.location.origin}/lessons/${id}/room`
  }

  function copyRoomLink(id: number) {
    const url = roomUrl(id)
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(() => setCopiedId(id))
    } else {
      setCopiedId(id)
    }
  }

  /* Təqvimə əlavə (Google / .ics) — Təqvim səhifəsi ilə ortaq helper */
  function exportSession(event: SessionRow, way: 'google' | 'ics') {
    const other = getOtherPerson(event)
    const title = `${skillName(event.skill?.name ?? t('sessions.session'), t)}`
    const withWhom = t('calendar.exportWith', {
      role: isUserTeacher(event)
        ? t('sessions.roleStudent')
        : t('sessions.roleTeacher'),
      name: other?.full_name || t('sessions.user'),
    })

    if (way === 'google') openGoogleCalendar(event, title, withWhom)
    else downloadIcs(event, title, withWhom)

    setCalendarMenuId(null)
  }

  function renderAttendanceSection(session: SessionRow) {
    const confs = attendance.get(session.id) ?? []
    const myConfirmed = confs.some(c => c.user_id === user?.id)
    const otherConfirmed = confs.some(c => c.user_id !== user?.id)

    return (
      <div className="of-soft rounded-xl px-3 py-2.5">
        <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
          {t('sessions.attendance.title')}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--text-secondary)]">
          <span className={myConfirmed ? 'font-semibold text-[var(--success-text)]' : ''}>
            {myConfirmed ? `✓ ${t('sessions.attendance.youConfirmed')}` : `— ${t('sessions.attendance.youNotConfirmed')}`}
          </span>
          <span className={otherConfirmed ? 'font-semibold text-[var(--success-text)]' : ''}>
            {otherConfirmed
              ? `✓ ${t('sessions.attendance.otherConfirmed')}`
              : `— ${t('sessions.attendance.otherNotConfirmed')}`}
          </span>
        </div>
        {!myConfirmed && (
          <button
            onClick={() => void confirmAttendance(session.id)}
            disabled={confirmingId !== null}
            className="of-btn of-btn-outline-primary mt-2 h-8 px-3 text-[13px]"
          >
            {confirmingId === session.id ? t('common.loading') : t('sessions.attendance.confirmBtn')}
          </button>
        )}
      </div>
    )
  }

  /* Seans kartı — Seanslar tabı (gözləyir / təsdiqlənib / tamamlandı) */
  function renderSessionCard(session: SessionRow) {
    const other = getOtherPerson(session)
    const isTeacher = isUserTeacher(session)
    const role = isTeacher ? t('sessions.roleTeacher') : t('sessions.roleStudent')
    const otherRole = isTeacher ? t('sessions.roleStudent') : t('sessions.roleTeacher')

    const myReview = myReviews.get(session.id)
    // Rəy yalnız tələbə (sifarişçi) tərəfindən müəllimə yazılır (plan II.4)
    const canReview = session.status === 'completed' && !isTeacher

    const statusChip =
      session.status === 'pending'
        ? 'of-chip of-chip-warning'
        : session.status === 'accepted'
          ? 'of-chip of-chip-info'
          : 'of-chip of-chip-success'

    const statusKey =
      session.status === 'pending'
        ? 'requests.statusPending'
        : session.status === 'accepted'
          ? 'requests.statusAccepted'
          : 'requests.statusCompleted'

    /* Kredit təsiri — müəllim qazanır (↑), şagird xərcləyir (↓) */
    const creditText = isTeacher
      ? t('requests.creditEarned', { count: session.duration_hours })
      : t('requests.creditSpent', { count: session.duration_hours })
    const creditClass = isTeacher
      ? 'text-[var(--success-text)]'
      : 'text-[var(--text-primary)]'

    const schedule = session.scheduled_at
      ? {
          date: formatDMY(new Date(session.scheduled_at)),
          time: formatTimeRange(new Date(session.scheduled_at), session.duration_hours),
        }
      : null

    /* "Görüşə qoşul" — təsdiqlənmiş (accepted) seansda həmişə aktivdir
       (scheduled_at təyin edilmədikdə də iştirakçılar otağa girə bilməlidir) */
    const startMs = session.scheduled_at ? new Date(session.scheduled_at).getTime() : 0
    const joinEnabled = session.status === 'accepted'

    /* "Seansı tamamla" — seans bitmə vaxtı keçəndə aktivləşir */
    const endMs = session.scheduled_at
      ? startMs + session.duration_hours * 60 * 60 * 1000
      : 0
    const completeEnabled = Boolean(session.scheduled_at) && nowTs >= endMs

    return (
      <article key={session.id} className="of-card flex flex-col gap-4 p-6">
        {/* Üst sətir: status + rol çipləri | kredit təsiri */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="of-chip of-chip-outline">{t('sessions.dashboard.badgeIndividual')}</span>
            <span className={statusChip}>{t(statusKey)}</span>
            <span className="of-chip of-chip-outline">{role}</span>
            {session.is_trial && (
              <span className="of-chip of-chip-outline">{t('requests.trialBadge')}</span>
            )}
          </div>

          <span className={`text-sm font-medium ${creditClass}`}>{creditText}</span>
        </div>

        {/* Escrow çipi (migrasiya 51) — təsdiqlənmiş seansda kredit bloklanıb */}
        {session.status === 'accepted' && session.escrow_status === 'held' && (
          <p className="rounded-xl bg-[var(--bg-soft)] px-4 py-2.5 text-[13px] font-medium text-[var(--primary)]">
            🔒{' '}
            {isTeacher
              ? t('requests.escrowHeldStudent', { count: session.duration_hours })
              : t('requests.escrowHeldMine', { count: session.duration_hours })}
          </p>
        )}

        {/* Başlıq */}
        <h3 className="break-words text-[22px] font-bold leading-tight text-[var(--text-primary)]">
          {skillName(session.skill?.name ?? t('sessions.session'), t)}
        </h3>

        {/* Məlumat sətri */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[var(--text-secondary)]">
          <span className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-xs font-bold text-[var(--primary-contrast)]">
              {other?.avatar_url ? (
                <img src={other.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                (other?.full_name || '?').charAt(0).toUpperCase()
              )}
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              {t('sessions.personRole', {
                role: otherRole,
                name: other?.full_name || t('sessions.user'),
              })}
            </span>
          </span>

          {schedule && <span>{schedule.date}</span>}
          {schedule && <span>{schedule.time}</span>}
          <span>{fmtDuration(session.duration_hours, t)}</span>
        </div>

        {/* Görüş linki sətri — yalnız təsdiqlənmiş seanslarda */}
        {session.status === 'accepted' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3">
            <span className="min-w-0 flex items-baseline gap-2">
              <span className="text-[13px] text-[var(--text-secondary)]">
                {t('sessions.meetingLink')}:
              </span>
              <span className="truncate text-sm font-medium text-[var(--primary)]">
                {roomUrl(session.id)}
              </span>
            </span>

            <button
              onClick={() => copyRoomLink(session.id)}
              className="of-btn of-btn-outline-primary h-9 shrink-0 px-3 text-[13px]"
            >
              {copiedId === session.id ? t('sessions.copied') : t('sessions.copyLink')}
            </button>
          </div>
        )}

        {/* İştirak təsdiqi — yalnız planlaşdırılan dərslər üçün (Feature 1.5) */}
        {session.status === 'accepted' && renderAttendanceSection(session)}

        {/* Ayrıcı */}
        <div className="border-t border-[var(--border)]" />

        {/* Qeyd sətri — tamamlanmış + qiymətləndirilmiş: ulduzlar burada */}
        <p className="text-sm text-[var(--text-secondary)]">
          {session.status === 'completed'
            ? t('sessions.completedAt', {
                date: session.completed_at
                  ? formatDMY(new Date(session.completed_at))
                  : t('sessions.dateNotSet'),
              })
            : t('sessions.scheduledAt', {
                date: session.scheduled_at
                  ? `${formatDMY(new Date(session.scheduled_at))}, ${formatTimeHM(new Date(session.scheduled_at))}`
                  : t('sessions.dateNotSet'),
              })}
          {myReview && (
            <span className="ml-3 inline-flex items-center gap-1.5">
              {renderStars(myReview.rating, false)}
              <span className="text-[var(--text-secondary)]">{t('sessions.review.given')}</span>
            </span>
          )}
        </p>

        {/* Hərəkət düymələri — statusa və rolа görə */}
        <div className="flex flex-wrap justify-end gap-3">
          {session.status === 'pending' && !isTeacher && (
            <button
              onClick={() => void cancelSession(session.id)}
              disabled={processingId !== null}
              className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
            >
              {t('requests.cancelRequest')}
            </button>
          )}

          {session.status === 'pending' && isTeacher && (
            <>
              <button
                onClick={() => void respondToSession(session.id, false)}
                disabled={processingId !== null}
                className="of-btn of-btn-outline-danger h-10 px-5 text-sm"
              >
                {t('requests.reject')}
              </button>
              <button
                onClick={() => void respondToSession(session.id, true)}
                disabled={processingId !== null}
                className="of-btn of-btn-primary h-10 px-5 text-sm"
              >
                {t('requests.confirm')}
              </button>
            </>
          )}

          {session.status === 'accepted' && (
            <>
              {/* Kalendara əlavə — Google / .ics menyusu */}
              <div className="relative">
                <button
                  onClick={() =>
                    setCalendarMenuId(calendarMenuId === session.id ? null : session.id)
                  }
                  className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
                >
                  {t('sessions.addToCalendar')} ▾
                </button>

                {calendarMenuId === session.id && (
                  <>
                    <button
                      aria-hidden
                      tabIndex={-1}
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setCalendarMenuId(null)}
                    />
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-1 shadow-[var(--shadow-popover)]"
                    >
                      <button
                        role="menuitem"
                        onClick={() => exportSession(session, 'google')}
                        className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
                      >
                        {t('calendar.addToGoogle')}
                      </button>
                      <button
                        role="menuitem"
                        onClick={() => exportSession(session, 'ics')}
                        className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-[var(--text-primary)] transition hover:bg-[var(--bg-soft)]"
                      >
                        {t('calendar.downloadIcs')}
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                onClick={() => void cancelSession(session.id)}
                disabled={processingId !== null}
                className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
              >
                {t('requests.cancelBtn')}
              </button>

              {/* Seansı tamamla — müddət bitənədək deaktiv */}
              <button
                onClick={handleCompleteCheck}
                disabled={!completeEnabled}
                title={!completeEnabled ? t('sessions.joinWhenReady') : undefined}
                className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
              >
                {t('sessions.completeSession')}
              </button>

              {/* Dərs çatı */}
              <button
                onClick={() => navigate(`/messages?lesson=${session.id}`)}
                className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
              >
                {t('chat.lessonChatBtn')}
              </button>

              {/* Görüşə qoşul */}
              <button
                onClick={() => navigate(`/lessons/${session.id}/room`)}
                disabled={!joinEnabled}
                className="of-btn of-btn-primary h-10 px-5 text-sm"
              >
                {t('liveLesson.joinShort')}
              </button>
            </>
          )}

          {session.status === 'completed' && (
            <button
              onClick={() => navigate(`/messages?lesson=${session.id}`)}
              className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
            >
              {t('chat.lessonChatBtn')}
            </button>
          )}

          {/* Materiallar (Feature 1.3) */}
          <button
            onClick={() =>
              setMaterialsTarget({
                id: session.id,
                teacher_id: session.teacher_id,
                requester_id: session.requester_id,
                skillName: skillName(session.skill?.name ?? t('sessions.session'), t),
              })
            }
            className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
          >
            {t('sessions.materials')}
          </button>

          {/* Qiymətləndir — yalnız tələbə, tamamlanmış, hələ yazılmayıb */}
          {canReview && !myReview && (
            <button
              onClick={() => {
                setReviewTarget(session)
                setReviewRating(0)
                setReviewComment('')
                setReviewDone(false)
                setReviewError('')
              }}
              className="of-btn of-btn-primary h-10 px-5 text-sm"
            >
              {t('sessions.rate')}
            </button>
          )}

          {/* Şikayət et (plan V.4 — təhlükəsiz ünsiyyət) */}
          <button
            onClick={() => {
              setReportTarget(session)
              setReportReason('other')
              setReportText('')
              setReportOk(false)
              setReportError('')
            }}
            title={t('sessions.report.title')}
            className="text-[13px] font-medium text-[var(--text-secondary)] underline transition hover:text-[var(--danger-text)]"
          >
            {t('sessions.report.title')}
          </button>
        </div>
      </article>
    )
  }

  function renderGroupDashboardCard(g: DashboardGroupRow) {
    const isTeacher = g.myRelation === 'teacher'
    const roleLabel =
      g.myRelation === 'teacher'
        ? t('sessions.roleTeacher')
        : g.myRelation === 'waitlist'
          ? t('groups.on_waitlist_short')
          : t('sessions.roleStudent')

    const statusChip =
      g.status === 'confirmed' || g.status === 'completed'
        ? 'of-chip of-chip-success'
        : g.status === 'waiting_for_participants'
          ? 'of-chip of-chip-warning'
          : g.status === 'cancelled'
            ? 'of-chip of-chip-danger'
            : g.status === 'draft'
              ? 'of-chip of-chip-outline'
              : 'of-chip of-chip-info'

    const start = new Date(g.scheduled_at)

    return (
      <article key={`grp-${g.id}`} className="of-card flex flex-col gap-3.5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="of-chip of-chip-info">{t('groups.badge_group')}</span>
            <span className={statusChip}>{t(`groups.status_${g.status}`)}</span>
            <span className="of-chip of-chip-outline">{roleLabel}</span>
          </div>
          <span className="text-sm font-semibold text-[var(--primary)]">
            {g.credit_cost} {t('groups.credits')}
          </span>
        </div>

        <div>
          <h3 className="break-words text-[20px] font-bold leading-tight text-[var(--text-primary)]">
            <Link to={`/groups/${g.id}`} className="hover:text-[var(--primary)] hover:underline">
              {g.title}
            </Link>
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {skillName(g.skill_name, t)} · {t(`groups.diff_${g.difficulty}`)} · {t(`groups.lang_${g.language}`)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-[var(--text-secondary)]">
          {!isTeacher && (
            <span>
              {t('sessions.roleTeacher')}:{' '}
              <b className="text-[var(--text-primary)]">{g.teacher_name ?? '—'}</b>
            </span>
          )}
          <span>{formatDMY(start)}</span>
          <span>{formatTimeRange(start, g.duration_hours)}</span>
          <span>
            👥 <b className="text-[var(--text-primary)]">{g.participant_count}/{g.max_participants}</b> ({t('groups.min_short')}: {g.min_participants})
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
          <div
            className="h-full rounded-full bg-[var(--primary)]"
            style={{ width: `${Math.min(100, (g.participant_count / g.max_participants) * 100)}%` }}
          />
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {g.myRelation !== 'waitlist' && g.status !== 'draft' && g.status !== 'cancelled' && (
            <Link
              to={`/messages?group=${g.id}`}
              className="of-btn of-btn-outline-primary h-10 px-4 text-sm"
            >
              {t('chat.lessonChatBtn')}
            </Link>
          )}
          <Link to={`/groups/${g.id}`} className="of-btn of-btn-primary h-10 px-5 text-sm">
            {isTeacher ? t('groups.manage') : t('groups.open_detail')}
          </Link>
        </div>
      </article>
    )
  }

  /* Tarixçə sətri — tamamlanan / ləğv edilmiş seanslar */
  function renderHistoryRow(row: HistoryRow) {
    const other = getOtherPerson(row)
    const isTeacher = isUserTeacher(row)
    const role = isTeacher ? t('sessions.roleTeacher') : t('sessions.roleStudent')
    const otherRole = isTeacher ? t('sessions.roleStudent') : t('sessions.roleTeacher')

    const txs = creditTx.get(row.id) ?? []
    const total = txs.reduce((sum, tx) => sum + tx.amount, 0)
    const reviewed = myReviews.get(row.id)
    const isCancelled = row.status === 'cancelled'

    const statusChip = isCancelled ? 'of-chip of-chip-danger' : 'of-chip of-chip-success'
    const statusKey = isCancelled ? 'requests.statusCancelled' : 'requests.statusCompleted'

    /* Kreditlər — minus YOXDUR: ↑ qazanıldı / ↓ xərcləndi */
    const creditNode =
      txs.length === 0 || total === 0 ? (
        <span className="text-sm text-[var(--text-secondary)]">—</span>
      ) : total > 0 ? (
        <span className="text-sm font-medium text-[var(--success-text)]">
          {t('requests.creditEarned', { count: total })}
        </span>
      ) : (
        <span className="text-sm font-medium text-[var(--text-primary)]">
          {t('requests.creditSpent', { count: Math.abs(total) })}
        </span>
      )

    const schedule = row.scheduled_at
      ? {
          date: formatDMY(new Date(row.scheduled_at)),
          time: formatTimeRange(new Date(row.scheduled_at), row.duration_hours),
        }
      : null

    return (
      <article
        key={row.id}
        className={`of-card flex flex-col gap-4 p-6 ${isCancelled ? 'opacity-85' : ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={statusChip}>{t(statusKey)}</span>
            <span className="of-chip of-chip-outline">{role}</span>
          </div>

          {creditNode}
        </div>

        <h3 className="break-words text-[22px] font-bold leading-tight text-[var(--text-primary)]">
          {skillName(row.skill?.name ?? t('sessions.session'), t)}
        </h3>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[var(--text-secondary)]">
          <span className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-xs font-bold text-[var(--primary-contrast)]">
              {other?.avatar_url ? (
                <img src={other.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                (other?.full_name || '?').charAt(0).toUpperCase()
              )}
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              {t('sessions.personRole', {
                role: otherRole,
                name: other?.full_name || t('sessions.user'),
              })}
            </span>
          </span>

          {schedule && <span>{schedule.date}</span>}
          {schedule && <span>{schedule.time}</span>}
          <span>{fmtDuration(row.duration_hours, t)}</span>
        </div>

        <div className="border-t border-[var(--border)]" />

        <p className="text-sm text-[var(--text-secondary)]">
          {t('sessions.history.created')}{' '}
          {formatDMY(new Date(row.scheduled_at ?? row.completed_at ?? row.created_at))}
          {row.status === 'completed' && !isTeacher && (
            <span className="ml-2 font-medium">
              {reviewed
                ? `✓ ${t('sessions.history.reviewed')}`
                : `— ${t('sessions.history.notReviewed')}`}
            </span>
          )}
        </p>

        <div className="flex flex-wrap justify-end gap-3">
          <button
            onClick={() =>
              setMaterialsTarget({
                id: row.id,
                teacher_id: row.teacher_id,
                requester_id: row.requester_id,
                skillName: skillName(row.skill?.name ?? t('sessions.session'), t),
              })
            }
            className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
          >
            {t('sessions.materials')}
          </button>
        </div>
      </article>
    )
  }

  /* Sidebar: "Növbəti seans" qradiyent kartı */
  function renderNextSessionCard() {
    if (!nextSession) {
      return (
        <div className="of-soft of-card flex flex-col items-center gap-3 p-6 text-center">
          <CrowAvatar size={56} />
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            {t('sessions.nextNone')}
          </p>
          <Link to="/skills" className="of-btn of-btn-primary h-10 px-5 text-sm">
            {t('requests.emptyAction')}
          </Link>
        </div>
      )
    }

    const other = getOtherPerson(nextSession)
    const start = new Date(nextSession.scheduled_at ?? '')
    // nowTs effect-də yazılır (purity qaydası) — ilk frame-də 0-dırsa "tezliklə"
    const daysLeft = nowTs
      ? Math.ceil((start.getTime() - nowTs) / 86400000)
      : 1

    return (
      <div className="of-grad-card flex flex-col gap-3 p-6">
        <p className="text-sm font-medium text-white/80">{t('sessions.nextSession')}</p>

        <h3 className="break-words text-[24px] font-bold leading-tight text-white">
          {skillName(nextSession.skill?.name ?? t('sessions.session'), t)}
        </h3>

        <p className="text-sm text-white/90">
          {isUserTeacher(nextSession) ? t('sessions.roleTeacher') : t('sessions.roleStudent')} ·{' '}
          {other?.full_name || t('sessions.user')} · {formatDMY(start)},{' '}
          {formatTimeHM(start)}
        </p>

        {/* Başlamağa N gün qalıb — uğur rəngli çip (ağ fonda) */}
        <span className="of-chip of-chip-success w-fit">
          {daysLeft > 1
            ? t('sessions.startsInDays', { count: daysLeft })
            : t('sessions.startsSoon')}
        </span>

        <button
          onClick={() => exportSession(nextSession, 'google')}
          className="of-btn mt-1 h-10 w-full bg-white text-sm text-[var(--primary)] transition hover:brightness-95"
        >
          {t('sessions.addToCalendar')}
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--bg-page)] px-4 py-8 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-[1200px]">

        {/* Başlıq — sol, "Yeni bacarıq tap" — sağ */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <header>
            <h1 className="text-[40px] font-bold leading-tight">{t('sessions.title')}</h1>
            <p className="mt-2 max-w-2xl text-lg text-[var(--text-secondary)]">
              {t('sessions.subtitle')}
            </p>
          </header>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/skills"
              className="of-btn of-btn-primary h-11 px-6 text-sm"
            >
              {t('sessions.findSkill')}
            </Link>
          </div>
        </div>

        {/* Tab seçicisi: Seanslar / Tarixçə */}
        <div className="of-tabs mt-8">
          <button
            onClick={() => setView('sessions')}
            aria-pressed={view === 'sessions'}
            className={`of-tab ${view === 'sessions' ? 'of-tab-active' : ''}`}
          >
            {t('sessions.tabSessions')}
          </button>
          <button
            onClick={() => setView('history')}
            aria-pressed={view === 'history'}
            className={`of-tab ${view === 'history' ? 'of-tab-active' : ''}`}
          >
            {t('sessions.tabHistory')}
          </button>
        </div>

        {/* Tək tarix filtri + Dərs formatı/status filtrləri (Spec #17) */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="single-date-filter" className="text-sm font-medium text-[var(--text-secondary)]">
              {t('sessions.history.filterDate')}:
            </label>
            <div className="w-full max-w-[240px]">
              <DatePicker value={dateFilter} onChange={setDateFilter} />
            </div>
          </div>

          {view === 'sessions' && (
            <div className="of-tabs flex-wrap" role="group" aria-label={t('sessions.dashboard.filterGroupLabel')}>
              {(
                [
                  ['all', 'sessions.dashboard.filterAll'],
                  ['individual', 'sessions.dashboard.filterIndividual'],
                  ['group', 'sessions.dashboard.filterGroup'],
                  ['upcoming', 'sessions.dashboard.filterUpcoming'],
                  ['completed', 'sessions.dashboard.filterCompleted'],
                  ['cancelled', 'sessions.dashboard.filterCancelled'],
                ] as const
              ).map(([key, labelKey]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDashFilter(key)}
                  aria-pressed={dashFilter === key}
                  className={`of-tab of-tab-sm ${dashFilter === key ? 'of-tab-active' : ''}`}
                >
                  {t(labelKey)}
                </button>
              ))}
            </div>
          )}
        </div>

        {noticeMessage && (
          <div
            role="status"
            className="of-banner of-banner-warning mt-5"
          >
            {noticeMessage}
          </div>
        )}

        {loading ? (
          <div className="of-soft mt-8 rounded-2xl border-2 border-[var(--border)] py-16 text-center text-sm text-[var(--text-secondary)]">
            {t('sessions.loading')}
          </div>
        ) : view === 'sessions' ? (
          <>
            {pageError && (
              <div role="alert" className="of-banner of-banner-danger mt-5">
                {pageError}
              </div>
            )}

            {/* İki sütun: 760px seanslar + 416px sidebar (1100px altında bir sütun) */}
            <div className="mt-8 grid grid-cols-1 gap-6 min-[1100px]:grid-cols-[760px_416px]">

              {/* SOL — seans kartları: Fərdi + Qrup bölmələri (Spec #17) */}
              <div className="flex flex-col gap-6">
                {/* 1) MƏNİM FƏRDİ SEANSLARIM — Planlaşdırılan */}
                {showIndividual && dashFilter !== 'completed' && dashFilter !== 'cancelled' && (
                  <section>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[24px] font-bold">
                        {t('sessions.dashboard.myIndividualUpcoming')} ({upcoming.length})
                      </h2>
                      <Link
                        to="/lessons"
                        className="text-sm font-semibold text-[var(--primary)] transition hover:brightness-110"
                      >
                        {t('sessions.viewInCalendar')} →
                      </Link>
                    </div>

                    {upcoming.length === 0 ? (
                      <div className="of-soft mt-4 flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--border)] px-6 py-10 text-center">
                        {dateFilter ? (
                          <p className="text-sm text-[var(--text-secondary)]">
                            {t('sessions.noDateMatch', { date: formatFilterDate(dateFilter) })}
                          </p>
                        ) : (
                          <>
                            <p className="text-sm text-[var(--text-secondary)]">
                              {t('sessions.emptyScheduledPre')}{' '}
                              <Link
                                to="/skills"
                                className="font-semibold text-[var(--primary)] underline"
                              >
                                {t('nav.skills')}
                              </Link>{' '}
                              {t('sessions.emptyScheduledPost')}
                            </p>
                            <Link to="/skills" className="of-btn of-btn-primary h-10 px-5 text-sm">
                              {t('requests.emptyAction')}
                            </Link>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col gap-4">
                        {upcoming.map(session => renderSessionCard(session))}
                      </div>
                    )}
                  </section>
                )}

                {/* 2) MƏNİM QRUP DƏRSLƏRİM — Planlaşdırılan */}
                {showGroup && dashFilter !== 'completed' && dashFilter !== 'cancelled' && (
                  <section>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[24px] font-bold">
                        {t('sessions.dashboard.myGroupLessons')} ({upcomingGroups.length})
                      </h2>
                      <Link
                        to="/skills?mode=group"
                        className="text-sm font-semibold text-[var(--primary)] transition hover:brightness-110"
                      >
                        {t('sessions.dashboard.discoverGroups')} →
                      </Link>
                    </div>

                    {upcomingGroups.length === 0 ? (
                      <div className="of-soft mt-4 flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--border)] px-6 py-8 text-center">
                        <p className="text-sm text-[var(--text-secondary)]">
                          {t('sessions.dashboard.emptyGroups')}
                        </p>
                        <Link to="/skills?mode=group" className="of-btn of-btn-outline-primary h-10 px-5 text-sm">
                          {t('sessions.dashboard.discoverGroups')}
                        </Link>
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col gap-4">
                        {upcomingGroups.map(g => renderGroupDashboardCard(g))}
                      </div>
                    )}
                  </section>
                )}

                {/* 3) İŞTİRAKÇI GÖZLƏNİLƏN QRUPLAR (Waiting for Participants) */}
                {showGroup && waitingGroups.length > 0 && (
                  <section>
                    <h2 className="text-[22px] font-bold">
                      {t('sessions.dashboard.waitingParticipants')} ({waitingGroups.length})
                    </h2>
                    <div className="mt-4 flex flex-col gap-4">
                      {waitingGroups.map(g => renderGroupDashboardCard(g))}
                    </div>
                  </section>
                )}

                {/* 4) GÖZLƏMƏ / MARAQ SİYAHISI (Waitlist) */}
                {showGroup && waitlistGroups.length > 0 && (
                  <section>
                    <h2 className="text-[22px] font-bold">
                      {t('sessions.dashboard.myWaitlist')} ({waitlistGroups.length})
                    </h2>
                    <div className="mt-4 flex flex-col gap-4">
                      {waitlistGroups.map(g => renderGroupDashboardCard(g))}
                    </div>
                  </section>
                )}

                {/* 5) TAMAMLANMIŞ SEANSLAR (Fərdi + Qrup) */}
                {dashFilter !== 'upcoming' && dashFilter !== 'cancelled' && (
                  <section>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[24px] font-bold">
                        {t('sessions.completedTitle')} ({past.length + completedGroups.length})
                      </h2>
                      <Link
                        to="/lessons"
                        className="text-sm font-semibold text-[var(--primary)] transition hover:brightness-110"
                      >
                        {t('sessions.viewInCalendar')} →
                      </Link>
                    </div>

                    {past.length + completedGroups.length === 0 ? (
                      <div className="of-soft mt-4 flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--border)] px-6 py-10 text-center">
                        <p className="text-sm text-[var(--text-secondary)]">
                          {t('sessions.emptyCompleted')}
                        </p>
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col gap-4">
                        {past.map(session => renderSessionCard(session))}
                        {completedGroups.map(g => renderGroupDashboardCard(g))}
                      </div>
                    )}
                  </section>
                )}

                {/* 6) LƏĞV EDİLMİŞ SEANSLAR (Cancelled filtri seçiləndə) */}
                {dashFilter === 'cancelled' && (
                  <section>
                    <h2 className="text-[24px] font-bold">
                      {t('sessions.dashboard.cancelledTitle')} ({cancelledIndividual.length + cancelledGroups.length})
                    </h2>
                    {cancelledIndividual.length + cancelledGroups.length === 0 ? (
                      <div className="of-soft mt-4 rounded-2xl border-2 border-[var(--border)] px-6 py-10 text-center text-sm text-[var(--text-secondary)]">
                        {t('sessions.history.empty')}
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-col gap-4">
                        {cancelledIndividual.map(session => renderSessionCard(session))}
                        {cancelledGroups.map(g => renderGroupDashboardCard(g))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* SAĞ — sidebar */}
              <aside className="flex w-full flex-col gap-5 min-[1100px]:w-[416px]">
                {renderNextSessionCard()}

                {/* Bu ay */}
                <div className="of-card p-6">
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">
                    {t('sessions.thisMonth')}
                  </h3>
                  <dl className="mt-3 flex flex-col divide-y divide-[var(--border)]">
                    <div className="flex items-center justify-between py-3">
                      <dt className="text-sm text-[var(--text-secondary)]">
                        {t('sessions.monthCompleted')}
                      </dt>
                      <dd className="text-lg font-bold text-[var(--primary)]">
                        {monthStats.completedCount}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <dt className="text-sm text-[var(--text-secondary)]">
                        {t('sessions.monthTaught')}
                      </dt>
                      <dd className="text-lg font-bold text-[var(--primary)]">
                        {monthStats.taughtHours}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <dt className="text-sm text-[var(--text-secondary)]">
                        {t('sessions.monthLearned')}
                      </dt>
                      <dd className="text-lg font-bold text-[var(--primary)]">
                        {monthStats.learnedHours}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Seans qaydaları */}
                <div className="of-soft rounded-2xl border-2 border-[var(--border)] p-6">
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">
                    {t('sessions.rulesTitle')}
                  </h3>
                  <ul className="mt-3 flex flex-col gap-2.5 text-sm leading-5 text-[var(--text-secondary)]">
                    <li className="flex gap-2">
                      <span aria-hidden className="mt-0.5 text-[var(--primary)]">●</span>
                      {t('sessions.rule1')}
                    </li>
                    <li className="flex gap-2">
                      <span aria-hidden className="mt-0.5 text-[var(--primary)]">●</span>
                      {t('sessions.rule2')}
                    </li>
                    <li className="flex gap-2">
                      <span aria-hidden className="mt-0.5 text-[var(--primary)]">●</span>
                      {t('sessions.rule3')}
                    </li>
                    <li className="flex gap-2">
                      <span aria-hidden className="mt-0.5 text-[var(--primary)]">●</span>
                      {t('sessions.rule4')}
                    </li>
                  </ul>
                </div>
              </aside>
            </div>
          </>
        ) : (
          /* TARİXÇƏ (Feature 1.4) — tamamlanan + ləğv edilmiş seanslar */
          <>
            {historyError && (
              <div role="alert" className="of-banner of-banner-danger mt-5">
                {historyError}
              </div>
            )}

            {/* Status filtri — seqmentli pillər */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <div className="of-tabs">
                <button
                  onClick={() => setHistoryStatusFilter('all')}
                  aria-pressed={historyStatusFilter === 'all'}
                  className={`of-tab of-tab-sm ${historyStatusFilter === 'all' ? 'of-tab-active' : ''}`}
                >
                  {t('sessions.history.filterAll')}
                </button>
                <button
                  onClick={() => setHistoryStatusFilter('completed')}
                  aria-pressed={historyStatusFilter === 'completed'}
                  className={`of-tab of-tab-sm ${historyStatusFilter === 'completed' ? 'of-tab-active' : ''}`}
                >
                  {t('requests.statusCompleted')}
                </button>
                <button
                  onClick={() => setHistoryStatusFilter('cancelled')}
                  aria-pressed={historyStatusFilter === 'cancelled'}
                  className={`of-tab of-tab-sm ${historyStatusFilter === 'cancelled' ? 'of-tab-active' : ''}`}
                >
                  {t('requests.statusCancelled')}
                </button>
              </div>

              {/* Rol filtri */}
              <div className="of-tabs">
                <button
                  onClick={() => setHistoryRoleFilter('all')}
                  aria-pressed={historyRoleFilter === 'all'}
                  className={`of-tab of-tab-sm ${historyRoleFilter === 'all' ? 'of-tab-active' : ''}`}
                >
                  {t('sessions.history.filterAll')}
                </button>
                <button
                  onClick={() => setHistoryRoleFilter('teacher')}
                  aria-pressed={historyRoleFilter === 'teacher'}
                  className={`of-tab of-tab-sm ${historyRoleFilter === 'teacher' ? 'of-tab-active' : ''}`}
                >
                  {t('sessions.roleTeacher')}
                </button>
                <button
                  onClick={() => setHistoryRoleFilter('student')}
                  aria-pressed={historyRoleFilter === 'student'}
                  className={`of-tab of-tab-sm ${historyRoleFilter === 'student' ? 'of-tab-active' : ''}`}
                >
                  {t('sessions.roleStudent')}
                </button>
              </div>
            </div>

            {historyLoading ? (
              <p className="mt-8 text-center text-sm text-[var(--text-secondary)]">
                {t('common.loading')}
              </p>
            ) : filteredHistory.length === 0 ? (
              <div className="of-soft mt-8 flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--border)] px-6 py-12 text-center">
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('sessions.history.empty')}
                </p>
              </div>
            ) : (
              <div className="mt-8 flex flex-col gap-4">
                {filteredHistory.map(row => renderHistoryRow(row))}
              </div>
            )}
          </>
        )}

        {/* MATERIALLAR MODALI (Feature 1.3) */}
        {materialsTarget && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8"
            onClick={() => setMaterialsTarget(null)}
          >
            <div
              className="of-card w-full max-w-lg rounded-[24px] p-6 shadow-[var(--shadow-modal)]"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-[var(--text-primary)]">
                    {t('materials.modalTitle')}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {materialsTarget.skillName}
                  </p>
                </div>
                <button
                  onClick={() => setMaterialsTarget(null)}
                  className="rounded-full px-2 text-xl leading-none text-[var(--text-secondary)] hover:text-[var(--primary)]"
                  aria-label={t('common.close')}
                >
                  ×
                </button>
              </div>

              <div className="mt-4">
                <LessonMaterials
                  requestId={materialsTarget.id}
                  isTeacher={materialsTarget.teacher_id === user?.id}
                  isStudent={materialsTarget.requester_id === user?.id}
                />
              </div>
            </div>
          </div>
        )}

        {/* RƏY MODALI */}
        {reviewTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
            onClick={() => setReviewTarget(null)}
          >
            <div
              className="of-card w-full max-w-md rounded-[24px] p-6 shadow-[var(--shadow-modal)]"
              onClick={e => e.stopPropagation()}
            >
              {reviewDone ? (
                <div className="py-4 text-center">
                  <CrowAvatar size={64} className="mx-auto" />
                  <h3 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                    {t('sessions.review.thanks')}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    {reviewModeration === 'pending_review'
                      ? `⏳ ${moderationPendingMessage(t)}`
                      : t('sessions.review.thanksText')}
                  </p>
                  <button
                    onClick={() => setReviewTarget(null)}
                    className="of-btn of-btn-primary mt-5 h-11 w-full text-sm"
                  >
                    {t('common.close')}
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="text-xl font-bold text-[var(--text-primary)]">
                    {t('sessions.review.title')}
                  </h3>
                  <p className="mt-1 break-words text-sm text-[var(--text-secondary)]">
                    {skillName(reviewTarget.skill?.name ?? t('sessions.session'), t)} ·{' '}
                    {getOtherPerson(reviewTarget)?.full_name}
                  </p>

                  <div className="mt-5">{renderStars(reviewRating, true)}</div>

                  <textarea
                    value={reviewComment}
                    onChange={e => setReviewComment(e.target.value)}
                    placeholder={t('sessions.review.placeholder')}
                    rows={4}
                    maxLength={500}
                    className="of-input mt-4 w-full px-4 py-3 text-sm"
                  />
                  <p className="mt-1 text-right text-[13px] text-[var(--text-secondary)]">
                    {reviewComment.length}/500
                  </p>

                  {reviewError && (
                    <p role="alert" className="mt-2 text-sm text-[var(--danger-text)]">
                      {reviewError}
                    </p>
                  )}

                  <button
                    onClick={submitReview}
                    disabled={reviewLoading}
                    className="of-btn of-btn-primary mt-4 h-11 w-full text-sm"
                  >
                    {reviewLoading ? t('common.loading') : t('sessions.review.submit')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* ŞİKAYƏT MODALI */}
        {reportTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
            onClick={() => setReportTarget(null)}
          >
            <div
              className="of-card w-full max-w-md rounded-[24px] p-6 shadow-[var(--shadow-modal)]"
              onClick={e => e.stopPropagation()}
            >
              {reportOk ? (
                <div className="py-4 text-center">
                  <p className="text-3xl" aria-hidden>✅</p>
                  <h3 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                    {t('sessions.report.sent')}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    {t('sessions.report.sentText')}
                  </p>
                  <button
                    onClick={() => setReportTarget(null)}
                    className="of-btn of-btn-primary mt-5 h-11 w-full text-sm"
                  >
                    {t('common.close')}
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="text-xl font-bold text-[var(--text-primary)]">
                    {t('sessions.report.title')}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {getOtherPerson(reportTarget)?.full_name}
                  </p>

                  <select
                    value={reportReason}
                    onChange={e => setReportReason(e.target.value)}
                    className="of-input mt-4 w-full px-4 py-2.5 text-sm"
                  >
                    {REPORT_REASONS.map(reason => (
                      <option key={reason} value={reason}>
                        {t(`sessions.report.reasons.${reason}`)}
                      </option>
                    ))}
                  </select>

                  <textarea
                    value={reportText}
                    onChange={e => setReportText(e.target.value)}
                    placeholder={t('sessions.report.placeholder')}
                    rows={3}
                    maxLength={500}
                    className="of-input mt-3 w-full px-4 py-3 text-sm"
                  />

                  {reportError && (
                    <p role="alert" className="mt-2 text-sm text-[var(--danger-text)]">
                      {reportError}
                    </p>
                  )}

                  <button
                    onClick={submitReport}
                    disabled={reportLoading}
                    className="of-btn of-btn-primary mt-4 h-11 w-full bg-[var(--danger-text)] text-sm shadow-none hover:brightness-110"
                  >
                    {reportLoading ? t('common.loading') : t('sessions.report.submit')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Sessions
