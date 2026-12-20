/**
 * LegalDocPage — hüquqi sənəd səhifələri üçün ümumi qabığıq.
 * (Terms/Privacy pattern-inin ümumiləşdirilməsi)
 *
 * - Versiya nişanı + "son yenilənmə" tarixi
 * - "Bu mətn hüquqi məsləhət deyil" xəbərdarlığı (bütün sənədlərdə)
 * - HÜQUQİ YOXLAMA TƏLƏB EDƏN yeriəri ayrıca işarələyir:
 *   section.legalReview === true → kənarında kəhrəba nişan görünür.
 *   Siyahısı: docs/legal-review-checklist.md
 */

import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export type LegalSection = {
  title: string
  body: string[]
  /** Azərbaycan qanunvericiliyinə uyğun hüquqi yoxlama tələb edən maddə */
  legalReview?: boolean
}

type Props = {
  /** sənəd başlığı (i18n açarı) */
  titleKey: string
  version: string
  /** "son yenilənmə" sətri (i18n açarı) */
  updatedKey: string
  sections: LegalSection[]
  /** əlaqəli sənədlər: [{ labelKey, to }] */
  related: Array<{ labelKey: string; to: string }>
}

export default function LegalDocPage({ titleKey, version, updatedKey, sections, related }: Props) {
  const { t } = useTranslation()

  return (
    <main className="min-h-[calc(100vh-80px)] bg-white px-4 py-10 text-[#291078]">
      <article className="mx-auto max-w-[760px]">
        <Link to="/" className="text-2xl font-bold text-[#281078]">Of Course</Link>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{t(titleKey)}</h1>
          <span className="rounded-full bg-[#f4e1fb] px-3 py-1 text-[10px] font-semibold text-[#8b20d5]">
            {t('legal.versionBadge', { version })}
          </span>
        </div>
        <p className="mt-2 text-xs text-[#796b9e]">{t(updatedKey)}</p>
        <p className="mt-3 rounded-xl border border-[#ead0f6] bg-[#faf4fd] px-4 py-3 text-[11px] leading-5 text-[#604c85]">
          {t('legal.reviewDisclaimer')}
        </p>

        <div className="mt-8 space-y-7">
          {sections.map(section => (
            <section key={section.title}>
              <h2 className="flex flex-wrap items-center gap-2 text-base font-bold">
                {section.title}
                {section.legalReview && (
                  <span
                    className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700"
                    title={t('legal.needsReviewHint')}
                  >
                    ⚖ {t('legal.needsReviewBadge')}
                  </span>
                )}
              </h2>
              {section.body.map((paragraph, i) => (
                <p key={i} className="mt-2 text-sm leading-6 text-[#4a3a6b]">{paragraph}</p>
              ))}
            </section>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#8065a8]">
          {related.map(item => (
            <span key={item.to}>
              <Link to={item.to} className="font-semibold text-[#8b20d5] underline">
                {t(item.labelKey)}
              </Link>
            </span>
          ))}
        </div>
      </article>
    </main>
  )
}
