/**
 * useAchievements — nailiyyət (badge) vəziyyəti.
 *
 * Şərtlər SERVER tərəfdə hesablanır (refresh_my_achievements RPC):
 * frontend yalnız nəticəni göstərir, badge "açmaq" mümkün deyil.
 * Yeni badge kazanilanda toast üçün 'newlyAwarded' qaytarır.
 */

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'

export type AchievementItem = {
  code: string
  title_key: string
  desc_key: string
  icon: string
  category: string
  threshold: number
  current: number
  earned_at: string | null
}

export function useAchievements() {
  const { user } = useAuth()
  const [items, setItems] = useState<AchievementItem[]>([])
  const [loading, setLoading] = useState(true)
  const [newlyAwarded, setNewlyAwarded] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!user) {
      setItems([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      // 1) Server şərtləri yoxlayır + yeni badge-ləri yaradır (idempotent)
      const { data: awardData, error: awardErr } =
        await supabase.rpc('refresh_my_achievements')

      if (awardErr) throw awardErr

      const awardedCodes: string[] =
        (awardData as { awarded?: string[] } | null)?.awarded ?? []
      if (awardedCodes.length > 0) {
        setNewlyAwarded(awardedCodes)
      }

      // 2) Kataloq + progress
      const { data, error: progressErr } = await supabase.rpc(
        'get_achievement_progress',
        { p_user_id: user.id }
      )

      if (progressErr) throw progressErr

      setItems((data ?? []) as AchievementItem[])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : null)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!user) {
        setItems([])
        setLoading(false)
        return
      }
      if (cancelled) return
      await refresh()
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [user, refresh])

  return { items, loading, error, newlyAwarded, refresh }
}
