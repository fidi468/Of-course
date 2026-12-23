/**
 * About — Haqqımızda səhifəsi (Faza 12).
 * Məzmun i18n-dən gəlir (about.* açarları — 4 dil) — hardcoded mətn YOXDU.
 */

import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Seo from '../components/Seo'

export default function About() {
  const { t } = useTranslation()
  const benefits = t('about.benefits', { returnObjects: true }) as string[]
  const benefitList = Array.isArray(benefits) ? benefits : []

  return (
    <div className="mx-auto max-w-[820px] px-4 py-10">
      <Seo titleKey="seo.aboutTitle" descKey="seo.aboutDesc" path="/about" />

      <h1 className="text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
        {t('about.title')}
      </h1>
      <p className="mt-3 text-lg leading-8 text-[var(--text-secondary)]">
        {t('about.subtitle')}
      </p>

      <section className="mt-10">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {t('about.whatTitle')}
        </h2>
        <p className="mt-2 leading-7 text-[var(--text-secondary)]">
          {t('about.whatText')}
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {t('about.whyTitle')}
        </h2>
        <p className="mt-2 leading-7 text-[var(--text-secondary)]">
          {t('about.whyText')}
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {t('about.howTitle')}
        </h2>
        <p className="mt-2 leading-7 text-[var(--text-secondary)]">
          {t('about.howText')}
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {t('about.benefitsTitle')}
        </h2>
        <ul className="mt-3 space-y-2.5">
          {benefitList.map((benefit, index) => (
            <li
              key={index}
              className="flex items-start gap-3 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 text-sm leading-6 text-[var(--text-secondary)]"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-xs font-bold text-[var(--primary)]"
              >
                ✓
              </span>
              {benefit}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {t('about.missionTitle')}
        </h2>
        <p className="mt-2 leading-7 text-[var(--text-secondary)]">
          {t('about.missionText')}
        </p>
      </section>

      <section className="mt-10 rounded-2xl bg-[image:var(--brand-gradient)] px-6 py-8 text-center text-[var(--primary-contrast)]">
        <h2 className="text-xl font-extrabold sm:text-2xl">
          {t('about.ctaTitle')}
        </h2>
        <p className="mt-2 text-sm text-purple-100">{t('about.ctaText')}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link
            to="/register"
            className="rounded-full bg-[#d9f8b9] px-6 py-3 text-sm font-bold text-[#32145d] transition hover:-translate-y-0.5"
          >
            {t('about.ctaButton')}
          </Link>
          <Link
            to="/skills"
            className="rounded-full border-2 border-white/60 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            {t('home.explore')}
          </Link>
        </div>
      </section>
    </div>
  )
}
