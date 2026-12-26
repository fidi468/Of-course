/**
 * GroupDetail — qrup dərsi səhifəsi: məlumat + qeydiyyat + maraq/gözləmə siyahısı + idarəetmə.
 *
 * - İctimai məlumat: group_lesson_cards (security_invoker VIEW) + iştirakçı siyahısı
 *   (yalnız müəllim və səlahiyyətli qrup üzvləri görür — RLS).
 * - Tələbə: qeydiyyat (kredit kəsilmədən) / cəriməsiz çıxış / maraq (waitlist) /
 *   təkrar-vaxt cavabı / video otağa giriş / iştirak təsdiqi / texniki problem bildirişi /
 *   tamamlandıqdan sonra 1-5 ulduz qiymətləndirmə və rəy.
 * - Müəllim: qaralamanı dərc etmə, təhlükəsiz sahələri redaktə, təsdiq, ləğv,
 *   yeni vaxt təklifi, iştirak işarələmə/düzəltmə, tamamlama (atomik kredit köçürməsi),
 *   texniki problem bildirişi, Jitsi otaq açılışı (get_group_room RPC — server yoxlamalı).
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { dbErrorText } from '../lib/formValidation'
import { skillCategory, skillName } from '../lib/skillI18n'
import { emitDataChanged } from '../lib/dataEvents'
import {
  moderationPendingMessage,
  moderationRejectedMessage,
  precheckModeration,
} from '../lib/moderationClient'
import Seo from '../components/Seo'
import JitsiMeet from '../components/JitsiMeet'

type Card = {
  id: string
  lesson_type: 'group'
  teacher_id: string
  teacher_name: string | null
  teacher_avatar: string | null
  title: string
  description: string | null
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
  status: string
  materials_url: string | null
  prerequisites: string | null
  proposed_scheduled_at: string | null
  cancel_reason: string | null
  technical_issue_note: string | null
  participant_count: number
  waitlist_count: number
}

type Participant = {
  user_id: string
  status: string
  reschedule_response: string | null
  student_confirmed_at: string | null
  profile?:
    | { full_name: string | null; avatar_url: string | null }[]
    | { full_name: string | null; avatar_url: string | null }
    | null
}

type ExistingReview = {
  rating: number
  comment: string | null
  moderation_status: string | null
}

function participantName(p: Participant): string {
  if (Array.isArray(p.profile)) return p.profile[0]?.full_name || p.user_id.slice(0, 8)
  if (p.profile && typeof p.profile === 'object') return p.profile.full_name || p.user_id.slice(0, 8)
  return p.user_id.slice(0, 8)
}

function safeExternalUrl(raw: string | null): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString()
    return null
  } catch {
    return null
  }
}

const STATUS_CHIP: Record<string, string> = {
  draft: 'of-chip of-chip-outline',
  open: 'of-chip of-chip-info',
  waiting_for_participants: 'of-chip of-chip-warning',
  confirmed: 'of-chip of-chip-success',
  in_progress: 'of-chip of-chip-info',
  completed: 'of-chip of-chip-success',
  cancelled: 'of-chip of-chip-danger',
}

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation()
  const { user } = useAuth()
  const [myProfile, setMyProfile] = useState<{ full_name: string | null; avatar_url: string | null } | null>(null)

  const [card, setCard] = useState<Card | null>(null)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [onWaitlist, setOnWaitlist] = useState(false)
  const [myReview, setMyReview] = useState<ExistingReview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [roomName, setRoomName] = useState<string | null>(null)

  // Reschedule / Cancel / Edit / Technical Issue / Review states
  const [showReschedule, setShowReschedule] = useState(false)
  const [newTime, setNewTime] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [showCancel, setShowCancel] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editMaterials, setEditMaterials] = useState('')
  const [editPrereq, setEditPrereq] = useState('')

  const [showIssueForm, setShowIssueForm] = useState(false)
  const [issueText, setIssueText] = useState('')

  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)
  const [now, setNow] = useState(0)

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNow(Date.now()))
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(timer)
    }
  }, [])

  const isTeacher = !!user && card?.teacher_id === user.id
  const myPart = user ? participants.find(p => p.user_id === user.id) : null
  const iAmRegistered = myPart?.status === 'registered'
  const iAttended = myPart?.status === 'attended'

  const load = useCallback(async () => {
    if (!id) return
    await Promise.resolve()
    setLoading(true)
    try {
      const { data: c, error: e1 } = await supabase
        .from('group_lesson_cards')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      if (e1) throw e1
      const loadedCard = (c as Card | null) ?? null
      setCard(loadedCard)

      if (loadedCard) {
        setEditTitle(loadedCard.title)
        setEditDesc(loadedCard.description ?? '')
        setEditMaterials(loadedCard.materials_url ?? '')
        setEditPrereq(loadedCard.prerequisites ?? '')
      }

      if (user && loadedCard) {
        const [{ data: parts }, { data: wlRow }, { data: revRow }] = await Promise.all([
          supabase
            .from('group_participants')
            .select('user_id, status, reschedule_response, student_confirmed_at, profile:profiles(full_name, avatar_url)')
            .eq('group_lesson_id', id),
          supabase
            .from('group_waitlist')
            .select('id')
            .eq('group_lesson_id', id)
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase
            .from('reviews')
            .select('rating, comment, moderation_status')
            .eq('group_lesson_id', id)
            .eq('reviewer_id', user.id)
            .maybeSingle(),
        ])
        setParticipants((parts ?? []) as Participant[])
        setOnWaitlist(Boolean(wlRow))
        if (revRow) {
          const r = revRow as ExistingReview
          setMyReview(r)
          setReviewRating(r.rating)
          setReviewComment(r.comment ?? '')
        } else {
          setMyReview(null)
        }
      }
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setLoading(false)
    }
  }, [id, t, user])

  useEffect(() => {
    let ignore = false
    async function run() {
      await Promise.resolve()
      if (!ignore) await load()
    }
    void run()
    return () => {
      ignore = true
    }
  }, [load])

  useEffect(() => {
    if (!user) return
    let ignore = false
    supabase
      .from('profiles')
      .select('full_name, avatar_url')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (!ignore) setMyProfile(data)
      })
    return () => {
      ignore = true
    }
  }, [user])

  async function call(rpc: string, params: Record<string, unknown>, okMsg: string, refreshCredits = false) {
    if (!user) return
    setBusy(true)
    setError(null)
    setMsg(null)
    try {
      const { error: err } = await supabase.rpc(rpc, params)
      if (err) throw err
      setMsg(okMsg)
      if (refreshCredits) emitDataChanged('credits')
      await load()
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setBusy(false)
    }
  }

  async function openRoom() {
    if (!id) return
    setBusy(true)
    setError(null)
    try {
      const { data, error: err } = await supabase.rpc('get_group_room', { p_group_id: id })
      if (err) throw err
      setRoomName(data as string)
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!card) return
    await call(
      'update_group_lesson',
      {
        p_group_id: card.id,
        p_title: editTitle.trim(),
        p_description: editDesc.trim() || null,
        p_materials_url: editMaterials.trim() || null,
        p_prerequisites: editPrereq.trim() || null,
      },
      t('groups.edit_saved')
    )
    setShowEdit(false)
  }

  async function handleReportIssue(e: React.FormEvent) {
    e.preventDefault()
    if (!card || issueText.trim().length < 5) return
    await call(
      'report_group_issue',
      { p_group_id: card.id, p_description: issueText.trim() },
      t('groups.issue_reported')
    )
    setIssueText('')
    setShowIssueForm(false)
  }

  async function handleSubmitGroupReview(e: React.FormEvent) {
    e.preventDefault()
    if (!card || !user) return
    setReviewBusy(true)
    setError(null)
    setMsg(null)
    try {
      const trimmed = reviewComment.trim()
      if (trimmed.length > 0 && trimmed.length < 15) {
        setError(t('groups.review_min_len'))
        setReviewBusy(false)
        return
      }
      if (trimmed.length > 0) {
        const verdict = await precheckModeration(trimmed)
        if (verdict?.status === 'rejected') {
          setError(moderationRejectedMessage(verdict.reason, t))
          setReviewBusy(false)
          return
        }
      }

      const { data, error: rpcErr } = await supabase.rpc('submit_group_review', {
        p_group_id: card.id,
        p_rating: reviewRating,
        p_comment: trimmed || null,
      })
      if (rpcErr) throw rpcErr

      const payload = (data ?? {}) as { moderation_status?: string; moderation_reason?: string | null }
      if (payload.moderation_status === 'rejected') {
        setError(moderationRejectedMessage(payload.moderation_reason ?? null, t))
        setReviewBusy(false)
        return
      }
      if (payload.moderation_status === 'pending_review') {
        setMsg(moderationPendingMessage(t))
      } else {
        setMsg(t('groups.review_saved'))
      }
      await load()
    } catch (err) {
      setError(dbErrorText(err, t))
    } finally {
      setReviewBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="of-card animate-pulse space-y-4 p-6">
          <div className="h-6 w-2/3 rounded bg-[var(--bg-soft)]" />
          <div className="h-4 w-1/2 rounded bg-[var(--bg-soft)]" />
          <div className="h-24 w-full rounded bg-[var(--bg-soft)]" />
        </div>
      </div>
    )
  }

  if (!card) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-[var(--text-secondary)]">{t('groups.not_found')}</p>
        <Link to="/skills" className="mt-3 inline-block text-xs font-semibold text-[var(--primary)] hover:underline">
          ← {t('groups.back')}
        </Link>
      </div>
    )
  }

  const deadlinePassed = now > 0 && card.status === 'open' && new Date(card.registration_deadline).getTime() < now
  const startPassed = now > 0 && new Date(card.scheduled_at).getTime() <= now
  const full = card.participant_count >= card.max_participants
  const availableSeats = Math.max(0, card.max_participants - card.participant_count)
  const roomOpen = ['open', 'waiting_for_participants', 'confirmed', 'in_progress'].includes(card.status)
  const canOpenGroupChat =
    Boolean(user) &&
    !['draft', 'cancelled'].includes(card.status) &&
    (isTeacher || iAmRegistered || iAttended)
  const safeMaterials = safeExternalUrl(card.materials_url)

  return (
    <>
      <Seo
        titleKey="seo.groups.title"
        rawTitle={`${card.title} | Of Course`}
        rawDesc={card.description ?? `${skillName(card.skill_name, t)} — ${t('groups.title')}`}
        path={`/groups/${card.id}`}
      />

      <div className="mx-auto max-w-3xl px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/skills" className="text-xs font-semibold text-[var(--primary)] hover:underline">
            ← {t('groups.back')}
          </Link>
          <div className="flex items-center gap-3">
            {canOpenGroupChat && (
              <Link
                to={`/messages?group=${card.id}`}
                className="text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                {t('chat.lessonChatBtn')} →
              </Link>
            )}
            <Link to="/sessions" className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--primary)]">
              {t('nav.sessions')} →
            </Link>
          </div>
        </div>

        {/* Əsas məlumat kartı */}
        <div className="of-card mt-3 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="of-chip of-chip-outline">{t('groups.badge_group')}</span>
                <span className={STATUS_CHIP[card.status] ?? 'of-chip of-chip-outline'}>
                  {t(`groups.status_${card.status}`)}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-[var(--text-primary)]">{card.title}</h1>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {skillName(card.skill_name, t)} · {skillCategory(card.category, t)} ·{' '}
                {t(`groups.diff_${card.difficulty}`)} · {t(`groups.lang_${card.language}`)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-soft)] px-3.5 py-2 text-right">
              <span className="block text-sm font-bold text-[var(--primary)]">
                {card.credit_cost} {t('groups.credits')}
              </span>
              <span className="block text-[11px] text-[var(--text-secondary)]">
                {t('groups.per_student')}
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 text-xs text-[var(--text-secondary)] sm:grid-cols-2">
            <p>
              👨‍🏫 {t('sessions.roleTeacher')}:{' '}
              <Link to={`/profile/${card.teacher_id}`} className="font-semibold text-[var(--primary)] hover:underline">
                {card.teacher_name ?? '—'}
              </Link>
            </p>
            <p>
              🕒 {new Date(card.scheduled_at).toLocaleString()} ({card.duration_hours} {t('groups.hour_short')})
            </p>
            <p>
              ⏳ {t('groups.deadline')}: {new Date(card.registration_deadline).toLocaleString()}
            </p>
            <p>
              👥 <b className="text-[var(--text-primary)]">{card.participant_count}</b> / {card.max_participants}{' '}
              ({t('groups.min_short')}: {card.min_participants} · {t('groups.seats_left', { count: availableSeats })})
              {card.waitlist_count > 0 && ` · ⏳ ${t('groups.interested_count', { count: card.waitlist_count })}`}
            </p>
          </div>

          {/* İştirakçı progress bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all"
              style={{ width: `${Math.min(100, (card.participant_count / card.max_participants) * 100)}%` }}
            />
          </div>

          {card.description && (
            <p className="mt-4 whitespace-pre-line text-sm leading-6 text-[var(--text-primary)]">
              {card.description}
            </p>
          )}

          {card.prerequisites && (
            <div className="mt-4 rounded-xl bg-[var(--bg-soft)] px-4 py-3 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">📌 {t('groups.prerequisites_label')}: </span>
              <span className="text-[var(--text-secondary)]">{card.prerequisites}</span>
            </div>
          )}

          {safeMaterials && (user && (isTeacher || myPart)) && (
            <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-4 py-2.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">📎 {t('groups.materials_label')}: </span>
              <a
                href={safeMaterials}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--primary)] underline"
              >
                {t('groups.open_materials')}
              </a>
            </div>
          )}

          {card.cancel_reason && card.status === 'cancelled' && (
            <p className="of-banner of-banner-danger mt-4 text-xs">
              {t('groups.cancel_reason')}: {card.cancel_reason}
            </p>
          )}

          {card.technical_issue_note && (isTeacher || myPart) && (
            <p className="of-banner of-banner-warning mt-3 text-xs">
              ⚠ {t('groups.tech_issue_note')}: {card.technical_issue_note}
            </p>
          )}
        </div>

        {/* TƏLƏBƏ ƏMƏLİYYATLARI */}
        {user && !isTeacher && (
          <div className="of-card mt-4 p-5">
            {!iAmRegistered && !myPart && ['open', 'waiting_for_participants', 'confirmed'].includes(card.status) && !deadlinePassed && !startPassed && !full && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void call('join_group_lesson', { p_group_id: card.id }, t('groups.action_join'))}
                  disabled={busy}
                  className="of-btn of-btn-primary flex-1 px-4 py-2.5 text-xs"
                >
                  {onWaitlist ? t('groups.confirm_from_waitlist') : t('groups.join')} — {card.credit_cost}{' '}
                  {t('groups.credits')}
                </button>

                {!onWaitlist && (
                  <button
                    type="button"
                    onClick={() => void call('join_group_waitlist', { p_group_id: card.id }, t('groups.action_waitlist'))}
                    disabled={busy}
                    className="of-btn of-btn-outline-primary px-4 py-2.5 text-xs"
                  >
                    ⏳ {t('groups.express_interest')}
                  </button>
                )}
              </div>
            )}

            {!iAmRegistered && !myPart && !onWaitlist && !startPassed && ['open', 'waiting_for_participants', 'confirmed'].includes(card.status) && full && (
              <button
                type="button"
                onClick={() => void call('join_group_waitlist', { p_group_id: card.id }, t('groups.action_waitlist'))}
                disabled={busy}
                className="of-btn of-btn-outline-primary w-full px-4 py-2.5 text-xs"
              >
                ⏳ {t('groups.join_waitlist')}
              </button>
            )}

            {onWaitlist && !iAmRegistered && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-soft)] px-4 py-2.5">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  ⏳ {t('groups.on_waitlist_badge')}
                </span>
                <button
                  type="button"
                  onClick={() => void call('leave_group_waitlist', { p_group_id: card.id }, t('groups.action_leave_waitlist'))}
                  disabled={busy}
                  className="text-xs font-semibold text-[var(--danger-text)] hover:underline"
                >
                  {t('groups.leave_waitlist_btn')}
                </button>
              </div>
            )}

            {iAmRegistered && (
              <>
                <p className="text-xs font-medium text-[var(--success-text)]">✓ {t('groups.registered_hint')}</p>

                {['open', 'waiting_for_participants', 'confirmed'].includes(card.status) && (
                  <button
                    type="button"
                    onClick={() => void call('leave_group_lesson', { p_group_id: card.id }, t('groups.action_leave'))}
                    disabled={busy}
                    className="of-btn of-btn-outline-primary mt-2.5 w-full px-4 py-2 text-xs"
                  >
                    {t('groups.leave')}
                  </button>
                )}

                {/* Təkrar-vaxt təklifinə cavab */}
                {card.proposed_scheduled_at && myPart && !myPart.reschedule_response && (
                  <div className="mt-3 rounded-xl bg-[var(--warning-bg)] p-3.5">
                    <p className="text-xs font-medium text-[var(--warning-text)]">
                      {t('groups.reschedule_prompt')}:{' '}
                      <b>{new Date(card.proposed_scheduled_at).toLocaleString()}</b>
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void call(
                            'respond_group_reschedule',
                            { p_group_id: card.id, p_accept: true },
                            t('groups.reschedule_accepted')
                          )
                        }
                        disabled={busy}
                        className="of-btn of-btn-primary flex-1 px-3 py-2 text-xs"
                      >
                        ✓ {t('groups.reschedule_accept')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void call(
                            'respond_group_reschedule',
                            { p_group_id: card.id, p_accept: false },
                            t('groups.reschedule_declined')
                          )
                        }
                        disabled={busy}
                        className="of-btn of-btn-outline-danger flex-1 px-3 py-2 text-xs"
                      >
                        ✕ {t('groups.reschedule_decline')}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Video Otaq və Qrup Çatı (səlahiyyətli tələbə) */}
            {((roomOpen && (iAmRegistered || iAttended) && !roomName) || canOpenGroupChat) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {roomOpen && (iAmRegistered || iAttended) && !roomName && (
                  <button
                    type="button"
                    onClick={() => void openRoom()}
                    disabled={busy}
                    className="of-btn of-btn-primary flex-1 px-4 py-2.5 text-xs"
                  >
                    📹 {t('groups.join_room')}
                  </button>
                )}
                {canOpenGroupChat && (
                  <Link
                    to={`/messages?group=${card.id}`}
                    className="of-btn of-btn-outline-primary flex-1 px-4 py-2.5 text-center text-xs"
                  >
                    {t('chat.lessonChatBtn')}
                  </Link>
                )}
              </div>
            )}

            {/* Tələbə öz iştirakını təsdiqləyir (in_progress / completed) */}
            {['in_progress', 'completed'].includes(card.status) && (iAmRegistered || iAttended) && (
              <div className="mt-3 rounded-xl bg-[var(--bg-soft)] px-4 py-3">
                {myPart?.student_confirmed_at ? (
                  <p className="text-xs font-semibold text-[var(--success-text)]">
                    ✓ {t('groups.participation_confirmed')}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)]">
                      {t('groups.confirm_participation_hint')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void call(
                          'confirm_group_participation',
                          { p_group_id: card.id },
                          t('groups.participation_confirmed')
                        )
                      }
                      disabled={busy}
                      className="of-btn of-btn-outline-primary px-3 py-1.5 text-xs"
                    >
                      ✓ {t('groups.confirm_participation_btn')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Texniki problem bildirişi (tələbə) */}
            {(iAmRegistered || iAttended || myPart?.status === 'absent') && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setShowIssueForm(v => !v)}
                  className="text-xs font-medium text-[var(--text-secondary)] underline hover:text-[var(--danger-text)]"
                >
                  ⚠ {t('groups.report_issue_btn')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tamamlanmış qrup dərsi üçün Rəy / Qiymətləndirmə (yalnız 'attended' tələbə) */}
        {user && !isTeacher && card.status === 'completed' && iAttended && (
          <form onSubmit={handleSubmitGroupReview} className="of-card mt-4 p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              ★ {myReview ? t('groups.review_edit_title') : t('groups.review_title')}
            </h2>
            <div className="mt-2 flex items-center gap-1.5" role="radiogroup" aria-label={t('groups.review_title')}>
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className={`text-2xl leading-none transition hover:scale-110 ${
                    star <= reviewRating ? 'text-[var(--warning-text)]' : 'text-[var(--border)]'
                  }`}
                  aria-label={`${star} ★`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={reviewComment}
              onChange={e => setReviewComment(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder={t('sessions.review.placeholder')}
              className="of-input mt-3 w-full px-3.5 py-2.5 text-xs"
            />
            <div className="mt-2.5 flex justify-end">
              <button
                type="submit"
                disabled={reviewBusy}
                className="of-btn of-btn-primary px-5 py-2 text-xs"
              >
                {reviewBusy ? '…' : t('groups.review_submit')}
              </button>
            </div>
          </form>
        )}

        {!user && (
          <div className="of-card mt-4 p-5 text-center">
            <p className="text-xs text-[var(--text-secondary)]">{t('groups.login_to_join')}</p>
            <Link
              to="/login"
              state={{ from: `/groups/${card.id}` }}
              className="of-btn of-btn-primary mt-3 px-6 py-2 text-xs"
            >
              {t('nav.login')}
            </Link>
          </div>
        )}

        {/* MÜƏLLİM İDARƏETMƏSİ */}
        {isTeacher && (
          <div className="mt-4 rounded-2xl border-2 border-[var(--primary)] bg-[var(--bg-card)] p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">🛠 {t('groups.manage_title')}</h2>

            <div className="mt-3 flex flex-wrap gap-2">
              {card.status === 'draft' && (
                <button
                  type="button"
                  onClick={() => void call('publish_group_lesson', { p_group_id: card.id }, t('groups.published_done'))}
                  disabled={busy}
                  className="of-btn of-btn-primary px-4 py-2 text-xs"
                >
                  🚀 {t('groups.publish_btn')}
                </button>
              )}

              {['draft', 'open'].includes(card.status) && (
                <button
                  type="button"
                  onClick={() => setShowEdit(v => !v)}
                  className="of-btn of-btn-outline-primary px-4 py-2 text-xs"
                >
                  ✎ {t('groups.edit_btn')}
                </button>
              )}

              {['open', 'waiting_for_participants'].includes(card.status) &&
                card.participant_count >= card.min_participants && (
                  <button
                    type="button"
                    onClick={() =>
                      void call('confirm_group_lesson', { p_group_id: card.id }, t('groups.confirmed_done'))
                    }
                    disabled={busy}
                    className="of-btn of-btn-primary px-4 py-2 text-xs"
                  >
                    ✓ {t('groups.confirm')}
                  </button>
                )}

              {['open', 'confirmed', 'waiting_for_participants'].includes(card.status) && (
                <button
                  type="button"
                  onClick={() => setShowReschedule(v => !v)}
                  className="of-btn of-btn-outline-primary px-4 py-2 text-xs"
                >
                  📅 {t('groups.propose_reschedule')}
                </button>
              )}

              {roomOpen && !roomName && (
                <button
                  type="button"
                  onClick={() => void openRoom()}
                  disabled={busy}
                  className="of-btn of-btn-primary px-4 py-2 text-xs"
                >
                  📹 {t('groups.open_room')}
                </button>
              )}

              {canOpenGroupChat && (
                <Link
                  to={`/messages?group=${card.id}`}
                  className="of-btn of-btn-outline-primary px-4 py-2 text-xs"
                >
                  {t('chat.lessonChatBtn')}
                </Link>
              )}

              {card.status === 'in_progress' && (
                <button
                  type="button"
                  onClick={() =>
                    void call('complete_group_lesson', { p_group_id: card.id }, t('groups.completed_done'), true)
                  }
                  disabled={busy}
                  className="of-btn of-btn-primary px-4 py-2 text-xs"
                >
                  🏁 {t('groups.complete_lesson')}
                </button>
              )}

              {!['completed', 'cancelled'].includes(card.status) && (
                <button
                  type="button"
                  onClick={() => setShowCancel(v => !v)}
                  className="of-btn of-btn-outline-danger px-4 py-2 text-xs"
                >
                  ✕ {t('groups.cancel_lesson')}
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowIssueForm(v => !v)}
                className="of-btn of-btn-outline-primary px-3.5 py-2 text-xs"
              >
                ⚠ {t('groups.report_issue_btn')}
              </button>
            </div>

            {/* Təhlükəsiz sahələrin redaktəsi (draft / open) */}
            {showEdit && (
              <form onSubmit={handleSaveEdit} className="mt-4 space-y-2.5 rounded-xl bg-[var(--bg-soft)] p-4">
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">{t('groups.f_title')}</span>
                  <input
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    required
                    minLength={5}
                    maxLength={120}
                    className="of-input mt-1 h-9 w-full px-3 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">{t('groups.f_description')}</span>
                  <textarea
                    value={editDesc}
                    onChange={e => setEditDesc(e.target.value)}
                    rows={2}
                    maxLength={2000}
                    className="of-input mt-1 w-full px-3 py-2 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">{t('groups.f_materials')}</span>
                  <input
                    type="url"
                    value={editMaterials}
                    onChange={e => setEditMaterials(e.target.value)}
                    placeholder="https://..."
                    className="of-input mt-1 h-9 w-full px-3 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">{t('groups.f_prerequisites')}</span>
                  <input
                    value={editPrereq}
                    onChange={e => setEditPrereq(e.target.value)}
                    maxLength={500}
                    className="of-input mt-1 h-9 w-full px-3 text-xs"
                  />
                </label>
                <button type="submit" disabled={busy} className="of-btn of-btn-primary px-4 py-2 text-xs">
                  {t('common.save')}
                </button>
              </form>
            )}

            {/* Ləğv səbəbi */}
            {showCancel && (
              <div className="mt-3 rounded-xl bg-[var(--danger-bg)] p-3.5">
                <input
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  placeholder={t('groups.cancel_reason_ph')}
                  maxLength={300}
                  className="of-input h-9 w-full px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    void call(
                      'cancel_group_lesson',
                      { p_group_id: card.id, p_reason: cancelReason || null },
                      t('groups.cancelled_done')
                    )
                  }
                  disabled={busy}
                  className="of-btn of-btn-outline-danger mt-2 px-4 py-2 text-xs"
                >
                  {t('groups.cancel_confirm')}
                </button>
              </div>
            )}

            {/* Yeni vaxt təklifi */}
            {showReschedule && (
              <div className="mt-3 rounded-xl bg-[var(--bg-soft)] p-3.5">
                <input
                  type="datetime-local"
                  value={newTime}
                  onChange={e => setNewTime(e.target.value)}
                  className="of-input h-9 w-full px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const iso = newTime ? new Date(newTime).toISOString() : null
                    if (!iso) return
                    void call(
                      'propose_group_reschedule',
                      { p_group_id: card.id, p_new_scheduled_at: iso },
                      t('groups.reschedule_proposed')
                    )
                    setShowReschedule(false)
                  }}
                  disabled={busy || !newTime}
                  className="of-btn of-btn-primary mt-2 px-4 py-2 text-xs"
                >
                  {t('groups.reschedule_send')}
                </button>
              </div>
            )}

            {/* İştirak işarələməsi (in_progress — müəllim düzəliş edə bilir) */}
            {card.status === 'in_progress' && (
              <div className="mt-4">
                <h3 className="text-xs font-bold text-[var(--text-primary)]">{t('groups.attendance_title')}</h3>
                <ul className="mt-2 space-y-2">
                  {participants
                    .filter(p => ['registered', 'attended', 'absent'].includes(p.status))
                    .map(p => (
                      <li
                        key={p.user_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3.5 py-2.5"
                      >
                        <div>
                          <span className="text-xs font-medium text-[var(--text-primary)]">{participantName(p)}</span>
                          <span className="ml-2 text-[11px] text-[var(--text-secondary)]">
                            ({t(`groups.pstatus_${p.status}`)})
                          </span>
                          {p.student_confirmed_at && (
                            <span className="ml-2 text-[11px] font-semibold text-[var(--success-text)]">
                              ✓ {t('groups.student_self_confirmed')}
                            </span>
                          )}
                        </div>
                        <span className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void call(
                                'mark_group_attendance',
                                { p_group_id: card.id, p_user_id: p.user_id, p_present: true },
                                t('groups.marked_attended')
                              )
                            }
                            disabled={busy}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                              p.status === 'attended'
                                ? 'bg-[var(--primary)] text-white'
                                : 'bg-[var(--success-bg)] text-[var(--success-text)]'
                            }`}
                          >
                            ✓ {t('groups.attended')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void call(
                                'mark_group_attendance',
                                { p_group_id: card.id, p_user_id: p.user_id, p_present: false },
                                t('groups.marked_absent')
                              )
                            }
                            disabled={busy}
                            className={`rounded-lg px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                              p.status === 'absent'
                                ? 'bg-[var(--danger-text)] text-white'
                                : 'bg-[var(--danger-bg)] text-[var(--danger-text)]'
                            }`}
                          >
                            ✕ {t('groups.absent')}
                          </button>
                        </span>
                      </li>
                    ))}
                </ul>
                <p className="mt-2 text-[11px] text-[var(--text-secondary)]">{t('groups.attendance_hint')}</p>
              </div>
            )}

            {/* Təkrar-vaxt cavabları (müəllim görür) */}
            {card.proposed_scheduled_at && (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                📅 {t('groups.reschedule_status')}:{' '}
                {participants.filter(p => p.status === 'registered').length > 0
                  ? `${participants.filter(p => p.reschedule_response === 'accept').length}/${participants.filter(p => p.status === 'registered').length}`
                  : '—'}
              </p>
            )}
          </div>
        )}

        {/* Texniki problem bildirişi forması */}
        {showIssueForm && user && (
          <form onSubmit={handleReportIssue} className="of-card mt-4 p-4">
            <h3 className="text-xs font-bold text-[var(--text-primary)]">⚠ {t('groups.report_issue_title')}</h3>
            <textarea
              value={issueText}
              onChange={e => setIssueText(e.target.value)}
              rows={3}
              minLength={5}
              maxLength={500}
              required
              placeholder={t('groups.report_issue_ph')}
              className="of-input mt-2 w-full px-3 py-2 text-xs"
            />
            <div className="mt-2 flex gap-2">
              <button type="submit" disabled={busy} className="of-btn of-btn-primary px-4 py-1.5 text-xs">
                {t('groups.report_issue_submit')}
              </button>
              <button
                type="button"
                onClick={() => setShowIssueForm(false)}
                className="of-btn of-btn-outline-primary px-4 py-1.5 text-xs"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}

        {/* Səlahiyyətli üzvlər üçün iştirakçı siyahısı */}
        {user && participants.filter(p => p.status !== 'withdrawn').length > 0 && (
          <div className="of-card mt-4 p-5">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">{t('groups.participants_title')}</h2>
            <ul className="mt-2.5 divide-y divide-[var(--border)]">
              {participants
                .filter(p => p.status !== 'withdrawn')
                .map(p => (
                  <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                    <Link to={`/profile/${p.user_id}`} className="font-medium text-[var(--primary)] hover:underline">
                      {participantName(p)}
                    </Link>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {t(`groups.pstatus_${p.status}`)}
                      {p.student_confirmed_at ? ` · ✓ ${t('groups.student_self_confirmed')}` : ''}
                      {p.reschedule_response ? ` · ${t('groups.reschedule_' + p.reschedule_response + '_label')}` : ''}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}

        {msg && (
          <p className="of-banner of-banner-success mt-4 text-xs" role="status">
            ✓ {msg}
          </p>
        )}
        {error && (
          <p className="of-banner of-banner-danger mt-4 text-xs" role="alert">
            {error}
          </p>
        )}

        {/* Ortaq Jitsi Video Otağı */}
        {roomName && (
          <div className="of-card mt-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-card)] px-4 py-2.5">
              <span className="text-xs font-semibold text-[var(--text-primary)]">📹 {t('groups.room_title')}</span>
              <button
                type="button"
                onClick={() => setRoomName(null)}
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--primary)] hover:underline"
              >
                {t('groups.close_room')}
              </button>
            </div>
            <JitsiMeet
              roomName={roomName}
              displayName={myProfile?.full_name || user?.email || ''}
              avatarUrl={myProfile?.avatar_url ?? undefined}
            />
          </div>
        )}
      </div>
    </>
  )
}
