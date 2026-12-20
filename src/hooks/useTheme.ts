/**
 * Tema store — aydın/qaranlıq rejim üçün mərkəzləşdirilmiş vəziyyət.
 *
 * - Seçim consent.ts qaydaları ilə yazılır (UX #1): razılıq "Hamısını qəbul
 *   et" → localStorage (davamlı), "Yalnız zəruri" → yalnız sessionStorage
 * - <html> elementinə "dark" sinfi qoyulur (index.css @custom-variant dark)
 * - Birinci açılışda saxlanmış seçim yoxdursa — AYDIN rejim (standart)
 * - useSyncExternalStore: bir neçə ThemeToggle eyni anda sinxron qalır
 */

import { useCallback, useSyncExternalStore } from 'react'
import { prefGet, prefSet } from '../lib/consent'

const STORAGE_KEY = 'ofcourse-theme'

type Theme = 'light' | 'dark'

function readStoredTheme(): Theme {
  // prefGet: sessionStorage (cari sessiya) → localStorage (razılıqlı/köhnə)
  const saved = prefGet(STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') return saved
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
    // consent.ts qaydaları: razılıq "Hamısını qəbul et" → davamlı localStorage,
    // "Yalnız zəruri" → yalnız sessionStorage (sessiya bitince silinir)
    prefSet(STORAGE_KEY, next)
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
