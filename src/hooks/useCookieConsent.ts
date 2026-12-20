/**
 * useCookieConsent — banner/parametr panelinin reaktiv vəziyyəti.
 * consent.ts-dən fərqli olaraq burada React state var: razılıq dəyişəndə
 * 'ofcourse-consent-changed' hadisəsi ilə bütün dinləyicilər yenilənir.
 */

import { useEffect, useState } from 'react'
import {
  getCookieConsent,
  saveCookieConsent,
  needsCookieBanner,
  type CookieConsentRecord,
  type CookieCategories,
} from '../lib/consent'

export function useCookieConsent() {
  const [record, setRecord] = useState<CookieConsentRecord | null>(() => getCookieConsent())
  const [bannerVisible, setBannerVisible] = useState(() => needsCookieBanner())

  useEffect(() => {
    function refresh() {
      setRecord(getCookieConsent())
      setBannerVisible(needsCookieBanner())
    }

    window.addEventListener('ofcourse-consent-changed', refresh)
    return () => window.removeEventListener('ofcourse-consent-changed', refresh)
  }, [])

  function decide(categories: Omit<CookieCategories, 'essential'>) {
    saveCookieConsent(categories)
    window.dispatchEvent(new CustomEvent('ofcourse-consent-changed'))
  }

  return {
    record,
    bannerVisible,
    decide,
  }
}
