/**
 * ReviewsSection — ana səhifədə bir neçə rəy kartı (Feature 8.1).
 * Faza 9: SEÇİLMİŞ (featured) rəylər əvvəl gəlir; boş mətnli kartlar
 * HEÇ VAXT göstərilmir. Rəy YOXDURSA bölmə tam gizlədilir —
 * nümunə/uydurma kart göstərilmir.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { Skeleton } from './Skeleton'
import { cachedFetch } from '../lib/queryCache'

type FeedbackRow = {
  id: number
  rating: number
  comment: string | null
  is_featured: boolean | null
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
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let ignore = false

    async function load() {
      try {
        // SEÇİLMİŞ rəylər əvvəl, sonra ən yenilər (anon üçün açıq; RLS-qorunan sorğu).
        // Boş mətnli rəylər server tərəfindən NEQ filtri ilə əvvəldən kənar.
        // 12 sətir çəkilir → client ən yaxşı 3 kartı seçir (Faza 9).
        // Bug #5 — kəş (120 saniyə): ana səhifəyə geri qayıdanda ani göstərilir.
        const result = await cachedFetch('home:reviews', 120_000, async () => {
          const [{ data }, { data: statsData }] = await Promise.all([
            supabase
              .from('user_feedback')
              .select(`
                id, rating, comment, is_featured, created_at,
                author:profiles!user_feedback_user_id_fkey ( full_name, avatar_url )
              `)
              .eq('status', 'published')
              .neq('comment', '')
              .order('is_featured', { ascending: false })
              .order('created_at', { ascending: false })
              .limit(12),
            supabase.rpc('get_feedback_stats'),
          ])

          return {
            rows: (data ?? []) as unknown as FeedbackRow[],
            avg: (statsData as Array<{ avg_rating: number | null }> | null)?.[0]?.avg_rating ?? null,
          }
        })

        if (ignore) return

        setRows(result.rows)
        setAvg(result.avg)
      } finally {
        if (!ignore) setLoaded(true)
      }
    }

    void load()
    return () => {
      ignore = true
    }
  }, [])

  // İkinci qoruma: boş/qısa mətnli satırlar göstərilmir, ən yaxşı 3 kart seçilir (Faza 9)
  const visible = rows.filter(r => (r.comment ?? '').trim().length >= 15).slice(0, 3)

  // Bug #1 — yüklənmə skeleti: rəy kartları eyni qurulışda placeholder
  if (!loaded) {
    return (
      <section className="mx-auto max-w-7xl px-6 pb-10 pt-8 lg:px-10">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex max-w-5xl items-center gap-6">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <Skeleton className="h-8 w-56" />
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              className="rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6"
            >
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-4 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-2/3" />
              <div className="mt-4 flex items-center gap-2.5 border-t border-[var(--border)] pt-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
      </section>
    )
  }

  if (visible.length === 0) return null

  return (
    <section className="mx-auto max-w-7xl px-6 pb-10 pt-8 lg:px-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex max-w-5xl items-center gap-6">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <h2 className="text-3xl font-extrabold sm:text-4xl text-[var(--text-primary)]">
            {t('reviews.homeTitle')}
          </h2>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>
        {avg !== null && (
          <p className="text-lg text-[var(--text-secondary)]">
            <span className="font-bold text-amber-500">{avg}</span> / 5 · {t('reviews.homeSubtitle')}
          </p>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {visible.map(row => (
          <article
            key={row.id}
            className="relative flex flex-col rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
          >
            {/* Seçilmiş rəy nişanı */}
            {row.is_featured && (
              <span className="absolute -top-2.5 right-5 rounded-full bg-[image:var(--brand-gradient)] px-3 py-1 text-[10px] font-bold text-[var(--primary-contrast)] shadow-sm">
                ★ {t('reviews.featured')}
              </span>
            )}

            <Stars value={row.rating} />
            {row.comment && (
              <p className="mt-3 line-clamp-4 text-sm leading-6 text-[var(--text-secondary)]">
                “{row.comment}”
              </p>
            )}
            <div className="mt-4 flex items-center gap-2.5 border-t border-[var(--border)] pt-3">
              {row.author?.avatar_url ? (
                <img
                  src={row.author.avatar_url}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-8 rounded-full bg-[var(--bg-soft)] object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-soft)] text-[11px] font-bold text-[var(--primary)]">
                  {(row.author?.full_name || '?').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                {row.author?.full_name || t('sessions.user')}
              </span>
            </div>
          </article>
        ))}
      </div>

      <p className="mt-6 text-center">
        <Link
          to="/reviews"
          className="text-sm font-semibold text-[var(--primary)] underline transition hover:brightness-110"
        >
          {t('reviews.seeAll')} →
        </Link>
      </p>
    </section>
  )
}
