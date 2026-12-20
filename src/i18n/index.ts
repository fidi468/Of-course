import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

import az from '../locales/az/translation.json'
import en from '../locales/en/translation.json'
import ru from '../locales/ru/translation.json'
import tr from '../locales/tr/translation.json'
import { prefSet } from '../lib/consent'

// Manual dil seçiminin yadda saxlanma açarı (detector-un lookup açarı ilə eyni)
const I18N_CACHE_KEY = 'i18nextLng'

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      az: { translation: az },
      en: { translation: en },
      ru: { translation: ru },
      tr: { translation: tr },
    },
    fallbackLng: 'az',
    supportedLngs: ['az', 'en', 'ru', 'tr'],
    // 'az-Latn-AZ' / 'en-US' kimi brauzer dilləri baza dili ilə tutuşdurulsun:
    // az-Latn-AZ → az, en-US → en, ru → ru, tr → tr; dəstəklənməyənlər → az
    nonExplicitSupportedLngs: true,
    detection: {
      // Prioritet (UX #3 — Browser Language Detection):
      // 1) sessionStorage — cari sessiyadakı ən son manual seçim
      // 2) localStorage — razılıqlı (yaxud köhnə) manual seçim
      // 3) navigator — brauzer dili (navigator.languages siyahısı daxil)
      // Detektordan GƏLƏN dəyər yalnız OXUNUR; cache-i biz idarə edirik
      // (caches: false) — avtomatik detektə edilən dil manual seçim kimi
      // yadda yazılmır.
      order: ['sessionStorage', 'localStorage', 'navigator'],
      lookupSessionStorage: I18N_CACHE_KEY,
      lookupLocalStorage: I18N_CACHE_KEY,
      caches: [],
    },
    interpolation: {
      escapeValue: false,
    },
  })

// <html lang> atributunu seçilmiş dillə sinxronlaşdırır — brauzerin avtomatik
// tərcüməsi UI mətnləri ilə xəta mesajlarını qarışdırmasın
function syncHtmlLang() {
  document.documentElement.lang = i18n.resolvedLanguage ?? 'az'
}

i18n.on('languageChanged', syncHtmlLang)
i18n.on('initialized', syncHtmlLang)

// Mənbələr daxili (bundled) olduğundan init sinxron tamamlana bilər və
// 'initialized' hadisəsi handler-lər qoşulmamışdan əvvəl gələ bilər —
// ona görə ilkin sinxronlaşdırmanı burada da işə salırıq
syncHtmlLang()
Promise.resolve().then(syncHtmlLang)

/* ------------------- manual dil seçimi (UX #3) -------------------
 *
 * setManualLanguage YALNIZ istifadəçi dil açarı dəyişdirəndə çağırılır
 * (Navbar selektoru). Manual seçim brauzer dilindən üstün olur və
 * consent.ts qaydalarına görə yazılır:
 *   - razılıq "Hamısını qəbul et" → localStorage (davamlı)
 *   - "Yalnız zəruri" / qərar yoxdur → sessionStorage (sessiya bitince
 *     yenidən brauzer dili tətbiq olunur)
 */
let manualLanguage = false

export function setManualLanguage(lng: string): Promise<void> {
  manualLanguage = true
  return i18n.changeLanguage(lng).then(() => {
    manualLanguage = false
  })
}

i18n.on('languageChanged', lng => {
  // Yalnız MANUAL seçimlər yadda yazılır — brauzer dilindən gələn dəyər
  // yox, onu "seçim" kimi sabitləmək olmaz.
  if (manualLanguage && typeof lng === 'string' && lng) {
    prefSet(I18N_CACHE_KEY, lng)
  }
})

export default i18n
