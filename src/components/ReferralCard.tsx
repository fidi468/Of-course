/**
 * ReferralCard — "Dostunu dəvət et" kartı (Growth / migration 48).
 * Öz referral_code + paylaş linki + kopyala düyməsi.
 * Bonus qaydası: kodla qeydiyyatdan keçən hər dost → +1 kredit.
 */

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'

export default function ReferralCard() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const [code, setCode] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!user) return
    let ignore = false

    async function load() {
      const { data } = await supabase
        .from('profiles')
        .select('referral_code')
        .eq('id', user!.id)
        .single()

      if (ignore) return
      setCode((data as { referral_code: string | null } | null)?.referral_code ?? null)
    }

    void load()
    return () => {
      ignore = true
    }
  }, [user])

  if (!user || !code) return null

  const link = `${window.location.origin}/register?ref=${code}`

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard icazəsi yoxdursa — link seçilib kopyalanır (fallback)
      window.prompt(t('profile.referralLink'), link)
    }
  }

  return (
    <section
      aria-labelledby="referral-title"
      className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-5"
    >
      <h2
        id="referral-title"
        className="text-base font-bold text-[var(--text-primary)]"
      >
        🎁 {t('profile.referralTitle')}
      </h2>
      <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
        {t('profile.referralDesc')}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code
          className="rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-sm font-bold tracking-widest text-[var(--primary)]"
          aria-label={t('profile.referralLink')}
        >
          {code}
        </code>

        <button
          type="button"
          onClick={() => void copyLink()}
          className="of-btn of-btn-outline-primary h-9 px-4 text-xs"
        >
          {copied ? `✓ ${t('profile.referralCopied')}` : t('profile.referralLink')}
        </button>
      </div>

      <p className="mt-2 break-all text-[10px] text-[var(--text-secondary)]">
        {link}
      </p>
    </section>
  )
}
