/**
 * VideoRoom — video dərs provayderi seçici (UX #5).
 *
 * getVideoProviderId()-ə görə mövcud JitsiMeet komponentini, yaxud test
 * üçün DailyRoom komponentini render edir. LessonRoom-un qalan hissəsi
 * (countdown, attendance, materiallar, kredit axını) provayderdən asılı
 * deyil — eyni callback-lər hər iki provayderə ötürülür.
 *
 * Default: 'jitsi' — mövcud axın dəyişmir. Daily yalnız sınaq üçün aktiv
 * edilir (sessionStorage override / VITE_VIDEO_PROVIDER).
 */

import JitsiMeet from './JitsiMeet'
import DailyRoom from './DailyRoom'
import { getVideoProviderId } from '../lib/video/provider'

type VideoRoomProps = {
  /** lesson_requests.id — Daily üçün server tərəfli yoxlama */
  requestId: number
  /** DB-dəki otaq adı — Jitsi üçün */
  roomName: string
  displayName: string
  avatarUrl?: string
  onJoined?: () => void
  onLeave?: () => void
  onError?: (message: string) => void
}

export default function VideoRoom(props: VideoRoomProps) {
  const provider = getVideoProviderId()

  if (provider === 'daily') {
    return <DailyRoom {...props} />
  }

  const { roomName, displayName, avatarUrl, onJoined, onLeave, onError } = props
  return (
    <JitsiMeet
      roomName={roomName}
      displayName={displayName}
      avatarUrl={avatarUrl}
      onJoined={onJoined}
      onLeave={onLeave}
      onError={onError}
    />
  )
}
