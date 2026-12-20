/**
 * video provider — video dərs provayderinin seçimi (UX #5: Daily.co test
 * mühitindən başlayaraq, Jitsi mövcud qalır).
 *
 * Seçim qaydası (öncəlik sırası ilə):
 * 1. sessionStorage-da TEST override — müqayisəli yoxlama üçün:
 *      sessionStorage.setItem('ofcourse-video-provider', 'daily')
 *    (yalnız cari sessiyada, davamlı saxlanc deyil — qəbul tələb etmir)
 * 2. VITE_VIDEO_PROVIDER mühit dəyişəni (build-time)
 * 3. Default: 'jitsi' — Daily uğurla sınaqdan keçməyibsə production-da
 *    əsas provayder DƏYİŞMİR (tələb: "Daily test edilmədən əsas provayderə
 *    çevrilməsin").
 *
 * API açarı frontend-də YOXDUR — Daily açarı yalnız Supabase Edge Function
 * secrets-ində server tərəfdə saxlanılır (supabase/functions).
 */

export type VideoProviderId = 'jitsi' | 'daily'

const PROVIDER_OVERRIDE_KEY = 'ofcourse-video-provider'

/** Test override (yalnız sessiya içində; 'jitsi' | 'daily') */
export function setVideoProviderOverride(id: VideoProviderId | null): void {
  try {
    if (id === null) sessionStorage.removeItem(PROVIDER_OVERRIDE_KEY)
    else sessionStorage.setItem(PROVIDER_OVERRIDE_KEY, id)
  } catch {
    // sessionStorage yoxdursa — ignore
  }
}

export function getVideoProviderId(): VideoProviderId {
  try {
    const override = sessionStorage.getItem(PROVIDER_OVERRIDE_KEY)
    if (override === 'jitsi' || override === 'daily') return override
  } catch {
    // ignore
  }

  const fromEnv = import.meta.env.VITE_VIDEO_PROVIDER
  if (fromEnv === 'daily' || fromEnv === 'jitsi') return fromEnv

  // Default: mövcud Jitsi axını toxunulmaz qalır
  return 'jitsi'
}
