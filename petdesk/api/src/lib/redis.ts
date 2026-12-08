import { Redis } from '@upstash/redis'

let redisSingleton: Redis | null | undefined

export function isUpstashRedisConfigured(source: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(source.UPSTASH_REDIS_REST_URL && source.UPSTASH_REDIS_REST_TOKEN)
}

/**
 * Returns a singleton @upstash/redis HTTP client using UPSTASH_REDIS_REST_URL
 * and UPSTASH_REDIS_REST_TOKEN (Redis.fromEnv()), or null when unconfigured.
 */
export function getRedisClient(): Redis | null {
  if (redisSingleton !== undefined) return redisSingleton

  if (!isUpstashRedisConfigured()) {
    redisSingleton = null
    return null
  }

  redisSingleton = Redis.fromEnv()
  return redisSingleton
}

export const redis = getRedisClient()
