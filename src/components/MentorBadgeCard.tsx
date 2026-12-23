/**
 * MentorBadgeCard — "Of Course Mentor" nişanı generatoru (Growth).
 * İstifadəçi ən az 1 dərs keçəndə görünür; LinkedIn/Instagram story üçün
 * 1080×1080 brend kartı (PNG) canvas ilə çəkilir və yüklənir.
 * Real məlumat: get_teacher_public_stats RPC (tamamlanmış dərs sayı).
 */

import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'

const SIZE = 1080

export default function MentorBadgeCard() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const [completed, setCompleted] = useState<number | null>(null)
  const [fullName, setFullName] = useState<string>('')
  const [generating, setGenerating] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!user) return
    let ignore = false

    async function load() {
      const [{ data: stats }, { data: profile }] = await Promise.all([
        supabase.rpc('get_teacher_public_stats', { p_teacher_id: user!.id }),
        supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user!.id)
          .single(),
      ])

      if (ignore) return

      const s = stats as Array<{ completed_lessons: number }> | null
      setCompleted(s?.[0]?.completed_lessons ?? 0)
      setFullName(
        (profile as { full_name: string | null } | null)?.full_name ?? ''
      )
    }

    void load()
    return () => {
      ignore = true
    }
  }, [user])

  if (!user || completed === null || completed < 1) return null

  function drawBadge(): HTMLCanvasElement {
    const canvas = canvasRef.current ?? document.createElement('canvas')
    canvas.width = SIZE
    canvas.height = SIZE
    const ctx = canvas.getContext('2d')!
    const lang = document.documentElement.lang || 'az'

    // Brend gradient fon
    const gradient = ctx.createLinearGradient(0, 0, SIZE, SIZE)
    gradient.addColorStop(0, '#321080')
    gradient.addColorStop(0.55, '#7615b9')
    gradient.addColorStop(1, '#9d16d8')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, SIZE, SIZE)

    // dekorativ dairələr
    ctx.globalAlpha = 0.12
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(920, 140, 220, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(140, 950, 180, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1

    // "OF COURSE" eyebrow
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.font = '600 44px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.letterSpacing = '14px'
    ctx.fillText('OF COURSE', SIZE / 2, 190)
    ctx.letterSpacing = '0px'

    // Nişan başlığı
    const title =
      lang === 'ru'
        ? 'МЕНТОР'
        : lang === 'tr'
          ? 'MENTÖR'
          : lang === 'en'
            ? 'MENTOR'
            : 'MENTOR'
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 120px Inter, system-ui, sans-serif'
    ctx.fillText(title, SIZE / 2, 320)

    // Maskot şəkil (yüklənməsə — dairə)
    try {
      const img = new Image()
      img.src = '/crow-mascot.png'
      // drawImage sync yoxdur — aşağıda async render edirik
    } catch {
      // ignore
    }

    return canvas
  }

  async function downloadBadge() {
    setGenerating(true)
    try {
      const canvas = drawBadge()
      const ctx = canvas.getContext('2d')!

      // Maskot — asinxron yüklə (başarısız olsa da kart çıxır)
      const mascot = await new Promise<HTMLImageElement | null>(resolve => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => resolve(null)
        img.src = '/crow-mascot.png'
      })

      if (mascot) {
        const size = 380
        ctx.drawImage(
          mascot,
          SIZE / 2 - size / 2,
          380,
          size,
          size * (mascot.height / mascot.width)
        )
      }

      // Ad
      ctx.textAlign = 'center'
      ctx.fillStyle = '#ffffff'
      ctx.font = '700 64px Inter, system-ui, sans-serif'
      const name = fullName || 'Mentor'
      ctx.fillText(
        name.length > 24 ? `${name.slice(0, 23)}…` : name,
        SIZE / 2,
        830
      )

      // Stat
      const statLine = t('profile.mentorBadgeStat', { count: completed })
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.font = '500 40px Inter, system-ui, sans-serif'
      ctx.fillText(statLine, SIZE / 2, 905)

      // Qədəh xətt + link
      ctx.fillStyle = '#a5ff9e'
      ctx.font = '700 36px Inter, system-ui, sans-serif'
      ctx.fillText('of-course-l5fh.onrender.com', SIZE / 2, 990)

      const url = canvas.toDataURL('image/png')
      const link = document.createElement('a')
      link.download = 'of-course-mentor-badge.png'
      link.href = url
      link.click()
    } finally {
      setGenerating(false)
    }
  }

  return (
    <section
      aria-labelledby="mentor-badge-title"
      className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-5"
    >
      <h2
        id="mentor-badge-title"
        className="text-base font-bold text-[var(--text-primary)]"
      >
        🏅 {t('profile.mentorBadgeTitle')}
      </h2>
      <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
        {t('profile.mentorBadgeDesc')}
      </p>

      <button
        type="button"
        onClick={() => void downloadBadge()}
        disabled={generating}
        className="of-btn of-btn-primary mt-3 px-5 py-2.5 text-xs disabled:opacity-60"
      >
        {generating ? t('common.loading') : t('profile.mentorBadgeDownload')}
      </button>

      {/* görünməz render canvas — şəkil başarısız olsa da ehtiyat */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
    </section>
  )
}
