import type { Redis } from '@upstash/redis'
import { getRedisClient } from './redis.js'

export interface CacheClient {
  readonly provider: 'upstash-redis' | 'memory-lru'
  get<T>(key: string): Promise<T | null>
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>
  del(...keys: string[]): Promise<void>
  incr(key: string): Promise<number>
  clear(): Promise<void>
}

interface MemoryEntry {
  value: string
  expiresAt: number
}

export class MemoryLruCache implements CacheClient {
  readonly provider = 'memory-lru' as const
  private readonly store = new Map<string, MemoryEntry>()
  private readonly maxEntries: number

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key)
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key)
      return null
    }
    // Refresh LRU recency
    this.store.delete(key)
    this.store.set(key, entry)
    return JSON.parse(entry.value) as T
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey)
      }
    }
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: Date.now() + ttlSeconds * 1000,
    })
  }

  async del(...keys: string[]): Promise<void> {
    for (const k of keys) {
      this.store.delete(k)
    }
  }

  async incr(key: string): Promise<number> {
    const current = (await this.get<number>(key)) ?? 0
    const next = current + 1
    await this.set(key, next, 86400 * 30)
    return next
  }

  async clear(): Promise<void> {
    this.store.clear()
  }
}

class UpstashCache implements CacheClient {
  readonly provider = 'upstash-redis' as const

  constructor(private readonly redis: Redis) {}

  async get<T>(key: string): Promise<T | null> {
    try {
      const val = await this.redis.get<T>(key)
      return val ?? null
    } catch {
      return null
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(key, value, { ex: ttlSeconds })
    } catch {
      // Cache writes are best-effort; never fail request path
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return
    try {
      await this.redis.del(...keys)
    } catch {
      // Best-effort invalidation
    }
  }

  async incr(key: string): Promise<number> {
    try {
      return await this.redis.incr(key)
    } catch {
      return Date.now()
    }
  }

  async clear(): Promise<void> {
    // Intentional no-op on shared Redis
  }
}

export function createCacheClient(client: Redis | null = getRedisClient()): CacheClient {
  if (client) {
    return new UpstashCache(client)
  }
  return new MemoryLruCache()
}

export const cache: CacheClient = createCacheClient()
