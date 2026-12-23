/**
 * ReviewsSection — ana səhifədə bir neçə rəy kartı (Feature 8.1).
 * Rəy YOXDURSA bölmə tam gizlədilir — nümunə/uydurma kart göstərilmir.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'

type FeedbackRow = {
  id: number
  rating: number
  comment: string | null
  created_at: string
  author: { full_name: string; avatar_url: string | null } | null
}

function Stars({ value }: { value: number }) {
  return (
    <span className="text-base leading-none text-amber-400">
      {'★'.repeat(value)}
      <span className="text-[#e2d5ee]">{'★'.repeat(5 - value)}</span>
    </span>
  )
}

export default function ReviewsSection() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<FeedbackRow[]>([])
  const [avg, setAvg] = useState<number | null>(null)

  useEffect(() => {
    let ignore = false

    async function load() {
      // Yalnız yayımlanmış rəylər (anon üçün açıq; RLS-qorunan sorğu)
      const { data } = await supabase
        .from('user_feedback')
        .select(`
          id, rating, comment, created_at,
          author:profiles!user_feedback_user_id_fkey ( full_name, avatar_url )
        `)
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(3)

      const { data: statsData } = await supabase.rpc('get_feedback_stats')

      if (ignore) return

      setRows((data ?? []) as unknown as FeedbackRow[])
      const s = statsData as Array<{ avg_rating: number | null }> | null
      setAvg(s?.[0]?.avg_rating ?? null)
    }

    void load()
    return () => {
      ignore = true
    }
  }, [])

  if (rows.length === 0) return null

  return (
    <section className="mx-auto max-w-7xl px-6 pb-10 pt-8 lg:px-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex max-w-5xl items-center gap-6">
          <div className="h-px flex-1 bg-[#dfc5fa]" />
          <h2 className="text-3xl font-extrabold sm:text-4xl">
            {t('reviews.homeTitle')}
          </h2>
          <div className="h-px flex-1 bg-[#dfc5fa]" />
        </div>
        {avg !== null && (
          <p className="text-lg text-[#6b548c]">
            <span className="font-bold text-amber-500">{avg}</span> / 5 · {t('reviews.homeSubtitle')}
          </p>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {rows.map(row => (
          <article
            key={row.id}
            className="flex flex-col rounded-3xl border border-[#ead9ff] bg-gradient-to-br from-white to-[#f2e8ff] p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
          >
            <Stars value={row.rating} />
            {row.comment && (
              <p className="mt-3 line-clamp-4 break-words text-sm leading-6 text-[#60477f]">
                “{row.comment}”
              </p>
            )}
            <div className="mt-4 flex items-center gap-2.5 border-t border-[#ead9ff] pt-3">
              {row.author?.avatar_url ? (
                <img
                  src={row.author.avatar_url}
                  alt=""
                  className="h-8 w-8 rounded-full bg-[#f1e4ff] object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e8d3ff] text-[11px] font-bold text-[#7020b8]">
                  {(row.author?.full_name || '?').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="truncate text-xs font-bold text-[#3b3155]">
                {row.author?.full_name || t('sessions.user')}
              </span>
            </div>
          </article>
        ))}
      </div>

      <p className="mt-6 text-center">
        <Link
          to="/reviews"
          className="text-sm font-semibold text-[#7919bd] underline transition hover:text-[#9225d8]"
        >
          {t('reviews.seeAll')} →
        </Link>
      </p>
    </section>
  )
}
