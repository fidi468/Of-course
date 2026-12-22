/**
 * azDate — Azərbaycan dili üçün əl ilə tarix formatı.
 *
 * Səbəb: bəzi brauzer/ICU mühitlərində 'az-AZ' locale-in ay adları
 * düzgün göstərilmir ("M12 14 — 20 2026 M12" bug-i) — ona görə az dilində
 * aylar manual siyahıdan götürülür. Digər dillərdə standart Intl işləyir.
 */

export const AZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avqust',
  'sentyabr',
  'oktyabr',
  'noyabr',
  'dekabr',
] as const

/** Bazar ertəsindən başlayan qısa həftə günü adları (dizayn spesifikasiyası) */
export const AZ_WEEKDAYS_SHORT = [
  'B.e',
  'Ç.a',
  'Çər',
  'C.a',
  'Cümə',
  'Şən',
  'Baz',
] as const

/** Bazar ertəsindən başlayan tam həftə günü adları */
export const AZ_WEEKDAYS_LONG = [
  'Bazar ertəsi',
  'Çərşənbə axşamı',
  'Çərşənbə',
  'Cümə axşamı',
  'Cümə',
  'Şənbə',
  'Bazar',
] as const

export const DATE_LOCALES: Record<string, string> = {
  az: 'az-AZ',
  en: 'en-GB',
  ru: 'ru-RU',
  tr: 'tr-TR',
}

/** "14 dekabr 2026" (az) / "14 December 2026" (en) və s. */
export function formatDayMonthYear(lang: string, date: Date): string {
  if (lang === 'az') {
    return `${date.getDate()} ${AZ_MONTHS[date.getMonth()]} ${date.getFullYear()}`
  }
  return date.toLocaleDateString(DATE_LOCALES[lang] ?? 'az-AZ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** "14:00" — 24 saatlıq format, locale-dən asılı deyil */
export function formatTimeHM(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** "20/12/2026" — gün/ay/il (bütün tarix göstərişləri bu formada olmalıdır) */
export function formatDMY(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** "20/12/2026 · 02:06" — tarix + saat */
export function formatDMYTime(date: Date): string {
  return `${formatDMY(date)} · ${formatTimeHM(date)}`
}

/** "14:00–16:00" — başlama + bitmə vaxtı (müddət saatlarla) */
export function formatTimeRange(start: Date, durationHours: number): string {
  const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000)
  return `${formatTimeHM(start)}–${formatTimeHM(end)}`
}

/** Az həftə günü indeksi (B.e = 0) — JS bazar=0-dan çevrilir */
export function mondayIndex(day: number): number {
  return (day + 6) % 7
}
