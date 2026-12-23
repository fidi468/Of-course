/**
 * Bilo — Of Course-un interaktiv öyrənmə köməkçisi (söhbət formatında).
 *
 * VİZUAL (dizayn spesifikasiyası): qarğa brend maskotu (loqo başı), qradiyent
 * başlıq, mesaj qabarcıqları, tez sual çipləri, yazı sahəsi.
 * MƏNTİQ (dəyişməyib): hazır cavablar (FAQ), kontekst tövsiyələri, ağıllı
 * tövsiyələr, başlanğıc dərsliyi, məsləhətləri söndürmə parametri.
 *
 * - Mövcud səhifəyə görə kontekst mesajı (context-aware guidance)
 * - İstifadəçi vəziyyətinə görə ağıllı tövsiyələr (gizlədilə bilər)
 * - Başlanğıc dərsliyi kartı: profil → bacarıq → öyrən → sorğu → kredit
 *   (irəliləyiş localStorage-da saxlanılır, təkrar göstərilmir)
 * - Tez sual çipləri: klik → istifadəçi mesajı + hazır cavab
 * - Sərbəst mətn: FAQ açar sözləri ilə tutuşdurma → tutuşmadısa Bilo AI
 *   (Gemini, server tərəfli bilo-chat Edge Function) cavablayır; AI
 *   əlçatmazdırsa sual avtomatik admin pipeline-ına düşür
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { askBiloAI } from '../lib/biloAi'
import type { BiloAiHistoryMessage } from '../lib/biloAi'
import CrowAvatar from './CrowAvatar'

/* ---------------- localStorage helpers ---------------- */

const UI_LANGS = ['az', 'en', 'ru', 'tr'] as const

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
    if (!raw) return []
    const parsed = JSON.parse(raw)
    // Sərt yoxlama: saxta/əski format (məs. "true") massiv deyilsə, bütün tətbiq
    // çökür (dismissed.includes funksiya deyil). Bu halda dəyər sıfırlanır.
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string') : []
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

/* ---------------- FAQ məlumatları (Q&A məntiqi dəyişməz) ---------------- */

type FaqItem = { qKey: string; aKey: string; to: string; labelKey: string }

/** Admin cavablandırdıqdan sonra hazır suallara düşən suallar (bilo_faq) */
type DynamicFaqItem = { id: number; question: string; answer: string; lang: string }

const FAQ_ITEMS: FaqItem[] = [
  { qKey: 'bilo.faq.q1', aKey: 'bilo.faq.a1', to: '/skills', labelKey: 'bilo.faq.q1Action' },
  { qKey: 'bilo.faq.q2', aKey: 'bilo.faq.a2', to: '/wallet', labelKey: 'bilo.faq.q2Action' },
  { qKey: 'bilo.faq.q3', aKey: 'bilo.faq.a3', to: '/profile?add=1', labelKey: 'bilo.faq.q3Action' },
  { qKey: 'bilo.faq.q4', aKey: 'bilo.faq.a4', to: '/skills', labelKey: 'bilo.faq.q4Action' },
  { qKey: 'bilo.faq.q5', aKey: 'bilo.faq.a5', to: '/requests', labelKey: 'bilo.faq.q5Action' },
  { qKey: 'bilo.faq.q6', aKey: 'bilo.faq.a6', to: '/sessions', labelKey: 'bilo.faq.q6Action' },
  { qKey: 'bilo.faq.q7', aKey: 'bilo.faq.a7', to: '/sessions', labelKey: 'bilo.faq.q7Action' },
]

/* Tez sual çipləri → hazır FAQ cavabları */
const QUICK_CHIPS: { chipKey: string; faq: FaqItem }[] = [
  { chipKey: 'bilo.chips.credit', faq: FAQ_ITEMS[1] },
  { chipKey: 'bilo.chips.order', faq: FAQ_ITEMS[3] },
  { chipKey: 'bilo.chips.addSkill', faq: FAQ_ITEMS[2] },
  { chipKey: 'bilo.chips.balance', faq: FAQ_ITEMS[1] },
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

/* ---------------- Söhbət mesajları ---------------- */

type ChatMsg =
  | { id: number; role: 'user'; text: string }
  | {
      id: number
      role: 'bilo'
      text: string
      faq?: FaqItem
      retryText?: string
      /** retry növü — 'ai' = Bilo AI (Gemini), 'admin' = adminə sual göndər */
      retryKind?: 'admin' | 'ai'
    }

/**
 * Sual mətnini müqayisə üçün normallaşdırır:
 *   - lowercase + durğu işarələri silinir
 *   - AZ/TR diakritikaları birləşdirilir (ə→e, ı→i, ü→u, ö→o, ş→s, ç→c, ğ→g)
 *     — istifadəçi "hansi" yazsa "hansı" sualı tapılır
 *   - qısa sözlər (≤2 hərf) çıxılır
 */
function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[.,!?;:()"'’]+/g, ' ')
    .replace(/[ə]/g, 'e')
    .replace(/[ıİ]/g, 'i')
    .replace(/[üÜ]/g, 'u')
    .replace(/[öÖ]/g, 'o')
    .replace(/[şŞ]/g, 's')
    .replace(/[çÇ]/g, 'c')
    .replace(/[ğĞ]/g, 'g')
    .trim()
}

function tokenize(text: string): string[] {
  return normalizeWord(text)
    .split(/\s+/)
    .filter(w => w.length > 2)
}

/**
 * Sərbəst mətni ən yaxşı tutuşan FAQ-ya uyğunlaşdırır (4 dildə işləyir).
 *
 * Bug 1 düzəlişi:
 *   - diakritika normallaşdırması (ə/e, ı/i, ş/s...)
 *   - AZ/TR şəkilçili sözlər: "kreditimi" → "kredit" — uzun tokenlər
 *     prefiks üzrə tutuşdurulur (≥5 hərf), bütöv token hər halda dəqiq
 *   - false positive qoruması: tək qısa token (4-5 hərf) yetərli DEYİL —
 *     ya 2+ uyğunluq, ya 1 uzun (≥6 hərf) uyğunluq tələb olunur
 */
function matchFaq(text: string, questions: string[]): number {
  const tokens = tokenize(text)

  let best = -1
  let bestScore = 0

  questions.forEach((question, i) => {
    const qTokens = tokenize(question)
    let score = 0
    qTokens.forEach(qt => {
      for (const token of tokens) {
        if (token === qt) {
          score += 1
          break
        }
        // şəkilçili söz prefiksi: token "kreditimi", qt "kredit" —
        // ən azı 5 hərfli ortaq prefiks bir uyğunluq sayılır
        const shared = Math.min(token.length, qt.length)
        if (shared >= 5 && (token.startsWith(qt.slice(0, shared)) || qt.startsWith(token.slice(0, shared)))) {
          score += 1
          break
        }
      }
    })

    // 1 qısa uyğunluq yanlış cavab verir — ancaq güclü tutuşma qəbul edilir
    const strong = score >= 2 || tokens.some(t => t.length >= 6 && qTokens.some(qt => qt.startsWith(t.slice(0, 6)) || t.startsWith(qt.slice(0, 6))))
    if (score > bestScore && strong) {
      bestScore = score
      best = i
    }
  })

  return bestScore >= 1 ? best : -1
}

/** İki sual arasındaki üst-üstə düşmə — 0..1 arası (bilo_faq üçün) */
function matchScore(question: string, prepared: string): number {
  const a = new Set(tokenize(question))
  const b = new Set(tokenize(prepared))
  if (a.size === 0 || b.size === 0) return 0

  let inter = 0
  a.forEach(w => {
    if (b.has(w)) inter++
  })
  return inter / Math.min(a.size, b.size)
}

/* ---------------- Əsas komponent ---------------- */

type Suggestion = { id: string; textKey: string; to: string; labelKey: string }

type BiloProps = {
  /** true olanda salam qabarcığı gizlədilir — yuxarı prioritetli pəncərə
   *  (hüquqi razılıq / cookie banner / tur) açıq olanda üst-üstə düşmür (UX #2) */
  suppressTeaser?: boolean
  /** Phase 6.4: cookie banneri görünəndə FAB tam gizlənir (üst-üstə düşmə) */
  suppressFab?: boolean
}

export default function Bilo({ suppressTeaser = false, suppressFab = false }: BiloProps = {}) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const location = useLocation()

  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [tipsEnabled, setTipsEnabled] = useState(() => readFlag(TIPS_KEY, true))
  const [onboarding, setOnboarding] = useState<OnboardingState>(readOnboarding)
  const [dismissed, setDismissed] = useState<string[]>(readDismissed)
  const [showTeaser, setShowTeaser] = useState(false)

  const msgId = useRef(0)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Sual pipeline — hazır cavabı olmayan suallar admin panelinə göndərilir
  const [askSending, setAskSending] = useState(false)
  const [dynamicFaq, setDynamicFaq] = useState<DynamicFaqItem[]>([])

  // AI cavabı — Bilo çatbotu (Gemini, server tərəfli bilo-chat Edge Function)
  const [aiPending, setAiPending] = useState(false)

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

  // Panel açılanda: yazı sahəsinə fokus + Escape ilə bağlanma
  useEffect(() => {
    if (!open) return

    inputRef.current?.focus()

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [open])

  // Yeni mesaj → avtomatik aşağı sürüşdür
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [messages])

  // Admin cavablandırdığı suallar — "hazır suallar" siyahısı (bilo_faq).
  // Panel açılanda çəkilir; cədvəl yoxdursa (migration tətbiq edilməyibsə)
  // səssizcə deqradasiya — statik FAQ işləməyə davam edir.
  useEffect(() => {
    if (!open) return

    let cancelled = false

    void (async () => {
      const { data, error } = await supabase
        .from('bilo_faq')
        .select('id, question, answer, lang')
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(20)

      if (cancelled || error) return
      setDynamicFaq((data ?? []) as DynamicFaqItem[])
    })()

    return () => {
      cancelled = true
    }
  }, [open, location.pathname])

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

  // Admin cavabları — yalnız seçilmiş dilə uyğun olanlar göstərilir
  // (əks halda EN/RU/TR rejiminə AZ sual çipləri sızır; QUICK_CHIPS hər dildə var).
  const dbFaqItems = useMemo(() => {
    const lang = i18n.resolvedLanguage?.split('-')[0] || 'az'
    return dynamicFaq.filter(f => f.lang === lang)
  }, [dynamicFaq, i18n.resolvedLanguage])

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

  /* ---------------- Söhbət hərəkətləri ---------------- */

  function pushUserMessage(text: string) {
    setMessages(prev => [
      ...prev,
      { id: ++msgId.current, role: 'user', text },
    ])
  }

  function pushBiloMessage(text: string, faq?: FaqItem) {
    setMessages(prev => [
      ...prev,
      { id: ++msgId.current, role: 'bilo', text, faq },
    ])
  }

  function askFaq(faq: FaqItem, userText: string) {
    pushUserMessage(userText)
    pushBiloMessage(t(faq.aKey), faq)
  }

  function handleChipClick(faq: FaqItem) {
    askFaq(faq, t(faq.qKey))
  }

  // Admin cavablandırdığı sual çipi — hazır cavablar siyahısından
  function handleDynamicChip(item: DynamicFaqItem) {
    pushUserMessage(item.question)
    pushBiloMessage(item.answer)
  }

  // Sual əvvəlcədən hazırlanıbmı? — statik FAQ + admin cavabları (bilo_faq)
  // yoxlanır; uyğun cavab tapsa dərhal göstərilir, adminə göndərilmir.
  function findPreparedAnswer(text: string): { answer: string; faq?: FaqItem } | null {
    const questions = FAQ_ITEMS.map(item => t(item.qKey))
    const staticIndex = matchFaq(text, questions)
    if (staticIndex >= 0) {
      return { answer: t(FAQ_ITEMS[staticIndex].aKey), faq: FAQ_ITEMS[staticIndex] }
    }

    let best = 0
    let bestItem: DynamicFaqItem | null = null
    for (const item of dbFaqItems) {
      const score = matchScore(text, item.question)
      if (score > best) {
        best = score
        bestItem = item
      }
    }

    return bestItem && best >= 0.5 ? { answer: bestItem.answer } : null
  }

  // Yeni sualın adminə göndərilməsi — handleSubmit və RETRY (Bug 1)
  // birgə istifadə edir. Xəta olanda cavab mesajına retryText qoyulur:
  // istifadəçi "Yenidən göndər" düyməsi ilə EYNI sualı təkrar göndərir.
  async function sendQuestionToAdmin(text: string, retryMsgId?: number) {
    setAskSending(true)
    const lang = i18n.resolvedLanguage?.split('-')[0] || 'az'
    const { error } = await supabase.from('bilo_questions').insert({
      question: text.slice(0, 500),
      lang: (UI_LANGS as readonly string[]).includes(lang) ? lang : 'az',
      ...(user ? { user_id: user.id } : {}),
    })
    setAskSending(false)

    if (error) {
      console.error('bilo_questions insert:', error.message)
      if (retryMsgId !== undefined) {
        // Yenidən cəhd də uğursuz — mövcud xəta mesajı qalır
        setMessages(prev =>
          prev.map(m =>
            m.role === 'bilo' && m.id === retryMsgId
              ? { ...m, text: t('bilo.askError'), retryText: text }
              : m
          )
        )
      } else {
        pushBiloMessage(t('bilo.askError'))
        // Son mesaja retry bağla
        setMessages(prev => {
          const copy = [...prev]
          const last = copy[copy.length - 1]
          if (last && last.role === 'bilo') {
            copy[copy.length - 1] = { ...last, retryText: text }
          }
          return copy
        })
      }
    } else {
      if (retryMsgId !== undefined) {
        // Retry uğurlu — xəta mesajı uğur mesajına çevrilir
        setMessages(prev =>
          prev.map(m =>
            m.role === 'bilo' && m.id === retryMsgId
              ? { ...m, text: t('bilo.askSent'), retryText: undefined }
              : m
          )
        )
      } else {
        pushBiloMessage(t('bilo.askSent'))
      }
    }
  }

  /**
   * Bilo AI cavabı — sərbəst suallara Gemini (server tərəfli) cavab verir.
   * Həm istifadəçi, həm qonaq üçün işləyir (limitlər funksiyada: user
   * 20/saat + 60/gün, qonaq 5/saat + 15/gün IP hash ilə).
   *
   * Xəta halları:
   *   - not_configured → köhnə admin pipeline-ına düşür (AI qoşulmayıbsa sual itmir)
   *   - rate_limited / busy / error → lokalizə mesaj + "Yenidən göndər" düyməsi
   */
  async function askAi(text: string, retryMsgId?: number) {
    setAiPending(true)

    const lang = i18n.resolvedLanguage?.split('-')[0] || 'az'
    const history: BiloAiHistoryMessage[] = messages.slice(-6).map(m => ({
      role: m.role === 'user' ? ('user' as const) : ('model' as const),
      text: m.text,
    }))

    const result = await askBiloAI({ question: text, lang, history, page: location.pathname })
    setAiPending(false)

    if (result.ok) {
      const answer = result.text
      if (retryMsgId !== undefined) {
        setMessages(prev =>
          prev.map(m =>
            m.role === 'bilo' && m.id === retryMsgId
              ? { ...m, text: answer, retryText: undefined, retryKind: undefined }
              : m
          )
        )
      } else {
        pushBiloMessage(answer)
      }
      return
    }

    // AI konfiqurasiya edilməyib — köhnə admin pipeline-ına deqradasiya
    if (result.reason === 'not_configured') {
      if (retryMsgId !== undefined) {
        setMessages(prev =>
          prev.map(m =>
            m.role === 'bilo' && m.id === retryMsgId
              ? { ...m, text: t('bilo.chat.typing'), retryText: undefined, retryKind: undefined }
              : m
          )
        )
        await sendQuestionToAdmin(text, retryMsgId)
      } else {
        await sendQuestionToAdmin(text)
      }
      return
    }

    const errKey =
      result.reason === 'rate_limited' ? 'bilo.aiRateLimited' : 'bilo.aiError'

    if (retryMsgId !== undefined) {
      setMessages(prev =>
        prev.map(m =>
          m.role === 'bilo' && m.id === retryMsgId
            ? { ...m, text: t(errKey), retryText: text, retryKind: 'ai' }
            : m
        )
      )
    } else {
      pushBiloMessage(t(errKey))
      setMessages(prev => {
        const copy = [...prev]
        const last = copy[copy.length - 1]
        if (last && last.role === 'bilo') {
          copy[copy.length - 1] = { ...last, retryText: text, retryKind: 'ai' }
        }
        return copy
      })
    }
  }

  async function handleRetryQuestion(text: string, msgId: number, kind: 'admin' | 'ai' = 'admin') {
    if (askSending || aiPending) return
    // Xəta mesajı "yazır..." vəziyyətinə keçir
    setMessages(prev =>
      prev.map(m =>
        m.role === 'bilo' && m.id === msgId
          ? { ...m, text: t('bilo.chat.typing'), retryText: undefined, retryKind: undefined }
          : m
      )
    )
    if (kind === 'ai') {
      await askAi(text, msgId)
    } else {
      await sendQuestionToAdmin(text, msgId)
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || askSending || aiPending) return

    setDraft('')
    pushUserMessage(text)

    // Hazır suallardan biridir — Bilo dərhal cavablayır (kvota qənaəti üçün
    // FAQ tutuşması AI-dan ƏVVƏL yoxlanılır)
    const prepared = findPreparedAnswer(text)
    if (prepared) {
      pushBiloMessage(prepared.answer, prepared.faq)
      return
    }

    // Sərbəst sual — Bilo AI (Gemini) cavablayır. AI əlçatmazdırsa sual
    // avtomatik admin pipeline-ına düşür (not_configured yolu).
    await askAi(text)
  }

  /* ---------------- Render ---------------- */

  return (
    <>
      {/* Üzbəüz Bilo düyməsi + salam qabarcığı — açıq olanda da görünür,
          yenidən basanda paneli bağlayır (balonu bağlama bug-ının düzəlişi).
          Phase 6.3: desktop-da footer əlaqə keçidlərini ÖRTMƏSİN deyə
          bottom-8 → bottom-24 qaldırıldı; Phase 6.4: cookie banneri
          görünəndə FAB tam gizlənir (suppressFab) */}
      {!suppressFab && (
        <div className="fixed bottom-[88px] right-4 z-[45] lg:bottom-24 lg:right-8">
          {!open && showTeaser && (
            <div className="ofcourse-teaser of-card absolute bottom-16 right-0 w-52 px-3.5 py-2.5 text-xs font-semibold leading-4 text-[var(--text-primary)] shadow-[var(--shadow-modal)] rounded-2xl rounded-br-sm">
              {t('bilo.teaser')}
            </div>
          )}

          <button
            id="tour-bilo"
            onClick={() => {
              setOpen(prev => !prev)
              setShowTeaser(false)
              writeFlag(TEASER_KEY, true)
            }}
            aria-label={open ? t('bilo.close') : t('bilo.open')}
            aria-expanded={open}
            className="bilo-float relative flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[var(--primary)] bg-white shadow-[var(--shadow-primary)] transition hover:-translate-y-0.5"
          >
            <CrowAvatar size={44} />
            {/* Onlayn nöqtəsi */}
            <span
              aria-hidden="true"
              className="absolute right-[3px] top-[3px] h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--success-bg)]"
            />
          </button>
        </div>
      )}

      {/* Köməkçi paneli — söhbət formatında.
          Phase 6.3: viewport-aware en (min(380px, 100vw-2rem)) — desktop-da
          380px-i keçmir, mobilde tam genişliyi doldurmur; lg:bottom yeni
          FAB mövqeyinə (bottom-24 + 64px FAB) uyğun şəkildə qaldırıldı */}
      {open && (
        <div className="fixed bottom-[164px] right-4 z-[45] flex max-h-[calc(100vh-210px)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] border-2 border-[var(--border)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)] lg:bottom-[176px] lg:right-8 lg:h-[520px]">
          {/* Başlıq — qradiyent. QEYD: `bg-[image:...]` tipli seçici vacibdir —
              adi `bg-[var(--brand-gradient)]` Tailwind-də `background-color`
              kimi derlənir, qradiyent dəyəri isə background-color üçün etibarsızdır →
              fon şəffaf olur və aydın rejimdə ağ ✕/mətn görünmür */}
          <div className="flex shrink-0 items-center gap-3 bg-[image:var(--brand-gradient)] px-5 py-4">
            <CrowAvatar size={40} />

            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold leading-tight text-white">
                {t('bilo.name')}
              </p>
              <p className="text-[13px] leading-tight text-white/80">
                {t('bilo.title')}
              </p>
            </div>

            <button
              onClick={() => setOpen(false)}
              aria-label={t('bilo.close')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white transition hover:bg-white/20"
            >
              ✕
            </button>
          </div>

          {/* Mesajlar sahəsi */}
          <div className="of-scroll-contain flex-1 space-y-3 overflow-y-auto p-4">
            {/* İlk mesaj */}
            <div className="max-w-[85%] break-words whitespace-pre-wrap rounded-2xl rounded-bl-[4px] bg-[var(--bg-soft)] px-3.5 py-3 text-[15px] leading-5 text-[var(--text-primary)]">
              {t('bilo.chat.greeting')}
            </div>

            {/* Tez sual çipləri */}
            <div className="flex flex-wrap gap-2">
              {QUICK_CHIPS.map(({ chipKey, faq }) => (
                <button
                  key={chipKey}
                  type="button"
                  onClick={() => handleChipClick(faq)}
                  className="max-w-full break-words rounded-full border-2 border-[var(--primary)] bg-[var(--bg-card)] px-3.5 py-2 text-left text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
                >
                  {t(chipKey)}
                </button>
              ))}

              {/* Admin cavablandırdığı suallar — hazır suallar siyahısından */}
              {dbFaqItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleDynamicChip(item)}
                  className="max-w-full break-words rounded-full border-2 border-[var(--border)] bg-[var(--bg-card)] px-3.5 py-2 text-left text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
                >
                  {item.question}
                </button>
              ))}
            </div>

            {/* Kontekst mesajı — cari səhifəyə görə */}
            <div className="max-w-[85%] break-words whitespace-pre-wrap rounded-2xl rounded-bl-[4px] bg-[var(--bg-soft)] px-3.5 py-3 text-[15px] leading-5 text-[var(--text-primary)]">
              {t(contextKey)}
            </div>

            {/* Ağıllı tövsiyələr */}
            {suggestions.map(s => (
              <div key={s.id} className="max-w-[85%] break-words whitespace-pre-wrap rounded-2xl rounded-bl-[4px] bg-[var(--bg-soft)] px-3.5 py-3 text-[15px] leading-5 text-[var(--text-primary)]">
                <p>{t(s.textKey)}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Link
                    to={s.to}
                    onClick={() => setOpen(false)}
                    className="rounded-full border-2 border-[var(--primary)] bg-[var(--bg-card)] px-3 py-1.5 text-[13px] font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
                  >
                    {t(s.labelKey)}
                  </Link>
                  <button
                    onClick={() => dismissSuggestion(s.id)}
                    className="text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                  >
                    {t('bilo.dismiss')}
                  </button>
                </div>
              </div>
            ))}

            {/* Başlanğıc dərsliyi kartı */}
            {currentStep && (
              <div className="of-card max-w-[92%] break-words p-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--primary)]">
                  {t('bilo.onboardingTitle')} ·{' '}
                  {t('bilo.onboarding.stepOf', {
                    current: ONBOARDING_STEPS.indexOf(currentStep) + 1,
                    total: ONBOARDING_STEPS.length,
                  })}
                </p>
                <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
                  {t(`bilo.onboarding.${currentStep}.title`)}
                </p>
                <p className="mt-1 text-[13px] leading-4 text-[var(--text-secondary)]">
                  {t(`bilo.onboarding.${currentStep}.desc`)}
                </p>

                {/* Addım göstəriciləri */}
                <div className="mt-3 flex gap-1.5">
                  {ONBOARDING_STEPS.map(step => (
                    <span
                      key={step}
                      className={`h-1.5 flex-1 rounded-full ${
                        onboarding.done.includes(step)
                          ? 'bg-[var(--primary)]'
                          : step === currentStep
                            ? 'bg-[var(--primary)]/50'
                            : 'bg-[var(--border)]'
                      }`}
                    />
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {onboarding.done.length > 0 && (
                    <button
                      onClick={goBack}
                      className="of-btn of-btn-outline-primary px-2 py-2 text-[13px]"
                    >
                      {t('bilo.onboarding.back')}
                    </button>
                  )}
                  <Link
                    to={
                      currentStep === 'profile'
                        ? '/profile'
                        : currentStep === 'skill'
                          ? '/profile?add=1'
                          : currentStep === 'learn'
                            ? '/skills'
                            : currentStep === 'request'
                              ? '/skills'
                              : '/wallet'
                    }
                    onClick={() => setOpen(false)}
                    className="of-btn of-btn-primary px-2 py-2 text-[13px]"
                  >
                    {t('bilo.onboarding.go')}
                  </Link>
                  <button
                    onClick={() => completeStep(currentStep)}
                    className="of-btn of-btn-outline-primary px-2 py-2 text-[13px]"
                  >
                    {t('bilo.onboarding.next')}
                  </button>
                </div>
                <button
                  onClick={finishOnboarding}
                  className="mt-2 w-full text-center text-xs font-medium text-[var(--text-secondary)] underline transition hover:text-[var(--text-primary)]"
                >
                  {t('bilo.onboarding.skip')}
                </button>
              </div>
            )}

            {/* Söhbət mesajları */}
            {messages.map(msg =>
              msg.role === 'user' ? (
                <div
                  key={msg.id}
                  className="ml-auto max-w-[85%] break-words whitespace-pre-wrap rounded-2xl rounded-br-[4px] bg-[var(--primary)] px-3.5 py-3 text-[15px] leading-5 text-white"
                >
                  {msg.text}
                </div>
              ) : (
                <div
                  key={msg.id}
                  className="max-w-[85%] break-words whitespace-pre-wrap rounded-2xl rounded-bl-[4px] bg-[var(--bg-soft)] px-3.5 py-3 text-[15px] leading-5 text-[var(--text-primary)]"
                >
                  {msg.text}
                  {msg.faq && (
                    <div className="mt-2">
                      <Link
                        to={msg.faq.to}
                        onClick={() => setOpen(false)}
                        className="text-[13px] font-semibold text-[var(--primary)] underline"
                      >
                        {t(msg.faq.labelKey)} →
                      </Link>
                    </div>
                  )}
                  {/* Bug 1 — göndərmə xətası: "Yenidən göndər" düyməsi EYNI
                      sualı təkrar göndərir (suallar itmir) */}
                  {msg.retryText && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleRetryQuestion(msg.retryText!, msg.id, msg.retryKind ?? 'admin')
                        }
                        disabled={askSending || aiPending}
                        className="rounded-full border-2 border-[var(--primary)] px-3 py-1.5 text-[13px] font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-card)] disabled:opacity-60"
                      >
                        ↻ {t('bilo.chat.retry')}
                      </button>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Loading vəziyyəti — AI cavabı gözlənilərkən və sual adminə
                göndərilərkən "yazır..." qabarcığı göstərilir (axın görünür, susmur) */}
            {(askSending || aiPending) && (
              <div
                role="status"
                aria-live="polite"
                className="flex w-fit items-center gap-2 rounded-2xl rounded-bl-[4px] bg-[var(--bg-soft)] px-4 py-3 text-[14px] text-[var(--text-secondary)]"
              >
                {t('bilo.chat.typing')}
                <span className="flex gap-1" aria-hidden="true">
                  {[0, 1, 2].map(i => (
                    <span
                      key={i}
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--primary)]"
                      style={{ animationDelay: `${i * 150}ms` }}
                    />
                  ))}
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Yazı sahəsi — avto-böyüyən textarea: uzun sual yazanda mətn
              xanadan kənara daşmır, hər şey görünür (Enter → göndər) */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-end gap-2 border-t-2 border-[var(--border)] p-4"
          >
            <textarea
              ref={inputRef}
              value={draft}
              onChange={event => {
                setDraft(event.target.value)
                // Avto-hündürlük: məzmunla böyüyür, maksimum 5 sətirə qədər
                const el = event.target
                el.style.height = 'auto'
                el.style.height = `${Math.min(el.scrollHeight, 120)}px`
              }}
              onKeyDown={event => {
                // Enter → göndər; Shift+Enter → yeni sətir
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder={t('bilo.chat.inputPlaceholder')}
              aria-label={t('bilo.chat.inputPlaceholder')}
              maxLength={300}
              rows={1}
              className="of-input max-h-[120px] min-h-12 w-full min-w-0 flex-1 resize-none px-4 py-3 text-[15px] leading-5"
            />
            <button
              type="submit"
              disabled={!draft.trim() || askSending || aiPending}
              aria-label={t('bilo.chat.send')}
              className="of-btn of-btn-primary h-12 w-12 shrink-0"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 12h14m-6-6 6 6-6 6"
                />
              </svg>
            </button>
          </form>

          {/* Parametrlər — məsləhətlər və səyahət (kiçik sətir) */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-2.5">
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <button
                onClick={restartOnboarding}
                className="text-[var(--primary)] underline transition hover:brightness-110"
              >
                {t('bilo.restart')}
              </button>
              <button
                onClick={() => {
                  setOpen(false)
                  window.dispatchEvent(new CustomEvent('ofcourse:start-tour'))
                }}
                className="text-[var(--primary)] underline transition hover:brightness-110"
              >
                {t('bilo.startTour')}
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
              <span>{t('bilo.tips')}</span>
              <button
                role="switch"
                aria-checked={tipsEnabled}
                aria-label={t('bilo.tips')}
                onClick={toggleTips}
                className={`relative h-5 w-9 rounded-full transition ${
                  tipsEnabled ? 'bg-[var(--primary)]' : 'bg-[var(--border)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                    tipsEnabled ? 'left-[1.15rem]' : 'left-0.5'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>
      )}
    </>
  )
}
