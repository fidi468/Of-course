/**
 * PublicProfile — başqa istifadəçinin açıq profili (/profile/:id).
 *
 * Göstərilir: avatar/ad/universitet/bio, üzvlük tarixi, reytinq,
 * tamamlanmış dərs sayı, müəllimin müsaitlik TEQVİMİ (canlı —
 * müəllim dəyişiklik edəndə dərhal yenilənir), öyrətdiyi bacarıqlar
 * (bir kliklə sorğu formasına keçid), portfolio və son rəylər.
 *
 * Təhlükəsizlik: profiles/user_availability/reviews SELECT RLS açıqdır,
 * məşğul saatlar yalnız get_teacher_busy_slots RPC (şəxsi məlumatsız)
 * üzərindən çəkilir. Öz ID-yə açılırsa /profile-a yönəldilir.
 */

import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import AvailabilityCalendar from '../components/AvailabilityCalendar'
import ReportModal from '../components/ReportModal'
import MessageRequestModal from '../components/MessageRequestModal'
import { Skeleton, SkeletonRow } from '../components/Skeleton'
import { formatDMY } from '../lib/azDate'
import { skillName, skillCategory } from '../lib/skillI18n'
import {
  fetchChatRelationshipStatus,
  unblockChatUser,
  type ChatRelationshipStatus,
} from '../lib/chatService'

type PublicProfileRow = {
  id: string
  full_name: string | null
  bio: string | null
  avatar_url: string | null
  university: string | null
  trust_level: string | null
  created_at: string
}

type PublicSkill = {
  id: number
  type: 'teach' | 'learn'
  level: string | null
  description: string | null
  is_active?: boolean | null
  skills: { id: number; name: string; category: string } | null
}

type PublicGroupSession = {
  id: string
  title: string
  skill_name: string
  category: string
  scheduled_at: string
  duration_hours: number
  credit_cost: number
  participant_count: number
  max_participants: number
  status: string
}

type PortfolioKind =
  | 'certificate'
  | 'diploma'
  | 'github'
  | 'portfolio'
  | 'project'
  | 'other'

type PortfolioItem = {
  id: number
  title: string
  kind: PortfolioKind
  url: string | null
  description: string | null
}

type ReviewRow = {
  id: number
  rating: number
  comment: string | null
  created_at: string
  reviewer: { id: string; full_name: string; avatar_url: string | null } | null
  skill: { id: number; name: string } | null
}

type TeacherStats = {
  completed_lessons: number
  avg_rating: number | null
  reviews_count: number
}

const PORTFOLIO_KIND_BADGE: Record<PortfolioKind, string> = {
  certificate: 'bg-purple-50 text-purple-600 dark:bg-[#3b2b63] dark:text-[#d3aefc]',
  diploma: 'bg-blue-50 text-blue-700 dark:bg-[#22375a] dark:text-[#a5c8f8]',
  github: 'bg-gray-100 text-gray-700 dark:bg-[#342a57] dark:text-[#c4b5e4]',
  portfolio: 'bg-pink-50 text-pink-700 dark:bg-[#42264f] dark:text-[#f0b6d5]',
  project: 'bg-green-50 text-green-700 dark:bg-[#1b3324] dark:text-[#9be3b2]',
  other: 'bg-gray-50 text-gray-500 dark:bg-[#342a57] dark:text-[#a795cd]',
}

function initialsOf(fullName: string | null) {
  return (
    (fullName ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('') || 'U'
  )
}

function levelKey(level: string | null) {
  if (level === 'beginner') return 'profile.levelBeginner'
  if (level === 'intermediate') return 'profile.levelIntermediate'
  if (level === 'advanced') return 'profile.levelAdvanced'
  return null
}

function trustKey(trustLevel: string | null) {
  if (trustLevel === 'verified') return 'profile.trustVerified'
  if (trustLevel === 'suspended') return 'profile.trustSuspended'
  if (trustLevel === 'warning') return 'profile.trustWarning'
  return null
}

export default function PublicProfile() {
  const { user, loading: authLoading } = useAuth()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()


  const [profile, setProfile] = useState<PublicProfileRow | null>(null)
  const [skills, setSkills] = useState<PublicSkill[]>([])
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([])
  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [stats, setStats] = useState<TeacherStats | null>(null)
  const [groupSessions, setGroupSessions] = useState<PublicGroupSession[]>([])
  const [chatRel, setChatRel] = useState<ChatRelationshipStatus | null>(null)
  const [showMessageRequestModal, setShowMessageRequestModal] = useState(false)
  const [chatBusy, setChatBusy] = useState(false)
  const [showReportModal, setShowReportModal] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const isSelf = Boolean(user && id && user.id === id)

  useEffect(() => {
    if (authLoading || isSelf || !id) return

    let ignore = false

    async function loadAll() {
      const [profileRes, skillsRes, portfolioRes, reviewsRes, statsRes, groupsRes] =
        await Promise.all([
          supabase
            .from('profiles')
            .select(
              'id, full_name, bio, avatar_url, university, trust_level, created_at'
            )
            .eq('id', id!)
            .single(),
          supabase
            .from('user_skills')
            .select('id, type, level, description, is_active, skills(id, name, category)')
            .eq('user_id', id!)
            .order('created_at', { ascending: false }),
          supabase
            .from('teacher_portfolios')
            .select('id, title, kind, url, description')
            .eq('user_id', id!)
            .order('created_at', { ascending: false }),
          supabase
            .from('reviews')
            .select(
              `
              id,
              rating,
              comment,
              created_at,
              reviewer:profiles!reviews_reviewer_id_fkey (
                id,
                full_name,
                avatar_url
              ),
              skill:skills (
                id,
                name
              )
            `
            )
            .eq('teacher_id', id!)
            .order('created_at', { ascending: false })
            .limit(8),
          supabase.rpc('get_teacher_public_stats', { p_teacher_id: id! }),
          supabase
            .from('group_lesson_cards')
            .select(
              'id, title, skill_name, category, scheduled_at, duration_hours, credit_cost, participant_count, max_participants, status'
            )
            .eq('teacher_id', id!)
            .in('status', ['open', 'waiting_for_participants', 'confirmed', 'in_progress'])
            .order('scheduled_at', { ascending: true }),
        ])

      if (ignore) return

      if (profileRes.error || !profileRes.data) {
        setError(profileRes.error?.message ?? t('publicProfile.notFound'))
        setLoading(false)
        return
      }

      setProfile(profileRes.data as unknown as PublicProfileRow)
      setSkills(
        ((skillsRes.data ?? []) as unknown as PublicSkill[]).filter(
          s => Boolean(s.skills)
        )
      )
      setPortfolio((portfolioRes.data ?? []) as unknown as PortfolioItem[])
      setReviews((reviewsRes.data ?? []) as unknown as ReviewRow[])
      setGroupSessions((groupsRes.data ?? []) as unknown as PublicGroupSession[])

      if (user) {
        try {
          const rel = await fetchChatRelationshipStatus(id!)
          if (!ignore) setChatRel(rel)
        } catch {
          if (!ignore) setChatRel({ state: 'can_request' })
        }
      } else {
        setChatRel(null)
      }

      // SETOF funksiyası massiv qaytarır — birinci sətri götür
      const statsRaw = statsRes.data as unknown as
        | TeacherStats
        | TeacherStats[]
        | null
      const statsRow = Array.isArray(statsRaw) ? statsRaw[0] : statsRaw
      setStats(statsRow ?? null)
      setLoading(false)
    }

    void loadAll()

    return () => {
      ignore = true
    }
  }, [id, authLoading, isSelf, t, user])

  if (authLoading) {
    return (
      <div className="py-10 text-center" aria-busy="true">
        <Skeleton className="mx-auto h-24 w-24 rounded-full" />
      </div>
    )
  }

  if (isSelf) return <Navigate to="/profile" replace />

  // Faza 10: AÇIQ PROFİL — qonaq da baxa bilər (public RLS: 46_public_catalog.sql).
  // Yalnız booking/şikayət kimi hesab-tələb əməliyyatlar giriş istəyir.

  if (loading) {
    // Bug #1 — skeleton: açıq profil Placeholder (mətn əvəzi)
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8" aria-busy="true">
        <div className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <div className="flex flex-col items-center gap-5 md:flex-row">
            <Skeleton className="h-24 w-24 rounded-full" />
            <div className="flex-1 space-y-2 text-center md:text-left">
              <Skeleton className="mx-auto h-6 w-48 md:mx-0" />
              <Skeleton className="mx-auto h-4 w-64 md:mx-0" />
            </div>
          </div>
        </div>
        <SkeletonRow lines={3} />
        <SkeletonRow lines={3} />
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="py-10 text-center">
        <p className="text-sm text-red-600">{error || t('publicProfile.notFound')}</p>
        <button
          onClick={() => navigate(-1)}
          className="mt-3 rounded-lg bg-[#9225d8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#781bc0]"
        >
          {t('common.back')}
        </button>
      </div>
    )
  }

  const teachSkills = skills.filter(s => s.type === 'teach' && s.is_active !== false)
  const learnSkills = skills.filter(s => s.type === 'learn' && s.is_active !== false)
  const trustKeyVal = trustKey(profile.trust_level)
  // Dil-bitar xronoloji format (az/en/ru/tr ICU fərqlərindən asılı olmasın)
  const memberDate = new Date(profile.created_at)
  const memberSince = `${memberDate.getFullYear()}.${String(
    memberDate.getMonth() + 1
  ).padStart(2, '0')}`

  return (
    <div className="min-h-screen bg-white text-[#291078] dark:bg-[#221840] dark:text-[#ece5fb]">
      <div className="mx-auto max-w-[1000px] px-4 py-6">

        {/* Geri qayıt */}
        <button
          onClick={() => navigate(-1)}
          className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-[#e0d5f5] px-3 py-1.5 text-[11px] font-semibold text-[#604c85] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
        >
          ← {t('common.back')}
        </button>

        {/* Başlıq kartı */}
        <section className="rounded-2xl border border-[#eac8f5] bg-white p-5 dark:border-[#3d2f66] dark:bg-[#2a2048] sm:p-6">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-[#efd4fa] text-xl font-bold text-[#8420cb] dark:bg-[#4b3177] dark:text-[#e2c2fb]">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center">
                  {initialsOf(profile.full_name)}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold sm:text-xl">
                  {profile.full_name || t('skills.user')}
                </h1>
                {trustKeyVal && (
                  <span className="rounded-full bg-[#eef7ee] px-2 py-0.5 text-[9px] font-bold text-[#166534] dark:bg-[#1b3324] dark:text-[#9be3b2]">
                    {t(trustKeyVal)}
                  </span>
                )}
              </div>

              {profile.university && (
                <p className="mt-0.5 text-xs text-[#8065a8] dark:text-[#a795cd]">
                  {profile.university}
                </p>
              )}

              <p className="mt-1 text-[10px] text-[#a58ab9] dark:text-[#8d7cb4]">
                {t('publicProfile.memberSince', { date: memberSince })}
              </p>
            </div>

            {/* Statistika çipləri */}
            {stats && (
              <div className="flex w-full gap-2 sm:w-auto">
                <div className="flex-1 rounded-xl bg-[#faf4fd] px-3 py-2 text-center dark:bg-[#342a57]">
                  <p className="text-sm font-bold text-[#9225d8] dark:text-[#d3aefc]">
                    {stats.avg_rating != null
                      ? Number(stats.avg_rating).toFixed(1)
                      : '—'}
                  </p>
                  <p className="text-[9px] text-[#8065a8] dark:text-[#a795cd]">
                    {t('publicProfile.statRating')}
                  </p>
                </div>
                <div className="flex-1 rounded-xl bg-[#faf4fd] px-3 py-2 text-center dark:bg-[#342a57]">
                  <p className="text-sm font-bold text-[#9225d8] dark:text-[#d3aefc]">
                    {stats.completed_lessons}
                  </p>
                  <p className="text-[9px] text-[#8065a8] dark:text-[#a795cd]">
                    {t('publicProfile.statLessons')}
                  </p>
                </div>
                <div className="flex-1 rounded-xl bg-[#faf4fd] px-3 py-2 text-center dark:bg-[#342a57]">
                  <p className="text-sm font-bold text-[#9225d8] dark:text-[#d3aefc]">
                    {stats.reviews_count}
                  </p>
                  <p className="text-[9px] text-[#8065a8] dark:text-[#a795cd]">
                    {t('publicProfile.statReviews')}
                  </p>
                </div>
              </div>
            )}
          </div>

          {profile.bio && (
            <p className="mt-4 whitespace-pre-line text-xs leading-5 text-[#604c85] dark:text-[#c4b5e4]">
              {profile.bio}
            </p>
          )}

          {/* Mesaj sorğusu (Request-to-Chat) + Şikayət et */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f3e6fb] pt-4 dark:border-[#3d2f66]">
            <div className="flex flex-wrap items-center gap-2">
              {!user ? (
                <button
                  type="button"
                  onClick={() => navigate('/login', { state: { from: `/profile/${id}` } })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8321D4] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6e1ab4] dark:bg-[#A855F7]"
                >
                  ✉ {t('chat.profile.sendRequest')}
                </button>
              ) : chatRel?.state === 'connected' && chatRel.conversation_id ? (
                <Link
                  to={`/messages?c=${chatRel.conversation_id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8321D4] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6e1ab4] dark:bg-[#A855F7]"
                >
                  ✉ {t('chat.profile.openChat')}
                </Link>
              ) : chatRel?.state === 'pending_incoming' ? (
                <Link
                  to="/messages?tab=requests"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8321D4] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6e1ab4] dark:bg-[#A855F7]"
                >
                  ✉ {t('chat.profile.respondIncoming')}
                </Link>
              ) : chatRel?.state === 'pending_outgoing' ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0d5f5] bg-[#faf4fd] px-3.5 py-2 text-xs font-semibold text-[#8065a8] dark:border-[#3d2f66] dark:bg-[#342a57] dark:text-[#c4b5e4]">
                  ⏳ {t('chat.profile.pendingOutgoing')}
                </span>
              ) : chatRel?.state === 'blocked_by_me' ? (
                <button
                  type="button"
                  disabled={chatBusy}
                  onClick={async () => {
                    setChatBusy(true)
                    try {
                      await unblockChatUser(profile.id)
                      const nextRel = await fetchChatRelationshipStatus(profile.id)
                      setChatRel(nextRel)
                    } finally {
                      setChatBusy(false)
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0d5f5] px-3.5 py-2 text-xs font-semibold text-[#8321D4] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#d3aefc]"
                >
                  {t('chat.actions.unblock')}
                </button>
              ) : chatRel?.state === 'closed' ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#e0d5f5] bg-[#faf4fd] px-3.5 py-2 text-xs font-medium text-[#8065a8] dark:border-[#3d2f66] dark:bg-[#342a57] dark:text-[#a795cd]">
                  {t('chat.profile.closed')}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowMessageRequestModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8321D4] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6e1ab4] dark:bg-[#A855F7]"
                >
                  ✉ {t('chat.profile.sendRequest')}
                </button>
              )}
            </div>

            <button
              onClick={() => {
                if (!user) {
                  navigate('/login', { state: { from: `/profile/${id}` } })
                  return
                }
                setShowReportModal(true)
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#f0e2f7] px-3 py-1.5 text-[10px] font-semibold text-[#a18bb8] transition hover:border-red-200 hover:text-red-600 dark:border-[#3d2f66] dark:text-[#8d7cb4] dark:hover:border-red-200/40 dark:hover:text-red-300"
            >
              ⚑ {t('report.reportButton')}
            </button>
          </div>
        </section>

        {/* Request-to-Chat modalı (yalnız 1 ilkin düz mətn mesajı) */}
        {showMessageRequestModal && (
          <MessageRequestModal
            recipientId={profile.id}
            recipientName={profile.full_name || t('skills.user')}
            onClose={() => setShowMessageRequestModal(false)}
            onSent={() => {
              setChatRel({ state: 'pending_outgoing' })
              setShowMessageRequestModal(false)
            }}
          />
        )}

        {/* Şikayət modalı (submit_report RPC — rate limited) */}
        {showReportModal && (
          <ReportModal
            reportedId={profile.id}
            reportedName={profile.full_name || t('skills.user')}
            onClose={() => setShowReportModal(false)}
          />
        )}

        {/* Müsaitlik teqvimi (canlı) */}
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold sm:text-base">
              {t('publicProfile.calendarTitle')}
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef7ee] px-2.5 py-1 text-[9px] font-bold text-[#166534] dark:bg-[#1b3324] dark:text-[#9be3b2]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-600" />
              </span>
              {t('publicProfile.liveBadge')}
            </span>
          </div>

          <AvailabilityCalendar teacherId={id!} />

          <p className="mt-2 text-[10px] text-[#a58ab9] dark:text-[#8d7cb4]">
            {t('publicProfile.calendarHint')}
          </p>
        </section>

        {/* Öyrətdiyi bacarıqlar */}
        <section className="mt-6">
          <h2 className="mb-3 text-sm font-bold sm:text-base">
            {t('publicProfile.teachTitle')} ({teachSkills.length})
          </h2>

          {teachSkills.length === 0 ? (
            <p className="rounded-xl bg-[#faf4fd] px-4 py-6 text-center text-xs text-[#8065a8] dark:bg-[#2a2048] dark:text-[#a795cd]">
              {t('publicProfile.noTeachSkills')}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teachSkills.map(skill => (
                <article
                  key={skill.id}
                  className="flex min-h-[130px] flex-col rounded-xl border border-[#eac8f5] bg-white p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]"
                >
                  <span className="w-fit rounded-full bg-[#f4e1fb] px-2.5 py-1 text-[9px] font-semibold text-[#8b20d5] dark:bg-[#4b3177] dark:text-[#e2c2fb]">
                    {skillCategory(skill.skills!.category, t)}
                  </span>

                  <h3 className="mt-2.5 break-words text-sm font-bold">
                    {skillName(skill.skills!.name, t)}
                  </h3>

                  {skill.level && levelKey(skill.level) && (
                    <p className="mt-1 text-[10px] text-[#8065a8] dark:text-[#a795cd]">
                      {t(levelKey(skill.level)!)}
                    </p>
                  )}

                  {skill.description && (
                    <p className="mt-1.5 line-clamp-2 text-[10px] leading-5 text-[#8065a8] dark:text-[#a795cd]">
                      {skill.description}
                    </p>
                  )}

                  <Link
                    to={`/skills?order=${skill.id}`}
                    className="mt-auto w-full rounded-lg bg-[#861bd2] py-2.5 text-center text-[10px] font-semibold text-white transition hover:bg-[#7015b5]"
                  >
                    {t('publicProfile.requestLesson')}
                  </Link>
                </article>
              ))}
            </div>
          )}

          {/* Müəllimin aktiv qrup seansları — həm fərdi, həm qrup şəklində qoşulma */}
          {groupSessions.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2.5 text-xs font-bold text-[#604c85] dark:text-[#c4b5e4]">
                {t('groups.badge_group')} ({groupSessions.length})
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {groupSessions.map(g => (
                  <article
                    key={g.id}
                    className="flex flex-col justify-between rounded-xl border border-[#eac8f5] bg-[#faf4fd] p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#eef7ee] px-2.5 py-0.5 text-[9px] font-bold text-[#166534] dark:bg-[#1b3324] dark:text-[#9be3b2]">
                          {t('groups.badge_group')} · {g.participant_count}/{g.max_participants}
                        </span>
                        <span className="text-[10px] font-bold text-[#8321D4] dark:text-[#d3aefc]">
                          {g.credit_cost} {t('groups.credits')}
                        </span>
                      </div>
                      <h4 className="mt-2 text-xs font-bold">{g.title}</h4>
                      <p className="mt-0.5 text-[10px] text-[#8065a8] dark:text-[#a795cd]">
                        {skillName(g.skill_name, t)} · {formatDMY(new Date(g.scheduled_at))}
                      </p>
                    </div>
                    <Link
                      to={`/groups/${g.id}`}
                      className="mt-3 w-full rounded-lg bg-[#861bd2] py-2 text-center text-[10px] font-semibold text-white transition hover:bg-[#7015b5]"
                    >
                      {t('groups.open_detail')}
                    </Link>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Öyrəndikləri (maraq sahələri) */}
        {learnSkills.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-sm font-bold sm:text-base">
              {t('publicProfile.learnTitle')} ({learnSkills.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {learnSkills.map(skill => (
                <span
                  key={skill.id}
                  className="rounded-full border border-[#e0d5f5] px-3 py-1.5 text-[10px] font-medium text-[#604c85] dark:border-[#3d2f66] dark:text-[#c4b5e4]"
                >
                  {skillName(skill.skills!.name, t)}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Portfolio */}
        {portfolio.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 text-sm font-bold sm:text-base">
              {t('publicProfile.portfolioTitle')} ({portfolio.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {portfolio.map(item => (
                <a
                  key={item.id}
                  href={item.url ?? undefined}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={`block rounded-xl border border-[#ecd1f6] bg-white p-4 transition hover:shadow-md dark:border-[#3d2f66] dark:bg-[#2a2048] ${
                    item.url ? '' : 'pointer-events-none'
                  }`}
                >
                  <span
                    className={`w-fit rounded-full px-2 py-0.5 text-[9px] font-semibold ${PORTFOLIO_KIND_BADGE[item.kind]}`}
                  >
                    {t(`profile.portfolio.kind_${item.kind}`)}
                  </span>
                  <h3 className="mt-2 text-xs font-bold">{item.title}</h3>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[#8065a8] dark:text-[#a795cd]">
                      {item.description}
                    </p>
                  )}
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Rəylər */}
        <section className="mt-6">
          <h2 className="mb-3 text-sm font-bold sm:text-base">
            {t('publicProfile.reviewsTitle')} ({reviews.length})
          </h2>

          {reviews.length === 0 ? (
            <p className="rounded-xl bg-[#faf4fd] px-4 py-6 text-center text-xs text-[#8065a8] dark:bg-[#2a2048] dark:text-[#a795cd]">
              {t('publicProfile.noReviews')}
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map(review => (
                <article
                  key={review.id}
                  className="rounded-xl border border-[#ecd1f6] bg-white p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]"
                >
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 overflow-hidden rounded-full bg-[#efd4fa] text-[10px] font-bold text-[#8420cb] dark:bg-[#4b3177] dark:text-[#e2c2fb]">
                      {review.reviewer?.avatar_url ? (
                        <img
                          src={review.reviewer.avatar_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          {initialsOf(review.reviewer?.full_name ?? null)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold">
                        {review.reviewer?.full_name || t('skills.user')}
                      </p>
                      <p className="text-[9px] text-[#a58ab9] dark:text-[#8d7cb4]">
                        {review.skill
                          ? skillName(review.skill.name, t)
                          : ''}{' '}
                        · {formatDMY(new Date(review.created_at))}
                      </p>
                    </div>
                    <span
                      className="text-xs font-bold text-amber-500"
                      aria-label={`${review.rating}/5`}
                    >
                      {'★'.repeat(review.rating)}
                      <span className="text-[#e0d5f5] dark:text-[#3d2f66]">
                        {'★'.repeat(5 - review.rating)}
                      </span>
                    </span>
                  </div>
                  {review.comment && (
                    <p className="mt-2 text-[11px] leading-5 text-[#604c85] dark:text-[#c4b5e4]">
                      {review.comment}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
