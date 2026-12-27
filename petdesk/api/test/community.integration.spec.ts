import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'
import { cache } from '../src/lib/cache.js'
import { createTestApp, devAuthHeaders } from './app.js'

const MARKER = 'it-community-v1'
const USER_A = {
  uid: `${MARKER}-alice`,
  email: `${MARKER}-alice@petdesk.example.invalid`,
  name: 'Alice & Biscuit',
}
const USER_B = {
  uid: `${MARKER}-bob`,
  email: `${MARKER}-bob@petdesk.example.invalid`,
  name: 'Bob & Nori',
}
const USER_C = {
  uid: `${MARKER}-chloe`,
  email: `${MARKER}-chloe@petdesk.example.invalid`,
  name: 'Chloe & Mochi',
}

async function cleanupFixtures() {
  await prisma.user.deleteMany({
    where: {
      firebaseUid: { in: [USER_A.uid, USER_B.uid, USER_C.uid] },
    },
  })
  await cache.clear()
}

describe('Community API Integration (Postgres 16)', () => {
  const app = createTestApp()

  beforeAll(async () => {
    await cleanupFixtures()
  })

  afterAll(async () => {
    await cleanupFixtures()
    await prisma.$disconnect()
  })

  it('syncs users, creates posts, supports idempotent likes/stars/follows, threaded replies, pagination, and soft delete', async () => {
    // 1. Sync User A & User B
    const syncA = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(USER_A))
      .expect(200)
    const userAId: string = syncA.body.user.id

    const syncB = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(USER_B))
      .expect(200)
    const userBId: string = syncB.body.user.id

    // 2. User A creates two posts (verifying postsCount atomic increment & cursor pagination)
    const create1 = await request(app)
      .post('/api/posts')
      .set(devAuthHeaders(USER_A))
      .send({ content: `${MARKER} First puppy post`, images: [] })
      .expect(201)
    const post1Id: string = create1.body.post.id

    const create2 = await request(app)
      .post('/api/posts')
      .set(devAuthHeaders(USER_A))
      .send({
        content: `${MARKER} Second photo post`,
        images: [{ objectKey: 'posts/test/a.jpg', url: 'https://cdn.example.invalid/a.jpg' }],
      })
      .expect(201)
    const post2Id: string = create2.body.post.id

    // Verify feed cache hit on second call + cursor pagination stability
    const page1 = await request(app)
      .get('/api/posts?tab=all&limit=1')
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(page1.body.items).toHaveLength(1)
    expect(page1.body.items[0].id).toBe(post2Id)
    expect(page1.body.nextCursor).toBeTruthy()

    const page1Cached = await request(app)
      .get('/api/posts?tab=all&limit=1')
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(page1Cached.body.cached).toBe(true)

    const page2 = await request(app)
      .get(`/api/posts?tab=all&limit=1&cursor=${encodeURIComponent(page1.body.nextCursor)}`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(page2.body.items[0].id).toBe(post1Id)

    // 3. Idempotent Like & Star transactions (double POST does not double-count)
    // Liking alone does not award the Comment & Like starter task until USER_B also comments.
    const like1 = await request(app)
      .post(`/api/posts/${post2Id}/like`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(like1.body).toEqual({ likeCount: 1, isLiked: true, starterPointsAwarded: 0 })

    const likeDuplicate = await request(app)
      .post(`/api/posts/${post2Id}/like`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(likeDuplicate.body).toEqual({ likeCount: 1, isLiked: true, starterPointsAwarded: 0 })

    const star1 = await request(app)
      .post(`/api/posts/${post2Id}/star`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(star1.body).toEqual({ starCount: 1, isStarred: true })

    // Saved posts tab returns starred post
    const saved = await request(app)
      .get('/api/users/me/stars')
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(saved.body.items.map((p: { id: string }) => p.id)).toContain(post2Id)

    // 4. Follow / self-follow guard & Following feed
    await request(app)
      .post(`/api/users/${userBId}/follow`)
      .set(devAuthHeaders(USER_B))
      .expect(400)

    const followRes = await request(app)
      .post(`/api/users/${userAId}/follow`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(followRes.body).toEqual({
      isFollowing: true,
      followersCount: 1,
      followingCount: 1,
    })

    const followingFeed = await request(app)
      .get('/api/posts?tab=following')
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(followingFeed.body.items.length).toBeGreaterThanOrEqual(2)
    expect(followingFeed.body.items[0].isFollowingAuthor).toBe(true)

    // Public profile & user posts lookup
    const publicProfile = await request(app)
      .get(`/api/users/${userAId}`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(publicProfile.body.user.id).toBe(userAId)
    expect(publicProfile.body.user.isFollowing).toBe(true)
    expect(publicProfile.body.user.isMe).toBe(false)
    expect(publicProfile.body.user.likesAndCollectionsCount).toBe(2)
    expect(publicProfile.body.user.email).toBeUndefined()
    expect(publicProfile.body.user.firebaseUid).toBeUndefined()

    const userAPosts = await request(app)
      .get(`/api/users/${userAId}/posts`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(userAPosts.body.items.length).toBe(2)

    // 5. Top-level comment + 1-level nested reply + comment like
    const topComment = await request(app)
      .post(`/api/posts/${post2Id}/comments`)
      .set(devAuthHeaders(USER_B))
      .send({ content: 'Cute puppy! What brand of harness is that?' })
      .expect(201)
    expect(topComment.body.starterPointsAwarded).toBe(20)
    const topCommentId: string = topComment.body.comment.id

    const reply = await request(app)
      .post(`/api/posts/${post2Id}/comments`)
      .set(devAuthHeaders(USER_A))
      .send({
        content: 'It is a no-pull mesh harness!',
        parentId: topCommentId,
        replyToUserId: userBId,
      })
      .expect(201)
    expect(reply.body.comment.parentId).toBe(topCommentId)

    await request(app)
      .post(`/api/comments/${topCommentId}/like`)
      .set(devAuthHeaders(USER_A))
      .expect(200)

    const detail = await request(app)
      .get(`/api/posts/${post2Id}`)
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(detail.body.post.commentCount).toBe(2)
    expect(detail.body.post.isLiked).toBe(true)
    expect(detail.body.post.isStarred).toBe(true)

    const commentsList = await request(app)
      .get(`/api/posts/${post2Id}/comments`)
      .set(devAuthHeaders(USER_A))
      .expect(200)
    expect(commentsList.body.items).toHaveLength(1)
    expect(commentsList.body.items[0].replyCount).toBe(1)
    expect(commentsList.body.items[0].isLiked).toBe(true)
    expect(commentsList.body.items[0].repliesPreview).toHaveLength(1)

    // 6. Soft-delete hides post from detail & decrements author postsCount
    await request(app)
      .delete(`/api/posts/${post1Id}`)
      .set(devAuthHeaders(USER_B))
      .expect(403)

    await request(app)
      .delete(`/api/posts/${post1Id}`)
      .set(devAuthHeaders(USER_A))
      .expect(200)

    await request(app)
      .get(`/api/posts/${post1Id}`)
      .set(devAuthHeaders(USER_A))
      .expect(404)

    const meA = await request(app)
      .get('/api/users/me')
      .set(devAuthHeaders(USER_A))
      .expect(200)
    expect(meA.body.user.postsCount).toBe(1)
    expect(meA.body.user.followersCount).toBe(1)
    expect(meA.body.user.followingCount).toBe(0)
    expect(meA.body.user.likesAndCollectionsCount).toBe(2)

    const meB = await request(app)
      .get('/api/users/me')
      .set(devAuthHeaders(USER_B))
      .expect(200)
    expect(meB.body.user.followersCount).toBe(0)
    expect(meB.body.user.followingCount).toBe(1)
  })

  it('seeds new user locale/theme on first sync, preserves them on subsequent device syncs, and persists PATCH /users/me updates', async () => {
    // 1. First-time signup seeds locale & theme from client selection
    const firstSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(USER_C))
      .send({ preferredLocale: 'zh', preferredTheme: 'dark' })
      .expect(200)
    expect(firstSync.body.isNewUser).toBe(true)
    expect(firstSync.body.user.locale).toBe('zh')
    expect(firstSync.body.user.theme).toBe('dark')

    // 2. Subsequent login on another device does NOT overwrite stored account preferences
    const secondSync = await request(app)
      .post('/api/auth/sync')
      .set(devAuthHeaders(USER_C))
      .send({ preferredLocale: 'en', preferredTheme: 'light' })
      .expect(200)
    expect(secondSync.body.isNewUser).toBe(false)
    expect(secondSync.body.user.locale).toBe('zh')
    expect(secondSync.body.user.theme).toBe('dark')

    // 3. Explicit PATCH /api/users/me persists new locale & theme across sessions
    const patched = await request(app)
      .patch('/api/users/me')
      .set(devAuthHeaders(USER_C))
      .send({ locale: 'ms', theme: 'light' })
      .expect(200)
    expect(patched.body.user.locale).toBe('ms')
    expect(patched.body.user.theme).toBe('light')

    const fetched = await request(app)
      .get('/api/users/me')
      .set(devAuthHeaders(USER_C))
      .expect(200)
    expect(fetched.body.user.locale).toBe('ms')
    expect(fetched.body.user.theme).toBe('light')
  })
})
