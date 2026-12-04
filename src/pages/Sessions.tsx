
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'

/**
 * Sessiyalar — planlaşdırılan və tamamlanan dərslər.
 * İnkişaf Planı II.4: tamamlanmış dərslərdən sonra 5 ulduzlu qiymətləndirmə + rəy.
 * İnkişaf Planı V.4: təhlükəsiz ünsiyyət — şikayət göndərmək imkanı.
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

// Dil kodu → toLocaleString locale kodu
const DATE_LOCALES: Record<string, string> = {
  az: 'az-AZ',
  en: 'en-GB',
  ru: 'ru-RU',
  tr: 'tr-TR',
}

function Sessions() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()

  const dateLocale = DATE_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'

  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [myReviews, setMyReviews] = useState<Map<number, MyReview>>(new Map())
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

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

      setLoading(false)
    }

    void loadSessions()

    return () => {
      ignore = true
    }
  }, [user])

  const upcoming = sessions
    .filter(session => session.status === 'accepted')
    .sort((a, b) => {
      if (!a.scheduled_at) return 1
      if (!b.scheduled_at) return -1

      return a.scheduled_at.localeCompare(b.scheduled_at)
    })

  const past = sessions.filter(session => session.status === 'completed')

  function getOtherPerson(session: SessionRow) {
    return session.teacher_id === user?.id
      ? session.requester
      : session.teacher
  }

  function isUserTeacher(session: SessionRow) {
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
      </article>
    )
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-[#291078] sm:py-12">
      <div className="mx-auto max-w-[1000px]">

        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold sm:text-3xl">{t('sessions.title')}</h1>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#796b9e] sm:text-sm">
            {t('sessions.subtitle')}
          </p>
        </div>

        {loading ? (
          <p className="text-center text-sm text-[#8065a8]">{t('sessions.loading')}</p>
        ) : (
          <>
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
                    {t('sessions.emptyScheduledPre')}{' '}
                    <Link to="/skills" className="font-semibold text-[#8b20d5] underline">
                      {t('nav.skills')}
                    </Link>{' '}
                    {t('sessions.emptyScheduledPost')}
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
                    {t('sessions.emptyCompleted')}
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
