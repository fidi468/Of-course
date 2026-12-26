/**
 * LessonRoom — tam ekran video dərs otağı səhifəsi.
 *
 * Route: /lessons/:requestId/room
 *
 * Workflow:
 * 1. URL-dən requestId oxuyur
 * 2. useLessonRoom hook-u ilə otaq məlumatlarını əldə edir
 * 3. Dərs `start_lesson` RPC-i ilə başladılır (server tərəfindən vaxt qeyd olunur)
 * 4. Countdown timer server vaxtına əsaslanır (səhifə yenilənsə də sıfırlanmır)
 * 5. Vaxt bitəndə `complete_lesson` RPC-i çağrılır (server kredit köçürür)
 * 6. "Çıxış" düyməsi — /sessions səhifəsinə qayıdır
 *
 * Təhlükəsizlik:
 * - Kredit köçürülməsi yalnız server tərəfindən (complete_lesson RPC)
 * - Timer yalnız göstəriş üçündür — kreditə qərar vermir
 * - complete_lesson vaxt yoxlaması edir (dərs müddəti tamamlanmalıdır)
 */

import { useParams, useNavigate, Link } from 'react-router-dom'
import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useLessonRoom } from '../hooks/useLessonRoom'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import VideoRoom from '../components/VideoRoom'
import LessonMaterials from '../components/LessonMaterials'
import ClassroomWarningModal from '../components/ClassroomWarningModal'

function formatTime(seconds: number): string {
  if (seconds <= 0) return '00:00:00'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function LessonRoom() {
  const { requestId } = useParams<{ requestId: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = useTranslation()

  const parsedRequestId = requestId ? Number(requestId) : null
  const { loading, errorKey, roomName, lessonRequest, isParticipant, timing, refreshTiming } =
    useLessonRoom(parsedRequestId)

  // Stabil callbacks — JitsiMeet-in hər re-renderdə yenidən başlatılmasının qarşısını alır
  const handleBackToSessions = useCallback(
    () => navigate('/sessions', { replace: true }),
    [navigate]
  )
  const handleJitsiError = useCallback((msg: string) => {
    console.error('Jitsi error:', msg)
  }, [])

  // Jitsi videoConferenceJoined → digər iştirakçıya bildiriş.
  // VƏZİFƏ PAYI: yalnız bildirişdir — attendance (mark_joined) və kredit
  // mexanizmi ilə heç bir əlaqəsi yoxdur. Sessiyada bir dəfə çağırılır
  // (Jitsi reconnect-lərdə hadisəni təkrar ata bilər; server tərəfdə əlavə
  // 3 dəqiqəlik dedupe də var).

  // Countdown timer state — server vaxtına əsaslanır
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [lessonStarted, setLessonStarted] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [completeMessage, setCompleteMessage] = useState('')

  // Materiallar paneli (Feature 1.3)
  const [showMaterials, setShowMaterials] = useState(false)

  // Dərs otağı xəbərdarlığı (Feature 5) — təsdiqləməmiş otaq göstərilmir
  const [noticeAck, setNoticeAck] = useState(false)

  // İştirak təsdiqi (Feature 1.5)
  const [myConfirmed, setMyConfirmed] = useState(false)
  const [otherConfirmed, setOtherConfirmed] = useState(false)
  const [confirming, setConfirming] = useState(false)

  // Qoşulma bildirişi sessiyada bir dəfə
  const joinNotifiedRef = useRef(false)

  const handleJitsiJoined = useCallback(() => {
    if (!parsedRequestId || joinNotifiedRef.current) return
    joinNotifiedRef.current = true

    void supabase
      .rpc('notify_participant_joined', { p_request_id: parsedRequestId })
      .then(({ error: notifyErr }) => {
        if (notifyErr) {
          // Bildiriş uğursuz olarsa — reconnect-də yenidən cəhd üçün reset
          joinNotifiedRef.current = false
          console.error('notify_participant_joined error:', notifyErr.message)
        }
      })
  }, [parsedRequestId])

  // Dərsi başlat və complete_lesson çağır — inline olaraq effect-lərdə

  // Timing məlumatları gələndə timer-i yenilə
  useEffect(() => {
    if (!timing) return

    const captured = timing // null-yoxlamadan sonra capture et

    // Pattern C: inner async funksiya içində setState
    async function applyTiming() {
      await Promise.resolve()
      setRemainingSeconds(captured.remaining_seconds)
      if (captured.lesson_started_at && !lessonStarted) {
        setLessonStarted(true)
      }
    }
    void applyTiming()
  }, [timing, lessonStarted])

  // İştirak təsdiq vəziyyətini çək (Feature 1.5) — pattern: async funksiya
  // effect daxilində, setState yalnız await-dən SONRA
  useEffect(() => {
    if (!parsedRequestId || !user) return

    let ignore = false
    const requestId = parsedRequestId
    const userId = user.id

    async function loadConfirmations() {
      const { data } = await supabase.rpc('get_attendance_confirmations', {
        p_request_id: requestId,
      })
      if (ignore || !data) return

      const rows = data as Array<{ user_id: string }>
      setMyConfirmed(rows.some(r => r.user_id === userId))
      setOtherConfirmed(rows.some(r => r.user_id !== userId))
    }

    void loadConfirmations()

    return () => {
      ignore = true
    }
  }, [parsedRequestId, user])

  const handleConfirmAttendance = useCallback(async () => {
    if (!parsedRequestId || confirming || !user) return
    setConfirming(true)
    const { error } = await supabase.rpc('confirm_attendance', {
      p_request_id: parsedRequestId,
    })
    if (error) {
      console.error('confirm_attendance error:', error.message)
      setConfirming(false)
      return
    }

    // Yenilə — event handler daxilində çağırılır, sync setState serbestdir
    const { data } = await supabase.rpc('get_attendance_confirmations', {
      p_request_id: parsedRequestId,
    })
    setConfirming(false)
    if (data) {
      const rows = data as Array<{ user_id: string }>
      setMyConfirmed(rows.some(r => r.user_id === user.id))
      setOtherConfirmed(rows.some(r => r.user_id !== user.id))
    }
  }, [parsedRequestId, confirming, user])

  // Otağa qoşulanda iştirakçı mark_joined çağırır
  // (hər iki iştirakçı qoşulanda lesson_started_at avtomatik set olunur)
  useEffect(() => {
    if (!roomName || !isParticipant || lessonRequest?.status !== 'accepted') {
      return
    }

    let cancelled = false

    async function markJoined() {
      const { error: joinErr } = await supabase.rpc('mark_joined', {
        p_request_id: parsedRequestId,
      })
      if (cancelled) return
      if (joinErr) {
        console.error('mark_joined error:', joinErr.message)
      } else {
        setLessonStarted(true)
        await refreshTiming()
      }
    }

    void markJoined()

    return () => {
      cancelled = true
    }
  }, [roomName, isParticipant, lessonRequest, parsedRequestId, refreshTiming])

  // İştirakçı otağı tərk edəndə mark_left çağır (attendance tracking)
  useEffect(() => {
    if (!roomName || !isParticipant) return

    const handleLeave = () => {
      void supabase.rpc('mark_left', { p_request_id: parsedRequestId })
    }

    // Səhifə bağlananda / navigate edəndə mark_left çağır
    window.addEventListener('beforeunload', handleLeave)

    return () => {
      window.removeEventListener('beforeunload', handleLeave)
      handleLeave()
    }
  }, [roomName, isParticipant, parsedRequestId])

  // Heartbeat — hər 30 saniyə serverə siqnal göndər
  // Bu, attendance tracking üçün etibarlı metod (beforeunload yalnız fallback)
  useEffect(() => {
    if (!roomName || !isParticipant || lessonRequest?.status !== 'accepted') return

    const interval = setInterval(() => {
      void supabase.rpc('heartbeat', { p_request_id: parsedRequestId })
    }, 30000) // 30 saniyə

    return () => clearInterval(interval)
  }, [roomName, isParticipant, lessonRequest, parsedRequestId])

  // Countdown timer — hər saniyə yenilə
  useEffect(() => {
    if (remainingSeconds === null || remainingSeconds <= 0) return
    const interval = setInterval(() => {
      setRemainingSeconds(prev => (prev !== null ? Math.max(0, prev - 1) : null))
    }, 1000)
    return () => clearInterval(interval)
  }, [remainingSeconds])

  // Vaxt bitəndə — server tərəfindən tamamlanma gözlənilir
  // CRITICAL: complete_lesson RPC artıq authenticated-a bağlıdır (migration 15).
  // Kredit köçürülməsi yalnız pg_cron (auto_complete_expired_lessons) tərəfindən baş verir.
  // Frontend yalnız status göstərir — kreditə qərar vermir.
  useEffect(() => {
    if (remainingSeconds !== 0 || lessonRequest?.status !== 'accepted' || completing) {
      return
    }

    let cancelled = false

    async function waitForServerCompletion() {
      setCompleting(true)
      setCompleteMessage(t('liveLesson.waitingForServer'))

      // Server tərəfindən tamamlanmanı gözlə (cron hər dəqiqə işləyir)
      // 5 dəqiqə ərzində hər 30 saniyə timing-i yenilə
      for (let i = 0; i < 10; i++) {
        if (cancelled) return
        await new Promise(resolve => setTimeout(resolve, 30000))
        if (cancelled) return
        await refreshTiming()
        if (cancelled) return
        // Əgər status dəyişibsə (completed/pending_review) — mesajı yenilə
        if (timing?.status === 'completed') {
          setCompleteMessage(t('liveLesson.completedMsg'))
          setCompleting(false)
          return
        }
        if (timing?.status === 'pending_review') {
          setCompleteMessage(t('liveLesson.pendingReview'))
          setCompleting(false)
          return
        }
      }

      // 5 dəqiqə sonra hələ də gözləyirsə — timeout mesajı
      if (!cancelled) {
        setCompleteMessage(t('liveLesson.serverTimeout'))
        setCompleting(false)
      }
    }

    void waitForServerCompletion()

    return () => {
      cancelled = true
    }
  }, [remainingSeconds, lessonRequest, completing, parsedRequestId, refreshTiming, timing, t])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf9ff]">
        <div className="text-center">
          <div className="inline-block h-10 w-10 animate-spin rounded-full border-4 border-[#ead8ff] border-t-[#7022bd]" />
          <p className="mt-4 text-sm text-[#7022bd]">{t('liveLesson.loading')}</p>
        </div>
      </div>
    )
  }

  if (errorKey || !isParticipant || !lessonRequest) {
    // Log unauthorized access attempt
    if (lessonRequest && !isParticipant) {
      void supabase.rpc('log_security_event', {
        p_event_type: 'unauthorized_room_access',
        p_resource_type: 'lesson_room',
        p_resource_id: String(parsedRequestId),
        p_severity: 'warning',
      })
    }

    // Bazada migration çatışmırsa — bu istifadəçinin günahı deyil,
    // xəta kartını onunla uyğun göstər
    const isSetupIssue = errorKey === 'liveLesson.schemaMissing'

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf9ff] p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <svg className="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="mt-4 text-lg font-bold text-[#281078]">
            {isSetupIssue ? t('liveLesson.serviceSetupTitle') : t('liveLesson.accessDenied')}
          </h1>
          <p className="mt-2 text-sm text-[#60477f]">
            {errorKey ? t(errorKey) : t('liveLesson.accessDeniedMsg')}
          </p>
          <p className="mt-3 text-xs text-[#a18bb8]">
            {isSetupIssue
              ? t('liveLesson.schemaMissingHelp')
              : t('liveLesson.accessDeniedHelp')}
          </p>
          <button
            onClick={handleBackToSessions}
            className="mt-6 rounded-full bg-[#7022bd] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5d1ba0]"
          >
            {t('liveLesson.backToSessions')}
          </button>
        </div>
      </div>
    )
  }

  // Yalnız 'accepted' statuslu dərslər üçün otağa icazə veririk
  // (completed olanda artıq video dərs yoxdur)
  if (lessonRequest.status !== 'accepted') {
    const isCompleted =
      lessonRequest.status === 'completed' || lessonRequest.status === 'pending_review'
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf9ff] p-6">
        <div className="max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-[#281078]">
            {isCompleted ? t('liveLesson.completed') : t('liveLesson.notAcceptedTitle')}
          </h1>
          <p className="mt-2 text-sm text-[#60477f]">
            {lessonRequest.status === 'completed'
              ? t('liveLesson.completedMsg')
              : lessonRequest.status === 'pending_review'
                ? t('liveLesson.pendingReview')
                : t('liveLesson.notAcceptedMsg')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {isCompleted && (
              <Link
                to={`/messages?lesson=${lessonRequest.id}`}
                className="rounded-full border border-[#7022bd] px-5 py-2.5 text-sm font-semibold text-[#7022bd] transition hover:bg-[#f4e8ff]"
              >
                {t('chat.lessonChatBtn')}
              </Link>
            )}
            <button
              onClick={handleBackToSessions}
              className="rounded-full bg-[#7022bd] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5d1ba0]"
            >
              {t('liveLesson.backToSessions')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!roomName) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf9ff] p-6">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-[#60477f]">{t('liveLesson.roomError')}</p>
          <button
            onClick={handleBackToSessions}
            className="mt-6 rounded-full bg-[#7022bd] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5d1ba0]"
          >
            {t('liveLesson.backToSessions')}
          </button>
        </div>
      </div>
    )
  }

  const displayName = user?.user_metadata?.full_name ?? user?.email ?? 'İstifadəçi'
  const avatarUrl = user?.user_metadata?.avatar_url

  // Dərs otağı xəbərdarlığı (Feature 5): versiya + təsdiq vaxtı DB-də;
  // təsdiq verməmiş istifadəçi otağa (Jitsi-yə) buraxılmır
  if (!noticeAck) {
    return (
      <ClassroomWarningModal
        userId={user?.id ?? ''}
        onAcknowledged={() => setNoticeAck(true)}
        onLeave={handleBackToSessions}
      />
    )
  }

  return (
    <div className="flex h-screen flex-col bg-[#1a0a3a]">
      {/* Header — Of Course branding + countdown timer + back button */}
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <img
            src="/logo.png"
            alt="Of Course"
            className="h-7 w-7 rounded-full bg-white object-contain p-0.5"
          />
          <span className="text-sm font-bold text-white">Of Course Live</span>
        </div>

        {/* Countdown timer — server vaxtına əsaslanır */}
        <div className="flex items-center gap-2">
          {/* İştirak təsdiqi (Feature 1.5) — kompakt indikator + düymə */}
          {!myConfirmed ? (
            <button
              onClick={() => void handleConfirmAttendance()}
              disabled={confirming}
              className="hidden rounded-full bg-[#b8f5c2]/90 px-3 py-1.5 text-[11px] font-bold text-[#166534] transition hover:bg-[#a5ebaf] disabled:opacity-60 sm:block"
            >
              {confirming ? '...' : t('liveLesson.confirmAttendance')}
            </button>
          ) : (
            <span className="hidden rounded-full bg-green-500/20 px-3 py-1.5 text-[11px] font-semibold text-green-300 sm:block">
              ✓ {t('liveLesson.attendanceConfirmed')}
              {otherConfirmed ? ` · ${t('liveLesson.otherConfirmed')}` : ''}
            </span>
          )}

          {/* Dərs çatı keçidi */}
          <Link
            to={`/messages?lesson=${lessonRequest.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            {t('chat.lessonChatBtn')}
          </Link>

          {/* Materiallar düyməsi (Feature 1.3) */}
          <button
            onClick={() => setShowMaterials(true)}
            className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            {t('liveLesson.materials')}
          </button>

          {remainingSeconds !== null && (
            <div
              className={`rounded-full px-4 py-1.5 text-sm font-bold tabular-nums ${
                remainingSeconds <= 0
                  ? 'bg-green-500/20 text-green-300'
                  : remainingSeconds < 300
                  ? 'bg-red-500/20 text-red-300 animate-pulse'
                  : 'bg-white/10 text-white'
              }`}
            >
              {remainingSeconds <= 0
                ? t('liveLesson.completed')
                : `⏱ ${formatTime(remainingSeconds)}`}
            </div>
          )}

          {completeMessage && (
            <span className="text-xs font-semibold text-green-300">{completeMessage}</span>
          )}

          <button
            onClick={handleBackToSessions}
            className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            ← {t('liveLesson.leaveRoom')}
          </button>
        </div>
      </header>

      {/* Video area — VideoRoom (provayder seçici): default JitsiMeet,
          test rejimində DailyRoom (UX #5) */}
      <div className="flex-1 overflow-hidden p-2">
        <VideoRoom
          requestId={lessonRequest.id}
          roomName={roomName}
          displayName={displayName}
          avatarUrl={avatarUrl}
          onJoined={handleJitsiJoined}
          onLeave={handleBackToSessions}
          onError={handleJitsiError}
        />
      </div>

      {/* MATERIALLAR PANELİ (Feature 1.3) — dərs zamanı paylaşım üçün */}
      {showMaterials && lessonRequest && (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/60 px-4 py-6"
          onClick={() => setShowMaterials(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#24105c]">{t('materials.modalTitle')}</h3>
                <p className="mt-1 text-xs text-[#8065a8]">
                  {t('materials.lessonLabel', { id: lessonRequest.id })}
                </p>
              </div>
              <button
                onClick={() => setShowMaterials(false)}
                className="rounded-full px-2 text-xl leading-none text-[#9b8ab5] hover:text-[#6b1fb0]"
                aria-label={t('common.close')}
              >
                ×
              </button>
            </div>

            <div className="mt-4">
              <LessonMaterials
                requestId={lessonRequest.id}
                isTeacher={lessonRequest.teacher_id === user?.id}
                isStudent={lessonRequest.requester_id === user?.id}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
