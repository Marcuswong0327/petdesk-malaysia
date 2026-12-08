import { prisma } from '../lib/prisma.js'

export const AUTHOR_PUBLIC_SELECT = {
  id: true,
  displayName: true,
  avatarUrl: true,
} as const

export const POST_CORE_SELECT = {
  id: true,
  authorId: true,
  content: true,
  likeCount: true,
  starCount: true,
  commentCount: true,
  createdAt: true,
  author: { select: AUTHOR_PUBLIC_SELECT },
  images: {
    select: {
      id: true,
      objectKey: true,
      url: true,
      sortOrder: true,
      width: true,
      height: true,
    },
    orderBy: { sortOrder: 'asc' as const },
  },
} as const

export interface PostCoreDto {
  id: string
  authorId: string
  content: string
  likeCount: number
  starCount: number
  commentCount: number
  createdAt: string
  author: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
  images: Array<{
    id: string
    objectKey: string
    url: string
    sortOrder: number
    width: number | null
    height: number | null
  }>
}

export interface PostViewDto extends PostCoreDto {
  isLiked: boolean
  isStarred: boolean
  isFollowingAuthor: boolean
}

export function serializePostCore(row: {
  id: string
  authorId: string
  content: string
  likeCount: number
  starCount: number
  commentCount: number
  createdAt: Date | string
  author: { id: string; displayName: string; avatarUrl: string | null }
  images: Array<{
    id: string
    objectKey: string
    url: string
    sortOrder: number
    width: number | null
    height: number | null
  }>
}): PostCoreDto {
  return {
    id: row.id,
    authorId: row.authorId,
    content: row.content,
    likeCount: row.likeCount,
    starCount: row.starCount,
    commentCount: row.commentCount,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : row.createdAt.toISOString(),
    author: row.author,
    images: row.images,
  }
}

/**
 * Hydrates per-viewer flags (isLiked, isStarred, isFollowingAuthor) in a single
 * parallel batch of indexed IN (...) queries — zero N+1 queries and keeps shared
 * Redis feed/post caches reusable across all users.
 */
export async function hydratePostsForViewer(
  posts: PostCoreDto[],
  viewerId: string,
): Promise<PostViewDto[]> {
  if (posts.length === 0) return []

  const postIds = posts.map((p) => p.id)
  const authorIds = [...new Set(posts.map((p) => p.authorId).filter((id) => id !== viewerId))]

  const [likes, stars, follows] = await Promise.all([
    prisma.postLike.findMany({
      where: { userId: viewerId, postId: { in: postIds } },
      select: { postId: true },
    }),
    prisma.postStar.findMany({
      where: { userId: viewerId, postId: { in: postIds } },
      select: { postId: true },
    }),
    authorIds.length > 0
      ? prisma.follow.findMany({
          where: { followerId: viewerId, followingId: { in: authorIds } },
          select: { followingId: true },
        })
      : Promise.resolve([]),
  ])

  const likedSet = new Set(likes.map((l) => l.postId))
  const starredSet = new Set(stars.map((s) => s.postId))
  const followingSet = new Set(follows.map((f) => f.followingId))

  return posts.map((post) => ({
    ...post,
    isLiked: likedSet.has(post.id),
    isStarred: starredSet.has(post.id),
    isFollowingAuthor: post.authorId !== viewerId && followingSet.has(post.authorId),
  }))
}
