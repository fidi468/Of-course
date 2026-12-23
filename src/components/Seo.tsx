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
  /** canonical yolu (default: cari marşrut) */
  path?: string
}

export default function Seo({ titleKey, descKey, path }: SeoProps) {
  const { t, i18n } = useTranslation()

  useEffect(() => {
    document.title = t(titleKey)
    document.documentElement.lang = i18n.resolvedLanguage ?? 'az'

    if (descKey) {
      upsertMeta('name', 'description', t(descKey))
      upsertMeta('property', 'og:description', t(descKey))
    }

    const canonicalPath = path ?? window.location.pathname
    upsertCanonical(`${CANONICAL_ORIGIN}${canonicalPath}`)
    upsertMeta('property', 'og:url', `${CANONICAL_ORIGIN}${canonicalPath}`)
    upsertMeta('property', 'og:title', t(titleKey))
    // Google crawler-lar JS-i işlədir; sosial önizləmə üçün prerender lazımdır
    // (bax: README SEO bölməsi)
  }, [titleKey, descKey, path, t, i18n.resolvedLanguage])

  return null
}
