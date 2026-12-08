import { cache, type CacheClient } from '../lib/cache.js'

export const FEED_TTL_SECONDS = 45
export const POST_CORE_TTL_SECONDS = 90
export const COMMENTS_P1_TTL_SECONDS = 30
const FEED_ALL_VERSION_KEY = 'feed:all:version'

export class FeedCacheService {
  constructor(private readonly store: CacheClient) {}

  async getAllFeedVersion(): Promise<number> {
    const ver = await this.store.get<number>(FEED_ALL_VERSION_KEY)
    return ver ?? 0
  }

  async getAllFeedFirstPage<T>(limit: number): Promise<T | null> {
    const version = await this.getAllFeedVersion()
    return this.store.get<T>(`feed:all:v${version}:l${limit}:p1`)
  }

  async setAllFeedFirstPage<T>(limit: number, payload: T): Promise<void> {
    const version = await this.getAllFeedVersion()
    await this.store.set(`feed:all:v${version}:l${limit}:p1`, payload, FEED_TTL_SECONDS)
  }

  async invalidateAllFeed(): Promise<void> {
    await this.store.incr(FEED_ALL_VERSION_KEY)
  }

  async getPostCore<T>(postId: string): Promise<T | null> {
    return this.store.get<T>(`post:${postId}:core`)
  }

  async setPostCore<T>(postId: string, payload: T): Promise<void> {
    await this.store.set(`post:${postId}:core`, payload, POST_CORE_TTL_SECONDS)
  }

  async getCommentsFirstPage<T>(postId: string, limit: number): Promise<T | null> {
    return this.store.get<T>(`post:${postId}:comments:l${limit}:p1`)
  }

  async setCommentsFirstPage<T>(postId: string, limit: number, payload: T): Promise<void> {
    await this.store.set(`post:${postId}:comments:l${limit}:p1`, payload, COMMENTS_P1_TTL_SECONDS)
  }

  async invalidatePost(postId: string): Promise<void> {
    await this.store.del(
      `post:${postId}:core`,
      `post:${postId}:comments:l20:p1`,
      `post:${postId}:comments:l10:p1`,
    )
  }

  async invalidatePostAndFeed(postId: string): Promise<void> {
    await Promise.all([this.invalidatePost(postId), this.invalidateAllFeed()])
  }
}

export const feedCache = new FeedCacheService(cache)
