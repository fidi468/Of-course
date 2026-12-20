
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import LessonMaterials from '../components/LessonMaterials'
import SingleDateFilter from '../components/SingleDateFilter'
import { dayRange } from '../lib/dateFilter'

/**
 * Sessiyalar — planlaşdırılan və tamamlanan dərslər.
 * İnkişaf Planı II.4: tamamlanmış dərslərdən sonra 5 ulduzlu qiymətləndirmə + rəy.
 * İnkişaf Planı V.4: təhlükəsiz ünsiyyət — şikayət göndərmək imkanı.
 *
 * Ağıllı dərs idarəetməsi (Feature 1) əlavələri:
 *  - Tarixçə tabı: bütün statuslar + filtrlər (status, fənn, tarix aralığı)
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
  status: 'accepted' | 'completed'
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
    .in('status', ['accepted', 'completed'])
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

// Dil kodu → toLocaleString locale kodu
const DATE_LOCALES: Record<string, string> = {
  az: 'az-AZ',
  en: 'en-GB',
  ru: 'ru-RU',
  tr: 'tr-TR',
}

// Tək tarix filtri üçün GG.AA.İİİİ formatı (Feature 7)
function formatFilterDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${d.getFullYear()}`
}

const HISTORY_STATUS_STYLES: Record<HistoryStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  accepted: 'bg-[#dcfce7] text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-600 border-red-200',
  completed: 'bg-purple-50 text-purple-700 border-purple-200',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  pending_review: 'bg-orange-50 text-orange-700 border-orange-200',
}

function Sessions() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  const dateLocale = DATE_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'

  const [view, setView] = useState<'sessions' | 'history'>('sessions')

  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [myReviews, setMyReviews] = useState<Map<number, MyReview>>(new Map())
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  // İştirak təsdiqi — dərs ID → təsdiq siyahısı
  const [attendance, setAttendance] = useState<Map<number, AttendanceConf[]>>(new Map())
  const [confirmingId, setConfirmingId] = useState<number | null>(null)

  // Tarixçə
  const [historyRows, setHistoryRows] = useState<HistoryRow[] | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [creditTx, setCreditTx] = useState<Map<number, CreditTx[]>>(new Map())
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [subjectFilter, setSubjectFilter] = useState<string>('all')
  // Tək tarix filtri (Feature 7) — GG.AA.İİİİ, başlanğıc/bitiş sahəsi YOXDUR
  const [dateFilter, setDateFilter] = useState<Date | null>(null)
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

  // Şikayət modalı vəziyyəti
  const [reportTarget, setReportTarget] = useState<SessionRow | null>(null)
  const [reportReason, setReportReason] = useState<string>('other')
  const [reportText, setReportText] = useState('')
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState('')
  const [reportOk, setReportOk] = useState(false)

  // react.dev tövsiyəsi: fetch funksiyası effect daxilində,
  // bütün setState çağırışları await-dən SONRA olur
  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function loadSessions() {
      const { data, error } = await fetchSessions(userId)

      if (ignore) return

      if (error) {
        setPageError(error.message)
        setLoading(false)
        return
      }

      const rows = ((data ?? []) as unknown) as SessionRow[]
      setSessions(rows)

      // Öz yazdığım rəylər (tamamlanmış dərslər üçün "Rəy yaz" düyməsinin vəziyyəti)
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

  // Tək tarix filtrinə uyğunluq — LOKAL gün aralığı ilə (saat qurşağı düzgün):
  // UTC-də saxlanan scheduled_at, istifadəçinin brauzer qurşağındakı
  // seçilmiş günün [00:00, 24:00) aralığına düşürmü? (Date obyekti müqayisəsi)
  function matchesDateFilter(row: { scheduled_at: string | null; completed_at: string | null }) {
    if (!dateFilter) return true
    const ts = row.scheduled_at ?? row.completed_at
    if (!ts) return false
    const { start, end } = dayRange(dateFilter)
    const d = new Date(ts)
    return d >= start && d < end
  }

  const upcoming = sessions
    .filter(session => session.status === 'accepted' && matchesDateFilter(session))
    .sort((a, b) => {
      if (!a.scheduled_at) return 1
      if (!b.scheduled_at) return -1

      return a.scheduled_at.localeCompare(b.scheduled_at)
    })

  const past = sessions.filter(
    session => session.status === 'completed' && matchesDateFilter(session)
  )

  // Tarixçə filtrləri — status + fənn + TƏK TARİX (Feature 7)
  const filteredHistory = (historyRows ?? []).filter(row => {
    if (statusFilter !== 'all' && row.status !== statusFilter) return false
    if (subjectFilter !== 'all' && String(row.skill?.id ?? '') !== subjectFilter) return false
    if (!matchesDateFilter(row)) return false
    return true
  })

  const historySubjects = (historyRows ?? [])
    .map(r => r.skill)
    .filter((s): s is NonNullable<typeof s> => Boolean(s))

  function getOtherPerson(session: { teacher_id: string; requester_id: string; requester: { full_name: string } | null; teacher: { full_name: string } | null }) {
    return session.teacher_id === user?.id
      ? session.requester
      : session.teacher
  }

  function isUserTeacher(session: { teacher_id: string }) {
    return session.teacher_id === user?.id
  }

  function formatDateTime(value: string | null) {
    if (!value) return t('sessions.dateNotSet')

    return new Date(value).toLocaleString(dateLocale, {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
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
      setPageError(error.message)
      return
    }

    void refreshAttendance(requestId)
  }

  async function submitReview() {
    if (!reviewTarget || !user) return
    if (reviewRating < 1) {
      setReviewError(t('sessions.review.needRating'))
      return
    }

    setReviewLoading(true)
    setReviewError('')

    const { error } = await supabase.from('reviews').insert({
      lesson_request_id: reviewTarget.id,
      reviewer_id: user.id,
      teacher_id: reviewTarget.teacher_id,
      rating: reviewRating,
      comment: reviewComment.trim() || null,
      skill_id: reviewTarget.skill?.id ?? null,
    })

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
            } ${star <= rating ? 'text-amber-400' : 'text-[#e2d5ee]'}`}
            aria-label={`${star} ★`}
          >
            ★
          </button>
        ))}
      </div>
    )
  }

  function renderAttendanceSection(session: SessionRow) {
    const confs = attendance.get(session.id) ?? []
    const myConfirmed = confs.some(c => c.user_id === user?.id)
    const otherConfirmed = confs.some(c => c.user_id !== user?.id)

    return (
      <div className="mt-3 rounded-xl bg-[#faf4fd] px-3 py-2.5 dark:bg-[#2a2048]">
        <p className="text-[10px] font-bold text-[#8065a8] dark:text-[#a795cd]">
          {t('sessions.attendance.title')}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px]">
          <span className={myConfirmed ? 'font-semibold text-green-700' : 'text-[#8065a8] dark:text-[#a795cd]'}>
            {myConfirmed ? `✓ ${t('sessions.attendance.youConfirmed')}` : `— ${t('sessions.attendance.youNotConfirmed')}`}
          </span>
          <span className={otherConfirmed ? 'font-semibold text-green-700' : 'text-[#8065a8] dark:text-[#a795cd]'}>
            {otherConfirmed
              ? `✓ ${t('sessions.attendance.otherConfirmed')}`
              : `— ${t('sessions.attendance.otherNotConfirmed')}`}
          </span>
        </div>
        {!myConfirmed && (
          <button
            onClick={() => void confirmAttendance(session.id)}
            disabled={confirmingId !== null}
            className="mt-2 rounded-full border border-[#edc4fa] px-3 py-1.5 text-[10px] font-semibold text-[#8b20d5] transition hover:bg-white disabled:opacity-60 dark:hover:bg-[#221840]"
          >
            {confirmingId === session.id ? t('common.loading') : t('sessions.attendance.confirmBtn')}
          </button>
        )}
      </div>
    )
  }

  function renderSessionCard(session: SessionRow, isPast: boolean) {
    const other = getOtherPerson(session)
    const role = isUserTeacher(session)
      ? t('sessions.roleTeacher')
      : t('sessions.roleStudent')
    const otherRole = isUserTeacher(session)
      ? t('sessions.roleStudent')
      : t('sessions.roleTeacher')

    const myReview = myReviews.get(session.id)
    // Rəy yalnız tələbə (sifarişçi) tərəfindən müəllimə yazılır (plan II.4)
    const canReview = isPast && !isUserTeacher(session)

    return (
      <article
        key={session.id}
        className="rounded-2xl border border-[#ecd1f6] bg-white px-5 py-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  isPast
                    ? 'bg-purple-50 text-purple-700'
                    : 'bg-[#dcfce7] text-green-700'
                }`}
              >
                {isPast ? t('sessions.badgeCompleted') : t('sessions.badgeScheduled')}
              </span>
              <span className="rounded-full bg-[#f4e1fb] px-2.5 py-1 text-[10px] font-semibold text-[#8b20d5]">
                {role}
              </span>
            </div>

            <h3 className="mt-2 text-sm font-bold text-[#24105c]">
              {session.skill?.name ?? t('sessions.session')}
            </h3>

            <p className="mt-1 text-[11px] text-[#8065a8]">
              {t('sessions.personRole', {
                role: otherRole,
                name: other?.full_name || t('sessions.user'),
              })}
              {' · '}
              {t('sessions.durationOf', { count: session.duration_hours })}
            </p>

            <p className="mt-1 text-[11px] text-[#604c85]">
              {isPast
                ? t('sessions.completedAt', {
                    date: formatDateTime(session.completed_at),
                  })
                : t('sessions.scheduledAt', {
                    date: formatDateTime(session.scheduled_at),
                  })}
            </p>

            {/* Yazılmış rəy — bal (plan II.4) */}
            {myReview && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-600">
                {renderStars(myReview.rating, false)}
                <span className="text-[#8065a8]">{t('sessions.review.given')}</span>
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            {/* "Join Video Lesson" düyməsi — yalnız accepted (scheduled) sessiyalar üçün */}
            {!isPast && (
              <button
                onClick={() => navigate(`/lessons/${session.id}/room`)}
                className="rounded-full bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2 text-[11px] font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md whitespace-nowrap"
              >
                {t('liveLesson.join')}
              </button>
            )}

            {/* Materiallar (Feature 1.3) */}
            <button
              onClick={() =>
                setMaterialsTarget({
                  id: session.id,
                  teacher_id: session.teacher_id,
                  requester_id: session.requester_id,
                  skillName: session.skill?.name ?? t('sessions.session'),
                })
              }
              className="rounded-full border border-[#edc4fa] px-4 py-2 text-[11px] font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd] whitespace-nowrap"
            >
              {t('sessions.materials')}
            </button>

            {/* Rəy yaz (yalnız tələbə, tamamlanmış dərs, hələ yazılmayıb) */}
            {canReview && !myReview && (
              <button
                onClick={() => {
                  setReviewTarget(session)
                  setReviewRating(0)
                  setReviewComment('')
                  setReviewDone(false)
                  setReviewError('')
                }}
                className="rounded-full border border-[#edc4fa] px-4 py-2 text-[11px] font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd] whitespace-nowrap"
              >
                {t('sessions.review.write')}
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
              className="text-[10px] font-medium text-[#c0a8d6] transition hover:text-red-500"
            >
              {t('sessions.report.title')}
            </button>
          </div>
        </div>

        {/* İştirak təsdiqi — yalnız planlaşdırılan dərslər üçün (Feature 1.5) */}
        {!isPast && renderAttendanceSection(session)}
      </article>
    )
  }

  function renderHistoryRow(row: HistoryRow) {
    const other = getOtherPerson(row)
    const role = isUserTeacher(row)
      ? t('sessions.roleTeacher')
      : t('sessions.roleStudent')
    const otherRole = isUserTeacher(row)
      ? t('sessions.roleStudent')
      : t('sessions.roleTeacher')

    const txs = creditTx.get(row.id) ?? []
    const total = txs.reduce((sum, tx) => sum + tx.amount, 0)
    const reviewed = myReviews.get(row.id)

    return (
      <article
        key={row.id}
        className="rounded-2xl border border-[#ecd1f6] bg-white px-5 py-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${HISTORY_STATUS_STYLES[row.status]}`}
              >
                {t(`requests.status${row.status.charAt(0).toUpperCase()}${row.status.slice(1)}`)}
              </span>
              <span className="rounded-full bg-[#f4e1fb] px-2.5 py-1 text-[10px] font-semibold text-[#8b20d5]">
                {role}
              </span>
            </div>

            <h3 className="mt-2 text-sm font-bold text-[#24105c]">
              {row.skill?.name ?? t('sessions.session')}
            </h3>

            <p className="mt-1 text-[11px] text-[#8065a8]">
              {t('sessions.personRole', {
                role: otherRole,
                name: other?.full_name || t('sessions.user'),
              })}
              {' · '}
              {t('sessions.durationOf', { count: row.duration_hours })}
            </p>

            <p className="mt-1 text-[11px] text-[#604c85]">
              {t('sessions.history.created')}
              {' '}
              {formatDateTime(row.scheduled_at ?? row.completed_at ?? row.created_at)}
            </p>

            {/* Rəy göstəricisi — yalnız tamamlanmış dərs + tələbə */}
            {row.status === 'completed' && !isUserTeacher(row) && (
              <p className="mt-1 text-[10px] font-medium">
                {reviewed ? (
                  <span className="text-green-700">
                    ✓ {t('sessions.history.reviewed')}
                  </span>
                ) : (
                  <span className="text-[#c0a8d6]">
                    — {t('sessions.history.notReviewed')}
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            {/* Kredit əməliyyatları */}
            <div className="text-right">
              {txs.length > 0 ? (
                <>
                  <p
                    className={`text-sm font-bold ${
                      total > 0 ? 'text-green-700' : total < 0 ? 'text-red-600' : 'text-[#8065a8]'
                    }`}
                  >
                    {total > 0 ? '+' : ''}{total} {t('common.hours')}
                  </p>
                  <p className="text-[9px] text-[#a18bb8]">
                    {txs.map(tx => t(`txTypes.${tx.type}`)).join(', ')}
                  </p>
                </>
              ) : (
                <p className="text-[10px] text-[#c0a8d6]">
                  {t('sessions.history.noCredits')}
                </p>
              )}
            </div>

            <button
              onClick={() =>
                setMaterialsTarget({
                  id: row.id,
                  teacher_id: row.teacher_id,
                  requester_id: row.requester_id,
                  skillName: row.skill?.name ?? t('sessions.session'),
                })
              }
              className="rounded-full border border-[#edc4fa] px-4 py-2 text-[11px] font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd] whitespace-nowrap"
            >
              {t('sessions.materials')}
            </button>
          </div>
        </div>
      </article>
    )
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-[#291078] sm:py-12">
      <div className="mx-auto max-w-[1000px]">

        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold sm:text-3xl">{t('sessions.title')}</h1>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#796b9e] sm:text-sm">
            {t('sessions.subtitle')}
          </p>
        </div>

        {/* Tab seçicisi: Sessiyalar / Tarixçə */}
        <div className="mx-auto mb-8 flex max-w-md gap-2 rounded-xl bg-[#f8effd] p-1.5">
          <button
            onClick={() => setView('sessions')}
            className={`flex-1 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
              view === 'sessions'
                ? 'bg-white text-[#861bd2] shadow-sm'
                : 'text-[#8065a8] hover:text-[#861bd2]'
            }`}
          >
            {t('sessions.tabSessions')}
          </button>
          <button
            onClick={() => setView('history')}
            className={`flex-1 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
              view === 'history'
                ? 'bg-white text-[#861bd2] shadow-sm'
                : 'text-[#8065a8] hover:text-[#861bd2]'
            }`}
          >
            {t('sessions.tabHistory')}
          </button>
        </div>

        {loading ? (
          <p className="text-center text-sm text-[#8065a8]">{t('sessions.loading')}</p>
        ) : view === 'sessions' ? (
          <>
            {/* Tək tarix filtri (Feature 7) — hər iki tabda görünür */}
            <div className="mx-auto mb-6 max-w-md">
              <label className="mb-1 block text-[10px] font-semibold text-[#8065a8]">
                {t('sessions.history.filterDate')}
              </label>
              <SingleDateFilter value={dateFilter} onChange={setDateFilter} />
            </div>

            {pageError && (
              <div className="mx-auto mb-6 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs text-red-600">
                {pageError}
              </div>
            )}

            {/* PLANLAŞDIRILAN */}
            <section>
              <h2 className="mb-4 text-lg font-bold">
                {t('sessions.scheduledTitle')} ({upcoming.length})
              </h2>

              {upcoming.length === 0 ? (
                <div className="rounded-2xl border border-[#ecd1f6] bg-[#fbf0fd] px-6 py-8 text-center">
                  <p className="text-sm text-[#8065a8]">
                    {dateFilter
                      ? t('sessions.noDateMatch', { date: formatFilterDate(dateFilter) })
                      : (
                        <>
                          {t('sessions.emptyScheduledPre')}{' '}
                          <Link to="/skills" className="font-semibold text-[#8b20d5] underline">
                            {t('nav.skills')}
                          </Link>{' '}
                          {t('sessions.emptyScheduledPost')}
                        </>
                      )}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {upcoming.map(session => renderSessionCard(session, false))}
                </div>
              )}
            </section>

            {/* TAMAMLANAN */}
            <section className="mt-10">
              <h2 className="mb-4 text-lg font-bold">
                {t('sessions.completedTitle')} ({past.length})
              </h2>

              {past.length === 0 ? (
                <div className="rounded-2xl border border-[#ecd1f6] bg-[#fbf0fd] px-6 py-8 text-center">
                  <p className="text-sm text-[#8065a8]">
                    {dateFilter
                      ? t('sessions.noDateMatch', { date: formatFilterDate(dateFilter) })
                      : t('sessions.emptyCompleted')}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {past.map(session => renderSessionCard(session, true))}
                </div>
              )}
            </section>

            <p className="mt-10 text-center text-xs text-[#8065a8]">
              {t('sessions.footerPre')}{' '}
              <Link to="/requests" className="font-semibold text-[#8b20d5] underline">
                {t('nav.requests')}
              </Link>{' '}
              {t('sessions.footerPost')}
            </p>
          </>
        ) : (
          /* TARİXÇƏ (Feature 1.4) */
          <>
            {historyError && (
              <div className="mx-auto mb-6 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs text-red-600">
                {historyError}
              </div>
            )}

            {/* Filtrlər — status + fənn + TƏK TARİX (Feature 7) */}
            <div className="mb-6 rounded-2xl border border-[#ecd1f6] bg-[#faf4fd] p-4">
              <p className="text-xs font-bold text-[#24105c]">{t('sessions.history.filters')}</p>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] text-[#8065a8]">
                    {t('sessions.history.filterStatus')}
                  </label>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="w-full rounded-lg border border-[#e8b9f7] bg-white px-2 py-2 text-xs text-[#291078] outline-none transition focus:border-[#8b20d5]"
                  >
                    <option value="all">{t('sessions.history.filterAll')}</option>
                    <option value="completed">{t('requests.statusCompleted')}</option>
                    <option value="accepted">{t('requests.statusAccepted')}</option>
                    <option value="pending">{t('requests.statusPending')}</option>
                    <option value="pending_review">{t('requests.statusPending_review')}</option>
                    <option value="cancelled">{t('requests.statusCancelled')}</option>
                    <option value="rejected">{t('requests.statusRejected')}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] text-[#8065a8]">
                    {t('sessions.history.filterSubject')}
                  </label>
                  <select
                    value={subjectFilter}
                    onChange={e => setSubjectFilter(e.target.value)}
                    className="w-full rounded-lg border border-[#e8b9f7] bg-white px-2 py-2 text-xs text-[#291078] outline-none transition focus:border-[#8b20d5]"
                  >
                    <option value="all">{t('sessions.history.filterAll')}</option>
                    {historySubjects.map(s => (
                      <option key={s.id} value={String(s.id)}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] text-[#8065a8]">
                    {t('sessions.history.filterDate')}
                  </label>
                  <SingleDateFilter value={dateFilter} onChange={setDateFilter} />
                </div>
              </div>
            </div>

            {historyLoading ? (
              <p className="text-center text-sm text-[#8065a8]">{t('common.loading')}</p>
            ) : filteredHistory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#e6c8f2] bg-[#fcf8fe] px-6 py-12 text-center">
                <p className="text-sm text-[#8065a8]">
                  {dateFilter
                    ? t('sessions.noDateMatch', { date: formatFilterDate(dateFilter) })
                    : t('sessions.history.empty')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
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
              className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">{t('materials.modalTitle')}</h3>
                  <p className="mt-1 text-xs text-[#8065a8]">{materialsTarget.skillName}</p>
                </div>
                <button
                  onClick={() => setMaterialsTarget(null)}
                  className="rounded-full px-2 text-xl leading-none text-[#9b8ab5] hover:text-[#6b1fb0]"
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
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={e => e.stopPropagation()}
            >
              {reviewDone ? (
                <div className="py-4 text-center">
                  <p className="text-3xl">🎉</p>
                  <h3 className="mt-3 text-lg font-bold">{t('sessions.review.thanks')}</h3>
                  <p className="mt-2 text-sm text-[#8065a8]">{t('sessions.review.thanksText')}</p>
                  <button
                    onClick={() => setReviewTarget(null)}
                    className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    {t('common.close')}
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="text-lg font-bold">{t('sessions.review.title')}</h3>
                  <p className="mt-1 text-xs text-[#8065a8]">
                    {reviewTarget.skill?.name ?? t('sessions.session')} ·{' '}
                    {getOtherPerson(reviewTarget)?.full_name}
                  </p>

                  <div className="mt-5">{renderStars(reviewRating, true)}</div>

                  <textarea
                    value={reviewComment}
                    onChange={e => setReviewComment(e.target.value)}
                    placeholder={t('sessions.review.placeholder')}
                    rows={4}
                    maxLength={500}
                    className="mt-4 w-full rounded-xl border-2 border-[#edc4fa] px-4 py-3 text-sm focus:border-[#9225d8] focus:outline-none"
                  />
                  <p className="mt-1 text-right text-[10px] text-[#c0a8d6]">
                    {reviewComment.length}/500
                  </p>

                  {reviewError && (
                    <p role="alert" className="mt-2 text-xs text-red-600">{reviewError}</p>
                  )}

                  <button
                    onClick={submitReview}
                    disabled={reviewLoading}
                    className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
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
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={e => e.stopPropagation()}
            >
              {reportOk ? (
                <div className="py-4 text-center">
                  <p className="text-3xl">✅</p>
                  <h3 className="mt-3 text-lg font-bold">{t('sessions.report.sent')}</h3>
                  <p className="mt-2 text-sm text-[#8065a8]">{t('sessions.report.sentText')}</p>
                  <button
                    onClick={() => setReportTarget(null)}
                    className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    {t('common.close')}
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="text-lg font-bold">{t('sessions.report.title')}</h3>
                  <p className="mt-1 text-xs text-[#8065a8]">
                    {getOtherPerson(reportTarget)?.full_name}
                  </p>

                  <select
                    value={reportReason}
                    onChange={e => setReportReason(e.target.value)}
                    className="mt-4 w-full rounded-xl border-2 border-[#edc4fa] bg-white px-4 py-2.5 text-sm focus:border-[#9225d8] focus:outline-none"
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
                    className="mt-3 w-full rounded-xl border-2 border-[#edc4fa] px-4 py-3 text-sm focus:border-[#9225d8] focus:outline-none"
                  />

                  {reportError && (
                    <p role="alert" className="mt-2 text-xs text-red-600">{reportError}</p>
                  )}

                  <button
                    onClick={submitReport}
                    disabled={reportLoading}
                    className="mt-4 w-full rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-600 disabled:opacity-60"
                  >
                    {reportLoading ? t('common.loading') : t('sessions.report.submit')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

export default Sessions
