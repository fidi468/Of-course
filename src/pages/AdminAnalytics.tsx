/**
 * AdminAnalytics — admin analitika paneli (yalnız admin; RPC tərəfindən yoxlanılır).
 *
 * - 7 KPI kartı + 4 qrafik (SVG, asılılıqsız)
 * - DateRangePicker: hazır filtrlər + xüsürü aralıq (bitiş günü daxil)
 * - CSV export: KPI + bütün seriyalar — SEÇİLMİŞ aralığa uyğun
 * - Bütün hesablamalar server-side (get_admin_analytics RPC)
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useTheme } from '../hooks/useTheme'
import DateRangePicker, { type Range } from '../components/DateRangePicker'
import { LineChart, GroupedBarChart, HBarChart, type MultiSeries } from '../components/charts'

type Kpis = {
  totalUsers: number
  newUsers: number
  activeUsers: number
  completedLessons: number
  totalRequests: number
  creditsEarned: number
  creditsSpent: number
  completionRate: number
}

type Analytics = {
  range: { from: string; to: string; bin: string }
  kpis: Kpis
  userGrowth: { bin: string; value: number }[]
  lessonActivity: { bin: string; completed: number; cancelled: number; pending: number; accepted: number }[]
  creditEconomy: { bin: string; earned: number; spent: number }[]
  popularSkills: { name: string; category: string; teachers: number; lessonsTaught: number; requests: number }[]
}

function KpiCard({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="rounded-2xl border border-[#ead0f6] bg-white p-4 shadow-sm dark:border-[#3d2f66] dark:bg-[#221840] dark:shadow-none">
      <p className="text-[10px] font-semibold text-[#8065a8] dark:text-[#a795cd]">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${accent ?? 'text-[#861bd2] dark:text-[#d3aefc]'}`}>
        {value}
      </p>
    </div>
  )
}

export default function AdminAnalytics() {
  const { t } = useTranslation()
  const { theme } = useTheme()
  const isDark = theme === 'dark'

  const [data, setData] = useState<Analytics | null>(null)
  const [range, setRange] = useState<Range | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (r: Range) => {
    setLoading(true)
    setError('')

    const { data: rpcData, error: rpcErr } = await supabase.rpc('get_admin_analytics', {
      p_from: r.from.toISOString(),
      p_to: r.to.toISOString(),
    })

    if (rpcErr) {
      setError(rpcErr.message)
      setData(null)
    } else if (rpcData) {
      setData(rpcData as Analytics)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function initial() {
      if (cancelled || !range) return
      await load(range)
    }

    // Range ilk dəfə DateRangePicker tərəfindən təyin olunur
    void initial()

    return () => {
      cancelled = true
    }
  }, [range, load])

  function handleRangeChange(r: Range) {
    setRange(r)
    void load(r)
  }

  // ------------------------------------------------------------------
  // CSV export — seçilmiş aralığın bütün məlumatları (privat məlumat YOX)
  // ------------------------------------------------------------------
  function exportCsv() {
    if (!data) return

    const lines: string[] = []
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`

    lines.push(`Of Course Analytics — ${toIso(range!.from)} .. ${toIso(range!.to)}`)
    lines.push('')

    lines.push('KPI,value')
    lines.push(`${esc(t('analytics.kpi.totalUsers'))},${data.kpis.totalUsers}`)
    lines.push(`${esc(t('analytics.kpi.newUsers'))},${data.kpis.newUsers}`)
    lines.push(`${esc(t('analytics.kpi.activeUsers'))},${data.kpis.activeUsers}`)
    lines.push(`${esc(t('analytics.kpi.completedLessons'))},${data.kpis.completedLessons}`)
    lines.push(`${esc(t('analytics.kpi.totalRequests'))},${data.kpis.totalRequests}`)
    lines.push(`${esc(t('analytics.kpi.creditsEarned'))},${data.kpis.creditsEarned}`)
    lines.push(`${esc(t('analytics.kpi.creditsSpent'))},${data.kpis.creditsSpent}`)
    lines.push(`${esc(t('analytics.kpi.completionRate'))},${data.kpis.completionRate}%`)
    lines.push('')

    lines.push(`${t('analytics.charts.userGrowth')}`)
    lines.push('date,new_users')
    data.userGrowth.forEach(r => lines.push(`${r.bin},${r.value}`))
    lines.push('')

    lines.push(`${t('analytics.charts.lessonActivity')}`)
    lines.push('date,completed,cancelled,pending,accepted')
    data.lessonActivity.forEach(r =>
      lines.push(`${r.bin},${r.completed},${r.cancelled},${r.pending},${r.accepted}`)
    )
    lines.push('')

    lines.push(`${t('analytics.charts.creditEconomy')}`)
    lines.push('date,earned,spent')
    data.creditEconomy.forEach(r => lines.push(`${r.bin},${r.earned},${r.spent}`))
    lines.push('')

    lines.push(`${t('analytics.charts.popularSkills')}`)
    lines.push('skill,category,teachers,lessons_taught,requests')
    data.popularSkills.forEach(s =>
      lines.push(`${esc(s.name)},${esc(s.category)},${s.teachers},${s.lessonsTaught},${s.requests}`)
    )

    const blob = new Blob(['\ufeff' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `of-course-analytics-${toIso(range!.from)}_${toIso(range!.to)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function toIso(d: Date) {
    return d.toISOString().slice(0, 10)
  }

  // Temaya uyğun qrafik rəngləri
  const c = {
    primary: isDark ? '#d3aefc' : '#861bd2',
    green: isDark ? '#86efac' : '#16a34a',
    red: isDark ? '#fca5a5' : '#dc2626',
    amber: isDark ? '#fcd34d' : '#d97706',
    blue: isDark ? '#93c5fd' : '#2563eb',
    gray: isDark ? '#9c8fc0' : '#9ca3af',
  }

  const growthSeries: MultiSeries[] = data
    ? [{ label: t('analytics.kpi.newUsers'), color: c.primary, points: data.userGrowth.map(g => ({ bin: g.bin, value: g.value })) }]
    : []

  const creditSeries: MultiSeries[] = data
    ? [
        { label: t('analytics.earned'), color: c.green, points: data.creditEconomy.map(g => ({ bin: g.bin, value: g.earned })) },
        { label: t('analytics.spent'), color: c.red, points: data.creditEconomy.map(g => ({ bin: g.bin, value: g.spent })) },
      ]
    : []

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      {/* Başlıq */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#281078] dark:text-[#ece5fb]">
            {t('analytics.title')}
          </h1>
          <p className="mt-1 text-sm text-[#8065a8] dark:text-[#a795cd]">
            {t('analytics.subtitle')}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/admin"
            className="rounded-full border border-[#e8b9f7] px-4 py-2 text-xs font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
          >
            ← {t('admin.title')}
          </Link>
          <button
            onClick={exportCsv}
            disabled={!data || !range}
            className="rounded-full bg-[#861bd2] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#7015b5] disabled:opacity-50 dark:bg-[#8b5cf6] dark:hover:bg-[#7c4aec]"
          >
            ⬇ {t('analytics.exportCsv')}
          </button>
        </div>
      </div>

      {/* Tarix filtri */}
      <div className="mt-6">
        <DateRangePicker initialPreset="last30" onChange={handleRangeChange} />
      </div>

      {/* Yükləmə / xəta */}
      {loading && (
        <p className="mt-8 text-center text-sm text-[#8065a8] dark:text-[#a795cd]">
          {t('common.loading')}
        </p>
      )}

      {error && (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-600 dark:border-red-200/40 dark:bg-red-500/10 dark:text-red-300">
          {error === 'Yalnız admin' ? t('analytics.notAdmin') : error}
        </div>
      )}

      {data && !loading && (
        <>
          {/* KPI kartları */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <KpiCard label={t('analytics.kpi.totalUsers')} value={data.kpis.totalUsers} />
            <KpiCard label={t('analytics.kpi.newUsers')} value={data.kpis.newUsers} />
            <KpiCard label={t('analytics.kpi.activeUsers')} value={data.kpis.activeUsers} />
            <KpiCard label={t('analytics.kpi.completedLessons')} value={data.kpis.completedLessons} accent="text-green-600 dark:text-green-300" />
            <KpiCard label={t('analytics.kpi.totalRequests')} value={data.kpis.totalRequests} />
            <KpiCard label={t('analytics.kpi.creditsEarned')} value={data.kpis.creditsEarned} accent="text-green-600 dark:text-green-300" />
            <KpiCard label={t('analytics.kpi.creditsSpent')} value={data.kpis.creditsSpent} accent="text-red-600 dark:text-red-300" />
          </div>

          <div className="mt-3 rounded-2xl border border-[#ead0f6] bg-[#faf4fd] p-4 text-center dark:border-[#3d2f66] dark:bg-[#221840]">
            <p className="text-xs text-[#8065a8] dark:text-[#a795cd]">
              {t('analytics.kpi.completionRate')}:{' '}
              <strong className="text-sm text-[#861bd2] dark:text-[#d3aefc]">
                {data.kpis.completionRate}%
              </strong>{' '}
              ({data.kpis.completedLessons} / {data.kpis.totalRequests})
            </p>
          </div>

          {/* 4 qrafik */}
          <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* 1. İstifadəçi artımı */}
            <section className="rounded-2xl border border-[#ead0f6] bg-white p-5 shadow-sm dark:border-[#3d2f66] dark:bg-[#221840] dark:shadow-none">
              <h2 className="mb-3 text-sm font-bold text-[#281078] dark:text-[#ece5fb]">
                {t('analytics.charts.userGrowth')}
              </h2>
              {data.userGrowth.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#a18bb8] dark:text-[#8d7cb4]">
                  {t('analytics.emptyChart')}
                </p>
              ) : (
                <LineChart series={growthSeries} />
              )}
            </section>

            {/* 2. Dərs aktivliyi */}
            <section className="rounded-2xl border border-[#ead0f6] bg-white p-5 shadow-sm dark:border-[#3d2f66] dark:bg-[#221840] dark:shadow-none">
              <h2 className="mb-3 text-sm font-bold text-[#281078] dark:text-[#ece5fb]">
                {t('analytics.charts.lessonActivity')}
              </h2>
              {/* Legend */}
              <div className="mb-2 flex flex-wrap gap-3 text-[9px] text-[#8065a8] dark:text-[#a795cd]">
                <span>● {t('requests.statusCompleted')}</span>
                <span>● {t('requests.statusCancelled')}</span>
                <span>● {t('requests.statusPending')}</span>
                <span>● {t('requests.statusAccepted')}</span>
              </div>
              {data.lessonActivity.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#a18bb8] dark:text-[#8d7cb4]">
                  {t('analytics.emptyChart')}
                </p>
              ) : (
                <GroupedBarChart
                  rows={data.lessonActivity as unknown as Record<string, string | number>[]}
                  keys={[
                    { key: 'completed', label: t('requests.statusCompleted'), color: c.green },
                    { key: 'cancelled', label: t('requests.statusCancelled'), color: c.red },
                    { key: 'pending', label: t('requests.statusPending'), color: c.amber },
                    { key: 'accepted', label: t('requests.statusAccepted'), color: c.blue },
                  ]}
                />
              )}
            </section>

            {/* 3. Kredit iqtisadiyyatı */}
            <section className="rounded-2xl border border-[#ead0f6] bg-white p-5 shadow-sm dark:border-[#3d2f66] dark:bg-[#221840] dark:shadow-none">
              <h2 className="mb-3 text-sm font-bold text-[#281078] dark:text-[#ece5fb]">
                {t('analytics.charts.creditEconomy')}
              </h2>
              <div className="mb-2 flex gap-3 text-[9px] text-[#8065a8] dark:text-[#a795cd]">
                <span>● {t('analytics.earned')}</span>
                <span>● {t('analytics.spent')}</span>
              </div>
              {data.creditEconomy.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#a18bb8] dark:text-[#8d7cb4]">
                  {t('analytics.emptyChart')}
                </p>
              ) : (
                <LineChart series={creditSeries} />
              )}
            </section>

            {/* 4. Populyar bacarıqlar */}
            <section className="rounded-2xl border border-[#ead0f6] bg-white p-5 shadow-sm dark:border-[#3d2f66] dark:bg-[#221840] dark:shadow-none">
              <h2 className="mb-3 text-sm font-bold text-[#281078] dark:text-[#ece5fb]">
                {t('analytics.charts.popularSkills')}
              </h2>
              {data.popularSkills.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#a18bb8] dark:text-[#8d7cb4]">
                  {t('analytics.emptyChart')}
                </p>
              ) : (
                <HBarChart
                  items={data.popularSkills.map(s => ({
                    label: s.name,
                    value: s.teachers,
                    sub: `${s.lessonsTaught} ${t('analytics.lessonsTaught')} · ${s.requests} ${t('analytics.requestsCount')}`,
                  }))}
                  color={c.primary}
                  valueLabel={i => `${i.value} 👩‍🏫 · ${i.sub}`}
                />
              )}
            </section>
          </div>
        </>
      )}
    </main>
  )
}
