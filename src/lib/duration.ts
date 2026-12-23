import type { TFunction } from 'i18next'

/**
 * fmtDuration — dərs müddətini insan-dilsə formatlayır.
 * duration_hours numeric(3,1) olduğundan (migrasiya 51 — sınaq dərsi
 * 0.5 kredit / 30 dəqiqə) kəsr dəyərlər dəqiqə kimi göstərilir.
 */
export function fmtDuration(hours: number, t: TFunction<'translation', undefined>): string {
  if (hours < 1) {
    return t('common.durationMinutes', { count: Math.round(hours * 60) })
  }
  if (Number.isInteger(hours)) {
    return t('common.durationHours', { count: hours })
  }
  // 1.5 saat kimi kəsr saatlar: "1 saat 30 dəqiqə"
  const whole = Math.floor(hours)
  const minutes = Math.round((hours - whole) * 60)
  return t('common.durationHoursMinutes', { hours: whole, minutes })
}
