import { describe, expect, it } from 'vitest'
import { MemoryLruCache } from '../lib/cache.js'
import { FeedCacheService } from './feedCache.js'

describe('FeedCacheService (cache-aside & versioned invalidation)', () => {
  it('caches and invalidates All feed first page via version bump', async () => {
    const store = new MemoryLruCache(100)
    const feedCache = new FeedCacheService(store)

    await feedCache.setAllFeedFirstPage(20, { items: [{ id: 'p1' }], nextCursor: null })
    expect(await feedCache.getAllFeedFirstPage(20)).toEqual({
      items: [{ id: 'p1' }],
      nextCursor: null,
    })

    await feedCache.invalidateAllFeed()
    expect(await feedCache.getAllFeedFirstPage(20)).toBeNull()
  })

  it('invalidates post core and p1 comments together', async () => {
    const store = new MemoryLruCache(100)
    const feedCache = new FeedCacheService(store)

    await feedCache.setPostCore('post_1', { id: 'post_1', likeCount: 4 })
    await feedCache.setCommentsFirstPage('post_1', 20, { items: [], nextCursor: null })

    await feedCache.invalidatePost('post_1')

    expect(await feedCache.getPostCore('post_1')).toBeNull()
    expect(await feedCache.getCommentsFirstPage('post_1', 20)).toBeNull()
  })
})
