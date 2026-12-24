/**
 * GroupDetail — qrup dərsi səhifəsi: məlumat + qeydiyyat + idarəetmə.
 *
 * - İctimai məlumat: group_lesson_cards (VIEW) + iştirakçı siyahısı
 *   (yalnız giriş etmişlər görür — RLS).
 * - Tələbə: qeydiyyat / çıxış / waitlist / təkrar-vaxt cavabı.
 * - Müəllim: təsdiq, ləğv, yeni vaxt təklifi, iştirak işarələmə,
 *   tamamla (kredit köçürmə), otaq açılışı (get_group_room RPC —
 *   server tərəfli səlahiyyət yoxlaması).
 * - Jitsi: mövcud JitsiMeet komponenti yenidən istifadə olunur.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { dbErrorText } from '../lib/formValidation'
import Seo from '../components/Seo'
import JitsiMeet from '../components/JitsiMeet'

type Card = {
  id: string
  teacher_id: string
  teacher_name: string | null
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
  proposed_scheduled_at: string | null
  cancel_reason: string | null
  participant_count: number
  waitlist_count: number
}

type Participant = {
  user_id: string
  status: string
  reschedule_response: string | null
  profile?: { full_name: string | null; avatar_url: string | null }[] | null
}

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation()
  const { user } = useAuth()
  const [myProfile, setMyProfile] = useState<{ full_name: string | null; avatar_url: string | null } | null>(null)

  const [card, setCard] = useState<Card | null>(null)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [roomName, setRoomName] = useState<string | null>(null)
  const [showReschedule, setShowReschedule] = useState(false)
  const [newTime, setNewTime] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [showCancel, setShowCancel] = useState(false)

  const isTeacher = !!user && card?.teacher_id === user.id
  const myPart = user ? participants.find(p => p.user_id === user.id) : null
  const iAmRegistered = myPart?.status === 'registered'

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const { data: c, error: e1 } = await supabase
        .from('group_lesson_cards')
        .select('*')
        .eq('id', id)
        .single()
      if (e1) throw e1
      setCard(c as Card)

      if (user) {
        const { data: parts } = await supabase
          .from('group_participants')
          .select('user_id, status, reschedule_response, profile:profiles(full_name, avatar_url)')
          .eq('group_lesson_id', id)
        // FK join massiv qaytarır — tip elanımız da massivdir
        setParticipants((parts ?? []) as Participant[])
      }
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setLoading(false)
    }
  }, [id, t, user])

  useEffect(() => {
    void load()
  }, [load])

  // öz profilim (Jitsi displayName/avatar üçün)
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

  async function call(rpc: string, params: Record<string, unknown>, okMsg: string) {
    if (!user) return
    setBusy(true)
    setError(null)
    setMsg(null)
    try {
      const { error: err } = await supabase.rpc(rpc, params)
      if (err) throw err
      setMsg(okMsg)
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

  if (loading) {
    return <p className="py-16 text-center text-xs text-[var(--text-secondary)]">{t('common.loading')}</p>
  }
  if (!card) {
    return (
      <div className="py-16 text-center">
        <p className="text-xs text-[var(--text-secondary)]">{t('groups.not_found')}</p>
        <Link to="/groups" className="mt-3 inline-block text-xs text-[var(--primary)] hover:underline">
          ← {t('groups.back')}
        </Link>
      </div>
    )
  }

  const now = Date.now()
  const deadlinePassed = new Date(card.registration_deadline).getTime() < now
  const full = card.participant_count >= card.max_participants
  const roomOpen = ['confirmed', 'in_progress'].includes(card.status) &&

    new Date(card.scheduled_at).getTime() - 15 * 60 * 1000 < now

  return (
    <>
      <Seo titleKey={card.title} descKey={card.description ?? card.skill_name} path={`/groups/${card.id}`} />

      <div className="mx-auto max-w-3xl px-4 py-6">
        <Link to="/groups" className="text-xs text-[var(--primary)] hover:underline">
          ← {t('groups.back')}
        </Link>

        {/* Başlıq */}
        <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-5">
          <h1 className="text-xl font-bold text-[var(--text)]">{card.title}</h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {card.skill_name} · {card.category} · {t(`groups.diff_${card.difficulty}`)} · {t(`groups.lang_${card.language}`)}
          </p>

          <div className="mt-4 grid gap-2 text-xs text-[var(--text-secondary)] sm:grid-cols-2">
            <p>👨‍🏫 <Link to={`/profile/${card.teacher_id}`} className="text-[var(--primary)] hover:underline">
              {card.teacher_name ?? '—'}
            </Link></p>
            <p>🕒 {new Date(card.scheduled_at).toLocaleString()} ({card.duration_hours} {t('groups.hour_short')})</p>
            <p>💛 {card.credit_cost} {t('groups.credits')} / {t('groups.per_student')}</p>
            <p>⏳ {t('groups.deadline')}: {new Date(card.registration_deadline).toLocaleString()}</p>
            <p>👥 <b className="text-[var(--text)]">{card.participant_count}</b> / {card.max_participants}
              {' '}({t('groups.min_short')}: {card.min_participants})
              {card.waitlist_count > 0 && ` · ⏳ ${card.waitlist_count}`}</p>
            <p>📢 {t(`groups.status_${card.status}`)}</p>
          </div>

          {card.description && (
            <p className="mt-4 whitespace-pre-line text-xs leading-6 text-[var(--text)]">
              {card.description}
            </p>
          )}

          {card.cancel_reason && card.status === 'cancelled' && (
            <p className="mt-3 rounded-lg bg-[#fde8e8] px-3 py-2 text-[11px] text-[#a11d1d]">
              {t('groups.cancel_reason')}: {card.cancel_reason}
            </p>
          )}
        </div>

        {/* Tələbə əməliyyatları */}
        {user && !isTeacher && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
            {!iAmRegistered && ['open', 'confirmed'].includes(card.status) && !deadlinePassed && !full && (
              <button
                onClick={() => void call('join_group_lesson', { p_group_id: card.id }, t('groups.action_join'))}
                disabled={busy}
                className="w-full rounded-lg bg-[var(--primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {t('groups.join')} — {card.credit_cost} {t('groups.credits')}
              </button>
            )}

            {!iAmRegistered && !deadlinePassed && ['open', 'confirmed'].includes(card.status) && full && (
              <button
                onClick={() => void call('join_group_waitlist', { p_group_id: card.id }, t('groups.action_waitlist'))}
                disabled={busy}
                className="w-full rounded-lg border border-[var(--primary)] px-4 py-2.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--bg-muted)] disabled:opacity-50"
              >
                {t('groups.join_waitlist')}
              </button>
            )}

            {iAmRegistered && (
              <>
                <p className="text-[11px] text-[var(--text-secondary)]">✓ {t('groups.registered_hint')}</p>
                <button
                  onClick={() => void call('leave_group_lesson', { p_group_id: card.id }, t('groups.action_leave'))}
                  disabled={busy}
                  className="mt-2 w-full rounded-lg border border-[var(--border)] px-4 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-50"
                >
                  {t('groups.leave')}
                </button>

                {/* Təkrar-vaxt təklifinə cavab */}
                {card.proposed_scheduled_at && myPart && !myPart.reschedule_response && (
                  <div className="mt-3 rounded-lg bg-[#fff4d6] p-3">
                    <p className="text-[11px] text-[#8a6d00]">
                      {t('groups.reschedule_prompt')}: <b>{new Date(card.proposed_scheduled_at).toLocaleString()}</b>
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => void call('respond_group_reschedule', { p_group_id: card.id, p_accept: true }, t('groups.reschedule_accepted'))}
                        disabled={busy}
                        className="flex-1 rounded-lg bg-[#1d7a35] px-3 py-2 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        ✓ {t('groups.reschedule_accept')}
                      </button>
                      <button
                        onClick={() => void call('respond_group_reschedule', { p_group_id: card.id, p_accept: false }, t('groups.reschedule_declined'))}
                        disabled={busy}
                        className="flex-1 rounded-lg border border-[#a11d1d] px-3 py-2 text-[11px] font-semibold text-[#a11d1d] hover:bg-[#fde8e8] disabled:opacity-50"
                      >
                        ✕ {t('groups.reschedule_decline')}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Otaq (iştirakçı) */}
            {roomOpen && (iAmRegistered || myPart?.status === 'attended') && !roomName && (
              <button
                onClick={() => void openRoom()}
                disabled={busy}
                className="mt-3 w-full rounded-lg bg-[#1d7a35] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                📹 {t('groups.join_room')}
              </button>
            )}
          </div>
        )}

        {!user && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 text-center">
            <p className="text-xs text-[var(--text-secondary)]">{t('groups.login_to_join')}</p>
            <Link
              to="/login"
              state={{ from: `/groups/${card.id}` }}
              className="mt-2 inline-block rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              {t('nav.login')}
            </Link>
          </div>
        )}

        {/* MÜƏLLİM idarəetməsi */}
        {isTeacher && (
          <div className="mt-4 rounded-xl border-2 border-[var(--primary)] bg-[var(--bg-card)] p-4">
            <h2 className="text-sm font-bold text-[var(--text)]">🛠 {t('groups.manage_title')}</h2>

            <div className="mt-3 flex flex-wrap gap-2">
              {card.status === 'open' && card.participant_count >= card.min_participants && (
                <button
                  onClick={() => void call('confirm_group_lesson', { p_group_id: card.id }, t('groups.confirmed_done'))}
                  disabled={busy}
                  className="rounded-lg bg-[#1d7a35] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  ✓ {t('groups.confirm')}
                </button>
              )}

              {!['completed', 'cancelled'].includes(card.status) && (
                <button
                  onClick={() => setShowCancel(v => !v)}
                  className="rounded-lg border border-[#a11d1d] px-4 py-2 text-xs font-semibold text-[#a11d1d] hover:bg-[#fde8e8]"
                >
                  ✕ {t('groups.cancel_lesson')}
                </button>
              )}

              {['open', 'confirmed', 'waiting_for_participants'].includes(card.status) && (
                <button
                  onClick={() => setShowReschedule(v => !v)}
                  className="rounded-lg border border-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--bg-muted)]"
                >
                  📅 {t('groups.propose_reschedule')}
                </button>
              )}

              {roomOpen && !roomName && (
                <button
                  onClick={() => void openRoom()}
                  disabled={busy}
                  className="rounded-lg bg-[#1d7a35] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  📹 {t('groups.open_room')}
                </button>
              )}

              {card.status === 'in_progress' && (
                <button
                  onClick={() => void call('complete_group_lesson', { p_group_id: card.id }, t('groups.completed_done'))}
                  disabled={busy}
                  className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  🏁 {t('groups.complete_lesson')}
                </button>
              )}
            </div>

            {/* Ləğv səbəbi */}
            {showCancel && (
              <div className="mt-3 rounded-lg bg-[#fde8e8] p-3">
                <input
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  placeholder={t('groups.cancel_reason_ph')}
                  maxLength={300}
                  className="h-9 w-full rounded-lg border border-[#e8b4b4] bg-white px-3 text-xs outline-none"
                />
                <button
                  onClick={() => void call('cancel_group_lesson', { p_group_id: card.id, p_reason: cancelReason || null }, t('groups.cancelled_done'))}
                  disabled={busy}
                  className="mt-2 rounded-lg bg-[#a11d1d] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {t('groups.cancel_confirm')}
                </button>
              </div>
            )}

            {/* Yeni vaxt təklifi */}
            {showReschedule && (
              <div className="mt-3 rounded-lg bg-[var(--bg-muted)] p-3">
                <input
                  type="datetime-local"
                  value={newTime}
                  onChange={e => setNewTime(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs outline-none"
                />
                <button
                  onClick={() => {
                    const iso = newTime ? new Date(newTime).toISOString() : null
                    if (!iso) return
                    void call('propose_group_reschedule', { p_group_id: card.id, p_new_scheduled_at: iso }, t('groups.reschedule_proposed'))
                    setShowReschedule(false)
                  }}
                  disabled={busy || !newTime}
                  className="mt-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {t('groups.reschedule_send')}
                </button>
              </div>
            )}

            {/* İştirak işarələməsi (in_progress) */}
            {card.status === 'in_progress' && (
              <div className="mt-4">
                <h3 className="text-xs font-bold text-[var(--text)]">{t('groups.attendance_title')}</h3>
                <ul className="mt-2 space-y-2">
                  {participants.filter(p => p.status === 'registered').map(p => (
                    <li key={p.user_id} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2">
                      <span className="text-xs text-[var(--text)]">{p.profile?.[0]?.full_name ?? p.user_id.slice(0, 8)}</span>
                      <span className="flex gap-2">
                        <button
                          onClick={() => void call('mark_group_attendance', { p_group_id: card.id, p_user_id: p.user_id, p_present: true }, t('groups.marked_attended'))}
                          disabled={busy}
                          className="rounded-md bg-[#e3f5e8] px-3 py-1 text-[11px] font-semibold text-[#1d7a35] hover:bg-[#d4eedb] disabled:opacity-50"
                        >
                          ✓ {t('groups.attended')}
                        </button>
                        <button
                          onClick={() => void call('mark_group_attendance', { p_group_id: card.id, p_user_id: p.user_id, p_present: false }, t('groups.marked_absent'))}
                          disabled={busy}
                          className="rounded-md bg-[#fde8e8] px-3 py-1 text-[11px] font-semibold text-[#a11d1d] hover:bg-[#f9d6d6] disabled:opacity-50"
                        >
                          ✕ {t('groups.absent')}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[10px] text-[var(--text-secondary)]">{t('groups.attendance_hint')}</p>
              </div>
            )}

            {/* Təkrar-vaxt cavabları (müəllim görür) */}
            {card.proposed_scheduled_at && (
              <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
                📅 {t('groups.reschedule_status')}: {
                  participants.filter(p => p.status === 'registered').length > 0
                    ? `${participants.filter(p => p.reschedule_response === 'accept').length}/${participants.filter(p => p.status === 'registered').length}`
                    : '—'
                }
              </p>
            )}
          </div>
        )}

        {/* İştirakçılar (giriş etmişlər üçün) */}
        {user && participants.length > 0 && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
            <h2 className="text-sm font-bold text-[var(--text)]">{t('groups.participants_title')}</h2>
            <ul className="mt-2 space-y-1">
              {participants.filter(p => p.status !== 'withdrawn').map(p => (
                <li key={p.user_id} className="flex items-center justify-between text-xs">
                  <Link to={`/profile/${p.user_id}`} className="text-[var(--primary)] hover:underline">
                    {p.profile?.[0]?.full_name ?? p.user_id.slice(0, 8)}
                  </Link>
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    {t(`groups.pstatus_${p.status}`)}
                    {p.reschedule_response ? ` · ${t('groups.reschedule_' + p.reschedule_response)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {msg && <p className="mt-3 rounded-lg bg-[#e3f5e8] px-3 py-2 text-xs text-[#1d7a35]" role="status">✓ {msg}</p>}
        {error && <p className="mt-3 rounded-lg bg-[#fde8e8] px-3 py-2 text-xs text-[#a11d1d]" role="alert">{error}</p>}

        {/* Jitsi otağı */}
        {roomName && (
          <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border)]">
            <div className="flex items-center justify-between bg-[var(--bg-card)] px-4 py-2">
              <span className="text-xs font-semibold text-[var(--text)]">📹 {t('groups.room_title')}</span>
              <button onClick={() => setRoomName(null)} className="text-xs text-[var(--text-secondary)] hover:underline">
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
