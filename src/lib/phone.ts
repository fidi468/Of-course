/**
 * phone.ts — Azərbaycan telefon nömrələri üçün normalizasiya və yoxlama.
 *
 * Prinsiplər:
 *  - Daxiletmə formaları: "+994501234567", "050 123 45 67", "50-123-45-67",
 *    "994501234567" — hamısı eyni E.164 nömrəyə çevrilir.
 *  - Yalnız mobil operator prefiksləri qəbul edilir (SMS OTP üçün zəruri):
 *    50, 51, 55, 70, 77, 99.
 *  - DB-də yalnız E.164 (+994XXXXXXXXX) saxlanılır (migration 35 CHECK-i
 *    ilə server tərəfdə də eyni qayda tətbiq olunur).
 */

/** Azərbaycan mobil operator prefiksləri (2 rəqəm) */
export const AZ_OPERATORS = ['50', '51', '55', '70', '77', '99'] as const

/** E.164 regex — migration 35-dəki DB CHECK ilə eyni */
export const AZ_PHONE_E164 = /^\+994(50|51|55|70|77|99)\d{7}$/

export type NormalizeResult =
  | { ok: true; e164: string }
  | { ok: false; reason: 'empty' | 'too_short' | 'too_long' | 'bad_prefix' | 'invalid_chars' }

/** Sərbəst daxiletməni E.164-ə çevirir */
export function normalizeAzPhone(input: string): NormalizeResult {
  if (!input) return { ok: false, reason: 'empty' }

  // yalnız rəqəmləri saxla ("+" artıq 994 prefiksi ilə idarə olunur)
  const hasPlus = input.trim().startsWith('+')
  const digits = input.replace(/\D/g, '')

  if (!digits) return { ok: false, reason: 'invalid_chars' }

  // 994501234567 (12 rəqəm) / 501234567 (9) / 0501234567 (10)
  let national = digits
  if (national.startsWith('994')) national = national.slice(3)
  else if (national.startsWith('0')) national = national.slice(1)

  // "+" ilə başlayıbsa və 994 yoxdursa — xarici nömrə cəhdi
  if (hasPlus && !digits.startsWith('994')) return { ok: false, reason: 'bad_prefix' }

  if (national.length < 9) return { ok: false, reason: 'too_short' }
  if (national.length > 9) return { ok: false, reason: 'too_long' }

  const prefix = national.slice(0, 2)
  if (!AZ_OPERATORS.includes(prefix as (typeof AZ_OPERATORS)[number])) {
    return { ok: false, reason: 'bad_prefix' }
  }

  const e164 = `+994${national}`
  if (!AZ_PHONE_E164.test(e164)) return { ok: false, reason: 'invalid_chars' }

  return { ok: true, e164 }
}

/** E.164 → göstəriş formatı: +994 50 123 45 67 */
export function formatAzPhone(e164: string): string {
  if (!AZ_PHONE_E164.test(e164)) return e164
  return `+994 ${e164.slice(4, 6)} ${e164.slice(6, 9)} ${e164.slice(9, 11)} ${e164.slice(11)}`
}

/** Yalnız son 2 rəqəmi açıq saxlayan maskalı variant (privacy) */
export function maskPhone(e164: string): string {
  if (!AZ_PHONE_E164.test(e164)) return '•••'
  return `+994 ${e164.slice(4, 6)} ••• •• ${e164.slice(11)}`
}

/** Daxiletmə üçün rəqəmsız simvolları təmizləyir (canlı format) */
export function sanitizePhoneInput(input: string): string {
  return input.replace(/[^\d+\s()-]/g, '')
}

/** 60 saniyəlik OTP yenidən göndərmə soyuma müddəti (saniyə) */
export const OTP_RESEND_COOLDOWN_SECONDS = 60
