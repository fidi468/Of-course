
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useTranslation } from 'react-i18next'

/**
 * PlatformStatsSection — admin paneli üçün platforma statistikası
 * (İnkişaf Planı VIII.3: qeydiyyat, aktiv istifadəçi, dərs, abunəlik və
 * kredit statistikası). Məlumat 24_admin_stats.sql-dəki get_platform_stats
 * RPC-sindən gəlir. RPC mövcud deyilsə — miqrasiya ipucu göstərilir.
 */

type PlatformStats = {
  users_total: number
  users_suspended: number
  users_verified: number
  signups_last_30d: number
  lessons_total: number
  lessons_pending: number
  lessons_accepted: number
  lessons_completed: number
  lessons_cancelled: number
  lessons_pending_review: number
  credits_granted: number
  credits_spent: number
  credits_in_circulation: number
  reports_open: number
  proposals_pending: number
  plans_breakdown: Record<string, number>
  top_skills: Array<{ name: string; category: string; teachers: number }>
  top_events_30d: Array<{ event: string; count: number }>
  generated_at: string
}

function StatBox({ label, value, tone }: { label: string; value: number | string; tone?: 'green' | 'amber' | 'rose' }) {
  const toneClass =
    tone === 'green'
      ? 'bg-[#dcfce1] text-green-800'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-800'
        : tone === 'rose'
          ? 'bg-[#fce4ed] text-rose-700'
          : 'bg-[#f4e1fb] text-[#6b1fb0]'

  return (
    <div className={`rounded-xl px-4 py-3 text-center ${toneClass}`}>
      <p className="text-xl font-extrabold">{value}</p>
      <p className="mt-0.5 text-[10px] font-medium opacity-80">{label}</p>
    </div>
  )
}

function PlatformStatsSection() {
  const { t } = useTranslation()
  const [stats, setStats] = useState<PlatformStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [dbMissing, setDbMissing] = useState(false)

  useEffect(() => {
    let ignore = false

    async function load() {
      const { data, error } = await supabase.rpc('get_platform_stats')

      if (ignore) return

      if (error) {
        const missing =
          error.code === '42883' || (error.message ?? '').includes('does not exist')
        setDbMissing(missing)
      } else if (data) {
        setStats(data as unknown as PlatformStats)
      }

      setLoading(false)
    }

    void load()

    return () => {
      ignore = true
    }
  }, [])

  if (loading) {
    return <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
  }

  if (dbMissing) {
    return (
      <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        {t('admin.statsDbMissing')}
      </p>
    )
  }

  if (!stats) return null

  return (
    <div className="mt-3 space-y-4">
      {/* İstifadəçilər + dərslər */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <StatBox label={t('admin.statUsers')} value={stats.users_total} />
        <StatBox label={t('admin.statSignups30')} value={stats.signups_last_30d} tone="green" />
        <StatBox label={t('admin.statLessons')} value={stats.lessons_total} />
        <StatBox label={t('admin.statLessonsDone')} value={stats.lessons_completed} tone="green" />
        <StatBox label={t('admin.statLessonsUpcoming')} value={stats.lessons_accepted} />
        <StatBox label={t('admin.statLessonsPending')} value={stats.lessons_pending} tone="amber" />
        <StatBox label={t('admin.statLessonsReview')} value={stats.lessons_pending_review} tone="amber" />
        <StatBox label={t('admin.statSuspended')} value={stats.users_suspended} tone="rose" />
      </div>

      {/* Kreditlər */}
      <div className="grid grid-cols-3 gap-2">
        <StatBox label={t('admin.statCreditsGranted')} value={stats.credits_granted} tone="green" />
        <StatBox label={t('admin.statCreditsSpent')} value={stats.credits_spent} tone="rose" />
        <StatBox label={t('admin.statCreditsCirculation')} value={stats.credits_in_circulation} />
      </div>

      {/* Moderasiya */}
      <div className="grid grid-cols-2 gap-2">
        <StatBox label={t('admin.statReportsOpen')} value={stats.reports_open} tone="amber" />
        <StatBox label={t('admin.statProposalsPending')} value={stats.proposals_pending} tone="amber" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Ən populyar bacarıqlar */}
        <div className="rounded-xl border border-[#ead2f2] bg-white p-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#6b1fb0]">
            {t('admin.statTopSkills')}
          </h3>
          {stats.top_skills.length === 0 ? (
            <p className="mt-2 text-xs text-[#8065a8]">—</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {stats.top_skills.map(skill => (
                <li key={skill.name} className="flex items-center justify-between text-xs">
                  <span className="truncate font-semibold text-[#24105c]">{skill.name}</span>
                  <span className="ml-2 shrink-0 rounded-full bg-[#f4e1fb] px-2 py-0.5 text-[10px] font-bold text-[#8b20d5]">
                    {skill.teachers}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Analitika hadisələri */}
        <div className="rounded-xl border border-[#ead2f2] bg-white p-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#6b1fb0]">
            {t('admin.statTopEvents')}
          </h3>
          {stats.top_events_30d.length === 0 ? (
            <p className="mt-2 text-xs text-[#8065a8]">{t('admin.statNoEvents')}</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {stats.top_events_30d.map(ev => (
                <li key={ev.event} className="flex items-center justify-between text-xs">
                  <span className="truncate font-mono text-[11px] text-[#24105c]">{ev.event}</span>
                  <span className="ml-2 shrink-0 rounded-full bg-[#dcfce1] px-2 py-0.5 text-[10px] font-bold text-green-800">
                    {ev.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Abunəlik bölgüsü */}
      <div className="rounded-xl border border-[#ead2f2] bg-white p-4">
        <h3 className="text-xs font-bold uppercase tracking-wide text-[#6b1fb0]">
          {t('admin.statPlans')}
        </h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(stats.plans_breakdown).map(([plan, count]) => (
            <span
              key={plan}
              className="rounded-full bg-[#f4e1fb] px-3 py-1 text-[11px] font-bold text-[#8b20d5]"
            >
              {t(`wallet.sub.plan_${plan}`, { defaultValue: plan })}: {count}
            </span>
          ))}
        </div>
      </div>

      <p className="text-right text-[10px] text-[#c0a8d6]">
        {t('admin.statGenerated', { time: stats.generated_at })}
      </p>
    </div>
  )
}

export default PlatformStatsSection
