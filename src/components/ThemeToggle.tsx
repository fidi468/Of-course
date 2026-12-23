/**
 * ThemeToggle — aydın/qaranlıq rejim düyməsi (günəş-ay simvolu).
 *
 * - Aydın rejimdə AY işarəsi göstərilir → klikləyəndə QARANLIQ rejim yaranır
 * - Qaranlıq rejimdə simvol GÜNƏŞƏ çevrilir → klikləyəndə AYDIN rejim
 * - 40×40 dairə, token rəngləri; seçim localStorage('theme')-də saxlanılır
 */

import { useTheme } from '../hooks/useTheme'
import { useTranslation } from 'react-i18next'

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const { t } = useTranslation()

  const isDark = theme === 'dark'
  const label = isDark ? t('theme.toLight') : t('theme.toDark')

  return (
    <button
      type="button"
      id="tour-theme"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      className="of-btn h-8 w-8 shrink-0 rounded-full border-2 border-[var(--border)] bg-[var(--bg-card)] text-[var(--primary)] transition hover:bg-[var(--bg-soft)] sm:h-10 sm:w-10"
    >
      {isDark ? (
        /* GÜNƏŞ — qaranlıq rejimdə (klik → aydın) */
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        /* AY — aydın rejimdə (klik → qaranlıq) */
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  )
}
