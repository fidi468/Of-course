/**
 * Bilo — Of Course-un interaktiv öyrənmə köməkçisi.
 * Pastel-çəhrayı beyin personajı: üzbəüz kontekst tövsiyələri, FAQ,
 * yeni istifadəçi üçün addım-addım başlanğıc dərsliyi.
 *
 * - Mövcud səhifəyə görə kontekst mesajı (context-aware guidance)
 * - İstifadəçi vəziyyətinə görə ağıllı tövsiyələr (gizlədilə bilər)
 * - Başlanğıc dərsliyi: profil → bacarıq → öyrən → sorğu → kredit
 *   (irəliləyiş localStorage-da saxlanilir, təkrar göstərilmir)
 * - Tez-tez verilən suallar (FAQ) + naviqasiya keçidləri
 * - Məsləhətləri söndürmək parametri (panelin alt hissəsində)
 *
 * Not: Bilo əvvəlcədən hazırlanmış cavablarla işləyir — AI çatbotu DEYİL
 * və özünü belə təqdim etmir.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'

/* ---------------- localStorage helpers ---------------- */

const TIPS_KEY = 'ofcourse-bilo-tips'
const ONBOARDING_KEY = 'ofcourse-onboarding'
const DISMISSED_KEY = 'ofcourse-bilo-dismissed'
const TEASER_KEY = 'ofcourse-bilo-teaser'

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key)
    if (v === null) return fallback
    return v !== '0'
  } catch {
    return fallback
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? '1' : '0')
  } catch {
    // ignore
  }
}

type OnboardingState = { done: string[]; completed: boolean }

function readOnboarding(): OnboardingState {
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY)
    if (!raw) return { done: [], completed: false }
    const parsed = JSON.parse(raw) as Partial<OnboardingState>
    return {
      done: Array.isArray(parsed.done) ? parsed.done : [],
      completed: parsed.completed === true,
    }
  } catch {
    return { done: [], completed: false }
  }
}

function writeOnboarding(state: OnboardingState) {
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(state))
  } catch {
    // ignore
  }
}

function readDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

function writeDismissed(ids: string[]) {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids))
  } catch {
    // ignore
  }
}

/* ---------------- Bilo maskotu (sirin pastel-çəhrayı beyin) ---------------- */

export function BiloFace({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* yumru baş — hamar pastel çəhrayı */}
      <path
        d="M32 4C21.5 4 13 11.5 13 21.5c-4.8 1.9-8 6-8 11 0 7.6 6 13.7 13.1 14.3C20.8 53.4 26 57 32 57s11.2-3.6 13.9-10.2C53 46.2 59 40.1 59 32.5c0-5-3.2-9.1-8-11C51 11.5 42.5 4 32 4z"
        fill="#fbc4e1"
        stroke="#f08fbd"
        strokeWidth="2.5"
      />
      {/* orta xətt + qıvrımlar */}
      <path
        d="M32 5v50"
        stroke="#f08fbd"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.5"
      />
      <path
        d="M23.5 12.5c-3.6 1.6-5.6 4.2-5.6 7.8M40.5 12.5c3.6 1.6 5.6 4.2 5.6 7.8M21 30.5c-2.6 1-4.2 3.1-4.2 5.8M43 30.5c2.6 1 4.2 3.1 4.2 5.8"
        stroke="#f08fbd"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />
      {/* qırpılan gözlər — böyük, parlaq */}
      <g className="bilo-eye">
        <circle cx="25" cy="33" r="3.4" fill="#3d1f38" />
        <circle cx="26.2" cy="31.8" r="1.2" fill="#ffffff" />
      </g>
      <g className="bilo-eye">
        <circle cx="39" cy="33" r="3.4" fill="#3d1f38" />
        <circle cx="40.2" cy="31.8" r="1.2" fill="#ffffff" />
      </g>
      {/* yanaq üzüləri */}
      <circle cx="19.5" cy="38.5" r="3" fill="#f9a8d4" opacity="0.85" />
      <circle cx="44.5" cy="38.5" r="3" fill="#f9a8d4" opacity="0.85" />
      {/* təbəssüm */}
      <path
        d="M27 40.5c1.8 2.6 8.2 2.6 10 0"
        stroke="#3d1f38"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      {/* ətrafında ulduzlar — parıltı animasiyası */}
      <g className="bilo-twinkle">
        <path d="M56 14l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" fill="#f9a8d4" />
      </g>
      <g className="bilo-twinkle bilo-twinkle-late">
        <path d="M8 16l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" fill="#c084fc" />
      </g>
      <g className="bilo-twinkle bilo-twinkle-late2">
        <path d="M54 46l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" fill="#f0abfc" />
      </g>
    </svg>
  )
}

/* ---------------- FAQ məlumatları ---------------- */

type FaqItem = { qKey: string; aKey: string; to: string; labelKey: string }

const FAQ_ITEMS: FaqItem[] = [
  { qKey: 'bilo.faq.q1', aKey: 'bilo.faq.a1', to: '/skills', labelKey: 'bilo.faq.q1Action' },
  { qKey: 'bilo.faq.q2', aKey: 'bilo.faq.a2', to: '/wallet', labelKey: 'bilo.faq.q2Action' },
  { qKey: 'bilo.faq.q3', aKey: 'bilo.faq.a3', to: '/profile?add=1', labelKey: 'bilo.faq.q3Action' },
  { qKey: 'bilo.faq.q4', aKey: 'bilo.faq.a4', to: '/skills', labelKey: 'bilo.faq.q4Action' },
  { qKey: 'bilo.faq.q5', aKey: 'bilo.faq.a5', to: '/requests', labelKey: 'bilo.faq.q5Action' },
  { qKey: 'bilo.faq.q6', aKey: 'bilo.faq.a6', to: '/sessions', labelKey: 'bilo.faq.q6Action' },
  { qKey: 'bilo.faq.q7', aKey: 'bilo.faq.a7', to: '/sessions', labelKey: 'bilo.faq.q7Action' },
]

const ONBOARDING_STEPS = ['profile', 'skill', 'learn', 'request', 'credits'] as const

/* ---------------- Kontekst mesajı ---------------- */

function contextKeyForPath(pathname: string, hasUser: boolean): string {
  if (pathname === '/' || pathname === '') return 'bilo.context.home'
  if (pathname.startsWith('/skills')) return 'bilo.context.skills'
  if (pathname.startsWith('/requests')) return 'bilo.context.requests'
  if (pathname.startsWith('/sessions')) return 'bilo.context.sessions'
  if (pathname.startsWith('/wallet')) return 'bilo.context.wallet'
  if (pathname.startsWith('/profile')) return 'bilo.context.profile'
  if (pathname.startsWith('/lessons')) return 'bilo.context.lessons'
  if (pathname.startsWith('/admin')) return 'bilo.context.admin'
  return hasUser ? 'bilo.context.default' : 'bilo.context.guest'
}

/* ---------------- Əsas komponent ---------------- */

type Suggestion = { id: string; textKey: string; to: string; labelKey: string }

type BiloProps = {
  /** true olanda salam qabarcığı gizlədilir — yuxarı prioritetli pəncərə
   *  (hüquqi razılıq / cookie banner / tur) açıq olanda üst-üstə düşmür (UX #2) */
  suppressTeaser?: boolean
}

export default function Bilo({ suppressTeaser = false }: BiloProps = {}) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const location = useLocation()

  const [open, setOpen] = useState(false)
  const [tipsEnabled, setTipsEnabled] = useState(() => readFlag(TIPS_KEY, true))
  const [onboarding, setOnboarding] = useState<OnboardingState>(readOnboarding)
  const [dismissed, setDismissed] = useState<string[]>(readDismissed)
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [showTeaser, setShowTeaser] = useState(false)

  // Salam qabarcığı — ilk ziyarətdə Bilo özü salamlayır (bir dəfə).
  // Yuxarı prioritetli pəncərə açıq olanda gizlədilir (UX #2)
  useEffect(() => {
    if (open || suppressTeaser) return
    if (readFlag(TEASER_KEY, false)) return

    const showTimer = window.setTimeout(() => setShowTeaser(true), 3200)
    const hideTimer = window.setTimeout(() => {
      setShowTeaser(false)
      writeFlag(TEASER_KEY, true)
    }, 11000)

    return () => {
      window.clearTimeout(showTimer)
      window.clearTimeout(hideTimer)
    }
  }, [open, location.pathname, suppressTeaser])

  // İstifadəçi vəziyyəti — tövsiyələr üçün (yüngül sorğular, route dəyişəndə)
  const [stateData, setStateData] = useState<{
    skillCount: number
    requestCount: number
    upcomingSoon: boolean
    profileIncomplete: boolean
    unreadCount: number
  } | null>(null)
  const fetchTimer = useRef<number | null>(null)

  const contextKey = contextKeyForPath(location.pathname, Boolean(user))

  // Məsləhətlər / dərsliyə başlanğıc — giriş etmiş istifadəçi üçün vəziyyəti çək
  useEffect(() => {
    if (!user || !tipsEnabled) return

    const userId = user.id

    if (fetchTimer.current) window.clearTimeout(fetchTimer.current)

    // 800ms debounce — hər keçiddə sorğu atmasın
    fetchTimer.current = window.setTimeout(() => {
      void (async () => {
        const [{ data: skills }, { data: reqs }, { data: profile }, { data: notifs }] =
          await Promise.all([
            supabase.from('user_skills').select('id').eq('user_id', userId),
            supabase
              .from('lesson_requests')
              .select('id, scheduled_at, status')
              .or(`requester_id.eq.${userId},teacher_id.eq.${userId}`),
            supabase
              .from('profiles')
              .select('full_name, bio, avatar_url, university')
              .eq('id', userId)
              .maybeSingle(),
            supabase
              .from('notifications')
              .select('id, is_read')
              .eq('user_id', userId)
              .eq('is_read', false),
          ])

        const now = Date.now()
        const upcomingSoon = (reqs ?? []).some(r => {
          if (r.status !== 'accepted' || !r.scheduled_at) return false
          const ts = new Date(r.scheduled_at as string).getTime()
          return ts >= now - 60 * 60 * 1000 && ts <= now + 24 * 60 * 60 * 1000
        })

        const p = profile as {
          full_name: string | null
          bio: string | null
          avatar_url: string | null
          university: string | null
        } | null

        const profileIncomplete =
          !p || !p.full_name?.trim() || !p.bio?.trim() || !p.avatar_url || !p.university?.trim()

        setStateData({
          skillCount: skills?.length ?? 0,
          requestCount: reqs?.length ?? 0,
          upcomingSoon,
          profileIncomplete,
          unreadCount: notifs?.length ?? 0,
        })
      })()
    }, 800)

    return () => {
      if (fetchTimer.current) window.clearTimeout(fetchTimer.current)
    }
  }, [user, tipsEnabled, location.pathname])

  // Tövsiyələr — prioritet sırası ilə, ən çox 2 dənə göstərilir (narahat etməmək üçün)
  const suggestions = useMemo<Suggestion[]>(() => {
    if (!user || !tipsEnabled || !stateData) return []

    const all: Suggestion[] = []
    if (stateData.skillCount === 0) {
      all.push({
        id: 'no-skills',
        textKey: 'bilo.suggest.noSkills',
        to: '/profile?add=1',
        labelKey: 'bilo.suggest.noSkillsAction',
      })
    }
    if (stateData.profileIncomplete) {
      all.push({
        id: 'profile',
        textKey: 'bilo.suggest.profileIncomplete',
        to: '/profile',
        labelKey: 'bilo.suggest.profileAction',
      })
    }
    if (stateData.upcomingSoon) {
      all.push({
        id: 'upcoming',
        textKey: 'bilo.suggest.upcomingLesson',
        to: '/lessons',
        labelKey: 'bilo.suggest.upcomingAction',
      })
    }
    if (stateData.requestCount === 0) {
      all.push({
        id: 'no-requests',
        textKey: 'bilo.suggest.noRequests',
        to: '/skills',
        labelKey: 'bilo.suggest.noRequestsAction',
      })
    }
    if (stateData.unreadCount > 0) {
      all.push({
        id: 'unread',
        textKey: 'bilo.suggest.unreadNotifications',
        to: '/lessons',
        labelKey: 'bilo.suggest.unreadAction',
      })
    }
    return all.filter(s => !dismissed.includes(s.id)).slice(0, 2)
  }, [user, tipsEnabled, stateData, dismissed])

  // Başlanğıc addımı — auto-tanima: şərt ödənilibsə addım avtomatik ötürülür
  const autoCompleted = useMemo(() => {
    if (!stateData) return new Set<string>()
    const set = new Set<string>()
    if (stateData.skillCount > 0) set.add('skill')
    if (stateData.requestCount > 0) set.add('request')
    if (!stateData.profileIncomplete) set.add('profile')
    return set
  }, [stateData])

  const currentStep = useMemo(() => {
    if (onboarding.completed || !user || !tipsEnabled) return null
    return (
      ONBOARDING_STEPS.find(
        step => !onboarding.done.includes(step) && !autoCompleted.has(step)
      ) ?? null
    )
  }, [onboarding, user, tipsEnabled, autoCompleted])

  function completeStep(step: string) {
    setOnboarding(prev => {
      const next: OnboardingState = {
        done: [...new Set([...prev.done, step])],
        completed: prev.completed || [...new Set([...prev.done, step])].length >= ONBOARDING_STEPS.length,
      }
      writeOnboarding(next)
      return next
    })
  }

  function goBack() {
    // Son tamamlanmış addımı geri al — əvvəlki addıma qayıdır
    setOnboarding(prev => {
      const next: OnboardingState = { done: prev.done.slice(0, -1), completed: false }
      writeOnboarding(next)
      return next
    })
  }

  function finishOnboarding() {
    const next: OnboardingState = { done: [...ONBOARDING_STEPS], completed: true }
    setOnboarding(next)
    writeOnboarding(next)
  }

  function restartOnboarding() {
    const next: OnboardingState = { done: [], completed: false }
    setOnboarding(next)
    writeOnboarding(next)
    setOpen(true)
  }

  function toggleTips() {
    const next = !tipsEnabled
    setTipsEnabled(next)
    writeFlag(TIPS_KEY, next)
    if (next) {
      // Yenidən yandırdıqda gizlədilmişləri sıfırla
      setDismissed([])
      writeDismissed([])
    }
  }

  function dismissSuggestion(id: string) {
    const next = [...dismissed, id]
    setDismissed(next)
    writeDismissed(next)
  }

  return (
    <>
      {/* Üzbəüz Bilo düyməsi + salam qabarcığı */}
      {!open && (
        <div className="fixed right-4 bottom-20 z-40 md:bottom-6 md:right-6">
          {showTeaser && (
            <div className="ofcourse-teaser absolute bottom-16 right-0 w-52 animate-[bilo-in_.35s_ease-out] rounded-2xl rounded-br-sm border border-[#f9c8e8] bg-white px-3.5 py-2.5 text-[11px] font-semibold leading-4 text-[#4a3a6b] shadow-xl dark:border-[#5b3a8f] dark:bg-[#221840] dark:text-[#c4b5e4]">
              {t('bilo.teaser')}
            </div>
          )}

          <button
            id="tour-bilo"
            onClick={() => {
              setOpen(true)
              setShowTeaser(false)
              writeFlag(TEASER_KEY, true)
            }}
            aria-label={t('bilo.open')}
            className="bilo-float relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#fbcfe8] to-[#f9a8d4] shadow-lg transition hover:scale-110"
          >
            <span className="bilo-pulse absolute inset-0 rounded-full" aria-hidden="true" />
            <BiloFace className="bilo-wiggle h-11 w-11" />
          </button>
        </div>
      )}

      {/* Köməkçi paneli */}
      {open && (
        <div className="fixed right-4 bottom-20 z-40 w-[calc(100vw-2rem)] max-w-[380px] md:bottom-6 md:right-6">
          <div className="flex max-h-[min(640px,calc(100vh-9rem))] flex-col overflow-hidden rounded-3xl border border-[#ecd1f6] bg-white shadow-2xl dark:border-[#3d2f66] dark:bg-[#221840]">
            {/* Başlıq */}
            <div className="flex items-center gap-3 bg-gradient-to-r from-[#fdeef7] to-[#f8e6fb] px-4 py-3 dark:from-[#2a2048] dark:to-[#31265a]">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-sm dark:bg-[#221840]">
                <BiloFace className="h-9 w-9" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#24105c] dark:text-[#ece5fb]">
                  {t('bilo.name')}
                </p>
                <p className="text-[10px] text-[#8065a8] dark:text-[#a795cd]">
                  {t('bilo.title')}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label={t('bilo.close')}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#9b8ab5] transition hover:bg-white hover:text-[#6b1fb0] dark:hover:bg-[#221840] dark:hover:text-[#d3aefc]"
              >
                ✕
              </button>
            </div>

            {/* Məzmun */}
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {/* Kontekst mesajı */}
              <div className="rounded-2xl rounded-tl-sm bg-[#faf4fd] px-4 py-3 text-xs leading-5 text-[#4a3a6b] dark:bg-[#2a2048] dark:text-[#c4b5e4]">
                {t(contextKey)}
              </div>

              {/* Tövsiyələr */}
              {suggestions.length > 0 && (
                <section>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[#a18bb8] dark:text-[#8d7cb4]">
                    {t('bilo.suggestionsTitle')}
                  </p>
                  <div className="space-y-2">
                    {suggestions.map(s => (
                      <div
                        key={s.id}
                        className="rounded-xl border border-[#ead0f6] bg-white px-3 py-2.5 dark:border-[#3d2f66] dark:bg-[#2a2048]"
                      >
                        <p className="text-[11px] leading-4 text-[#4a3a6b] dark:text-[#c4b5e4]">
                          {t(s.textKey)}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <Link
                            to={s.to}
                            onClick={() => setOpen(false)}
                            className="rounded-full bg-[#9225d8] px-3 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#781bc0]"
                          >
                            {t(s.labelKey)}
                          </Link>
                          <button
                            onClick={() => dismissSuggestion(s.id)}
                            className="text-[10px] font-medium text-[#c0a8d6] transition hover:text-[#9b8ab5] dark:text-[#8d7cb4] dark:hover:text-[#a795cd]"
                          >
                            {t('bilo.dismiss')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Başlanğıc dərsliyi */}
              {currentStep && (
                <section className="rounded-2xl border border-[#ecd1f6] bg-gradient-to-br from-[#fdeef7] to-white p-4 dark:border-[#3d2f66] dark:from-[#2a2048] dark:to-[#221840]">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#8b20d5] dark:text-[#d3aefc]">
                    {t('bilo.onboardingTitle')} ·{' '}
                    {t('bilo.onboarding.stepOf', {
                      current: ONBOARDING_STEPS.indexOf(currentStep) + 1,
                      total: ONBOARDING_STEPS.length,
                    })}
                  </p>
                  <p className="mt-2 text-sm font-bold text-[#24105c] dark:text-[#ece5fb]">
                    {t(`bilo.onboarding.${currentStep}.title`)}
                  </p>
                  <p className="mt-1 text-[11px] leading-4 text-[#604c85] dark:text-[#c4b5e4]">
                    {t(`bilo.onboarding.${currentStep}.desc`)}
                  </p>

                  {/* Addım göstəriciləri */}
                  <div className="mt-3 flex gap-1.5">
                    {ONBOARDING_STEPS.map(step => (
                      <span
                        key={step}
                        className={`h-1.5 flex-1 rounded-full ${
                          onboarding.done.includes(step)
                            ? 'bg-[#c084fc]'
                            : step === currentStep
                              ? 'bg-[#e9d5ff]'
                              : 'bg-[#f3e8fa] dark:bg-[#342a57]'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {onboarding.done.length > 0 && (
                      <button
                        onClick={goBack}
                        className="rounded-lg border border-[#ead0f6] px-2 py-2 text-[10px] font-semibold text-[#8065a8] transition hover:bg-white dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#221840]"
                      >
                        {t('bilo.onboarding.back')}
                      </button>
                    )}
                    <Link
                      to={currentStep === 'profile' ? '/profile' : currentStep === 'skill' ? '/profile?add=1' : currentStep === 'learn' ? '/skills' : currentStep === 'request' ? '/skills' : '/wallet'}
                      onClick={() => setOpen(false)}
                      className="rounded-lg bg-[#9225d8] px-2 py-2 text-center text-[10px] font-semibold text-white transition hover:bg-[#781bc0]"
                    >
                      {t('bilo.onboarding.go')}
                    </Link>
                    <button
                      onClick={() => completeStep(currentStep)}
                      className="rounded-lg border border-[#ead0f6] px-2 py-2 text-[10px] font-semibold text-[#8065a8] transition hover:bg-white dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#221840]"
                    >
                      {t('bilo.onboarding.next')}
                    </button>
                  </div>
                  <button
                    onClick={finishOnboarding}
                    className="mt-2 w-full text-center text-[10px] font-medium text-[#c0a8d6] underline transition hover:text-[#9b8ab5] dark:text-[#8d7cb4] dark:hover:text-[#a795cd]"
                  >
                    {t('bilo.onboarding.skip')}
                  </button>
                </section>
              )}

              {/* Tez-tez verilən suallar */}
              <section>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[#a18bb8] dark:text-[#8d7cb4]">
                  {t('bilo.faqTitle')}
                </p>
                <div className="space-y-1.5">
                  {FAQ_ITEMS.map((item, i) => {
                    const isOpen = openFaq === i
                    return (
                      <div
                        key={item.qKey}
                        className="overflow-hidden rounded-xl border border-[#ead0f6] dark:border-[#3d2f66]"
                      >
                        <button
                          onClick={() => setOpenFaq(isOpen ? null : i)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-[11px] font-semibold text-[#3b3155] transition hover:bg-[#faf4fd] dark:text-[#d4c9ec] dark:hover:bg-[#2a2048]"
                        >
                          <span>{t(item.qKey)}</span>
                          <span className="text-[#b49ac5]">{isOpen ? '−' : '+'}</span>
                        </button>
                        {isOpen && (
                          <div className="border-t border-[#f0e2f7] bg-[#faf4fd] px-3 py-2.5 dark:border-[#3d2f66] dark:bg-[#2a2048]">
                            <p className="text-[11px] leading-4 text-[#604c85] dark:text-[#c4b5e4]">
                              {t(item.aKey)}
                            </p>
                            <Link
                              to={item.to}
                              onClick={() => setOpen(false)}
                              className="mt-2 inline-block text-[10px] font-semibold text-[#9225d8] underline dark:text-[#d3aefc]"
                            >
                              {t(item.labelKey)} →
                            </Link>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>

            {/* Alt hissə — parametrlər */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e2f7] bg-white px-4 py-3 dark:border-[#3d2f66] dark:bg-[#221840]">
              <div className="flex flex-col items-start gap-1">
                <button
                  onClick={restartOnboarding}
                  className="text-[10px] font-semibold text-[#9225d8] underline transition hover:text-[#781bc0] dark:text-[#d3aefc]"
                >
                  {t('bilo.restart')}
                </button>
                <button
                  onClick={() => {
                    setOpen(false)
                    window.dispatchEvent(new CustomEvent('ofcourse:start-tour'))
                  }}
                  className="text-[10px] font-semibold text-[#9225d8] underline transition hover:text-[#781bc0] dark:text-[#d3aefc]"
                >
                  {t('bilo.startTour')}
                </button>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[10px] font-medium text-[#8065a8] dark:text-[#a795cd]">
                <span>{t('bilo.tips')}</span>
                <button
                  role="switch"
                  aria-checked={tipsEnabled}
                  onClick={toggleTips}
                  className={`relative h-5 w-9 rounded-full transition ${
                    tipsEnabled ? 'bg-[#c084fc]' : 'bg-[#e2d5ee] dark:bg-[#3d2f66]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                      tipsEnabled ? 'left-[1.15rem]' : 'left-0.5'
                    }`}
                  />
                </button>
              </label>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
