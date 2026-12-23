/**
 * Turnstile — Cloudflare Turnstile CAPTCHA wrapper.
 *
 * Cloudflare Turnstile saytının widget-i. Site key frontend-də (public),
 * secret key yalnız server tərəfdə (Edge Function `verify-turnstile`).
 *
 * Env var:
 *   VITE_TURNSTILE_SITE_KEY — Cloudflare Turnstile dashboard-dan alın
 *
 * TƏHLÜKƏSİZLİK (Faza 1.1):
 *   - Site key yoxdursa komponent HİÇ NƏ göstərmir — daxili/tekniki
 *     "deaktivdir" mesajı istifadəçiyə sızMIR
 *   - Key VARSA token məcburidir + server-side yoxlama (lib/turnstile.ts)
 *   - Token müddəti bitəndə (expired-callback) yenidən həll tələb olunur
 */

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string
      reset: (widgetId: string) => void
      remove: (widgetId: string) => void
    }
  }
}

interface TurnstileOptions {
  sitekey: string
  callback?: (token: string) => void
  'error-callback'?: () => void
  'expired-callback'?: () => void
  theme?: 'light' | 'dark' | 'auto'
  size?: 'normal' | 'compact'
}

type TurnstileProps = {
  onToken: (token: string) => void
  onError?: () => void
}

const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? ''

let scriptLoaded = false
let scriptPromise: Promise<void> | null = null

function loadTurnstileScript(): Promise<void> {
  if (scriptLoaded && window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = TURNSTILE_SCRIPT
    script.async = true
    script.defer = true
    script.onload = () => {
      scriptLoaded = true
      resolve()
    }
    script.onerror = () => reject(new Error('Turnstile script yüklənmədi'))
    document.head.appendChild(script)
  })

  return scriptPromise
}

export default function Turnstile({ onToken, onError }: TurnstileProps) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'disabled'>(
    SITE_KEY ? 'loading' : 'disabled'
  )

  useEffect(() => {
    if (!SITE_KEY) {
      // CAPTCHA konfiqurasiya edilməyib — boş token + heç nə render
      onToken('')
      return
    }

    let disposed = false

    async function init() {
      if (!containerRef.current) return

      try {
        await loadTurnstileScript()
        if (disposed || !containerRef.current || !window.turnstile) return

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          callback: (token: string) => {
            setStatus('ready')
            onToken(token)
          },
          'error-callback': () => {
            setStatus('error')
            onToken('')
            if (onError) onError()
          },
          'expired-callback': () => {
            // Token müddəti bitdi — yenidən həll tələb olunur
            setStatus('error')
            onToken('')
          },
          theme: 'auto',
          size: 'normal',
        })
      } catch {
        if (disposed) return
        setStatus('error')
        onToken('')
      }
    }

    void init()

    return () => {
      disposed = true
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          // ignore
        }
      }
    }
  }, [onToken, onError])

  // CAPTCHA konfiqurasiya olunmayıbsa istifadəçiyə HEÇ NƏ göstərilmir —
  // "CAPTCHA deaktivdir" kimi daxili/tekniki mesaj görünmür
  if (status === 'disabled') return null

  return (
    <div className="flex items-center gap-2">
      <div ref={containerRef} className="turnstile-container" />
      {status === 'error' && (
        <p role="alert" className="text-xs text-red-600">
          {t('errors.captchaError')}
        </p>
      )}
    </div>
  )
}
