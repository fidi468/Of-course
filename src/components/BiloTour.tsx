/**
 * BiloTour — yeni ziyarətçi üçün addım-addım səyahət (məşhur saytlardakı
 * onboarding turu kimi): ekranın qalan hissəsi qaralır, vurğulanmış
 * UI elementi işıqlandırılır, Bilo yanında izah kartı göstərir.
 *
 * - Qonaq səyahəti: dil seçici → tema → qeydiyyat → Bilo düyməsi
 * - Giriş etmiş yeni istifadəçi: Bacarıqlar → Təqvim → Sorğular →
 *   Pulqabı → Profil → Bilo
 * - Hədəf element yoxdursa (mobil/ekran ölçüsü) kart mərkəzə keçir
 * - İrəliləyiş SESSİYA yaddaşında (sessionStorage): eyni sessiyada tur
 *   təkrar açılmır (UX #1 — davamlı saxlanc istəmir);
 *   Bilo panelindən yenidən başlatmaq olar (CustomEvent: ofcourse:start-tour)
 * - `enabled` prop: yuxarı prioritetli modal (hüquqi razılıq, cookie banner)
 *   açıq olanda tur avtomatik başlamır — modallar ARDICIL göstərilir (UX #2)
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { BiloFace } from './Bilo'
import { setOverlayOpen } from '../lib/overlayBus'

const DONE_KEY = 'ofcourse-tour-done'
const START_EVENT = 'ofcourse:start-tour'

type TourStep = {
  id: string
  titleKey: string
  descKey: string
  /** Namizəd element id-ləri — görünən birinci hədəf seçilir */
  targets?: string[]
}

const GUEST_STEPS: TourStep[] = [
  { id: 'welcome', titleKey: 'bilo.tour.welcomeTitle', descKey: 'bilo.tour.welcomeDesc' },
  { id: 'lang', titleKey: 'bilo.tour.langTitle', descKey: 'bilo.tour.langDesc', targets: ['tour-lang'] },
  { id: 'theme', titleKey: 'bilo.tour.themeTitle', descKey: 'bilo.tour.themeDesc', targets: ['tour-theme'] },
  { id: 'register', titleKey: 'bilo.tour.registerTitle', descKey: 'bilo.tour.registerDesc', targets: ['tour-register'] },
  { id: 'bilo', titleKey: 'bilo.tour.biloTitle', descKey: 'bilo.tour.biloDesc', targets: ['tour-bilo'] },
  { id: 'done', titleKey: 'bilo.tour.doneTitle', descKey: 'bilo.tour.doneDesc' },
]

const USER_STEPS: TourStep[] = [
  { id: 'welcome', titleKey: 'bilo.tour.uWelcomeTitle', descKey: 'bilo.tour.uWelcomeDesc' },
  { id: 'skills', titleKey: 'bilo.tour.skillsTitle', descKey: 'bilo.tour.skillsDesc', targets: ['tour-nav-skills', 'mnav-skills'] },
  { id: 'calendar', titleKey: 'bilo.tour.calendarTitle', descKey: 'bilo.tour.calendarDesc', targets: ['tour-nav-calendar', 'mnav-calendar'] },
  { id: 'requests', titleKey: 'bilo.tour.requestsTitle', descKey: 'bilo.tour.requestsDesc', targets: ['tour-nav-requests', 'mnav-requests'] },
  { id: 'wallet', titleKey: 'bilo.tour.walletTitle', descKey: 'bilo.tour.walletDesc', targets: ['tour-nav-wallet', 'mnav-wallet'] },
  { id: 'profile', titleKey: 'bilo.tour.profileTitle', descKey: 'bilo.tour.profileDesc', targets: ['tour-profile-btn'] },
  { id: 'bilo', titleKey: 'bilo.tour.biloTitle', descKey: 'bilo.tour.biloDesc', targets: ['tour-bilo'] },
  { id: 'done', titleKey: 'bilo.tour.doneTitle', descKey: 'bilo.tour.doneDesc' },
]

function tourAlreadyDone(): boolean {
  try {
    // SESSİYA yaddaşı — eyni sessiyada təkrar açılmır, brauzer bağlananda
    // sıfırlanır (UX #1)
    return sessionStorage.getItem(DONE_KEY) === '1'
  } catch {
    return false
  }
}

function markTourDone() {
  try {
    sessionStorage.setItem(DONE_KEY, '1')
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

export default function BiloTour({ enabled = true }: BiloTourProps) {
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

  const steps = user ? USER_STEPS : GUEST_STEPS
  const step = steps[Math.min(stepIndex, steps.length - 1)]

  const start = useCallback(() => {
    setActive(true)
    setStepIndex(0)
  }, [])

  const finish = useCallback(() => {
    setActive(false)
    markTourDone()
  }, [])

  // Avtomatik başlanğıc: birinci açılış, 1.2s sonra (auth yüklənibsə).
  // `enabled` = yalnız heç bir yuxarı prioritetli modal (hüquqi razılıq /
  // cookie banner) açıq deyilsə — modallar ardıcıl göstərilir (UX #2).
  // AUT/AVTORİZASİYA səhifələrində tur AVTOMATİK başlamır: login/qeydiyyat
  // formasını örtməsin (canlı saytda aşkarlanan bug).
  const isAuthPage = /^\/(login|register|forgot-password|reset-password)(\/|$)/.test(
    location.pathname
  )

  useEffect(() => {
    if (authLoading || !enabled || isAuthPage) return
    if (tourAlreadyDone()) return

    const timer = window.setTimeout(() => {
      if (!tourAlreadyDone()) start()
    }, 1200)

    return () => window.clearTimeout(timer)
  }, [authLoading, enabled, isAuthPage, location.pathname, start])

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

  // Tur aktiv olanda body scroll-u kilidlə
  useEffect(() => {
    if (!active) return

    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [active])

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
          className="pointer-events-none fixed rounded-2xl transition-all duration-300"
          style={{
            ...spot,
            boxShadow: '0 0 0 9999px rgba(28, 8, 56, 0.62)',
            outline: '2.5px solid #c084fc',
            outlineOffset: '2px',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[#1c0838]/62" />
      )}

      {/* Kartın xaricində klikləri blokla */}
      <div className="fixed inset-0" onClick={next} />

      {/* Bilo izah kartı */}
      <div
        ref={cardRef}
        style={cardStyle}
        className={
          spot
            ? 'w-[290px] sm:w-[330px]'
            : 'fixed left-1/2 top-1/2 z-[59] w-[290px] -translate-x-1/2 -translate-y-1/2 sm:w-[360px]'
        }
      >
        <div className="ofcourse-tour-card rounded-3xl border-2 border-[#f9c8e8] bg-white p-5 shadow-2xl dark:border-[#5b3a8f] dark:bg-[#221840]">
          <div className="flex items-start gap-3">
            <div className="ofcourse-tour-wave shrink-0">
              <BiloFace className="h-12 w-12" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-bold uppercase tracking-widest text-[#a18bb8] dark:text-[#8d7cb4]">
                {t('bilo.name')} ·{' '}
                {t('bilo.tour.stepOf', {
                  current: stepIndex + 1,
                  total: steps.length,
                })}
              </p>

              <h2 className="mt-1 text-sm font-bold text-[#24105c] dark:text-[#ece5fb]">
                {t(step.titleKey)}
              </h2>

              <p className="mt-1.5 text-[11px] leading-5 text-[#604c85] dark:text-[#c4b5e4]">
                {t(step.descKey)}
              </p>
            </div>
          </div>

          {/* Addım göstəriciləri */}
          <div className="mt-4 flex gap-1.5">
            {steps.map((s, i) => (
              <span
                key={s.id}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  i === stepIndex
                    ? 'bg-[#9225d8]'
                    : i < stepIndex
                      ? 'bg-[#c084fc]'
                      : 'bg-[#f3e8fa] dark:bg-[#342a57]'
                }`}
              />
            ))}
          </div>

          {/* İdarəetmə düymələri */}
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={finish}
              className="text-[10px] font-semibold text-[#c0a8d6] underline-offset-2 transition hover:underline dark:text-[#8d7cb4]"
            >
              {t('bilo.tour.skip')}
            </button>

            <div className="ml-auto flex gap-2">
              {stepIndex > 0 && (
                <button
                  onClick={back}
                  className="rounded-xl border border-[#e0d5f5] px-4 py-2 text-[11px] font-semibold text-[#604c85] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#c4b5e4] dark:hover:bg-[#2a2048]"
                >
                  {t('bilo.tour.back')}
                </button>
              )}

              <button
                onClick={next}
                className="rounded-xl bg-gradient-to-r from-[#9225d8] to-[#b04ae0] px-5 py-2 text-[11px] font-bold text-white shadow-md transition hover:brightness-110"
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
