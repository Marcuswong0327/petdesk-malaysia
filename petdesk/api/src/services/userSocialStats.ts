import { prisma } from '../lib/prisma.js'

export interface UserSocialCounts {
  followersCount: number
  followingCount: number
  likesAndCollectionsCount: number
}

/**
 * Computes authoritative profile social counters using index-backed queries:
 * - follows(following_id) index for followersCount
 * - follows(follower_id, following_id) PK for followingCount
 * - posts(author_id, created_at) index for likesAndCollectionsCount (likes + stars received on active posts)
 */
export async function getUserSocialCounts(userId: string): Promise<UserSocialCounts> {
  const [followersCount, followingCount, postEngagement] = await Promise.all([
    prisma.follow.count({ where: { followingId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),
    prisma.post.aggregate({
      where: { authorId: userId, deletedAt: null },
      _sum: { likeCount: true, starCount: true },
    }),
  ])

  return {
    followersCount,
    followingCount,
    likesAndCollectionsCount:
      (postEngagement._sum.likeCount ?? 0) + (postEngagement._sum.starCount ?? 0),
  }
}
