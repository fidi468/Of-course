/**
 * StartingCreditsBanner — 3 başlanğıc kreditinin profili tamamlamaya
 * bağlanması (Growth / migration 48).
 *
 * Qayda: yeni hesab 0 kredit ilə başlayır. 3 kredit almaq üçün:
 *   1) profil şəkli  2) qısa bio  3) ən az 1 "Öyrədə bilərəm" bacarığı
 * claim_starting_credits RPC — server tərəfdə yoxlayır (atomik, bir dəfə).
 *
 * Banner YALNIZ hələ alınmayıbsa (starting_credits_granted=false) göstərilir.
 * Köhnə istifadəçilər (migrasiya backfill) bu banneri heç vaxt görmür.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useCredits } from '../hooks/useCredits'
import { useTranslation } from 'react-i18next'
import { useDataChanged } from '../lib/dataEvents'

type ProfileGate = {
  avatar_url: string | null
  bio: string | null
  starting_credits_granted: boolean
  teach_skills: number
}

export default function StartingCreditsBanner() {
  const { user } = useAuth()
  const { reload: refreshCredits } = useCredits()
  const { t } = useTranslation()

  const [gate, setGate] = useState<ProfileGate | null>(null)
  const [claiming, setClaiming] = useState(false)
  const [result, setResult] = useState<'done' | 'incomplete' | null>(null)

  const load = useCallback(async () => {
    if (!user) return

    const [{ data: profile }, { count }] = await Promise.all([
      supabase
        .from('profiles')
        .select('avatar_url, bio, starting_credits_granted')
        .eq('id', user.id)
        .single(),
      supabase
        .from('user_skills')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('type', 'teach'),
    ])

    const row = profile as
      | {
          avatar_url: string | null
          bio: string | null
          starting_credits_granted: boolean
        }
      | null

    if (row) {
      setGate({
        avatar_url: row.avatar_url,
        bio: row.bio,
        starting_credits_granted: row.starting_credits_granted,
        teach_skills: count ?? 0,
      })
    }
  }, [user])

  useEffect(() => {
    let ignore = false

    // Pattern C: setState-lər inner async funksiya + await-dən SONRA
    async function run() {
      await Promise.resolve()
      if (!ignore) await load()
    }

    void run()

    return () => {
      ignore = true
    }
  }, [load])

  // Bug #7 — profil tamamlanması DƏRHAL yenilənsin: istifadəçi bacarıq
  // əlavə edəndə / bio-avatar saxlayanda StartingCreditsBanner köhnə
  // "tamamlanmadı" vəziyyətində donmur — dataEvents xəbər verir, yenidən yükləyir.
  useDataChanged(['profile', 'skills'], load)

  if (!user || !gate || gate.starting_credits_granted) return null

  const hasAvatar = Boolean(gate.avatar_url)
  const hasBio = Boolean(gate.bio && gate.bio.trim().length > 0)
  const hasSkill = gate.teach_skills >= 1
  const complete = hasAvatar && hasBio && hasSkill

  async function claim() {
    setClaiming(true)
    setResult(null)

    const { error } = await supabase.rpc('claim_starting_credits')

    setClaiming(false)

    if (error) {
      // PROFILE_INCOMPLETE — gözlənilən hal; digər xətalar da eyni mesajla
      setResult('incomplete')
      return
    }

    setResult('done')
    await load()
    await refreshCredits()
  }

  const steps = [
    { done: hasAvatar, label: t('profile.startingCreditsAvatar') },
    { done: hasBio, label: t('profile.startingCreditsBio') },
    { done: hasSkill, label: t('profile.startingCreditsSkill') },
  ]

  return (
    <section
      aria-labelledby="starting-credits-title"
      className="rounded-2xl border-2 border-[var(--primary)]/40 bg-[var(--bg-card)] p-5"
    >
      <h2
        id="starting-credits-title"
        className="text-base font-bold text-[var(--text-primary)]"
      >
        ⚡ {t('profile.startingCreditsTitle')}
      </h2>
      <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
        {t('profile.startingCreditsDesc')}
      </p>

      <ul className="mt-3 space-y-1.5">
        {steps.map(step => (
          <li
            key={step.label}
            className="flex items-center gap-2 text-xs font-medium"
          >
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                step.done
                  ? 'bg-[var(--success-bg)] text-[var(--success-text)]'
                  : 'bg-[var(--bg-soft)] text-[var(--text-secondary)]'
              }`}
            >
              {step.done ? '✓' : '○'}
            </span>
            <span className={step.done ? 'text-[var(--text-secondary)] line-through' : 'text-[var(--text-primary)]'}>
              {step.label}
            </span>
          </li>
        ))}
      </ul>

      {!complete && (
        <Link
          to="/profile?add=1"
          className="of-btn of-btn-outline-primary mt-3 px-4 py-2 text-xs"
        >
          {t('profile.editProfile')} →
        </Link>
      )}

      <button
        type="button"
        onClick={() => void claim()}
        disabled={claiming}
        className="of-btn of-btn-primary mt-3 px-5 py-2.5 text-xs disabled:opacity-60"
      >
        {claiming ? t('common.loading') : t('profile.startingCreditsClaim')}
      </button>

      {result === 'done' && (
        <p role="status" className="mt-2 text-xs font-semibold text-[var(--success-text)]">
          {t('profile.startingCreditsDone')}
        </p>
      )}
      {result === 'incomplete' && (
        <p role="alert" className="mt-2 text-xs text-[var(--warning-text)]">
          {t('profile.startingCreditsIncomplete')}
        </p>
      )}
    </section>
  )
}
