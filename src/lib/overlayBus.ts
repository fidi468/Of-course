/**
 * overlayBus — eyni anda açıla bilən modal/pəncərələrin qeydiyyat ambulance-sı
 * (UX #2 — Sequential Login Modals).
 *
 * Məqsəd: hüquqi razılıq, cookie banner, onboarding turu kimi üst-üstə düşən
 * pəncərələr eyni anda AÇILMASIN — prioritet sırası ilə biri-birinin ardınca
 * göstərilsin.
 *
 * İstifadə: hər həqiqi modal özünü `setOverlayOpen(id, true)` ilə qeyd edir
 * (mount → açılış, unmount/closure → bağlanış). Digər komponentlər
 * `useOpenOverlayCount()` ilə "hazırda neçə modal açıqdır" oxuyub
 * özünü ona görə gizlədir / təxirə salır.
 */

import { useSyncExternalStore } from 'react'

const openOverlays = new Set<string>()
const listeners = new Set<() => void>()

function notify() {
  for (const fn of listeners) fn()
}

/** Modal açılıb/bağlandı (komponentin mount/unmount effektindən çağır) */
export function setOverlayOpen(id: string, open: boolean): void {
  const changed = open ? !openOverlays.has(id) : openOverlays.has(id)
  if (!changed) return

  if (open) openOverlays.add(id)
  else openOverlays.delete(id)

  notify()
}

/** Hazırda açıq modal sayı (0 = heç biri) — snapshot üçün */
export function getOpenOverlayCount(): number {
  return openOverlays.size
}

export function subscribeOverlays(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Hook: reaktiv "açık modal varmı?" */
export function useOpenOverlayCount(): number {
  return useSyncExternalStore(subscribeOverlays, getOpenOverlayCount)
}
