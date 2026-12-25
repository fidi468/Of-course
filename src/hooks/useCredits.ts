
import { useState, useCallback, useEffect } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'
import { useDataChanged } from '../lib/dataEvents'

type CreditTransaction = {
  id: number
  amount: number
  type: string
  note: string | null
  created_at: string
}

// Supabase sorğu helper-i (setState yoxdur — komponent xaricində təmiz funksiya)
function fetchCreditData(userId: string) {
  return Promise.all([
    supabase
      .from('profiles')
      .select('credit_balance')
      .eq('id', userId)
      .single(),

    supabase
      .from('credit_transactions')
      .select('id, amount, type, note, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
  ])
}

export function useCredits() {
  const { user, loading: authLoading } = useAuth()

  const [balance, setBalance] = useState<number | null>(null)
  const [history, setHistory] = useState<CreditTransaction[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!user) return

    const userId = user.id

    try {
      const [profileRes, historyRes] = await fetchCreditData(userId)

      if (profileRes.error) throw profileRes.error
      if (historyRes.error) throw historyRes.error

      setBalance(profileRes.data.credit_balance)
      setHistory(historyRes.data ?? [])
      setError(null)
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : null
      )
    } finally {
      setLoadedUserId(userId)
    }
  }, [user])

  // İstifadəçi daxil olduqda və ya dəyişdikdə balansı dərhal yüklə
  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function loadCredits() {
      try {
        const [profileRes, historyRes] = await fetchCreditData(userId)

        if (ignore) return

        if (profileRes.error) throw profileRes.error
        if (historyRes.error) throw historyRes.error

        setBalance(profileRes.data.credit_balance)
        setHistory(historyRes.data ?? [])
        setError(null)
      } catch (err: unknown) {
        if (ignore) return

        setError(
          err instanceof Error ? err.message : null
        )
      } finally {
        if (!ignore) setLoadedUserId(userId)
      }
    }

    void loadCredits()

    return () => {
      ignore = true
    }
  }, [user])

  // Qrup dərsi tamamlandıqda və ya kredit əməliyyatı olduqda bütün komponentlərdə (Navbar daxil) balansı yenilə
  useDataChanged(['credits'], () => {
    void reload()
  })

  return {
    balance: user ? balance : null,
    history: user ? history : [],
    loading: authLoading || (!!user && loadedUserId !== user.id),
    error: user ? error : null,
    reload,
  }
}
