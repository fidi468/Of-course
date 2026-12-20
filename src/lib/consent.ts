/**
 * consent.ts — Cookie razılığı və üstünlük yaddaşının mərkəzi idarəsi (UX #1).
 *
 * Prinsiplər:
 * - Razılıq qeydinin ÖZÜ (seçim + versiya) localStorage-da saxlanıla bilər —
 *   bu, ciddi zəruri saxlanccdır (qanuni əsas: razılığın verilməsinin sübutu).
 * - Tema və dil seçimi kimi ZƏRURİ OLMAYAN üstünlüklər yalnız
 *   "Hamısını qəbul et" seçimindən sonra localStorage-da saxlanılır;
 *   "Yalnız zəruri" seçimində yalnız sessionStorage-a yazılır (brauzer
 *   bağlananda silinir — davamlı yadda saxlanmır).
 * - Versiyalama: COOKIE_CONSENT_VERSION artdıqda qərar versiyası köhnəlib
 *   sayılır → banner istifadəçiyə yenidən göstərilir.
 * - Mövcud hüquqi razılıq DB inteqrasiyası (user_legal_consents) toxunmur —
 *   bu modul yalnız brauzer tərəfli lokal-saxlanc razılığıdır.
 *
 * Oxuma sırası (recency): sessionStorage → localStorage. Beləliklə cari
 * sessiyada edilən seçim köhnə (legacy) localStorage dəyərindən üstündür.
 */

export const COOKIE_CONSENT_VERSION = '1.0'

export type CookieChoice = 'all' | 'necessary'

export type ConsentRecord = {
  /** Razılığın versiyası — siyasət dəyişəndə artırılır */
  v: string
  choice: CookieChoice
  /** ISO tarix */
  ts: string
}

// Razılıq qeydi — localStorage (ciddi zəruri saxlanc)
const CONSENT_KEY = 'ofcourse-cookie-consent'

// Razılıq seçimindən sonra brauzer bağlanana qədər yadda saxlanması gözlənilən
// üstünlük düymələri (tema + manual dil seçimi)
const PREFERENCE_KEYS = ['ofcourse-theme', 'i18nextLng'] as const

/* ----------------------------- razılıq qeydi ----------------------------- */

function loadRawConsent(): string | null {
  try {
    const local = localStorage.getItem(CONSENT_KEY)
    if (local !== null) return local
  } catch {
    // ignore
  }
  try {
    return sessionStorage.getItem(CONSENT_KEY)
  } catch {
    return null
  }
}

/** Raw JSON → yoxlanmış qeyd (və ya null) */
export function parseConsent(raw: string | null): ConsentRecord | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<ConsentRecord>
    if (
      (parsed.choice !== 'all' && parsed.choice !== 'necessary') ||
      typeof parsed.v !== 'string'
    ) {
      return null
    }
    return {
      v: parsed.v,
      choice: parsed.choice,
      ts: typeof parsed.ts === 'string' ? parsed.ts : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

export function readConsent(): ConsentRecord | null {
  return parseConsent(loadRawConsent())
}

/** Banner göstərilməlidirmi? (qeyd yoxdur, yaxud versiyası köhnəlib) */
export function consentDecisionNeeded(): boolean {
  const record = readConsent()
  return !record || record.v !== COOKIE_CONSENT_VERSION
}

/** Dəstəklənən seçim: "Hamısını qəbul et" */
export function preferencesAllowed(): boolean {
  return readConsent()?.choice === 'all'
}

function writeConsentRecord(record: ConsentRecord) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(record))
  } catch {
    // localStorage yoxdursa (məs. gizli rejim) — yalnız sessiya yaddaşında
    try {
      sessionStorage.setItem(CONSENT_KEY, JSON.stringify(record))
    } catch {
      // heç biri yoxdursa — razılıq yadda saxlanmır, növbəti açılışda
      // banner yenidən göstəriləcək (GDPR baxımından təhlükəsiz default)
    }
  }
}

/**
 * Razılığı qeydə alır və üstünlük saxlancını seçimə uyğun köçürür:
 * - "all":  sessionStorage → localStorage (davamlı yadda saxlanır)
 * - "necessary": localStorage → sessionStorage (davamlı yadda saxlanMIR)
 */
export function saveConsent(choice: CookieChoice) {
  writeConsentRecord({
    v: COOKIE_CONSENT_VERSION,
    choice,
    ts: new Date().toISOString(),
  })

  for (const key of PREFERENCE_KEYS) {
    try {
      if (choice === 'all') {
        const session = sessionStorage.getItem(key)
        if (session !== null) {
          localStorage.setItem(key, session)
          sessionStorage.removeItem(key)
        }
      } else {
        const local = localStorage.getItem(key)
        if (local !== null) {
          sessionStorage.setItem(key, local)
          localStorage.removeItem(key)
        }
      }
    } catch {
      // saxlanc əlçatmazdırsa — sessiz keç
    }
  }

  notifyConsentChange()
}

/* --------------------------- üstünlük saxlancı --------------------------- */

/**
 * Üstünlük dəyərini oxu: əvvəl sessionStorage (cari sessiya), sonra
 * localStorage (razılıqlı, yaxud köhnə dəyərlər).
 */
export function prefGet(key: string): string | null {
  try {
    const session = sessionStorage.getItem(key)
    if (session !== null) return session
  } catch {
    // ignore
  }
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * Üstünlük dəyərini yaz: razılıq varsa → localStorage (davamlı),
 * yoxdursa → yalnız sessionStorage (sessiya bitince silinir).
 */
export function prefSet(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // ignore
  }
  try {
    if (preferencesAllowed()) {
      localStorage.setItem(key, value)
    } else {
      // zəruri-only rejimdə davamlı yadda saxlanmasın
      localStorage.removeItem(key)
    }
  } catch {
    // ignore
  }
}

/* ------------------------------ reaktivlik ------------------------------ */

const consentListeners = new Set<() => void>()

function notifyConsentChange() {
  for (const fn of consentListeners) fn()
}

/**
 * Vaxtaşırı snapshot (useSyncExternalStore ilə uyğun) — SABİT string
 * identitiyi qaytarır (yeni obyekt YARADILMIR — React #185 xətasının
 * qarşısını alır). Qeydin ÖZÜ parseConsent() ilə ayrıca parsə olunur.
 */
export function getConsentSnapshot(): string | null {
  return loadRawConsent()
}

export function subscribeConsent(listener: () => void): () => void {
  consentListeners.add(listener)
  return () => {
    consentListeners.delete(listener)
  }
}
