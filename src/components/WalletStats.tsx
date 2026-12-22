
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * WalletStats — pulqabı həftəlik statistikası (İnkişaf Planı VII.2).
 * Son 6 həftə üzrə qazanılan və xərclənən kreditlərin müqayisəsi.
 * Tam müqaviləsiz: yalnız mövcud credit_transactions məlumatından hesablanır.
 */

export type WalletTx = {
  amount: number
  type: string
  created_at: string
}

type WeekBucket = {
  label: string
  earned: number
  spent: number
}

const WEEKS_SHOWN = 6

function mondayOf(date: Date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

function WalletStats({ transactions }: { transactions: WalletTx[] }) {
  const { t, i18n } = useTranslation()

  const dateLocale = { az: 'az-AZ', en: 'en-GB', ru: 'ru-RU', tr: 'tr-TR' }[
    i18n.resolvedLanguage ?? 'az'
  ] ?? 'az-AZ'

  const { weeks, maxTotal, bonusTotal } = useMemo(() => {
    // Son 6 həftənin bazar ertəsləri (köhnədən yaniye)
    const now = mondayOf(new Date())
    const starts: Date[] = []
    for (let i = WEEKS_SHOWN - 1; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i * 7)
      starts.push(d)
    }

    const buckets: WeekBucket[] = starts.map(d => ({
      // GG/AA (rəqəm) — vahid tarix formatı
      label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      earned: 0,
      spent: 0,
    }))

    let bonus = 0

    for (const tx of transactions) {
      const created = mondayOf(new Date(tx.created_at)).getTime()
      const idx = starts.findIndex(s => s.getTime() === created)
      if (idx >= 0) {
        if (tx.amount > 0) buckets[idx].earned += tx.amount
        else if (tx.amount < 0) buckets[idx].spent += Math.abs(tx.amount)
      }
      if (tx.type === 'signup_bonus' && tx.amount > 0) bonus += tx.amount
    }

    const max = Math.max(...buckets.map(b => Math.max(b.earned, b.spent)), 1)
    return { weeks: buckets, maxTotal: max, bonusTotal: bonus }
  }, [transactions, dateLocale])

  return (
    <div className="rounded-2xl border border-[#ead2f2] bg-white p-5">
      <h3 className="font-bold text-[#321078]">{t('wallet.statsTitle')}</h3>
      <p className="mt-1 text-xs text-gray-500">{t('wallet.statsSubtitle')}</p>

      <div className="mt-4 flex items-end justify-between gap-2" style={{ height: 120 }}>
        {weeks.map(week => {
          const earnedH = Math.round((week.earned / maxTotal) * 100)
          const spentH = Math.round((week.spent / maxTotal) * 100)
          return (
            <div key={week.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div className="flex h-[92px] w-full items-end justify-center gap-1">
                <div
                  className="w-2.5 rounded-t bg-[#22c55e] sm:w-3.5"
                  style={{ height: `${Math.max(earnedH, week.earned > 0 ? 6 : 2)}%` }}
                  title={`+${week.earned}`}
                />
                <div
                  className="w-2.5 rounded-t bg-[#f472b6] sm:w-3.5"
                  style={{ height: `${Math.max(spentH, week.spent > 0 ? 6 : 2)}%` }}
                  title={`-${week.spent}`}
                />
              </div>
              <span className="truncate text-[9px] text-gray-400 sm:text-[10px]">
                {week.label}
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-center gap-4 text-[10px] text-gray-500 sm:text-xs">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-[#22c55e]" /> {t('wallet.statsEarned')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-[#f472b6]" /> {t('wallet.statsSpent')}
        </span>
      </div>

      {bonusTotal > 0 && (
        <p className="mt-3 rounded-lg bg-[#f7eafa] px-3 py-2 text-center text-[11px] font-medium text-[#8b20d5]">
          {t('wallet.bonusNote', { value: bonusTotal })}
        </p>
      )}
    </div>
  )
}

export default WalletStats
