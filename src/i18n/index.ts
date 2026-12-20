import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

import az from '../locales/az/translation.json'
import en from '../locales/en/translation.json'
import ru from '../locales/ru/translation.json'
import tr from '../locales/tr/translation.json'
import { gatedGetItem, gatedSetItem } from '../lib/consent'

/**
 * Dil seçimi FUNKSIONAL kateqoriyadır (Cookie Siyasəti, maddə 2):
 * razılıq vermədən diskə yazılmır və köhnə disk yazısı oxunmur —
 * yalnız sessiya-yaddaşı istifadə olunur (lib/consent qapısı).
 * Detector v8 "customStorage cache" seçimini dəstəkləmədiyindən
 * öz "gatedStorage" detektorumuzu qeyd edirik.
 */
const LNG_KEY = 'i18nextLng'

const gatedStorageDetector = {
  name: 'gatedStorage',
  lookup() {
    const value = gatedGetItem('functional', LNG_KEY)
    return value || undefined
  },
  cacheUserLanguage(lng: string) {
    gatedSetItem('functional', LNG_KEY, lng)
  },
}

const languageDetector = new LanguageDetector()
languageDetector.addDetector(gatedStorageDetector)

void i18n
  .use(languageDetector)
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
      // 1) gatedStorage — razılıqlı manual dil seçimi (razılıq yoxdursa
      //    yaddaşda qalır, diskə düşmür)
      // 2) navigator — brauzer dili (navigator.languages siyahısı daxil)
      order: ['gatedStorage', 'navigator'],
      caches: ['gatedStorage'],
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
 * (Navbar dil seçicisi). Seçim caches: ['gatedStorage'] vasitəsilə
 * consent qapısından keçir: razılıq varsa diskə, yoxdursa yaddaşda qalır.
 */
export function setManualLanguage(lng: string) {
  return i18n.changeLanguage(lng)
}

export default i18n
