/**
 * consent.ts — cookie razılığının saxlanması və razılıq şüurlu storage qapısı.
 *
 * Kateqoriyalar (banner-də 3 seçim, tənzimləmədə açıq/salı):
 *   - essential  — həmişə aktiv, deaktiv edilə bilməz (sessiya, təhlükəsizlik,
 *                  razılıq qeydinin özü, dil seçimi kimi zəruri göstəriş)
 *   - functional — saytın xüsusiyyətləri üçün (tema seçimi, Bilo irəliləyişi,
 *                  brauzer bildirişi üstünlüyü)
 *   - analytics  — platforma analitikası (23_analytics.sql hadisələri)
 *
 * Qaydalar:
 *   - Razılıq qeydi: vaxt, versiya və seçilmiş kateqoriyalar həm brauzerdə
 *     (localStorage), həm də DB-də (cookie_consents, migration 37) saxlanılır.
 *     Qonaq üçün yalnız brauzer; giriş edən üçün hər ikisi.
 *   - Razılıqdan əvvəl funksional/analitik yazılar YERİNƏ YETİRİLMİR:
 *     gatedStorage razılıq verməyənə qədər yalnız sessiya-yaddaşına
 *     (Map) yazır — diskə heç nə düşmür.
 *   - Köhnə yazılmış localStorage dəyərləri razılıq qədər OXUNMUR da
 *     (aktivləşdirməmə prinsipi).
 */

import { supabase } from './supabaseClient'

export const CONSENT_VERSION = '1.0'
const CONSENT_KEY = 'ofcourse-cookie-consent'

export type CookieCategories = {
  essential: true
  functional: boolean
  analytics: boolean
}

export type CookieConsentRecord = {
  version: string
  categories: CookieCategories
  decidedAt: string
  updatedAt: string
}

export type ConsentCategory = 'essential' | 'functional' | 'analytics'

/** Razılıq verilməyən yazılar üçün sessiya-yaddaşı (diskə düşmür) */
const memoryFallback = new Map<string, string>()

function safeLocal(): Storage | null {
  try {
    if (typeof window === 'undefined') return null
    return window.localStorage
  } catch {
    return null
  }
}

/** Cari razılıq qeydi (yoxdursa null) */
export function getCookieConsent(): CookieConsentRecord | null {
  const storage = safeLocal()
  if (!storage) return null
  try {
    const raw = storage.getItem(CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CookieConsentRecord
    if (!parsed?.categories?.essential) return null
    return parsed
  } catch {
    return null
  }
}

/** Kateqoriya aktivdirmi? (essential həmişə true) */
export function hasConsent(category: ConsentCategory): boolean {
  if (category === 'essential') return true
  const record = getCookieConsent()
  if (!record) return false
  return record.categories[category] === true
}

/** Banner göstərilməlidirmi? (heç bir qərar yoxdursa) */
export function needsCookieBanner(): boolean {
  return getCookieConsent() === null
}

/** Razılığı yadda saxla — brauzer + (giriş edibsə) DB */
export function saveCookieConsent(categories: Omit<CookieCategories, 'essential'>): void {
  const now = new Date().toISOString()
  const existing = getCookieConsent()
  const record: CookieConsentRecord = {
    version: CONSENT_VERSION,
    categories: { essential: true, ...categories },
    decidedAt: existing?.decidedAt ?? now,
    updatedAt: now,
  }

  const storage = safeLocal()
  try {
    storage?.setItem(CONSENT_KEY, JSON.stringify(record))
  } catch {
    // gizli rejim — DB yazısı yenə də cəhd edilir
  }

  void syncConsentToDb(record)
}

/** Razılığı DB-yə yaz (cookie_consents, migration 37) — səssiz deqradasiya */
async function syncConsentToDb(record: CookieConsentRecord) {
  try {
    const { data } = await supabase.auth.getSession()
    if (!data.session?.user) return

    await supabase.from('cookie_consents').upsert(
      {
        user_id: data.session.user.id,
        consent_version: record.version,
        categories: record.categories,
        decided_at: record.decidedAt,
        updated_at: record.updatedAt,
      },
      { onConflict: 'user_id,consent_version' }
    )
  } catch {
    // razılıq yazısı heç vaxt UI axınını pozmur
  }
}

/**
 * Razılıq şüurlu storage oxu: kateqoriya razılığı yoxdursa köhnə
 * localStorage dəyəri OXUNMUR (aktivləşdirməmə prinsipi) — null.
 */
export function gatedGetItem(category: ConsentCategory, key: string): string | null {
  if (category === 'essential') {
    try {
      return safeLocal()?.getItem(key) ?? null
    } catch {
      return null
    }
  }
  if (hasConsent(category)) {
    try {
      return safeLocal()?.getItem(key) ?? null
    } catch {
      return null
    }
  }
  return memoryFallback.get(key) ?? null
}

/**
 * Razılıq şüurlu storage yazı: kateqoriya razılığı yoxdursa dəyər
 * yalnız sessiya-yaddaşına yazılır — diskə razılıq olmadan yazılmır.
 */
export function gatedSetItem(category: ConsentCategory, key: string, value: string): void {
  if (category === 'essential' || hasConsent(category)) {
    try {
      safeLocal()?.setItem(key, value)
      return
    } catch {
      // gizli rejim → sessiya-yaddaşına düşür
    }
  }
  memoryFallback.set(key, value)
}

/** Razılıq şüurlu storage silmə */
export function gatedRemoveItem(category: ConsentCategory, key: string): void {
  if (category === 'essential' || hasConsent(category)) {
    try {
      safeLocal()?.removeItem(key)
    } catch {
      // sessiz
    }
  }
  memoryFallback.delete(key)
}
