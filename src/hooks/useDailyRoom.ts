/**
 * useDailyRoom — Daily.co sessiyasını server-dən alır və token vaxtını
 * izləyir (UX #5).
 *
 * - fetchDailySession: Edge Function → private otaq + müddətli token
 * - Token bitməmişdən əvvəl (son 2 dəq) sessiyanı avtomatik yeniləyir
 * - Xətalar i18n açarı kimi qaytarılır (errorKey) — komponent t() ilə göstərir
 * - Repo pattern: effect daxilində async funksiya, birinci ifadə real await —
 *   setState yalnız await-dən SONRA çağırılır
 */

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './useAuth'
import { fetchDailySession } from '../lib/video/daily'
import type { DailySession } from '../lib/video/daily'

type UseDailyRoomResult = {
  loading: boolean
  errorKey: string | null
  session: DailySession | null
  refresh: () => Promise<void>
}

// Token bitməzdən əvvəl avtoyeniləmə həddi (2 dəqiqə)
const REFRESH_THRESHOLD_MS = 2 * 60 * 1000

export function useDailyRoom(requestId: number | null): UseDailyRoomResult {
  const { user, loading: authLoading } = useAuth()
  const [session, setSession] = useState<DailySession | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  // Manual yeniləmə / xəta kartından "yenidən cəhd" — hadisə handler-i
  // daxilində çağırılır, sync setState serbestdir
  const refresh = useCallback(async () => {
    if (!user || !requestId) return

    const { session: next, errorKey: err } = await fetchDailySession(requestId)

    if (err) {
      setSession(null)
      setErrorKey(err)
      setLoading(false)
      return
    }

    setSession(next)
    setErrorKey(null)
    setLoading(false)
  }, [user, requestId])

  // İlkin yükləmə — giriş dəyişəndə yenidən (repo pattern: async fn effect-də,
  // birinci əməliyyat await → setState yalnız await-dən sonra)
  useEffect(() => {
    if (authLoading || !user || !requestId) return

    const id = requestId
    let ignore = false

    async function loadInitial() {
      const { session: next, errorKey: err } = await fetchDailySession(id)
      if (ignore) return

      if (err) {
        setSession(null)
        setErrorKey(err)
      } else {
        setSession(next)
        setErrorKey(null)
      }
      setLoading(false)
    }

    void loadInitial()

    return () => {
      ignore = true
    }
  }, [authLoading, user, requestId])

  // Token vaxtının bitməsinə az qalandan avtomatik yenilə
  useEffect(() => {
    if (!session) return

    const msLeft = session.expiresAt - Date.now()
    const delay = Math.max(0, msLeft - REFRESH_THRESHOLD_MS)

    const timer = window.setTimeout(() => {
      void refresh()
    }, delay)

    return () => window.clearTimeout(timer)
  }, [session, refresh])

  return {
    loading: authLoading || loading,
    errorKey,
    session,
    refresh,
  }
}
