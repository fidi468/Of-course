/**
 * AchievementsSection — profil üçün nailiyyət (badge) bölməsi.
 * Kazanilmiş badge-lər rəngli, kilidlilər boz + progress göstəricisi.
 * Şərtlər server tərəfdə hesablanır (useAchievements → RPC).
 */

import { useTranslation } from 'react-i18next'
import { useAchievements } from '../hooks/useAchievements'
import { formatDMY } from '../lib/azDate'

export default function AchievementsSection() {
  const { t } = useTranslation()
  const { items, loading, error, newlyAwarded } = useAchievements()

  const earned = items.filter(i => i.earned_at)
  const locked = items.filter(i => !i.earned_at)

  return (
    <section className="mt-10">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#281078] dark:text-[#ece5fb]">
          {t('achievements.title')}
        </h2>
        <span className="rounded-full bg-[#f4e1fb] px-3 py-1 text-[10px] font-semibold text-[#8b20d5] dark:bg-[#3b2b63] dark:text-[#d3aefc]">
          {earned.length} / {items.length}
        </span>
      </div>

      {loading && (
        <p className="text-sm text-[#8065a8] dark:text-[#a795cd]">
          {t('common.loading')}
        </p>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600 dark:border-red-200/40 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          {newlyAwarded.length > 0 && (
            <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3 text-xs text-green-700 dark:border-green-200/40 dark:bg-green-500/10 dark:text-green-300">
              🎉 {t('achievements.newBadge')}: {newlyAwarded.map(c => t(`achievements.${c}.title`)).join(', ')}
            </div>
          )}

          {items.length === 0 ? (
            <p className="text-sm text-[#8065a8] dark:text-[#a795cd]">
              {t('achievements.empty')}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {earned.map(item => (
                <article
                  key={item.code}
                  className="rounded-2xl border border-[#ead0f6] bg-gradient-to-br from-white to-[#f8effd] p-4 text-center shadow-sm dark:border-[#3d2f66] dark:from-[#221840] dark:to-[#2a2048]"
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f4e1fb] text-2xl dark:bg-[#3b2b63]">
                    {item.icon}
                  </div>
                  <h3 className="mt-3 text-xs font-bold text-[#281078] dark:text-[#ece5fb]">
                    {t(item.title_key)}
                  </h3>
                  <p className="mt-1 text-[10px] leading-4 text-[#8065a8] dark:text-[#a795cd]">
                    {t(item.desc_key)}
                  </p>
                  <p className="mt-2 text-[9px] font-semibold text-[#861bd2] dark:text-[#d3aefc]">
                    ✓ {t('achievements.earned')} ·{' '}
                    {formatDMY(new Date(item.earned_at!))}
                  </p>
                </article>
              ))}

              {locked.map(item => (
                <article
                  key={item.code}
                  className="rounded-2xl border border-dashed border-[#e6c8f2] bg-white p-4 text-center opacity-80 dark:border-[#3d2f66] dark:bg-[#221840]"
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-2xl grayscale dark:bg-[#2a2048]">
                    {item.icon}
                  </div>
                  <h3 className="mt-3 text-xs font-bold text-[#604c85] dark:text-[#c4b5e4]">
                    {t(item.title_key)}
                  </h3>
                  <p className="mt-1 text-[10px] leading-4 text-[#a18bb8] dark:text-[#8d7cb4]">
                    {t(item.desc_key)}
                  </p>

                  {/* Kiliddən çıxma progressi — real DB qeydlərindən */}
                  <div className="mt-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#f0dcfa] dark:bg-[#2a2048]">
                      <div
                        className="h-full rounded-full bg-[#861bd2] transition-all dark:bg-[#d3aefc]"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((item.current / item.threshold) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[9px] font-semibold text-[#8065a8] dark:text-[#a795cd]">
                      {item.current} / {item.threshold}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
