/**
 * Tema store — aydın/qaranlıq rejim üçün mərkəzləşdirilmiş vəziyyət.
 *
 * - Seçim localStorage-da saxlanılır ("ofcourse-theme": "light" | "dark")
 * - <html> elementinə "dark" sinfi qoyulur (index.css @custom-variant dark)
 * - Birinci açılışda saxlanmış seçim yoxdursa — AYDIN rejim (standart)
 * - useSyncExternalStore: bir neçə ThemeToggle eyni anda sinxron qalır
 */

import { useCallback, useSyncExternalStore } from 'react'
import { gatedGetItem, gatedSetItem } from '../lib/consent'

const STORAGE_KEY = 'ofcourse-theme'

type Theme = 'light' | 'dark'

function readStoredTheme(): Theme {
  try {
    // Funksional kateqoriya (Cookie Siyasəti): razılıq yoxdursa köhnə
    // disk seçimi OXUNMUR — standart aydın rejim
    const saved = gatedGetItem('functional', STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // localStorage yoxdursa (məs. gizli rejim) — standart aydın
  }
  return 'light'
}

function applyToDom(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

// Modul səviyyəli vəziyyət — React mount olunmazdan əvvəl DOM-a tətbiq olunur
// (tema "fırlanması" flaşının qarşısını alır)
let currentTheme: Theme = readStoredTheme()
applyToDom(currentTheme)

const listeners = new Set<() => void>()

function setThemeInternal(next: Theme) {
  if (next === currentTheme) return
  currentTheme = next
  applyToDom(currentTheme)
  try {
    // Funksional: razılıq yoxdursa yalnız sessiya-yaddaşı (diskə yazılmır)
    gatedSetItem('functional', STORAGE_KEY, next)
  } catch {
    // saxlanmasa belə UI cari sessiyada dəyişir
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
