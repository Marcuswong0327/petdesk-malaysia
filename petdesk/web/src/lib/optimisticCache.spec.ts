import { describe, expect, it } from 'vitest'
import { QueryClient, type InfiniteData } from '@tanstack/react-query'
import type {
  CalendarRangeResponse,
  CommentItem,
  PaginatedResponse,
  PostItem,
  PublicUserProfile,
  ReminderItem,
  UserProfile,
} from './api'
import {
  patchAuthMe,
  patchAuthorFollowAcrossCaches,
  patchAuthorLikesAndCollectionsAcrossCaches,
  patchCommentAcrossCaches,
  patchPostAcrossCaches,
  restoreQueryCaches,
  snapshotQueryCaches,
  upsertPostInMyStars,
  upsertReminderInCalendarCaches,
} from './optimisticCache'

function makePost(overrides: Partial<PostItem> = {}): PostItem {
  return {
    id: 'post-1',
    authorId: 'user-2',
    content: 'Hello Milo',
    likeCount: 3,
    starCount: 1,
    commentCount: 2,
    createdAt: '2026-12-10T01:00:00.000Z',
    author: { id: 'user-2', displayName: 'Alice', avatarUrl: null },
    images: [],
    isLiked: false,
    isStarred: false,
    isFollowingAuthor: false,
    ...overrides,
  }
}

describe('optimisticCache', () => {
  it('patches a post across feed, detail, and profile caches and restores snapshots cleanly', () => {
    const qc = new QueryClient()
    const post = makePost()

    qc.setQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['feed', 'all', ''], {
      pages: [{ items: [post], nextCursor: null }],
      pageParams: [null],
    })
    qc.setQueryData<{ post: PostItem }>(['post', 'post-1'], { post })
    qc.setQueryData<UserProfile>(['auth', 'me', 'uid-1'], {
      id: 'user-1',
      firebaseUid: 'uid-1',
      email: 'me@test.local',
      displayName: 'Me',
      avatarUrl: null,
      bio: null,
      postsCount: 1,
      followersCount: 0,
      followingCount: 0,
      savedCount: 1,
    })

    const snap = snapshotQueryCaches(qc, [['feed'], ['post', 'post-1'], ['auth', 'me']])

    patchPostAcrossCaches(qc, 'post-1', (p) => ({
      ...p,
      isLiked: true,
      likeCount: p.likeCount + 1,
    }))
    patchAuthMe(qc, (me) => ({ ...me, savedCount: (me.savedCount ?? 0) + 1 }))

    const feedData = qc.getQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['feed', 'all', ''])
    expect(feedData?.pages[0].items[0].isLiked).toBe(true)
    expect(feedData?.pages[0].items[0].likeCount).toBe(4)
    expect(qc.getQueryData<{ post: PostItem }>(['post', 'post-1'])?.post.likeCount).toBe(4)
    expect(qc.getQueryData<UserProfile>(['auth', 'me', 'uid-1'])?.savedCount).toBe(2)

    restoreQueryCaches(qc, snap)
    const restoredFeed = qc.getQueryData<InfiniteData<PaginatedResponse<PostItem>>>([
      'feed',
      'all',
      '',
    ])
    expect(restoredFeed?.pages[0].items[0].isLiked).toBe(false)
    expect(restoredFeed?.pages[0].items[0].likeCount).toBe(3)
    expect(qc.getQueryData<UserProfile>(['auth', 'me', 'uid-1'])?.savedCount).toBe(1)
  })

  it('adds and removes starred posts in my-stars cache', () => {
    const qc = new QueryClient()
    const post = makePost({ id: 'post-9' })
    qc.setQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-stars'], {
      pages: [{ items: [], nextCursor: null }],
      pageParams: [null],
    })

    upsertPostInMyStars(qc, post, true)
    expect(
      qc.getQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-stars'])?.pages[0].items,
    ).toHaveLength(1)

    upsertPostInMyStars(qc, post, false)
    expect(
      qc.getQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-stars'])?.pages[0].items,
    ).toHaveLength(0)
  })

  it('patches nested reply likes inside post-comments preview and comment-replies', () => {
    const qc = new QueryClient()
    const reply: CommentItem = {
      id: 'reply-1',
      postId: 'post-1',
      authorId: 'user-3',
      parentId: 'comment-1',
      replyToUserId: 'user-2',
      content: 'Agreed!',
      likeCount: 0,
      replyCount: 0,
      createdAt: '2026-12-10T02:00:00.000Z',
      author: { id: 'user-3', displayName: 'Bob', avatarUrl: null },
      replyToUser: { id: 'user-2', displayName: 'Alice', avatarUrl: null },
      isLiked: false,
    }
    const top: CommentItem = {
      ...reply,
      id: 'comment-1',
      parentId: null,
      replyToUserId: null,
      replyToUser: null,
      replyCount: 1,
      repliesPreview: [reply],
    }

    qc.setQueryData<InfiniteData<PaginatedResponse<CommentItem>>>(['post-comments', 'post-1'], {
      pages: [{ items: [top], nextCursor: null }],
      pageParams: [null],
    })
    qc.setQueryData<PaginatedResponse<CommentItem>>(['comment-replies', 'comment-1'], {
      items: [reply],
      nextCursor: null,
    })

    patchCommentAcrossCaches(qc, 'post-1', 'reply-1', (c) => ({
      ...c,
      isLiked: true,
      likeCount: c.likeCount + 1,
    }))

    const comments = qc.getQueryData<InfiniteData<PaginatedResponse<CommentItem>>>([
      'post-comments',
      'post-1',
    ])
    expect(comments?.pages[0].items[0].repliesPreview?.[0].isLiked).toBe(true)
    expect(comments?.pages[0].items[0].repliesPreview?.[0].likeCount).toBe(1)

    const expanded = qc.getQueryData<PaginatedResponse<CommentItem>>([
      'comment-replies',
      'comment-1',
    ])
    expect(expanded?.items[0].isLiked).toBe(true)
  })

  it('inserts reminders only into matching calendar date ranges and pet filters', () => {
    const qc = new QueryClient()
    const keyMatch = ['calendar', '2026-12-01T00:00:00.000Z', '2026-12-31T23:59:59.000Z', 'pet-1']
    const keyWrongPet = ['calendar', '2026-12-01T00:00:00.000Z', '2026-12-31T23:59:59.000Z', 'pet-2']
    const keyWrongDate = ['calendar', '2026-11-01T00:00:00.000Z', '2026-11-30T23:59:59.000Z', null]

    const empty: CalendarRangeResponse = { reminders: [], logs: [] }
    qc.setQueryData(keyMatch, empty)
    qc.setQueryData(keyWrongPet, empty)
    qc.setQueryData(keyWrongDate, empty)

    const reminder: ReminderItem = {
      id: 'rem-1',
      petId: 'pet-1',
      category: 'vaccine',
      title: 'Booster',
      note: null,
      scheduleType: 'ONE_OFF',
      repeatInterval: null,
      dueAt: '2026-12-15T09:00:00.000Z',
      completedAt: null,
      createdAt: '2026-12-10T01:00:00.000Z',
      pet: { id: 'pet-1', name: 'Milo', species: 'Dog' },
      notificationLabel: 'Booster - Milo',
    }

    upsertReminderInCalendarCaches(qc, reminder)

    expect(qc.getQueryData<CalendarRangeResponse>(keyMatch)?.reminders).toHaveLength(1)
    expect(qc.getQueryData<CalendarRangeResponse>(keyWrongPet)?.reminders).toHaveLength(0)
    expect(qc.getQueryData<CalendarRangeResponse>(keyWrongDate)?.reminders).toHaveLength(0)
  })

  it('patches author likesAndCollectionsCount across public profile and auth me caches without going below zero', () => {
    const qc = new QueryClient()
    qc.setQueryData<UserProfile>(['auth', 'me', 'uid-1'], {
      id: 'user-1',
      firebaseUid: 'uid-1',
      email: 'me@test.local',
      displayName: 'Me',
      avatarUrl: null,
      bio: null,
      postsCount: 1,
      followersCount: 2,
      followingCount: 3,
      likesAndCollectionsCount: 1,
    })
    qc.setQueryData<{ user: PublicUserProfile }>(['user-profile', 'user-2'], {
      user: {
        id: 'user-2',
        displayName: 'Alice',
        avatarUrl: null,
        bio: null,
        postsCount: 2,
        followersCount: 5,
        followingCount: 4,
        likesAndCollectionsCount: 0,
        createdAt: '2026-12-10T01:00:00.000Z',
        isMe: false,
        isFollowing: false,
      },
    })

    patchAuthorLikesAndCollectionsAcrossCaches(qc, 'user-1', 1)
    expect(qc.getQueryData<UserProfile>(['auth', 'me', 'uid-1'])?.likesAndCollectionsCount).toBe(2)

    patchAuthorLikesAndCollectionsAcrossCaches(qc, 'user-2', 1)
    expect(
      qc.getQueryData<{ user: PublicUserProfile }>(['user-profile', 'user-2'])?.user
        .likesAndCollectionsCount,
    ).toBe(1)

    patchAuthorLikesAndCollectionsAcrossCaches(qc, 'user-2', -5)
    expect(
      qc.getQueryData<{ user: PublicUserProfile }>(['user-profile', 'user-2'])?.user
        .likesAndCollectionsCount,
    ).toBe(0)
  })

  it('reconciles authoritative followersCount, followingCount, and my-stars follow flag across caches', () => {
    const qc = new QueryClient()
    const post = makePost({ id: 'post-7', authorId: 'user-2', isFollowingAuthor: false })

    qc.setQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-stars'], {
      pages: [{ items: [post], nextCursor: null }],
      pageParams: [null],
    })
    qc.setQueryData<UserProfile>(['auth', 'me', 'uid-1'], {
      id: 'user-1',
      firebaseUid: 'uid-1',
      email: 'me@test.local',
      displayName: 'Me',
      avatarUrl: null,
      bio: null,
      postsCount: 0,
      followersCount: 0,
      followingCount: 0,
    })
    qc.setQueryData<{ user: PublicUserProfile }>(['user-profile', 'user-2'], {
      user: {
        id: 'user-2',
        displayName: 'Alice',
        avatarUrl: null,
        bio: null,
        postsCount: 1,
        followersCount: 3,
        followingCount: 1,
        likesAndCollectionsCount: 2,
        createdAt: '2026-12-10T01:00:00.000Z',
        isMe: false,
        isFollowing: false,
      },
    })

    patchAuthorFollowAcrossCaches(qc, 'user-2', true, {
      followersCount: 4,
      followingCount: 2,
    })

    expect(
      qc.getQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-stars'])?.pages[0].items[0]
        .isFollowingAuthor,
    ).toBe(true)
    expect(
      qc.getQueryData<{ user: PublicUserProfile }>(['user-profile', 'user-2'])?.user.followersCount,
    ).toBe(4)
    expect(qc.getQueryData<UserProfile>(['auth', 'me', 'uid-1'])?.followingCount).toBe(2)
  })
})
