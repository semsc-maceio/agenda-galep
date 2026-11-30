import { shallowRef } from 'vue'

/**
 * Cache leve em memória com TTL para RPCs e queries repetidas.
 * Chave: JSON.stringify ordenado dos parâmetros.
 * Valor: { data, expires, promise? } — evita thundering herd.
 */
export interface CacheEntry<T> {
  data: T
  expires: number
  promise?: Promise<T>
}

export function createRpcCache<T>() {
  const store = shallowRef<Map<string, CacheEntry<T>>>(new Map())

  function normalizeKey(args: unknown): string {
    return JSON.stringify(args, Object.keys(args as object).sort())
  }

  function get(args: unknown): T | null {
    const key = normalizeKey(args)
    const entry = store.value.get(key)
    if (!entry) return null
    if (Date.now() > entry.expires) {
      store.value.delete(key)
      return null
    }
    return entry.data
  }

  function set(args: unknown, data: T, ttlMs: number): void {
    const key = normalizeKey(args)
    store.value.set(key, { data, expires: Date.now() + ttlMs })
  }

  function getOrFetch(
    args: unknown,
    fetchFn: () => Promise<T>,
    ttlMs: number,
  ): Promise<T> {
    const key = normalizeKey(args)
    const existing = store.value.get(key)
    if (existing && Date.now() <= existing.expires) {
      return Promise.resolve(existing.data)
    }
    if (existing?.promise) {
      return existing.promise
    }
    const promise = fetchFn().then((data) => {
      store.value.set(key, { data, expires: Date.now() + ttlMs })
      return data
    })
    store.value.set(key, { data: null as unknown as T, expires: Date.now() + ttlMs, promise })
    return promise
  }

  function invalidate(args?: unknown): void {
    if (args) {
      const key = normalizeKey(args)
      store.value.delete(key)
    } else {
      store.value.clear()
    }
  }

  return {
    store,
    get,
    set,
    getOrFetch,
    invalidate,
  }
}

/** TTLs padrão em ms */
export const TTL = {
  CATALOGO: 5 * 60 * 1000, // 5 min
  DASHBOARD: 15 * 1000, // 15 s
  ANOS: 10 * 60 * 1000, // 10 min
} as const