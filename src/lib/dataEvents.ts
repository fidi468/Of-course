/**
 * dataEvents — səhifə içi məlumat dəyişikliyi pub-sub xəbərdarlıqları.
 *
 * Məqsəd: bir komponent məlumatı dəyişdirsə (məs. bacarıq əlavə olunsa,
 * profil saxlanılsa), ekrandakı DİGƏR komponentlər öz kəş (cache) vəziyyətini
 * dərhal yeniləsin — köhnə "səhifə yeniləməli" təcrübəsi qalmasın.
 *
 * İstifadə:
 *   emitDataChanged('skills')          // dəyişiklik baş verdikdə
 *   useDataChanged(['skills'], load)   // asılı komponentdə dinləmək üçün
 */

import { useEffect } from 'react'

export type DataScope = 'profile' | 'skills' | 'credits' | 'chat' | 'groups'

type Listener = (scope: DataScope) => void

const listeners = new Set<Listener>()

/** Müəyyən sahədə məlumatın dəyişdiyini bildirir */
export function emitDataChanged(scope: DataScope): void {
  for (const fn of listeners) fn(scope)
}

/** Bir neçə sahəni dinləyən React hook — callback mount/unmount təhlükəsizdir */
export function useDataChanged(
  scopes: DataScope[],
  callback: (scope: DataScope) => void
): void {
  useEffect(() => {
    const fn: Listener = scope => {
      if (scopes.includes(scope)) callback(scope)
    }

    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, scopes.length ? scopes : [])
}
