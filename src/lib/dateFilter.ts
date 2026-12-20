/**
 * dateFilter — tək tarix filtri üçün köməkçilər (Feature 7).
 * (Komponent faylından ayrı — react-refresh/only-export-components qaydası)
 */

/** GG.AA.İİİİ formatı */
export function formatDayMonthYear(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${d.getFullYear()}`
}

/** Lokal gün aralığı: [00:00, növbəti 00:00) — saat qurşağı düzgün */
export function dayRange(date: Date): { start: Date; end: Date } {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0)
  return { start, end }
}
