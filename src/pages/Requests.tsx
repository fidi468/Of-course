
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useCredits } from '../hooks/useCredits'
import { useTranslation } from 'react-i18next'
import CrowAvatar from '../components/CrowAvatar'
import { formatDMY, formatTimeRange } from '../lib/azDate'
import { formatRelativeTime, TIME_LOCALES } from '../lib/notificationBits'
import { skillName } from '../lib/skillI18n'
import { fmtDuration } from '../lib/duration'
import { dbErrorText } from '../lib/formValidation'
import { SkeletonRow } from '../components/Skeleton'

type RequestStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'completed'
  | 'cancelled'

type LessonRequest = {
  id: number
  requester_id: string
  teacher_id: string
  skill_id: number
  duration_hours: number
  message: string | null
  scheduled_at: string | null
  status: RequestStatus
  created_at: string
  /** Migrasiya 51: sınaq dərsi (0.5 kredit / 30 dəq) */
  is_trial: boolean
  /** Migrasiya 51: kredit qorunması vəziyyəti */
  escrow_status: 'none' | 'held' | 'released' | 'refunded'
  requester: {
    id: string
    full_name: string
    avatar_url: string | null
    /** Müəllim tərəfindən "balans kifayət etmir" yoxlaması üçün (UX) */
    credit_balance: number | null
  } | null
  teacher: {
    id: string
    full_name: string
    avatar_url: string | null
    credit_balance: number | null
  } | null
  skill: {
    id: number
    name: string
    category: string
  } | null
}

// Supabase sorğu helper-i (setState yoxdur — komponent xaricində təmiz funksiya)
async function fetchLessonRequests(userId: string) {
  return supabase
    .from('lesson_requests')
    .select(`
      id,
      requester_id,
      teacher_id,
      skill_id,
      duration_hours,
      message,
      scheduled_at,
      status,
      created_at,
      is_trial,
      escrow_status,
      requester:profiles!lesson_requests_requester_id_fkey (
        id,
        full_name,
        avatar_url,
        credit_balance
      ),
      teacher:profiles!lesson_requests_teacher_id_fkey (
        id,
        full_name,
        avatar_url,
        credit_balance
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

// Status → i18n açarı
const statusLabelKeys: Record<RequestStatus, string> = {
  pending: 'requests.statusPending',
  accepted: 'requests.statusAccepted',
  rejected: 'requests.statusRejected',
  completed: 'requests.statusCompleted',
  cancelled: 'requests.statusCancelled',
}

// Status → çip sinifi (HƏMİŞƏ mətnlə birlikdə — rəng yalnız daşıyıcıdır)
const statusChipClass: Record<RequestStatus, string> = {
  pending: 'of-chip of-chip-warning',
  accepted: 'of-chip of-chip-info',
  rejected: 'of-chip of-chip-danger',
  completed: 'of-chip of-chip-success',
  cancelled: 'of-chip of-chip-danger',
}

function Requests() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const { balance } = useCredits()

  const lang = i18n.resolvedLanguage ?? 'az'
  const relLocale = TIME_LOCALES[lang] ?? 'az-AZ'

  const [requests, setRequests] = useState<LessonRequest[]>([])
  const [activeTab, setActiveTab] = useState<'incoming' | 'outgoing'>(
    'incoming'
  )
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [actionError, setActionError] = useState('')
  const [processingId, setProcessingId] = useState<number | null>(null)
  const [successMessage, setSuccessMessage] = useState('')

  // Əməliyyatlardan sonra siyahını səssiz yeniləyir (loading-i yenidən true etmir)
  const loadRequests = useCallback(async () => {
    if (!user) return

    const { data, error } = await fetchLessonRequests(user.id)

    if (error) {
      setPageError(error.message)
      setLoading(false)
      return
    }

    setRequests((data ?? []) as unknown as LessonRequest[])
    setLoading(false)
  }, [user])

  // react.dev tövsiyəsi: fetch funksiyası effect daxilində,
  // bütün setState çağırışları await-dən SONRA olur
  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function fetchRequests() {
      const { data, error } = await fetchLessonRequests(userId)

      if (ignore) return

      if (error) {
        setPageError(error.message)
        setLoading(false)
        return
      }

      setRequests((data ?? []) as unknown as LessonRequest[])
      setLoading(false)
    }

    void fetchRequests()

    return () => {
      ignore = true
    }
  }, [user])

  const incomingRequests = requests.filter(
    request => request.teacher_id === user?.id
  )

  const outgoingRequests = requests.filter(
    request => request.requester_id === user?.id
  )

  const visibleRequests =
    activeTab === 'incoming' ? incomingRequests : outgoingRequests

  async function handleRespond(requestId: number, accept: boolean) {
    if (processingId !== null) return

    setProcessingId(requestId)
    setActionError('')
    setSuccessMessage('')

    try {
      const { error } = await supabase.rpc('respond_to_request', {
        p_request_id: requestId,
        p_accept: accept,
      })

      if (error) {
        setActionError(dbErrorText(error, t))
      } else {
        setSuccessMessage(
          accept ? t('requests.acceptedMsg') : t('requests.rejectedMsg')
        )
        await loadRequests()
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : t('requests.unexpected')
      )
    } finally {
      setProcessingId(null)
    }
  }

  async function handleCancel(requestId: number) {
    if (processingId !== null) return

    const confirmed = window.confirm(t('requests.confirmCancel'))

    if (!confirmed) return

    setProcessingId(requestId)
    setActionError('')
    setSuccessMessage('')

    try {
      const { error } = await supabase.rpc('cancel_request', {
        p_request_id: requestId,
      })

      if (error) {
        setActionError(dbErrorText(error, t))
      } else {
        setSuccessMessage(t('requests.cancelledMsg'))
        await loadRequests()
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : t('requests.unexpected')
      )
    } finally {
      setProcessingId(null)
    }
  }

  // NOTE: Manual "Complete Lesson" button intentionally removed.
  // Lesson completion is now fully automatic via server-side pg_cron job
  // (auto_complete_expired_lessons RPC in migration 10).
  // Credits are transferred only after the full lesson duration has elapsed,
  // never by manual user action. See SECURITY-AUDIT-REPORT.md for details.

  function getPerson(request: LessonRequest) {
    return activeTab === 'incoming'
      ? request.requester
      : request.teacher
  }

  /* Tarix sətri: "14 dekabr 2026 · 14:00–16:00" və s. */
  function describeSchedule(request: LessonRequest): {
    date: string
    time: string
  } {
    if (!request.scheduled_at) {
      return { date: t('requests.dateNotSet'), time: '' }
    }
    const start = new Date(request.scheduled_at)
    return {
      date: formatDMY(start),
      time: formatTimeRange(start, request.duration_hours),
    }
  }

  /* Şagirdin balansı seans xərcini ödürmür? (UX xəbərdarlığı) */
  function balanceTooLow(request: LessonRequest): boolean {
    const studentBalance =
      activeTab === 'incoming'
        ? request.requester?.credit_balance
        : balance
    return (
      studentBalance !== null &&
      studentBalance !== undefined &&
      studentBalance < request.duration_hours
    )
  }

  return (
    <div className="min-h-screen bg-[var(--bg-page)] px-4 py-8 text-[var(--text-primary)] sm:px-6">
      <div className="mx-auto max-w-[1200px]">

        {/* Header — sola hizalı */}
        <header>
          <span className="of-chip of-chip-info">
            {t('requests.eyebrow')}
          </span>

          <h1 className="mt-4 text-[40px] font-bold leading-tight">
            {t('requests.title')}
          </h1>

          <p className="mt-2 max-w-2xl text-lg text-[var(--text-secondary)]">
            {t('requests.subtitle')}
          </p>
        </header>

        {/* Sayğac kartları */}
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="flex h-[112px] flex-col justify-center gap-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-soft)] p-5">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t('requests.statIncoming')}
            </p>
            <p className="text-[32px] font-bold leading-tight text-[var(--primary)]">
              {incomingRequests.length}
            </p>
          </div>

          <div className="flex h-[112px] flex-col justify-center gap-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-soft)] p-5">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t('requests.statOutgoing')}
            </p>
            <p className="text-[32px] font-bold leading-tight text-[var(--primary)]">
              {outgoingRequests.length}
            </p>
          </div>

          <div className="flex h-[112px] flex-col justify-center gap-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--warning-bg)] p-5">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t('requests.statPending')}
            </p>
            <p className="text-[32px] font-bold leading-tight text-[var(--warning-text)]">
              {requests.filter(r => r.status === 'pending').length}
            </p>
          </div>
        </div>

        {/* Tablar */}
        <div className="of-tabs mt-8">
          <button
            onClick={() => {
              setActiveTab('incoming')
              setActionError('')
              setSuccessMessage('')
            }}
            aria-pressed={activeTab === 'incoming'}
            className={`of-tab ${activeTab === 'incoming' ? 'of-tab-active' : ''}`}
          >
            {t('requests.tabIncoming')} ({incomingRequests.length})
          </button>

          <button
            onClick={() => {
              setActiveTab('outgoing')
              setActionError('')
              setSuccessMessage('')
            }}
            aria-pressed={activeTab === 'outgoing'}
            className={`of-tab ${activeTab === 'outgoing' ? 'of-tab-active' : ''}`}
          >
            {t('requests.tabOutgoing')} ({outgoingRequests.length})
          </button>
        </div>

        {/* Mesajlar */}
        {successMessage && (
          <div role="status" className="of-banner of-banner-success mt-5">
            ✓ {successMessage}
          </div>
        )}

        {actionError && (
          <div role="alert" className="of-banner of-banner-danger mt-5">
            {actionError}
          </div>
        )}

        {/* Sorğu siyahısı */}
        <section className="mt-6">
          {loading ? (
            /* Bug #1 — skeleton sətirləri (mətn əvəzi) */
            <div className="space-y-3" aria-busy="true">
              <SkeletonRow lines={3} />
              <SkeletonRow lines={3} />
              <SkeletonRow lines={3} />
            </div>
          ) : pageError ? (
            <div role="alert" className="of-banner of-banner-danger mt-5">
              {t('requests.loadFailed', { message: pageError })}
            </div>
          ) : visibleRequests.length === 0 ? (
            /* Boş hal — qarğa illüstrasiyası ilə */
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border)] px-6 py-12 text-center">
              <CrowAvatar size={72} />

              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                {t('requests.emptyTitle')}
              </h2>

              <p className="max-w-sm text-sm leading-5 text-[var(--text-secondary)]">
                {activeTab === 'incoming'
                  ? t('requests.emptyIncoming')
                  : t('requests.emptyOutgoing')}
              </p>

              <Link
                to="/skills"
                className="of-btn of-btn-primary mt-3 h-11 px-6 text-sm"
              >
                {t('requests.emptyAction')}
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {visibleRequests.map(request => {
                const person = getPerson(request)
                const isPending = request.status === 'pending'
                const isAccepted = request.status === 'accepted'
                const isProcessing = processingId === request.id
                const schedule = describeSchedule(request)
                const lowBalance = isPending && balanceTooLow(request)

                /* Kredit təsiri — minus işarəsi YOX, ↑/↓ qaydası */
                const creditText =
                  activeTab === 'incoming'
                    ? t('requests.creditEarned', { count: request.duration_hours })
                    : t('requests.creditSpent', { count: request.duration_hours })
                const creditClass =
                  activeTab === 'incoming'
                    ? 'text-[var(--success-text)]'
                    : 'text-[var(--text-primary)]'

                /* Escrow çipi (migrasiya 51): gələn tərəfdə — şagirdin krediti
                   bloklanıb (zəmanət); gedən tərəfdə — mənim kreditim bloklanıb.
                   Ləğvdə — qaytarıldı. */
                const isRequester = request.requester_id === user?.id
                const escrowChip =
                  isAccepted && request.escrow_status === 'held'
                    ? isRequester
                      ? t('requests.escrowHeldMine', {
                          count: request.duration_hours,
                        })
                      : t('requests.escrowHeldStudent', {
                          count: request.duration_hours,
                        })
                    : request.status === 'cancelled' && request.escrow_status === 'refunded'
                      ? t('requests.escrowRefunded')
                      : null

                return (
                  <article
                    key={request.id}
                    className="of-card flex flex-col gap-4 p-6"
                  >
                    {/* Üst sətir: status çipi + vaxt | kredit təsiri */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className={statusChipClass[request.status]}>
                          {t(statusLabelKeys[request.status])}
                        </span>
                        <span className="text-[13px] text-[var(--text-secondary)]">
                          {formatRelativeTime(request.created_at, relLocale)}
                        </span>
                        {request.is_trial && (
                          <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)]">
                            {t('requests.trialBadge')}
                          </span>
                        )}
                      </div>

                      <span className={`text-sm font-medium ${creditClass}`}>
                        {creditText}
                      </span>
                    </div>

                    {/* Escrow çipi — kredit bloklanıb / qaytarılıb */}
                    {escrowChip && (
                      <p className="rounded-xl bg-[var(--bg-soft)] px-4 py-2.5 text-[13px] font-medium text-[var(--primary)]">
                        🔒 {escrowChip}
                      </p>
                    )}

                    {/* Başlıq — bacarıq adı */}
                    <h2 className="break-words text-[22px] font-bold leading-tight text-[var(--text-primary)]">
                      {skillName(
                        request.skill?.name ?? t('requests.lesson'),
                        t
                      )}
                    </h2>

                    {/* Məlumat sətri */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[var(--text-secondary)]">
                      <span className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-xs font-bold text-[var(--primary-contrast)]">
                          {person?.avatar_url ? (
                            <img
                              src={person.avatar_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            (person?.full_name || '?')
                              .charAt(0)
                              .toUpperCase()
                          )}
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {person?.full_name || t('requests.user')}
                        </span>
                      </span>

                      {schedule.date && (
                        <span>{schedule.date}</span>
                      )}

                      {schedule.time && (
                        <span>{schedule.time}</span>
                      )}

                      <span>
                        {fmtDuration(request.duration_hours, t)}
                      </span>
                    </div>

                    {/* Mesaj qutusu */}
                    {request.message && (
                      <div className="rounded-xl bg-[var(--bg-soft)] px-4 py-3">
                        <span className="mb-1 block text-[13px] font-medium text-[var(--text-secondary)]">
                          {t('requests.messageLabel')}
                        </span>
                        <p className="text-sm leading-5 text-[var(--text-primary)]">
                          {request.message}
                        </p>
                      </div>
                    )}

                    {/* Balans xəbərdarlığı — təsdiq bağlanır */}
                    {lowBalance && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[var(--warning-bg)] px-4 py-3 text-sm font-medium text-[var(--warning-text)]"
                      >
                        {t('requests.balanceShort', {
                          count: request.duration_hours,
                        })}
                      </div>
                    )}

                    {/* Düymələr — sağa hizalı */}
                    <div className="flex flex-wrap justify-end gap-3">
                      {activeTab === 'incoming' && isPending && (
                        <>
                          <button
                            disabled={processingId !== null}
                            onClick={() => handleRespond(request.id, false)}
                            className="of-btn of-btn-outline-danger h-10 px-5 text-sm"
                          >
                            {t('requests.reject')}
                          </button>

                          <button
                            disabled={processingId !== null || lowBalance}
                            onClick={() => handleRespond(request.id, true)}
                            title={
                              lowBalance
                                ? t('requests.balanceShort', { count: request.duration_hours })
                                : undefined
                            }
                            className="of-btn of-btn-primary h-10 px-5 text-sm"
                          >
                            {isProcessing ? t('requests.wait') : t('requests.confirm')}
                          </button>
                        </>
                      )}

                      {(isAccepted || request.status === 'completed') && (
                        <Link
                          to={`/messages?lesson=${request.id}`}
                          className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
                        >
                          {t('chat.lessonChatBtn')}
                        </Link>
                      )}

                      {isAccepted && (
                        <Link
                          to={`/lessons/${request.id}/room`}
                          className="of-btn of-btn-primary h-10 px-5 text-sm"
                        >
                          {t('liveLesson.joinShort')}
                        </Link>
                      )}

                      {(isPending || isAccepted) && activeTab === 'outgoing' && (
                        <button
                          disabled={processingId !== null}
                          onClick={() => handleCancel(request.id)}
                          className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
                        >
                          {t('requests.cancelRequest')}
                        </button>
                      )}

                      {(isPending || isAccepted) && activeTab === 'incoming' && isAccepted && (
                        <button
                          disabled={processingId !== null}
                          onClick={() => handleCancel(request.id)}
                          className="of-btn of-btn-outline-primary h-10 px-5 text-sm"
                        >
                          {t('requests.cancelBtn')}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {/* Qeyd */}
        <div className="of-soft mt-8 rounded-2xl border-2 border-[var(--border)] p-4 text-sm leading-6 text-[var(--text-secondary)]">
          <strong className="text-[var(--primary)]">{t('requests.noteLabel')}</strong>{' '}
          {t('requests.noteText')}
        </div>
      </div>
    </div>
  )
}

export default Requests
