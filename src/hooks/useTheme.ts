/**
 * Tema store — aydın/qaranlıq rejim üçün mərkəzləşdirilmiş vəziyyət.
 *
 * - Seçim localStorage('theme') açarında saxlanılır (dizayn spesifikasiyası)
 * - <html data-theme="dark|light"> atributu qoyulur (index.css tokenləri
 *   və Tailwind `dark:` variantı bu atributa baxır)
 * - Birinci açılışda: saxlanmış seçim → OS seçimi (prefers-color-scheme) → aydın
 * - Köhnə 'ofcourse-theme' açarı (cookie razılıq dövründən) varsa hörmət olunur
 * - useSyncExternalStore: bir neçə ThemeToggle eyni anda sinxron qalır
 */

import { useCallback, useSyncExternalStore } from 'react'
import { gatedGetItem, gatedSetItem } from '../lib/consent'

const STORAGE_KEY = 'theme'
const LEGACY_KEY = 'ofcourse-theme'

type Theme = 'light' | 'dark'

function readStoredTheme(): Theme {
  try {
    // Funksional kateqoriya (Cookie Siyasəti): razılıq yoxdursa köhnə
    // disk seçimi OXUNMUR — standart aydın rejim
    const saved = gatedGetItem('functional', STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved

    // Köhnə (cookie razılıq) açarı — sessiya → davamlı yaddaş ardıcıllığı ilə
    const legacySess = sessionStorage.getItem(LEGACY_KEY)
    if (legacySess === 'dark' || legacySess === 'light') return legacySess
    const legacyLocal = localStorage.getItem(LEGACY_KEY)
    if (legacyLocal === 'dark' || legacyLocal === 'light') return legacyLocal

    // OS seçimi
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark'
  } catch {
    // yaddaş əlçatmazdırsa — aydın rejim
  }
  return 'light'
}

function applyToDom(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

// Modul səviyyəli vəziyyət — React mount olunmazdan əvvəl DOM-a tətbiq olunur
// (index.html-dəki inline skript də eyni dəyəri qoyur — flaş yoxdur)
let currentTheme: Theme = readStoredTheme()
applyToDom(currentTheme)

const listeners = new Set<() => void>()

function setThemeInternal(next: Theme) {
  if (next === currentTheme) return
  currentTheme = next

  // Bug #8 — ani və vahid keçid: dəyişiklik anında bütün transition-lar
  // söndürülür (index.css → html.theme-switching). 2 rAF-dan sonra silinir —
  // yeni rənglər İLK paint-də tam tətbiq olunmuş olur, staggered flash yoxdu.
  const root = document.documentElement
  root.classList.add('theme-switching')
  applyToDom(currentTheme)
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.classList.remove('theme-switching'))
  })

  try {
    // Funksional: razılıq yoxdursa yalnız sessiya-yaddaşı (diskə yazılmır)
    gatedSetItem('functional', STORAGE_KEY, next)
  } catch {
    // saxlanmasa belə UI cari sessiyada dəyişir
  }
  try {
    // Sessiya-yaddaşına HƏMİŞƏ yaz — funksional kukilərə razı olmayan
    // istifadəçidə də yeniləmədən SONRA tema qorunur (readStoredTheme bu
    // açarı razılıqsız da oxuyur). index.html init skripti eyni məntiqə baxır.
    sessionStorage.setItem(LEGACY_KEY, next)
  } catch {
    // sessiya yaddaşı əlçatmazdır — tema yenə cari sessiyada işləyir
  }
  for (const notify of listeners) notify()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): Theme {
  return currentTheme
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot)

  const toggleTheme = useCallback(() => {
    setThemeInternal(currentTheme === 'dark' ? 'light' : 'dark')
  }, [])

  const setTheme = useCallback((next: Theme) => {
    setThemeInternal(next)
  }, [])

  return { theme, setTheme, toggleTheme }
}
