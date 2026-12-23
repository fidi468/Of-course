/**
 * ScrollToTop — səhifələrarası keçiddə yuxarı sürüşdürür (Phase 6.1).
 *
 * - Yalnız PUSH/REPLACE naviqasiyalarında (daxili keçidlər) işləyir.
 * - POP (browser geri/irəli) keçidlərində müdaxilə etmir — brauzer
 *   öz mövqeyini bərpa edir.
 * - Eyni səhifədə adi sürüşdürməyə toxunmur.
 */
import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

export default function ScrollToTop() {
  const { pathname } = useLocation()
  const navType = useNavigationType()

  useEffect(() => {
    if (navType === 'POP') return
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [pathname, navType])

  return null
}
