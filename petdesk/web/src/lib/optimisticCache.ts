import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query'
import type {
  CalendarRangeResponse,
  CareLogItem,
  CommentItem,
  GalleryPhotoItem,
  GalleryResponse,
  NotificationItem,
  PaginatedResponse,
  PostItem,
  PublicUserProfile,
  ReminderItem,
  UserProfile,
} from './api'

export type QuerySnapshot = Array<[QueryKey, unknown]>

export interface NotificationInboxPage {
  items: NotificationItem[]
  unreadCount: number
  nextCursor: string | null
}

export function snapshotQueryCaches(
  queryClient: QueryClient,
  prefixes: QueryKey[],
): QuerySnapshot {
  const entries: QuerySnapshot = []
  for (const prefix of prefixes) {
    const found = queryClient.getQueriesData({ queryKey: prefix })
    for (const [key, data] of found) {
      entries.push([key, data])
    }
  }
  return entries
}

export function restoreQueryCaches(
  queryClient: QueryClient,
  snapshots: QuerySnapshot,
): void {
  for (const [key, data] of snapshots) {
    queryClient.setQueryData(key, data)
  }
}

export function patchAuthMe(
  queryClient: QueryClient,
  updater: (user: UserProfile) => UserProfile,
): void {
  queryClient.setQueriesData<UserProfile>({ queryKey: ['auth', 'me'] }, (old) =>
    old ? updater(old) : old,
  )
}

function mapInfinitePostPages(
  data: InfiniteData<PaginatedResponse<PostItem>> | undefined,
  mapper: (items: PostItem[]) => PostItem[],
): InfiniteData<PaginatedResponse<PostItem>> | undefined {
  if (!data) return data
  let changed = false
  const pages = data.pages.map((page) => {
    const nextItems = mapper(page.items)
    if (nextItems !== page.items) changed = true
    return nextItems === page.items ? page : { ...page, items: nextItems }
  })
  return changed ? { ...data, pages } : data
}

export function patchPostAcrossCaches(
  queryClient: QueryClient,
  postId: string,
  updater: (post: PostItem) => PostItem,
): void {
  const mapItems = (items: PostItem[]) => {
    let hit = false
    const next = items.map((item) => {
      if (item.id !== postId) return item
      hit = true
      return updater(item)
    })
    return hit ? next : items
  }

  for (const prefix of [['feed'], ['my-posts'], ['my-stars'], ['user-posts']] as QueryKey[]) {
    queryClient.setQueriesData<InfiniteData<PaginatedResponse<PostItem>>>(
      { queryKey: prefix },
      (old) => mapInfinitePostPages(old, mapItems),
    )
  }

  queryClient.setQueryData<{ post: PostItem; cached?: boolean }>(['post', postId], (old) =>
    old ? { ...old, post: updater(old.post) } : old,
  )
}

export function prependPostToFeedAndMyPosts(
  queryClient: QueryClient,
  post: PostItem,
): void {
  const prepend = (old: InfiniteData<PaginatedResponse<PostItem>> | undefined) => {
    if (!old || old.pages.length === 0) {
      return {
        pages: [{ items: [post], nextCursor: null }],
        pageParams: [null],
      }
    }
    const [first, ...rest] = old.pages
    if (first.items.some((p) => p.id === post.id)) return old
    return {
      ...old,
      pages: [{ ...first, items: [post, ...first.items] }, ...rest],
    }
  }

  queryClient.setQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['feed', 'all', ''], prepend)
  queryClient.setQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-posts'], (old) =>
    old ? prepend(old) : old,
  )
}

export function replacePostAcrossCaches(
  queryClient: QueryClient,
  tempId: string,
  realPost: PostItem,
): void {
  patchPostAcrossCaches(queryClient, tempId, () => realPost)
  queryClient.setQueryData<{ post: PostItem }>(['post', realPost.id], { post: realPost })
}

export function removePostAcrossCaches(queryClient: QueryClient, postId: string): void {
  const filterItems = (items: PostItem[]) => {
    const next = items.filter((item) => item.id !== postId)
    return next.length === items.length ? items : next
  }

  for (const prefix of [['feed'], ['my-posts'], ['my-stars'], ['user-posts']] as QueryKey[]) {
    queryClient.setQueriesData<InfiniteData<PaginatedResponse<PostItem>>>(
      { queryKey: prefix },
      (old) => mapInfinitePostPages(old, filterItems),
    )
  }

  queryClient.removeQueries({ queryKey: ['post', postId], exact: true })
}

export function upsertPostInMyStars(
  queryClient: QueryClient,
  post: PostItem,
  isStarred: boolean,
): void {
  queryClient.setQueryData<InfiniteData<PaginatedResponse<PostItem>>>(['my-stars'], (old) => {
    if (!old || old.pages.length === 0) return old
    if (!isStarred) {
      return mapInfinitePostPages(old, (items) => {
        const next = items.filter((p) => p.id !== post.id)
        return next.length === items.length ? items : next
      })
    }
    const exists = old.pages.some((page) => page.items.some((p) => p.id === post.id))
    if (exists) {
      return mapInfinitePostPages(old, (items) =>
        items.map((p) => (p.id === post.id ? { ...post, isStarred: true } : p)),
      )
    }
    const [first, ...rest] = old.pages
    return {
      ...old,
      pages: [{ ...first, items: [{ ...post, isStarred: true }, ...first.items] }, ...rest],
    }
  })
}

export function patchAuthorFollowAcrossCaches(
  queryClient: QueryClient,
  authorId: string,
  isFollowing: boolean,
  options?: { followersCount?: number; followingCount?: number; followingDelta?: number },
): void {
  const updatePostFollow = (items: PostItem[]) => {
    let hit = false
    const next = items.map((item) => {
      if (item.authorId !== authorId) return item
      hit = true
      return { ...item, isFollowingAuthor: isFollowing }
    })
    return hit ? next : items
  }

  for (const prefix of [['feed'], ['user-posts'], ['my-stars']] as QueryKey[]) {
    queryClient.setQueriesData<InfiniteData<PaginatedResponse<PostItem>>>(
      { queryKey: prefix },
      (old) => mapInfinitePostPages(old, updatePostFollow),
    )
  }

  queryClient.setQueriesData<{ post: PostItem; cached?: boolean }>(
    { queryKey: ['post'] },
    (old) =>
      old && old.post.authorId === authorId
        ? { ...old, post: { ...old.post, isFollowingAuthor: isFollowing } }
        : old,
  )

  queryClient.setQueryData<{ user: PublicUserProfile }>(['user-profile', authorId], (old) => {
    if (!old) return old
    const nextCount =
      options?.followersCount !== undefined
        ? options.followersCount
        : Math.max(0, old.user.followersCount + (isFollowing ? 1 : -1))
    return {
      ...old,
      user: {
        ...old.user,
        isFollowing,
        followersCount: nextCount,
      },
    }
  })

  if (options?.followingCount !== undefined) {
    const nextFollowingCount = Math.max(0, options.followingCount)
    patchAuthMe(queryClient, (me) => ({
      ...me,
      followingCount: nextFollowingCount,
    }))
  } else if (options?.followingDelta) {
    const delta = options.followingDelta
    patchAuthMe(queryClient, (me) => ({
      ...me,
      followingCount: Math.max(0, me.followingCount + delta),
    }))
  }
}

export function patchAuthorLikesAndCollectionsAcrossCaches(
  queryClient: QueryClient,
  authorId: string,
  delta: number,
): void {
  if (delta === 0) return

  queryClient.setQueryData<{ user: PublicUserProfile }>(['user-profile', authorId], (old) => {
    if (!old) return old
    return {
      ...old,
      user: {
        ...old.user,
        likesAndCollectionsCount: Math.max(0, (old.user.likesAndCollectionsCount ?? 0) + delta),
      },
    }
  })

  patchAuthMe(queryClient, (me) =>
    me.id === authorId
      ? {
          ...me,
          likesAndCollectionsCount: Math.max(0, (me.likesAndCollectionsCount ?? 0) + delta),
        }
      : me,
  )
}

export function patchCommentAcrossCaches(
  queryClient: QueryClient,
  postId: string,
  commentId: string,
  updater: (comment: CommentItem) => CommentItem,
): void {
  queryClient.setQueryData<InfiniteData<PaginatedResponse<CommentItem>>>(
    ['post-comments', postId],
    (old) => {
      if (!old) return old
      let changed = false
      const pages = old.pages.map((page) => {
        let pageChanged = false
        const items = page.items.map((item) => {
          if (item.id === commentId) {
            pageChanged = true
            return updater(item)
          }
          if (item.repliesPreview && item.repliesPreview.length > 0) {
            let replyHit = false
            const nextReplies = item.repliesPreview.map((r) => {
              if (r.id !== commentId) return r
              replyHit = true
              return updater(r)
            })
            if (replyHit) {
              pageChanged = true
              return { ...item, repliesPreview: nextReplies }
            }
          }
          return item
        })
        if (pageChanged) changed = true
        return pageChanged ? { ...page, items } : page
      })
      return changed ? { ...old, pages } : old
    },
  )

  queryClient.setQueriesData<PaginatedResponse<CommentItem>>(
    { queryKey: ['comment-replies'] },
    (old) => {
      if (!old) return old
      let hit = false
      const items = old.items.map((r) => {
        if (r.id !== commentId) return r
        hit = true
        return updater(r)
      })
      return hit ? { ...old, items } : old
    },
  )
}

export function insertCommentIntoCaches(
  queryClient: QueryClient,
  postId: string,
  comment: CommentItem,
): void {
  if (!comment.parentId) {
    queryClient.setQueryData<InfiniteData<PaginatedResponse<CommentItem>>>(
      ['post-comments', postId],
      (old) => {
        if (!old || old.pages.length === 0) {
          return {
            pages: [{ items: [comment], nextCursor: null }],
            pageParams: [null],
          }
        }
        const lastIdx = old.pages.length - 1
        const pages = old.pages.map((page, idx) =>
          idx === lastIdx ? { ...page, items: [...page.items, comment] } : page,
        )
        return { ...old, pages }
      },
    )
    return
  }

  const parentId = comment.parentId
  queryClient.setQueryData<InfiniteData<PaginatedResponse<CommentItem>>>(
    ['post-comments', postId],
    (old) => {
      if (!old) return old
      const pages = old.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => {
          if (item.id !== parentId) return item
          const existingPreview = item.repliesPreview ?? []
          return {
            ...item,
            replyCount: item.replyCount + 1,
            repliesPreview:
              existingPreview.length < 2 ? [...existingPreview, comment] : existingPreview,
          }
        }),
      }))
      return { ...old, pages }
    },
  )

  queryClient.setQueryData<PaginatedResponse<CommentItem>>(
    ['comment-replies', parentId],
    (old) => (old ? { ...old, items: [...old.items, comment] } : old),
  )
}

export function replaceCommentInCaches(
  queryClient: QueryClient,
  postId: string,
  tempId: string,
  realComment: CommentItem,
): void {
  patchCommentAcrossCaches(queryClient, postId, tempId, () => realComment)
}

export function removeCommentFromCaches(
  queryClient: QueryClient,
  postId: string,
  commentId: string,
): { removed: boolean; parentId: string | null } {
  let removed = false
  let foundParentId: string | null = null

  queryClient.setQueryData<InfiniteData<PaginatedResponse<CommentItem>>>(
    ['post-comments', postId],
    (old) => {
      if (!old) return old
      const pages = old.pages.map((page) => {
        const filteredTop: CommentItem[] = []
        for (const item of page.items) {
          if (item.id === commentId) {
            removed = true
            foundParentId = null
            continue
          }
          if (item.repliesPreview?.some((r) => r.id === commentId)) {
            removed = true
            foundParentId = item.id
            filteredTop.push({
              ...item,
              replyCount: Math.max(0, item.replyCount - 1),
              repliesPreview: item.repliesPreview.filter((r) => r.id !== commentId),
            })
            continue
          }
          filteredTop.push(item)
        }
        return { ...page, items: filteredTop }
      })
      return { ...old, pages }
    },
  )

  queryClient.setQueriesData<PaginatedResponse<CommentItem>>(
    { queryKey: ['comment-replies'] },
    (old) => {
      if (!old) return old
      const target = old.items.find((r) => r.id === commentId)
      if (!target) return old
      removed = true
      foundParentId = target.parentId
      return { ...old, items: old.items.filter((r) => r.id !== commentId) }
    },
  )

  // If reply was only in expanded list (not in preview), still decrement parent's replyCount
  if (removed && foundParentId) {
    const pid = foundParentId
    queryClient.setQueryData<InfiniteData<PaginatedResponse<CommentItem>>>(
      ['post-comments', postId],
      (old) => {
        if (!old) return old
        const pages = old.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => {
            if (item.id !== pid) return item
            // Only decrement if it wasn't already decremented via preview removal
            return item
          }),
        }))
        return { ...old, pages }
      },
    )
  }

  return { removed, parentId: foundParentId }
}

function calendarQueryMatches(
  queryKey: QueryKey,
  isoTimestamp: string,
  petId: string | null,
): boolean {
  if (queryKey[0] !== 'calendar') return false
  const fromStr = typeof queryKey[1] === 'string' ? queryKey[1] : null
  const toStr = typeof queryKey[2] === 'string' ? queryKey[2] : null
  const petFilter = typeof queryKey[3] === 'string' ? queryKey[3] : null

  if (petFilter && petFilter !== petId) return false
  if (!fromStr || !toStr) return true

  const ts = Date.parse(isoTimestamp)
  const fromMs = Date.parse(fromStr)
  const toMs = Date.parse(toStr)
  if (Number.isNaN(ts) || Number.isNaN(fromMs) || Number.isNaN(toMs)) return true
  return ts >= fromMs && ts <= toMs
}

export function patchCalendarCaches(
  queryClient: QueryClient,
  updater: (data: CalendarRangeResponse, queryKey: QueryKey) => CalendarRangeResponse,
): void {
  const queries = queryClient.getQueriesData<CalendarRangeResponse>({ queryKey: ['calendar'] })
  for (const [key, data] of queries) {
    if (!data) continue
    const next = updater(data, key)
    if (next !== data) {
      queryClient.setQueryData(key, next)
    }
  }
}

export function upsertCareLogInCalendarCaches(
  queryClient: QueryClient,
  log: CareLogItem,
  replaceId?: string,
): void {
  patchCalendarCaches(queryClient, (data, key) => {
    const hasReplace = replaceId ? data.logs.some((l) => l.id === replaceId) : false
    const matches = calendarQueryMatches(key, log.loggedAt, log.petId)
    if (!matches && !hasReplace) return data

    const filtered = data.logs.filter((l) => l.id !== replaceId && l.id !== log.id)
    if (!matches) {
      return { ...data, logs: filtered }
    }
    const nextLogs = [log, ...filtered].sort(
      (a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt),
    )
    return { ...data, logs: nextLogs }
  })
}

export function removeCareLogFromCalendarCaches(
  queryClient: QueryClient,
  logId: string,
): void {
  patchCalendarCaches(queryClient, (data) => {
    const next = data.logs.filter((l) => l.id !== logId)
    return next.length === data.logs.length ? data : { ...data, logs: next }
  })
}

export function upsertReminderInCalendarCaches(
  queryClient: QueryClient,
  reminder: ReminderItem,
  replaceId?: string,
): void {
  patchCalendarCaches(queryClient, (data, key) => {
    const hasReplace = replaceId ? data.reminders.some((r) => r.id === replaceId) : false
    const matches = calendarQueryMatches(key, reminder.dueAt, reminder.petId)
    if (!matches && !hasReplace) return data

    const filtered = data.reminders.filter((r) => r.id !== replaceId && r.id !== reminder.id)
    if (!matches) {
      return { ...data, reminders: filtered }
    }
    const nextReminders = [...filtered, reminder].sort(
      (a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt),
    )
    return { ...data, reminders: nextReminders }
  })
}

export function removeReminderFromCalendarCaches(
  queryClient: QueryClient,
  reminderId: string,
): void {
  patchCalendarCaches(queryClient, (data) => {
    const next = data.reminders.filter((r) => r.id !== reminderId)
    return next.length === data.reminders.length ? data : { ...data, reminders: next }
  })
}

export function sortGalleryPhotosDesc(photos: GalleryPhotoItem[]): GalleryPhotoItem[] {
  return [...photos].sort((a, b) => {
    const diff = Date.parse(b.takenAt) - Date.parse(a.takenAt)
    if (diff !== 0) return diff
    return b.id.localeCompare(a.id)
  })
}

export function insertGalleryPhotosOptimistically(
  queryClient: QueryClient,
  petId: string,
  monthKey: string,
  newPhotos: GalleryPhotoItem[],
): void {
  queryClient.setQueryData<InfiniteData<GalleryResponse>>(['gallery', petId], (old) => {
    if (!old || old.pages.length === 0) return old
    const [first, ...rest] = old.pages
    const nextCounts = {
      ...first.countsByMonth,
      [monthKey]: (first.countsByMonth[monthKey] ?? 0) + newPhotos.length,
    }
    return {
      ...old,
      pages: [
        {
          ...first,
          photos: sortGalleryPhotosDesc([...newPhotos, ...first.photos]),
          countsByMonth: nextCounts,
        },
        ...rest,
      ],
    }
  })
}

export function patchGalleryCache(
  queryClient: QueryClient,
  petId: string,
  updater: (data: InfiniteData<GalleryResponse>) => InfiniteData<GalleryResponse>,
): void {
  queryClient.setQueryData<InfiniteData<GalleryResponse>>(['gallery', petId], (old) =>
    old ? updater(old) : old,
  )
}

export function patchNotificationRead(
  queryClient: QueryClient,
  notificationId: string,
  readAtIso: string = new Date().toISOString(),
): void {
  let wasUnread = false

  queryClient.setQueryData<InfiniteData<NotificationInboxPage>>(
    ['notifications', 'inbox'],
    (old) => {
      if (!old) return old
      const pages = old.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => {
          if (item.id !== notificationId) return item
          if (!item.readAt) wasUnread = true
          return { ...item, readAt: item.readAt ?? readAtIso }
        }),
      }))
      return { ...old, pages }
    },
  )

  if (wasUnread) {
    queryClient.setQueriesData<{ unreadCount: number }>(
      { queryKey: ['notifications', 'unread-count'] },
      (old) => (old ? { unreadCount: Math.max(0, old.unreadCount - 1) } : old),
    )
  }
}

export function patchAllNotificationsRead(
  queryClient: QueryClient,
  readAtIso: string = new Date().toISOString(),
): void {
  queryClient.setQueryData<InfiniteData<NotificationInboxPage>>(
    ['notifications', 'inbox'],
    (old) => {
      if (!old) return old
      const pages = old.pages.map((page) => ({
        ...page,
        unreadCount: 0,
        items: page.items.map((item) => (item.readAt ? item : { ...item, readAt: readAtIso })),
      }))
      return { ...old, pages }
    },
  )

  queryClient.setQueriesData<{ unreadCount: number }>(
    { queryKey: ['notifications', 'unread-count'] },
    () => ({ unreadCount: 0 }),
  )
}
