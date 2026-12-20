/**
 * useGoals — şəxsi təlim məqsədləri.
 *
 * Progress (lessons_done) SERVER tərəfdən real dərs qeydlərindən
 * hesablanır (get_my_goals RPC) — manual progress yoxdur.
 * CRUD əməliyyatları RLS ilə yalnız öz məqsədlərinə icazə verir.
 */

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'

export type GoalItem = {
  id: number
  title: string
  description: string | null
  target_date: string | null
  target_lessons: number
  created_at: string
  completed_at: string | null
  lessons_done: number
}

export type GoalDraft = {
  title: string
  description: string
  target_date: string
  target_lessons: number
}

export function useGoals() {
  const { user } = useAuth()
  const [goals, setGoals] = useState<GoalItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!user) {
      setGoals([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    const { data, error: rpcErr } = await supabase.rpc('get_my_goals')

    if (rpcErr) {
      setError(rpcErr.message)
    } else {
      setGoals((data ?? []) as GoalItem[])
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!user) {
        setGoals([])
        setLoading(false)
        return
      }
      if (cancelled) return
      await reload()
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [user, reload])

  const createGoal = useCallback(
    async (draft: GoalDraft): Promise<string | null> => {
      const { error: insertErr } = await supabase.from('learning_goals').insert({
        user_id: user?.id,
        title: draft.title.trim(),
        description: draft.description.trim() || null,
        target_date: draft.target_date || null,
        target_lessons: draft.target_lessons,
      })

      if (insertErr) return insertErr.message
      await reload()
      return null
    },
    [user, reload]
  )

  const updateGoal = useCallback(
    async (goalId: number, draft: GoalDraft): Promise<string | null> => {
      const { error: updateErr } = await supabase
        .from('learning_goals')
        .update({
          title: draft.title.trim(),
          description: draft.description.trim() || null,
          target_date: draft.target_date || null,
          target_lessons: draft.target_lessons,
        })
        .eq('id', goalId)

      if (updateErr) return updateErr.message
      await reload()
      return null
    },
    [reload]
  )

  const deleteGoal = useCallback(
    async (goalId: number): Promise<string | null> => {
      const { error: deleteErr } = await supabase
        .from('learning_goals')
        .delete()
        .eq('id', goalId)

      if (deleteErr) return deleteErr.message
      await reload()
      return null
    },
    [reload]
  )

  const setDone = useCallback(
    async (goalId: number, done: boolean): Promise<string | null> => {
      const { error: rpcErr } = await supabase.rpc('set_my_goal_done', {
        p_goal_id: goalId,
        p_done: done,
      })

      if (rpcErr) return rpcErr.message
      await reload()
      return null
    },
    [reload]
  )

  return { goals, loading, error, createGoal, updateGoal, deleteGoal, setDone, reload }
}
