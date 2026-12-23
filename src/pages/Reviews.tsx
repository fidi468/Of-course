/**
 * Reviews — İstifadəçi rəyləri bölməsi (Feature 8).
 *
 * Public səhifə: hamı yayımlanmış rəyləri oxuyur.
 * Giriş etmiş: 1-5 ulduz + rəy yaza bilər (1 istifadəçi = 1 rəy —
 * UNIQUE(user_id), redaktə/silmə mümkündür), təsdiq mərhələsi ilə.
 * Şikayət: rəy kartından feedback_reports-a (reason + izah).
 * Boş vəziyyət: "Hələ rəy yoxdur. İlk rəyi sən yaz!" — nümunə/uydurma yoxdur.
 * "Verified" iddiası GÖSTƏRİLMİR; yalnız ictimai ad göstərilir.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { formatDMY } from '../lib/azDate'
import {
  moderationPendingMessage,
  moderationRejectedMessage,
  precheckModeration,
} from '../lib/moderationClient'
import { dbErrorText } from '../lib/formValidation'
import Seo from '../components/Seo'
import { SkeletonRow } from '../components/Skeleton'

// Rəy mətninin MİN uzunluğu (Faza 9) — DB trigger-i ilə üst-üstə düşür
const MIN_COMMENT_LENGTH = 15

type FeedbackRow = {
  id: number
  user_id: string
  rating: number
  comment: string | null
  status: string
  hidden_reason: string | null
  moderation_status?: string | null
  moderation_reason?: string | null
  is_featured?: boolean | null
  created_at: string
  author: { id: string; full_name: string; avatar_url: string | null } | null
}

type Stats = {
  avg_rating: number | null
  total: number
  per_star: Record<string, number>
}

const REPORT_REASONS = ['spam', 'fake', 'harassment', 'inappropriate', 'off_topic', 'other'] as const

function Stars({
  value,
  onChange,
  size = 'text-xl',
}: {
  value: number
  onChange?: (v: number) => void
  size?: string
}) {
  const interactive = Boolean(onChange)
  return (
    <div className="flex gap-0.5" role={interactive ? 'radiogroup' : undefined}>
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          disabled={!interactive}
          onClick={() => onChange?.(star)}
          className={`${size} leading-none transition ${
            interactive ? 'hover:scale-110 cursor-pointer' : 'cursor-default'
          } ${star <= value ? 'text-amber-400' : 'text-[#e2d5ee]'}`}
          aria-label={`${star} ★`}
        >
          ★
        </button>
      ))}
    </div>
  )
}

export default function Reviews() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()

  const [rows, setRows] = useState<FeedbackRow[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [myReview, setMyReview] = useState<FeedbackRow | null>(null)
  const [sort, setSort] = useState<'new' | 'old'>('new')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // forma
  const [formOpen, setFormOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // şikayət
  const [reportTarget, setReportTarget] = useState<FeedbackRow | null>(null)
  const [reportReason, setReportReason] = useState<string>('other')
  const [reportText, setReportText] = useState('')
  const [reportDone, setReportDone] = useState(false)
  const [reportError, setReportError] = useState('')

  // göndərişdən dərhal sonra göstərilən moderasiya bildirışı (reload-dan sonra
  // öz satırın moderation_status sahəsi mənbə olur)
  const [submittedPending, setSubmittedPending] = useState(false)

  const fetchReviews = useCallback(async () => {
    // yayımlanmış rəylər + öz rəyi (gizlədilibsə görmək üçün)
    let query = supabase
      .from('user_feedback')
      .select(`
        id, user_id, rating, comment, status, hidden_reason,
        moderation_status, moderation_reason, is_featured, created_at,
        author:profiles!user_feedback_user_id_fkey ( id, full_name, avatar_url )
      `)
      .order('created_at', { ascending: sort === 'old' })

    if (user) {
      query = query.or(`status.eq.published,user_id.eq.${user.id}`)
    } else {
      query = query.eq('status', 'published')
    }

    const [{ data: feedback, error: fbError }, { data: statsData, error: statsError }] =
      await Promise.all([query, supabase.rpc('get_feedback_stats')])

    if (fbError) {
      return { rows: null as FeedbackRow[] | null, stats: null, error: fbError.message }
    }

    const list = (feedback ?? []) as unknown as FeedbackRow[]
    const s = statsData as Array<{ avg_rating: number | null; total: number; per_star: Record<string, number> }> | null
    const stats: Stats | null = !statsError && s?.[0]
      ? { avg_rating: s[0].avg_rating ?? null, total: s[0].total ?? 0, per_star: s[0].per_star ?? {} }
      : null

    return { rows: list, stats, error: null as string | null }
  }, [user, sort])

  useEffect(() => {
    let ignore = false

    async function load() {
      const { rows, stats, error } = await fetchReviews()
      if (ignore) return

      setLoading(false)
      if (error) {
        setLoadError(error)
        return
      }

      setRows(rows ?? [])
      setMyReview(user ? (rows ?? []).find(r => r.user_id === user.id) ?? null : null)
      if (stats) setStats(stats)
    }

    void load()
    return () => {
      ignore = true
    }
  }, [fetchReviews, user])

  async function reload() {
    setLoading(true)
    setLoadError('')
    const { rows, stats, error } = await fetchReviews()
    setLoading(false)
    if (error) {
      setLoadError(error)
      return
    }
    setRows(rows ?? [])
    setMyReview(user ? (rows ?? []).find(r => r.user_id === user.id) ?? null : null)
    if (stats) setStats(stats)
  }

  function openForm() {
    setFormOpen(true)
    setConfirming(false)
    setFormError('')
    setRating(myReview?.rating ?? 0)
    setComment(myReview?.comment ?? '')
  }

  async function submit() {
    if (rating < 1) {
      setFormError(t('reviews.needRating'))
      return
    }

    // MİN UZUNLUQ (Faza 9): mətn VARSA minimum 15 simvol.
    // Rating-only rəy (boş mətn) icazəlidir — amma ictimai kartlarda gizlənir.
    const trimmed = comment.trim()
    if (trimmed && trimmed.length < MIN_COMMENT_LENGTH) {
      setFormError(t('reviews.minLength', { count: MIN_COMMENT_LENGTH }))
      return
    }

    setSubmitting(true)
    setFormError('')

    // Önbaxış (UX): rədd ediləcək mətn bazaya yazılmadan lokalizə mesaj
    // göstərilir. RPC xətası → null → davam edir: server trigger yenə mütləq
    // qərar verir (fail-safe).
    const verdict = await precheckModeration(comment)
    if (verdict?.status === 'rejected') {
      setSubmitting(false)
      setFormError(moderationRejectedMessage(verdict.reason, t))
      return
    }

    const payload = { rating, comment: comment.trim() || null }

    // .select() — BEFORE trigger moderation_status-u hesablayır; qayidan satır
    // (PostgREST RETURNING) dəqiq qərarı verir.
    const { data, error } = myReview
      ? await supabase
          .from('user_feedback')
          .update(payload)
          .eq('id', myReview.id)
          .select('moderation_status, moderation_reason')
          .maybeSingle()
      : await supabase
          .from('user_feedback')
          .insert({ ...payload, user_id: user?.id })
          .select('moderation_status, moderation_reason')
          .maybeSingle()

    setSubmitting(false)

    if (error) {
      // Postgres xam mesajı (ingiliscə) → cari dilə çevrilmiş mesaj
      setFormError(dbErrorText(error, t))
      return
    }

    const st = data?.moderation_status ?? verdict?.status ?? 'approved'
    if (st === 'rejected') {
      // Server trigger rədd etdi (satır yarandı, amma ictimaiyyət görmür)
      setFormError(moderationRejectedMessage(data?.moderation_reason ?? null, t))
      void reload()
      return
    }

    setSubmittedPending(st === 'pending_review')
    setFormOpen(false)
    setConfirming(false)
    void reload()
  }

  async function removeMine() {
    if (!myReview) return
    const { error } = await supabase.from('user_feedback').delete().eq('id', myReview.id)
    if (!error) void reload()
  }

  async function submitReport() {
    if (!reportTarget) return
    setReportError('')

    const { error } = await supabase.from('feedback_reports').insert({
      feedback_id: reportTarget.id,
      reporter_id: user?.id,
      reason: reportReason,
      description: reportText.trim() || null,
    })
    if (error) {
      // 23505 — eyni rəyi iki dəfə şikayət etmə qadağası (DB unique)
      const duplicate =
        error.code === '23505' || error.message.includes('duplicate key')
      setReportDone(false)
      setReportError(
        duplicate ? t('reviews.reportDuplicate') : t('reviews.reportFailed')
      )
      return
    }
    setReportDone(true)
  }

  /** Qonaq şikayət edə bilməz — /login-a qayıdış ünvanı ilə yönlənir (Faza 6.2) */
  function openReport(row: FeedbackRow) {
    if (!user) {
      navigate('/login', { state: { from: '/reviews' } })
      return
    }
    setReportTarget(row)
    setReportReason('other')
    setReportText('')
    setReportDone(false)
    setReportError('')
  }

  const publishedRows = rows.filter(r => {
    if (r.status !== 'published') return false
    // Öz rəyi — hər vəziyyətdə görünür (moderasiya badge-i üçün)
    if (user && r.user_id === user.id) return true
    // İCTİMAI kartlar: BOŞ MƏTN GİZLƏNİR (Faza 9) — rating-only rəylər
    // yalnız sahibinə göstərilir
    return Boolean(r.comment && r.comment.trim().length >= MIN_COMMENT_LENGTH)
  })

  // Öz rəyin moderasiya vəziyyəti — banner mənbəyi: satırın mövcud
  // moderation_status-u, satır hələ yenilənməyibsə submittedPending
  const myModStatus = myReview?.moderation_status ?? (submittedPending ? 'pending_review' : null)
  const myModReason = myReview?.moderation_reason ?? null

  return (
    <div className="min-h-screen bg-[#fbf9ff] px-4 py-10 text-[#291078]">
      <Seo titleKey="seo.reviewsTitle" descKey="seo.reviewsDesc" path="/reviews" />
      <div className="mx-auto max-w-[900px]">

        {/* Başlıq */}
        <div className="text-center">
          <h1 className="text-2xl font-bold sm:text-3xl">{t('reviews.title')}</h1>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#796b9e] sm:text-sm">
            {t('reviews.subtitle')}
          </p>
        </div>

        {/* Statistika bloku */}
        {loading ? (
          /* Bug #1 — mətn əvəzinə skeleton: kartlar eyni qurulışda Placeholder */
          <div className="mx-auto mt-8 space-y-3" aria-busy="true">
            <SkeletonRow lines={3} />
            <SkeletonRow lines={3} />
            <SkeletonRow lines={3} />
          </div>
        ) : loadError ? (
          <p className="mx-auto mt-8 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs text-red-600">
            {loadError}
          </p>
        ) : (
          <>
            {stats && stats.total > 0 && (
              <div className="mx-auto mt-8 grid max-w-md grid-cols-[auto,1fr] items-center gap-x-6 gap-y-1 rounded-2xl border border-[#ecd1f6] bg-white px-6 py-5">
                <div className="text-center">
                  <p className="text-3xl font-extrabold text-[#291078]">
                    {stats.avg_rating ?? '—'}
                  </p>
                  <div className="mt-1"><Stars value={Math.round(stats.avg_rating ?? 0)} /></div>
                  <p className="mt-1 text-[10px] text-[#a18bb8]">
                    {t('reviews.totalCount', { count: stats.total })}
                  </p>
                </div>
                <div className="space-y-1">
                  {[5, 4, 3, 2, 1].map(star => {
                    const count = Number(stats.per_star?.[String(star)] ?? 0)
                    const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0
                    return (
                      <div key={star} className="flex items-center gap-2 text-[10px] text-[#8065a8]">
                        <span className="w-6 text-right font-semibold">{star}★</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#f1e4ff]">
                          <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-6 tabular-nums">{count}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Sıralama + rəy yaz */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-xl bg-[#f8effd] p-1.5">
                {(['new', 'old'] as const).map(key => (
                  <button
                    key={key}
                    onClick={() => setSort(key)}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                      sort === key ? 'bg-white text-[#861bd2] shadow-sm' : 'text-[#8065a8]'
                    }`}
                  >
                    {t(`reviews.sort.${key}`)}
                  </button>
                ))}
              </div>

              {user ? (
                myReview ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={openForm}
                      className="rounded-full border border-[#edc4fa] px-4 py-2 text-[11px] font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
                    >
                      {t('reviews.editMine')}
                    </button>
                    <button
                      onClick={() => void removeMine()}
                      className="rounded-full border border-red-200 px-4 py-2 text-[11px] font-semibold text-red-600 transition hover:bg-red-50"
                    >
                      {t('reviews.deleteMine')}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={openForm}
                    className="rounded-full bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-6 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    ✍ {t('reviews.write')}
                  </button>
                )
              ) : (
                <p className="text-[11px] text-[#8065a8]">
                  {t('reviews.loginToWrite')}{' '}
                  <Link to="/login" className="font-semibold text-[#8b20d5] underline">
                    {t('nav.login')}
                  </Link>
                </p>
              )}
            </div>

            {/* Rəy formu */}
            {formOpen && user && (
              <div className="mt-4 rounded-2xl border border-[#ecd1f6] bg-white p-5">
                <p className="text-xs font-bold text-[#24105c]">
                  {myReview ? t('reviews.editTitle') : t('reviews.formTitle')}
                </p>

                {!confirming ? (
                  <>
                    <div className="mt-3"><Stars value={rating} onChange={setRating} /></div>
                    <textarea
                      value={comment}
                      onChange={e => setComment(e.target.value)}
                      placeholder={t('reviews.placeholder')}
                      rows={3}
                      maxLength={1000}
                      className="mt-3 w-full rounded-xl border border-[#e8b9f7] bg-white px-4 py-3 text-sm focus:border-[#8b20d5] focus:outline-none"
                    />
                    <p className="mt-1 text-right text-[10px] text-[#c0a8d6]">{comment.length}/1000</p>
                    {formError && <p role="alert" className="mt-1 text-xs text-red-600">{formError}</p>}
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => {
                          if (rating < 1) {
                            setFormError(t('reviews.needRating'))
                            return
                          }
                          setFormError('')
                          setConfirming(true)
                        }}
                        className="rounded-xl bg-[#9225d8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#781bc0]"
                      >
                        {t('reviews.toConfirm')}
                      </button>
                      <button
                        onClick={() => setFormOpen(false)}
                        className="rounded-xl border border-[#ead0f6] px-5 py-2.5 text-xs font-semibold text-[#4a3a6b] hover:bg-[#faf4fd]"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </>
                ) : (
                  /* Təsdiq mərhələsi (Feature 8.2) */
                  <div className="mt-3 rounded-xl border border-[#ead0f6] bg-[#faf4fd] p-4">
                    <p className="text-[10px] font-bold text-[#8065a8]">{t('reviews.confirmTitle')}</p>
                    <div className="mt-2"><Stars value={rating} /></div>
                    {comment.trim() && (
                      <p className="mt-2 break-words whitespace-pre-wrap text-sm text-[#4a3a6b]">
                        “{comment.trim()}”
                      </p>
                    )}
                    {formError && <p role="alert" className="mt-2 text-xs text-red-600">{formError}</p>}
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => void submit()}
                        disabled={submitting}
                        className="rounded-xl bg-[#9225d8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#781bc0] disabled:opacity-60"
                      >
                        {submitting ? t('common.loading') : t('reviews.confirm')}
                      </button>
                      <button
                        onClick={() => setConfirming(false)}
                        className="rounded-xl border border-[#ead0f6] px-5 py-2.5 text-xs font-semibold text-[#4a3a6b] hover:bg-[#faf4fd]"
                      >
                        {t('common.back')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Siyahı */}
            {publishedRows.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-[#e6c8f2] bg-[#fcf8fe] px-6 py-14 text-center">
                <p className="text-2xl">💬</p>
                <p className="mt-3 text-sm font-semibold text-[#8065a8]">
                  {t('reviews.empty')}
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {publishedRows.map(row => {
                  const mine = user?.id === row.user_id
                  return (
                    <article
                      key={row.id}
                      className="relative rounded-2xl border border-[#ecd1f6] bg-white px-5 py-4"
                    >
                      {/* SEÇİLMİŞ RƏY (Faza 9) — admin tərəfindən işarələnib */}
                      {row.is_featured && (
                        <span className="absolute -top-2.5 right-4 rounded-full bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-3 py-1 text-[10px] font-bold text-white shadow-sm">
                          ★ {t('reviews.featured')}
                        </span>
                      )}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {row.author?.avatar_url ? (
                            <img
                              src={row.author.avatar_url}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-full bg-[#f1e4ff] object-cover"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1e4ff] text-xs font-bold text-[#8420cb]">
                              {(row.author?.full_name || '?').charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#24105c]">
                              {row.author?.full_name || t('sessions.user')}
                            </p>
                            <p className="text-[10px] text-[#a18bb8]">
                              {formatDMY(new Date(row.created_at))}
                            </p>
                          </div>
                        </div>
                        <Stars value={row.rating} size="text-lg" />
                      </div>

                      {row.comment && (
                        <p className="mt-3 break-words whitespace-pre-wrap text-sm leading-6 text-[#4a3a6b]">
                          {row.comment}
                        </p>
                      )}

                      {!mine && (
                        <button
                          onClick={() => openReport(row)}
                          className="mt-2 text-[10px] font-medium text-[#c0a8d6] transition hover:text-red-500"
                        >
                          ⚑ {t('reviews.report')}
                        </button>
                      )}

                      {/* Öz rəyin moderasiya vəziyyəti — yalnız müəllif görür */}
                      {mine && row.moderation_status === 'pending_review' && (
                        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">
                          ⏳ {t('moderation.statusPending')}
                        </p>
                      )}
                      {mine && row.moderation_status === 'rejected' && (
                        <p className="mt-2 rounded-lg bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-600">
                          ⚠ {t('moderation.statusRejected')}
                        </p>
                      )}
                    </article>
                  )
                })}
              </div>
            )}

            {/* Öz rəyin moderasiya vəziyyəti */}
            {myModStatus === 'rejected' ? (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[11px] leading-5 text-red-700">
                {moderationRejectedMessage(myModReason, t)}
              </div>
            ) : myModStatus === 'pending_review' ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] leading-5 text-amber-800">
                ⏳ {moderationPendingMessage(t)}
              </div>
            ) : null}

            {/* Gizlədilmiş öz rəyi — səbəb göstər */}
            {myReview && myReview.status === 'hidden' && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] leading-5 text-amber-800">
                {t('reviews.hiddenNotice')}
                {myReview.hidden_reason ? `: ${myReview.hidden_reason}` : ''}
              </div>
            )}
          </>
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
              {reportDone ? (
                <div className="py-4 text-center">
                  <p className="text-3xl">✅</p>
                  <h3 className="mt-3 text-lg font-bold">{t('reviews.reportDoneTitle')}</h3>
                  <p className="mt-2 text-sm text-[#8065a8]">{t('reviews.reportDoneText')}</p>
                  <button
                    onClick={() => setReportTarget(null)}
                    className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    {t('common.close')}
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="text-lg font-bold">{t('reviews.reportTitle')}</h3>
                  <select
                    value={reportReason}
                    onChange={e => setReportReason(e.target.value)}
                    className="mt-4 w-full rounded-xl border-2 border-[#edc4fa] bg-white px-4 py-2.5 text-sm focus:border-[#9225d8] focus:outline-none"
                  >
                    {REPORT_REASONS.map(reason => (
                      <option key={reason} value={reason}>
                        {t(`reviews.reportReasons.${reason}`)}
                      </option>
                    ))}
                  </select>
                  <textarea
                    value={reportText}
                    onChange={e => setReportText(e.target.value)}
                    placeholder={t('reviews.reportPlaceholder')}
                    rows={3}
                    maxLength={500}
                    className="mt-3 w-full rounded-xl border-2 border-[#edc4fa] px-4 py-3 text-sm focus:border-[#9225d8] focus:outline-none"
                  />
                  <button
                    onClick={() => void submitReport()}
                    className="mt-4 w-full rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600"
                  >
                    {t('reviews.reportSubmit')}
                  </button>
                  {reportError && (
                    <p role="alert" className="mt-3 text-xs text-red-600">
                      {reportError}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
