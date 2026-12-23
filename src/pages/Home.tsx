
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import ReviewsSection from '../components/ReviewsSection'
import Seo from '../components/Seo'
import { Skeleton } from '../components/Skeleton'
import { cachedFetch } from '../lib/queryCache'
import { skillCategory, skillName, slugifySkill } from '../lib/skillI18n'
import { SOCIAL_ACCOUNTS, SOCIAL_LINK_REL } from '../config/social'
import type { SocialPlatform } from '../config/social'
import { SOCIAL_ICONS } from '../components/SocialIcons'

function BookIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <path d="M8 14C17 11 25 14 32 20V53C24 47 16 45 8 48V14Z" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      <path d="M56 14C47 11 39 14 32 20V53C40 47 48 45 56 48V14Z" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      <path d="M16 23C21 22 25 24 28 27M16 32C21 31 25 33 28 36M48 23C43 22 39 24 36 27M48 32C43 31 39 33 36 36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" className="h-12 w-12">
      <circle cx="32" cy="19" r="10" />
      <circle cx="13" cy="27" r="7" />
      <circle cx="51" cy="27" r="7" />
      <path d="M12 52C12 40 20 33 32 33C44 33 52 40 52 52V56H12V52Z" />
      <path d="M2 49C2 41 6 36 14 35C18 35 21 37 23 40C19 44 17 49 17 56H2V49Z" />
      <path d="M62 49C62 41 58 36 50 35C46 35 43 37 41 40C45 44 47 49 47 56H62V49Z" />
    </svg>
  )
}

function ChartIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <path d="M10 54V39H21V54H10ZM27 54V28H38V54H27ZM44 54V17H55V54H44Z" fill="currentColor" />
      <path d="M10 29L25 19L35 25L53 8M43 8H53V18" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Ana səhifədəki populyar bacarıq kartı (real məlumat — anon RLS-dən) */
type PopularSkill = {
  id: number
  name: string
  category: string
  teacher_name: string | null
}

function PopularSkillsSection() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [skills, setSkills] = useState<PopularSkill[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let ignore = false

    async function load() {
      try {
        // Bug #5 — kəş (120 saniyə): ana səhifəyə geri qayıdan istifadəçi
        // üçün sorğu yenidən getmir, bölmə ani açılır
        const picks = await cachedFetch('home:popular-skills', 120_000, async () => {
          const { data } = await supabase
            .from('user_skills')
            .select(`
              id,
              skills ( name, category ),
              profiles ( full_name )
            `)
            .eq('type', 'teach')
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(24)

          const rows = (data ?? []) as unknown as Array<{
            id: number
            skills: { name: string; category: string } | null
            profiles: { full_name: string } | null
          }>

          // Eyni bacarıqdan tək kart — müxtəliflik üçün
          const seen = new Set<string>()
          const result: PopularSkill[] = []
          for (const row of rows) {
            if (!row.skills || seen.has(row.skills.name)) continue
            seen.add(row.skills.name)
            result.push({
              id: row.id,
              name: row.skills.name,
              category: row.skills.category,
              teacher_name: row.profiles?.full_name ?? null,
            })
            if (result.length >= 6) break
          }
          return result
        })

        if (ignore) return
        setSkills(picks)
      } catch {
        // qəbul: bölmə boş qalır (real məlumat yoxdursa göstərilmir)
      } finally {
        if (!ignore) setLoaded(true)
      }
    }

    void load()
    return () => {
      ignore = true
    }
  }, [])

  // Bug #1 — yüklənmə zamanı məzmun "boşluq" kimi yaranır: bunun yerinə
  // eyni ölçüdə skeleton kartlar göstərilir (layout titrəməsi yoxdur)
  if (!loaded) {
    return (
      <section className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
        <div className="mb-7">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="mt-2 h-5 w-80" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-5"
            >
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="mt-3 h-5 w-3/4" />
              <Skeleton className="mt-2 h-3 w-1/2" />
            </div>
          ))}
        </div>
      </section>
    )
  }

  if (skills.length === 0) return null

  return (
    <section className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold sm:text-3xl text-[var(--text-primary)]">
            {t('home.popularTitle')}
          </h2>
          <p className="mt-1.5 text-base text-[var(--text-secondary)]">
            {t('home.popularSubtitle')}
          </p>
        </div>
        <Link
          to="/skills"
          className="text-sm font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
        >
          {t('home.popularSeeAll')} →
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map(skill => (
          <Link
            key={skill.id}
            to={`/skills?order=${skill.id}`}
            className="group flex flex-col rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
          >
            {/* Kateqoriya çipi → SEO kateqoriya URL-i (P11) — Link içində
                Link gəcərmədir (nested <a>), buna görə span + navigate */}
            <span
              role="link"
              tabIndex={0}
              onClick={e => {
                e.preventDefault()
                e.stopPropagation()
                navigate(`/skills/${slugifySkill(skill.category)}`)
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.stopPropagation()
                  navigate(`/skills/${slugifySkill(skill.category)}`)
                }
              }}
              className="of-chip of-chip-info w-fit cursor-pointer text-[11px] transition hover:brightness-110"
            >
              {skillCategory(skill.category, t)}
            </span>
            <h3 className="mt-3 text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--primary)]">
              {skillName(skill.name, t)}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {t('home.popularTeacherPrefix')}: {skill.teacher_name ?? '—'}
            </p>
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Ana səhifə kompakt FAQ — akkordeon (native <details>, a11y dostu) */
function HomeFaqSection() {
  const { t } = useTranslation()
  const items = t('faq.items', { returnObjects: true }) as Record<string, string>
  const keys = ['q1', 'q2', 'q3', 'q5', 'q6', 'q10'].filter(k => items[k] && items[k.replace('q', 'a')])

  if (keys.length === 0) return null

  return (
    <section className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-7 text-center">
        <div className="mx-auto mb-3 flex max-w-5xl items-center gap-6">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <h2 className="text-2xl font-extrabold sm:text-3xl text-[var(--text-primary)]">
            {t('home.faqSectionTitle')}
          </h2>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>
        <p className="text-base text-[var(--text-secondary)]">
          {t('home.faqSectionSubtitle')}
        </p>
      </div>

      <div className="mx-auto max-w-3xl space-y-3">
        {keys.map(key => (
          <details
            key={key}
            className="group rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-5 py-4 transition hover:border-[var(--primary)]/50"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-[var(--text-primary)] marker:hidden [&::-webkit-details-marker]:hidden">
              {items[key]}
              <span
                aria-hidden="true"
                className="shrink-0 text-lg leading-none text-[var(--primary)] transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
              {items[key.replace('q', 'a')]}
            </p>
          </details>
        ))}
      </div>

      <p className="mt-6 text-center">
        <Link
          to="/faq"
          className="text-sm font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
        >
          {t('home.faqMore')}
        </Link>
      </p>
    </section>
  )
}

/**
 * "Let's Connect!" — rəsmi sosial hesablar bölməsi.
 *
 * Məlumat TƏK mənbədən gəlir (config/social.ts) — URL-lər burada
 * təkrarlanmır. Kartlar bütün səthi linkdir (yeni pərdə, təhlükəsiz rel).
 * Palitra: yumşaq çəhrayı (Instagram), lavanda (TikTok), bənövşəyi
 * (Facebook) + ağ/kart fonu. Hover animasiyası transform əsaslıdır
 * (GPU dostu) və saytın mövcud kart konvensiyasına uyğundur.
 */
function SocialConnectSection() {
  const { t } = useTranslation()

  // Kart aksentləri — soft palitra (çəhrayı / lavanda / bənövşəyi)
  const accents: Record<
    SocialPlatform,
    { chipBg: string; chipText: string; btnBg: string; btnHover: string }
  > = {
    instagram: {
      chipBg: 'bg-pink-100 dark:bg-pink-500/15',
      chipText: 'text-pink-500 dark:text-pink-400',
      btnBg: 'bg-pink-500',
      btnHover: 'hover:bg-pink-600',
    },
    tiktok: {
      chipBg: 'bg-violet-100 dark:bg-violet-500/15',
      chipText: 'text-violet-600 dark:text-violet-400',
      btnBg: 'bg-violet-600',
      btnHover: 'hover:bg-violet-700',
    },
    facebook: {
      chipBg: 'bg-purple-100 dark:bg-purple-500/15',
      chipText: 'text-purple-600 dark:text-purple-400',
      btnBg: 'bg-purple-600',
      btnHover: 'hover:bg-purple-700',
    },
  }

  return (
    <section className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex max-w-5xl items-center gap-6">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <h2 className="text-2xl font-extrabold sm:text-3xl text-[var(--text-primary)]">
            {t('home.socialTitle')}
          </h2>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>
        <p className="text-base text-[var(--text-secondary)]">
          {t('home.socialSubtitle')}
        </p>
      </div>

      <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-3">
        {SOCIAL_ACCOUNTS.map(account => {
          const Icon = SOCIAL_ICONS[account.id]
          const accent = accents[account.id]

          return (
            <a
              key={account.id}
              href={account.url}
              target="_blank"
              rel={SOCIAL_LINK_REL}
              aria-label={t('home.socialAria', { platform: account.name })}
              className="group flex flex-col items-center gap-4 rounded-3xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-7 text-center shadow-sm transition hover:-translate-y-1.5 hover:border-[var(--primary)]/40 hover:shadow-lg"
            >
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-2xl ${accent.chipBg} ${accent.chipText} transition-transform duration-200 group-hover:scale-110`}
              >
                <Icon className="h-8 w-8" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  {account.name}
                </h3>
                <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                  {account.handle}
                </p>
              </div>

              <span
                className={`mt-auto inline-flex rounded-full px-6 py-2.5 text-sm font-semibold text-white transition ${accent.btnBg} ${accent.btnHover}`}
              >
                {t('home.socialFollow')}
              </span>
            </a>
          )
        })}
      </div>
    </section>
  )
}

function Home() {
  const { t } = useTranslation()

  const steps = [
    {
      title: t('home.step1Title'),
      description: t('home.step1Description'),
      icon: <BookIcon />,
    },
    {
      title: t('home.step2Title'),
      description: t('home.step2Description'),
      icon: <PeopleIcon />,
    },
    {
      title: t('home.step3Title'),
      description: t('home.step3Description'),
      icon: <ChartIcon />,
    },
  ]

  return (
    <div className="overflow-hidden bg-[var(--bg-page)] text-[var(--text-primary)]">

      <Seo titleKey="seo.homeTitle" descKey="seo.homeDesc" path="/" />

      {/* HERO SECTION */}
      <section className="relative mx-auto grid max-w-7xl items-center gap-8 px-6 pb-12 pt-12 lg:min-h-[450px] lg:grid-cols-2 lg:px-10">

        <div className="relative z-10">
          <span className="inline-flex rounded-full bg-[var(--bg-soft)] px-6 py-3 text-sm font-semibold text-[var(--primary)]">
            {t('home.eyebrow')}
          </span>

          <h1 className="mt-5 max-w-3xl text-4xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl lg:text-[58px]">
            {t('home.titleBefore')}{' '}
            <span className="text-[var(--primary)]">
              {t('home.titleHighlight')}
            </span>
            {t('home.titleAfter')}
          </h1>

          <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--text-secondary)]">
            {t('home.description')}
          </p>

          <div className="mt-7 flex flex-wrap gap-4">
            <Link
              to="/skills"
              className="rounded-full bg-[image:var(--brand-gradient)] px-9 py-4 font-semibold text-[var(--primary-contrast)] shadow-lg shadow-purple-200/50 transition hover:-translate-y-1 hover:shadow-xl dark:shadow-none"
            >
              {t('home.explore')}
            </Link>

            <Link
              to="/register"
              className="rounded-full border-2 border-[var(--primary)] px-9 py-4 font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
            >
              {t('home.join')}
            </Link>
          </div>

          {/* İsteğe bağlı onboarding (Faza 6.4) — bloklayan modal YOXDU:
              qonaq istəyə bağlı 30 saniyəlik turu buradan başladır */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('ofcourse:start-tour'))}
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] underline-offset-2 transition hover:text-[var(--primary)] hover:underline"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M10 8.5l5 3.5-5 3.5z" fill="currentColor" stroke="none" />
            </svg>
            {t('home.tourCta')}
          </button>
        </div>

        <div className="relative flex min-h-[340px] items-center justify-center lg:min-h-[420px]">
          <div className="absolute right-4 top-3 h-72 w-72 rounded-full bg-[var(--bg-soft)] opacity-60 blur-3xl" />

          <img
            src="/crow-mascot.png"
            alt={t('home.mascotAlt')}
            className="relative z-10 max-h-[420px] w-full max-w-[490px] object-contain"
          />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-6 py-8 lg:px-10">

        <div className="mb-9 text-center">
          <div className="mx-auto mb-3 flex max-w-5xl items-center gap-6">
            <div className="h-px flex-1 bg-[var(--border)]" />

            <h2 className="text-3xl font-extrabold sm:text-4xl">
              {t('home.howTitle')}
            </h2>

            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <p className="text-lg text-[var(--text-secondary)]">
            {t('home.howSubtitle')}
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {steps.map((step) => (
            <div
              key={step.title}
              className="flex items-center gap-5 rounded-3xl border border-[var(--border)] bg-[var(--bg-card)] p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-soft)] text-[var(--primary)]">
                {step.icon}
              </div>

              <div>
                <h3 className="text-lg font-bold">
                  {step.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* POPULYAR BACARIQLAR (Growth) — real kartlar, qonaq üçün açıq */}
      <PopularSkillsSection />

      {/* İSTİFADƏÇİ RƏYLƏRİ (Feature 8) — featured-first, rəy olduqda görünür */}
      <ReviewsSection />

      {/* KOMPAKT FAQ (Growth) — konsepsiyanı 5 saniyədə anlat */}
      <HomeFaqSection />

      {/* "LET'S CONNECT!" — rəsmi sosial hesablar (Instagram/TikTok/Facebook) */}
      <SocialConnectSection />

      {/* CALL TO ACTION */}
      <section className="mx-auto max-w-7xl px-6 pb-10 pt-2 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[30px] bg-[image:var(--brand-gradient)] px-8 py-9 text-[var(--primary-contrast)] shadow-lg sm:flex-row sm:items-center sm:px-14">

          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">
              {t('home.ctaTitle')}
            </h2>

            <p className="mt-2 text-base text-purple-100 sm:text-lg">
              {t('home.ctaDescription')}
            </p>
          </div>

          <Link
            to="/register"
            className="shrink-0 rounded-full bg-[#d9f8b9] px-8 py-4 font-bold text-[#32145d] transition hover:-translate-y-1 hover:bg-[#c9f3a2]"
          >
            {t('home.ctaButton')}
          </Link>

        </div>
      </section>

    </div>
  )
}

export default Home
