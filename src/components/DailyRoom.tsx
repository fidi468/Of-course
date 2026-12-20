/**
 * DailyRoom — Daily.co iframe embed komponenti (UX #5 — TEST provayder).
 *
 * - Sessiya (private otaq + müddətli meeting token) server tərəfindən alınır
 *   (useDailyRoom → Edge Function); API açarı frontend-də YOXDUR
 * - iframe prebuilt UI: kamera, mikrofon, ekran paylaşımı, qoşulma/ayrılma
 *   idarələri Daily tərəfindən təqdim olunur
 * - postMessage hadisələri dinlənir: joined-meeting / left-meeting /
 *   error-message → LessonRoom-un mövcud callback-lərinə ötürülür
 * - Xəta vəziyyətləri: funksiya konfiqurasiya edilməyibsə, şəbəkə/xəta
 *   olduqda aydın kart + yenidən cəhd düyməsi
 *
 * Not: JitsiMeet-in əvəzinə YALNIZ provider='daily' seçildikdə render
 * olunur (VideoRoom seçici komponenti) — mövcud Jitsi axını toxunulmazdır.
 */

import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useDailyRoom } from '../hooks/useDailyRoom'

type DailyRoomProps = {
  /** lesson_requests.id — server tərəfli iştirakçı yoxlaması üçün */
  requestId: number
  /** DB-dəki otaq adı — provider-lər arası interfeys uyğunluğu üçün */
  roomName: string
  displayName: string
  avatarUrl?: string
  /** İstifadəçi otağa daxil olduqda (joined-meeting) */
  onJoined?: () => void
  /** İstifadəçi otağı tərk etdikdə (left-meeting) */
  onLeave?: () => void
  /** Kamera/mikrofon/şəbəkə xətalarında */
  onError?: (message: string) => void
}

export default function DailyRoom({
  requestId,
  roomName,
  displayName,
  onJoined,
  onLeave,
  onError,
}: DailyRoomProps) {
  const { t } = useTranslation()
  const { session, loading, errorKey, refresh } = useDailyRoom(requestId)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  // Callback-lər ref-lərdə — identity dəyişsə də iframe yenidən yüklənmir
  const onJoinedRef = useRef(onJoined)
  const onLeaveRef = useRef(onLeave)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onJoinedRef.current = onJoined
    onLeaveRef.current = onLeave
    onErrorRef.current = onError
  })

  // Daily iframe postMessage hadisələri:
  // joined-meeting / left-meeting / error-message
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      // Yalnız öz iframe-imizdən gələn mesajlar
      if (iframeRef.current?.contentWindow !== event.source) return

      const type = (event.data as { type?: string } | null)?.type
      if (!type) return

      if (type === 'joined-meeting') {
        onJoinedRef.current?.()
      } else if (type === 'left-meeting') {
        onLeaveRef.current?.()
      } else if (type === 'error-message') {
        // { type: 'error-message', data: { errorMsg } }
        const data = event.data as { data?: { errorMsg?: string } }
        const msg = data?.data?.errorMsg ?? 'Daily xətası'
        onErrorRef.current?.(msg)
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  // Yüklənmə vəziyyəti
  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#1a0a3a]">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-[#ead8ff] border-t-[#a5ff9e]" />
          <p className="mt-3 text-sm text-white/90">
            {t('video.daily.connecting')}
          </p>
        </div>
      </div>
    )
  }

  // Xəta vəziyyəti — aydın izah + yenidən cəhd
  if (errorKey || !session) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#1a0a3a] p-6">
        <div className="max-w-md rounded-2xl border border-red-400/30 bg-white p-6 text-center shadow-xl">
          <p className="text-sm font-semibold text-red-700">
            {t('video.daily.videoError')}
          </p>
          <p className="mt-2 text-xs leading-5 text-[#604c85]">
            {errorKey ? t(errorKey) : t('video.daily.error')}
          </p>
          <button
            onClick={() => void refresh()}
            data-testid="daily-retry"
            className="mt-4 rounded-full bg-[#9225d8] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#781bc0]"
          >
            {t('liveLesson.retry')}
          </button>
        </div>
      </div>
    )
  }

  // Token-lə qoşulma — private otaq üçün yeganə giriş üsulu
  return (
    <div className="relative h-full w-full">
      <iframe
        ref={iframeRef}
        src={session.url}
        title={`${t('video.daily.roomTitle')} — ${displayName} (${roomName})`}
        allow="camera; microphone; fullscreen; autoplay; display-capture; clipboard-write; clipboard-read"
        allowFullScreen
        data-testid="daily-iframe"
        className="h-full w-full border-0"
        style={{ minHeight: '400px' }}
      />
    </div>
  )
}
