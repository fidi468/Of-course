/**
 * SEO — səhifə başlığı və meta teqlərini idarə edir (Phase 11).
 *
 * SPA olduğu üçün başlıq/meta JS ilə dəyişir — bunun LIMITASİYASI var:
 * axtarış motorları JS işlədir (Google işlədir), amma sosial şəbəkə
 * önizləmələri (og:) statik index.html-dən oxunur. Ona görə
 * index.html-də ANA SƏHİFƏ og: teqləri statik qoyulub.
 *
 * İstifadə: <Seo titleKey="seo.skillsTitle" descKey="seo.skillsDesc" />
 */

import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const CANONICAL_ORIGIN = 'https://www.ofcourse.az'

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
}

type SeoProps = {
  /** i18n açarı — tam başlıq (suffix artıq daxilindədir) */
  titleKey: string
  /** i18n açarı — meta description */
  descKey?: string
  /** Dinamik səhifələr üçün (məs. qrup dərsi başlığı) birbaşa mətn */
  rawTitle?: string
  /** Dinamik səhifələr üçün birbaşa meta description */
  rawDesc?: string
  /** canonical yolu (default: cari marşrut) */
  path?: string
}

export default function Seo({ titleKey, descKey, rawTitle, rawDesc, path }: SeoProps) {
  const { t, i18n } = useTranslation()

  useEffect(() => {
    const resolvedTitle = rawTitle ?? t(titleKey)
    const resolvedDesc = rawDesc ?? (descKey ? t(descKey) : undefined)

    document.title = resolvedTitle
    document.documentElement.lang = i18n.resolvedLanguage ?? 'az'

    if (resolvedDesc) {
      upsertMeta('name', 'description', resolvedDesc)
      upsertMeta('property', 'og:description', resolvedDesc)
    }

    const canonicalPath = path ?? window.location.pathname
    upsertCanonical(`${CANONICAL_ORIGIN}${canonicalPath}`)
    upsertMeta('property', 'og:url', `${CANONICAL_ORIGIN}${canonicalPath}`)
    upsertMeta('property', 'og:title', resolvedTitle)
    // Google crawler-lar JS-i işlədir; sosial önizləmə üçün prerender lazımdır
    // (bax: README SEO bölməsi)
  }, [titleKey, descKey, rawTitle, rawDesc, path, t, i18n.resolvedLanguage])

  return null
}
