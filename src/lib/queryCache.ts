/**
 * queryCache — SPA səyyahətləri üçün yüngül TTL kəş (Bug #5 — yavaş yüklənmə).
 *
 * Problem: hər səhifə açılışında Supabase sorğusu yenidən getməklə kataloq
 * 1-3 saniyə gecikir. Həll: neticedə yaddaşda saxlanılır (TTL), eyni anda
 * iki komponent eyni sorğunu göndərərsə tək network çağırışı olur (dedup).
 *
 * - emitDataChanged('skills') çağırıldıqda invalidate('skills:*') kəşi təmizlənir
 * - TTL keçdikdən sonra növbəti oxuma real sorğu gedir (stale məlumat yoxdu)
 * - SSR yoxdu — yalnız brauzer yaddaşı (module scope)
 */

type CacheEntry<T> = {
  value: T
  expiresAt: number
}

const store = new Map<string, CacheEntry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()

/**
 * Kəşlənmiş fetch. Bütün eyni-key çağırışlar eyni Promise-i paylaşır.
 * @param key    unikal açar, məs. 'skills:catalog:teach:active'
 * @param ttlMs  nəticənin yaşama müddəti (millisaniyə)
 */
export function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const hit = store.get(key) as CacheEntry<T> | undefined

  if (hit && hit.expiresAt > Date.now()) {
    return Promise.resolve(hit.value)
  }

  const pending = inflight.get(key) as Promise<T> | undefined
  if (pending) return pending

  const promise = fetcher()
    .then(value => {
      store.set(key, { value, expiresAt: Date.now() + ttlMs })
      inflight.delete(key)
      return value
    })
    .catch((err: unknown) => {
      inflight.delete(key)
      throw err
    })

  inflight.set(key, promise)
  return promise
}

/** Açar prefiksi üzrə kəşi təmizləyir — məs. invalidate('skills:') */
export function invalidate(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key)
  }
}

/** Bütün kəşi təmizləyir (dil dəyişməsi kimi hallar üçün) */
export function invalidateAll(): void {
  store.clear()
}
