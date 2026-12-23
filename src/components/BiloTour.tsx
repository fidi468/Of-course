/**
 * BiloTour — yeni istifadəçi üçün onboarding turu.
 *
 * GİRİŞ ETMİŞ istifadəçi (ilk login): 3 addım —
 *   1) balans həbi   — "Burada balansını görürsən..."
 *   2) Bacarıqlar menyusu — "Öyrənmək istədiyin bacarığı burada axtar."
 *   3) Bilo düyməsi  — "Sualın olsa, mən buradayam."
 *   Bir dəfə göstərilir: localStorage('onboardingDone').
 *
 * QAQ istifadəçi: dil → tema → qeydiyyat → Bilo (sessionStorage,
 * eyni sessiyada təkrar açılmır — UX #1).
 *
 * Vizual: tünd örtük rgba(41,14,122,0.6), hədəf ağ yuvarlaqlaşdırılmış
 * konturla vurğulanır, yanında qarğa maskotlu izah kartı (320px).
 *
 * - Hədəf element yoxdursa (mobil/ekran ölçüsü) kart mərkəzə keçir
 * - Bilo panelindən yenidən başlatmaq olar (CustomEvent: ofcourse:start-tour)
 * - `enabled` prop: yuxarı prioritetli modal (hüquqi razılıq, cookie banner)
 *   açıq olanda tur avtomatik başlamır — modallar ARDICIL göstərilir (UX #2)
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import CrowAvatar from './CrowAvatar'
import { setOverlayOpen } from '../lib/overlayBus'

const USER_DONE_KEY = 'onboardingDone' // localStorage — bir dəfə, ilk logində
const GUEST_DONE_KEY = 'ofcourse-tour-done' // sessionStorage — eyni sessiyada
const START_EVENT = 'ofcourse:start-tour'

type TourStep = {
  id: string
  /** İstifadəçi addımları üçün birxətrli mətn; qaq üçün başlıq */
  textKey?: string
  titleKey?: string
  descKey?: string
  /** Namizəd element id-ləri — görünən birinci hədəf seçilir */
  targets?: string[]
}

/* Giriş etmiş istifadəçi — 3 addımlıq ilk-login turu (dizayn spesifikasiyası) */
const USER_STEPS: TourStep[] = [
  { id: 'balance', textKey: 'bilo.tour.u1', targets: ['tour-balance'] },
  { id: 'skills', textKey: 'bilo.tour.u2', targets: ['tour-nav-skills', 'mnav-skills'] },
  { id: 'bilo', textKey: 'bilo.tour.u3', targets: ['tour-bilo'] },
]

/* Qaq — saytı kəşf edərkən (6 addım, sessiya yaddaşı ilə) */
const GUEST_STEPS: TourStep[] = [
  { id: 'welcome', titleKey: 'bilo.tour.welcomeTitle', descKey: 'bilo.tour.welcomeDesc' },
  { id: 'lang', titleKey: 'bilo.tour.langTitle', descKey: 'bilo.tour.langDesc', targets: ['tour-lang'] },
  { id: 'theme', titleKey: 'bilo.tour.themeTitle', descKey: 'bilo.tour.themeDesc', targets: ['tour-theme'] },
  { id: 'register', titleKey: 'bilo.tour.registerTitle', descKey: 'bilo.tour.registerDesc', targets: ['tour-register'] },
  { id: 'bilo', titleKey: 'bilo.tour.biloTitle', descKey: 'bilo.tour.biloDesc', targets: ['tour-bilo'] },
  { id: 'done', titleKey: 'bilo.tour.doneTitle', descKey: 'bilo.tour.doneDesc' },
]

function tourAlreadyDone(isUser: boolean): boolean {
  try {
    return isUser
      ? localStorage.getItem(USER_DONE_KEY) === '1'
      : sessionStorage.getItem(GUEST_DONE_KEY) === '1'
  } catch {
    return false
  }
}

function markTourDone(isUser: boolean) {
  try {
    if (isUser) localStorage.setItem(USER_DONE_KEY, '1')
    else sessionStorage.setItem(GUEST_DONE_KEY, '1')
  } catch {
    // ignore
  }
}

/** Görünən (layout-da real yer tutan) birinci hədəfi qaytarır */
function firstVisibleRect(targets?: string[]): DOMRect | null {
  if (!targets) return null

  for (const id of targets) {
    const el = document.getElementById(id)
    if (!el) continue

    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) return rect
  }

  return null
}

type BiloTourProps = {
  /** false olanda avtomatik başlamır — yuxarı prioritetli modal açıqdır (UX #2) */
  enabled?: boolean
}

export default function BiloTour({ enabled = true }: BiloTourProps = {
}) {
  const { t } = useTranslation()
  const { user, loading: authLoading } = useAuth()
  const location = useLocation()

  const [active, setActive] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  // Kart ölçüsü — render zamanı ref oxunmur, rAF içində ölçülüb state-ə
  // yazılır (react-hooks/refs qaydasına uyğun)
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 })

  const cardRef = useRef<HTMLDivElement | null>(null)

  const isUser = Boolean(user)
  const steps = isUser ? USER_STEPS : GUEST_STEPS
  const step = steps[Math.min(stepIndex, steps.length - 1)]

  const start = useCallback(() => {
    setActive(true)
    setStepIndex(0)
  }, [])

  const finish = useCallback(() => {
    setActive(false)
    markTourDone(isUser)
  }, [isUser])

  // Avtomatik başlanğıc — YALNIZ GİRİŞ ETMİŞ istifadəçi üçün (3 addımlıq
  // yüngül tur, bir dəfə). QAQ üçün 6 addımlıq tur AVTOMATİK BAŞLAMIR
  // (Faza 6.4 — bloklayıcı onboarding modalı götürüldü): qonaq "Platformanın
  // necə işlədiyini 30 saniyədə öyrən" düyməsi və ya Bilo panelindən
  // istəyə bağlı başladır (CustomEvent: ofcourse:start-tour).
  //
  // `enabled` = yalnız heç bir yuxarı prioritetli modal (hüquqi razılıq /
  // cookie banner) açıq deyilsə — modallar ardıcıl göstərilir (UX #2).
  // AUT/AVTORİZASİYA səhifələrində tur AVTOMATİK başlamır.
  const isAuthPage = /^\/(login|register|forgot-password|reset-password)(\/|$)/.test(
    location.pathname
  )

  useEffect(() => {
    if (authLoading || !enabled || isAuthPage) return
    if (!user) return // qonaq — avtomatik tur YOXDU (isteğe bağlı düymə var)
    if (tourAlreadyDone(true)) return

    const timer = window.setTimeout(() => {
      if (!tourAlreadyDone(true)) start()
    }, 1200)

    return () => window.clearTimeout(timer)
  }, [authLoading, enabled, isAuthPage, location.pathname, user, start])

  // Bilo panelindən yenidən başlatma
  useEffect(() => {
    const onStart = () => start()
    window.addEventListener(START_EVENT, onStart)
    return () => window.removeEventListener(START_EVENT, onStart)
  }, [start])

  // Hədəfi ekranın ortasına gətir və ölç (kart ölçüsü də rAF içində —
  // render zamanı ref oxunmur, ölç state-də saxlanılır)
  useLayoutEffect(() => {
    if (!active) return

    const el = step.targets
      ?.map(id => document.getElementById(id))
      .find(found => found && found.getBoundingClientRect().width > 0)

    if (el) el.scrollIntoView({ block: 'center', behavior: 'auto' })
    // scrollIntoView-dan SONRA ölç
    const raf = requestAnimationFrame(() => {
      setRect(firstVisibleRect(step.targets))
      const card = cardRef.current
      if (card) {
        setCardSize({ width: card.offsetWidth, height: card.offsetHeight })
      }
    })

    return () => cancelAnimationFrame(raf)
  }, [active, step])

  // Ekran ölçüsü dəyişəndə yenidən ölç
  useEffect(() => {
    if (!active) return

    const onResize = () => {
      setRect(firstVisibleRect(step.targets))
      const card = cardRef.current
      if (card) {
        setCardSize({ width: card.offsetWidth, height: card.offsetHeight })
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [active, step])

  // Tur aktiv olanda body scroll-u kilidlə + Escape ilə bitir
  useEffect(() => {
    if (!active) return

    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') finish()
    }
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', handleEscape)
    }
  }, [active, finish])

  // Turu overlayBus-a qeyd et — başqa modallar eyni anda açılmasın (UX #2)
  useEffect(() => {
    if (!active) return
    setOverlayOpen('bilo-tour', true)
    return () => setOverlayOpen('bilo-tour', false)
  }, [active])

  if (!active) return null

  const pad = 6
  const spot = rect
    ? {
        top: rect.top - pad,
        left: rect.left - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null

  // Kartın mövqeyi — hədəfin altı (yoxdursa üstü), viewport daxilində.
  // Ölçü state-dən (cardSize) oxunur — ref render zamanı oxunmur
  let cardStyle: CSSProperties = {}
  if (spot && cardSize.height > 0) {
    const cardH = cardSize.height
    const cardW = cardSize.width
    const spaceBelow = window.innerHeight - spot.top - spot.height
    const placeBelow = spaceBelow > cardH + 24

    const top = placeBelow
      ? spot.top + spot.height + 12
      : Math.max(12, spot.top - cardH - 12)
    const left = Math.min(
      Math.max(12, spot.left + spot.width / 2 - cardW / 2),
      window.innerWidth - cardW - 12
    )

    cardStyle = { top, left, position: 'fixed', zIndex: 59 }
  }

  function next() {
    if (stepIndex >= steps.length - 1) {
      finish()
    } else {
      setStepIndex(i => i + 1)
    }
  }

  function back() {
    setStepIndex(i => Math.max(0, i - 1))
  }

  return (
    <div className="fixed inset-0 z-[58]" role="dialog" aria-modal="true" aria-label={t('bilo.tour.aria')}>
      {/* Qaraltma (spotlight-in kölgəsi ilə birlikdə bütün ekranı örtür) */}
      {spot ? (
        <div
          className="pointer-events-none fixed rounded-xl transition-all duration-300"
          style={{
            ...spot,
            boxShadow: '0 0 0 9999px rgba(41, 14, 122, 0.6)',
            outline: '3px solid #FFFFFF',
            outlineOffset: '3px',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(41,14,122,0.6)]" />
      )}

      {/* Kartın xaricində klikləri blokla */}
      <div className="fixed inset-0" onClick={next} />

      {/* İzah kartı — qarğa maskotu ilə */}
      <div
        ref={cardRef}
        style={cardStyle}
        className={
          spot
            ? 'w-[320px] max-w-[calc(100vw-24px)]'
            : 'fixed left-1/2 top-1/2 z-[59] w-[320px] max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2'
        }
      >
        <div className="ofcourse-tour-card of-card rounded-2xl p-5 shadow-[var(--shadow-modal)]">
          <div className="flex items-start gap-3">
            <div className="shrink-0">
              <CrowAvatar size={44} />
            </div>

            <div className="min-w-0 flex-1">
              {/* Addım sayğacı */}
              <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
                {t('bilo.tour.stepOf', {
                  current: stepIndex + 1,
                  total: steps.length,
                })}
              </p>

              {step.titleKey ? (
                <>
                  <h2 className="mt-1 text-base font-bold text-[var(--text-primary)]">
                    {t(step.titleKey)}
                  </h2>

                  <p className="mt-1.5 text-sm leading-5 text-[var(--text-secondary)]">
                    {t(step.descKey ?? '')}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm leading-5 text-[var(--text-primary)]">
                  {t(step.textKey ?? '')}
                </p>
              )}
            </div>
          </div>

          {/* Addım göstəriciləri */}
          <div className="mt-4 flex gap-1.5">
            {steps.map((s, i) => (
              <span
                key={s.id}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  i === stepIndex
                    ? 'bg-[var(--primary)]'
                    : i < stepIndex
                      ? 'bg-[var(--primary)]/50'
                      : 'bg-[var(--border)]'
                }`}
              />
            ))}
          </div>

          {/* İdarəetmə düymələri */}
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={finish}
              className="text-[13px] font-semibold text-[var(--text-secondary)] underline-offset-2 transition hover:text-[var(--text-primary)] hover:underline"
            >
              {t('bilo.tour.skip')}
            </button>

            <div className="ml-auto flex gap-2">
              {stepIndex > 0 && (
                <button
                  onClick={back}
                  className="of-btn of-btn-outline-primary px-4 py-2 text-[13px]"
                >
                  {t('bilo.tour.back')}
                </button>
              )}

              <button
                onClick={next}
                className="of-btn of-btn-primary px-5 py-2 text-[13px]"
              >
                {stepIndex >= steps.length - 1
                  ? t('bilo.tour.finish')
                  : t('bilo.tour.next')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
