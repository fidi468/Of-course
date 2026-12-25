/**
 * Faq — Tez-tez verilən suallar (Faza 12).
 * Axtarışlı akkordeon: faq.items (q1..q10) 4 dil; native <details> — a11y.
 * Cavab tapılmadıqda Əlaqə formasına keçid.
 */

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Seo from '../components/Seo'
import { normalizeSearchText } from '../lib/skillI18n'

type FaqItems = Record<string, string>

export default function Faq() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')

  const items = t('faq.items', { returnObjects: true }) as FaqItems

  const pairs = useMemo(() => {
    const list: Array<{ q: string; a: string; key: string }> = []
    for (let index = 1; index <= 10; index++) {
      const q = items[`q${index}`]
      const a = items[`a${index}`]
      if (q && a) list.push({ q, a, key: String(index) })
    }
    return list
  }, [items])

  const filtered = useMemo(() => {
    const needle = normalizeSearchText(query).trim()
    if (!needle) return pairs
    return pairs.filter(
      pair =>
        normalizeSearchText(pair.q).includes(needle) ||
        normalizeSearchText(pair.a).includes(needle)
    )
  }, [pairs, query])

  return (
    <div className="mx-auto max-w-[820px] px-4 py-10">
      <Seo titleKey="seo.faqTitle" descKey="seo.faqDesc" path="/faq" />

      <h1 className="text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
        {t('faq.title')}
      </h1>
      <p className="mt-3 text-lg text-[var(--text-secondary)]">
        {t('faq.subtitle')}
      </p>

      {/* Axtarış — kateqoriya + mətn üzrə */}
      <div className="mt-6">
        <label htmlFor="faq-search" className="sr-only">
          {t('faq.searchPlaceholder')}
        </label>
        <input
          id="faq-search"
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={t('faq.searchPlaceholder')}
          className="of-input of-search-input w-full h-[52px] px-5 text-base"
        />
      </div>

      <div className="mt-6 space-y-3">
        {filtered.map(pair => (
          <details
            key={pair.key}
            className="group rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-5 py-4 transition hover:border-[var(--primary)]/50"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
              {pair.q}
              <span
                aria-hidden="true"
                className="shrink-0 text-lg leading-none text-[var(--primary)] transition-transform group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[var(--text-secondary)]">
              {pair.a}
            </p>
          </details>
        ))}

        {filtered.length === 0 && (
          <p className="rounded-2xl border-2 border-dashed border-[var(--border)] px-5 py-8 text-center text-sm text-[var(--text-secondary)]">
            {t('faq.nothingFound')}
          </p>
        )}
      </div>

      <p className="mt-8 text-center text-sm text-[var(--text-secondary)]">
        {t('faq.contactHint')}{' '}
        <Link
          to="/contact"
          className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
        >
          {t('faq.contactButton')}
        </Link>
      </p>
    </div>
  )
}
