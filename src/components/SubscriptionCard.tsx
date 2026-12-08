
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { logEvent } from '../lib/analytics'

/**
 * SubscriptionCard — abunəlik paketləri (İnkişaf Planı III).
 *
 * Paketlər (plan III cədvəli):
 *   Freemium     — 0 AZN,  qeydiyyatda +3 saat, 1 aktiv bacarıq
 *   Premium (go) — 12 AZN, hər ay +6 saat, 2 aktiv bacarıq
 *   Premium Plus — 20 AZN, hər ay +12 saat, 5 aktiv bacarıq
 *
 * Demo rejimində paketə keçid `set_user_plan` RPC-si ilə həyata keçirilir
 * (real ödəniş provayderi İNkişaf Planına görə ayrıca müəyyənləşdirilir).
 * RPC mövcud deyilsə (22_subscriptions.sql işlədilməyibsə) səssizcə
 * miqrasiya ipucu göstərilir.
 */

type PlanRow = {
  key: string
  price_azn: number
  monthly_bonus: number
  skill_limit: number
  name: string
  description: string | null
}

const PLAN_BADGE: Record<string, string> = {
  free: 'bg-gray-100 text-gray-600',
  go: 'bg-[#f4e1fb] text-[#8b20d5]',
  plus: 'bg-gradient-to-r from-[#7900c8] to-[#9217d8] text-white',
}

function SubscriptionCard({ onPlanChanged }: { onPlanChanged?: () => void }) {
  const { user } = useAuth()
  const { t } = useTranslation()

  const [currentPlan, setCurrentPlan] = useState<string>('free')
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [dbMissing, setDbMissing] = useState(false)

  useEffect(() => {
    if (!user) return

    let ignore = false

    async function load() {
      // Cari plan
      const { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('plan')
        .eq('id', user!.id)
        .single()

      if (ignore) return

      // Paketlər — cədvəl yoxdursa dbMissing
      const { data: planRows, error: planErr } = await supabase
        .from('subscription_plans')
        .select('key, price_azn, monthly_bonus, skill_limit, name, description')
        .order('price_azn', { ascending: true })

      if (ignore) return

      if (!profErr && prof?.plan) setCurrentPlan(prof.plan)
      if (planErr) {
        const missing =
          planErr.code === '42P01' || (planErr.message ?? '').includes('does not exist')
        setDbMissing(missing)
        if (!missing) setError(planErr.message)
      } else {
        setPlans((planRows ?? []) as unknown as PlanRow[])
      }

      setLoading(false)
    }

    void load()

    return () => {
      ignore = true
    }
  }, [user])

  async function changePlan(planKey: string) {
    if (!user || planKey === currentPlan) return

    setBusy(planKey)
    setError('')
    setNote('')

    const { error: rpcError } = await supabase.rpc('set_user_plan', {
      p_plan: planKey,
    })

    setBusy(null)

    if (rpcError) {
      const missing =
        rpcError.code === '42883' || (rpcError.message ?? '').includes('does not exist')
      if (missing) setDbMissing(true)
      else setError(rpcError.message)
      return
    }

    setCurrentPlan(planKey)
    setNote(planKey === 'free' ? t('wallet.sub.cancelled') : t('wallet.sub.activated'))
    onPlanChanged?.()

    // Analitika: subscription_purchase (İnkişaf Planı IX)
    if (planKey !== 'free') void logEvent('subscription_purchase', { plan: planKey })
  }

  if (loading) return null

  return (
    <div className="rounded-2xl border border-[#ead2f2] bg-white p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-[#321078]">{t('wallet.sub.title')}</h3>
        <span
          className={`rounded-full px-3 py-1 text-[10px] font-bold ${PLAN_BADGE[currentPlan] ?? PLAN_BADGE.free}`}
        >
          {t(`wallet.sub.plan_${currentPlan}`, { defaultValue: currentPlan })}
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-500">{t('wallet.sub.subtitle')}</p>

      {dbMissing ? (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          {t('wallet.sub.dbMissing')}
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {plans.map(plan => {
            const active = plan.key === currentPlan
            return (
              <div
                key={plan.key}
                className={`rounded-xl border px-4 py-3 transition ${
                  active ? 'border-[#9225d5] bg-[#fbf2fd]' : 'border-[#ead2f2] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#321078]">
                      {t(`wallet.sub.plan_${plan.key}`, { defaultValue: plan.name })}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {t('wallet.sub.priceLine', {
                        price: plan.price_azn,
                        bonus: plan.monthly_bonus,
                        skills: plan.skill_limit,
                      })}
                    </p>
                  </div>
                  {active ? (
                    <span className="shrink-0 text-[10px] font-bold text-green-700">
                      {t('wallet.sub.current')}
                    </span>
                  ) : (
                    <button
                      onClick={() => changePlan(plan.key)}
                      disabled={busy !== null}
                      className="shrink-0 rounded-full bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-3 py-1.5 text-[10px] font-semibold text-white transition hover:-translate-y-0.5 hover:shadow disabled:opacity-60"
                    >
                      {busy === plan.key
                        ? t('common.loading')
                        : plan.key === 'free'
                          ? t('wallet.sub.downgrade')
                          : t('wallet.sub.upgrade')}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
      {note && <p className="mt-3 text-xs text-green-700">{note}</p>}
    </div>
  )
}

export default SubscriptionCard
