export interface UserProfile {
  id: string
  firebaseUid: string
  email: string | null
  displayName: string
  avatarUrl: string | null
  bio: string | null
  postsCount: number
  followersCount: number
  followingCount: number
  savedCount?: number
}

export interface PublicUserProfile {
  id: string
  displayName: string
  avatarUrl: string | null
  bio: string | null
  postsCount: number
  followersCount: number
  followingCount: number
  createdAt: string
  isMe: boolean
  isFollowing: boolean
}

export interface PostImageItem {
  id: string
  objectKey: string
  url: string
  sortOrder: number
  width: number | null
  height: number | null
}

export interface PostItem {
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
  images: PostImageItem[]
  isLiked: boolean
  isStarred: boolean
  isFollowingAuthor: boolean
}

export interface CommentItem {
  id: string
  postId: string
  authorId: string
  parentId: string | null
  replyToUserId: string | null
  content: string
  likeCount: number
  replyCount: number
  createdAt: string
  author: { id: string; displayName: string; avatarUrl: string | null }
  replyToUser: { id: string; displayName: string; avatarUrl: string | null } | null
  isLiked: boolean
  repliesPreview?: CommentItem[]
}

export interface PaginatedResponse<T> {
  items: T[]
  nextCursor: string | null
  cached?: boolean
}

export interface PresignResponse {
  provider: 'cloudflare-r2' | 'local-dev'
  uploadUrl: string
  publicUrl: string
  objectKey: string
  expiresInSeconds: number
}

export type AuthHeaderProvider = () => Promise<Record<string, string>>

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '')

let authHeaderProvider: AuthHeaderProvider = async () => ({})

export function setAuthHeaderProvider(provider: AuthHeaderProvider) {
  authHeaderProvider = provider
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const authHeaders = await authHeaderProvider()
  const headers = new Headers(init.headers)
  for (const [k, v] of Object.entries(authHeaders)) {
    headers.set(k, v)
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const errBody = (await res.json()) as { error?: string }
      if (errBody.error) message = errBody.error
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }

  return (await res.json()) as T
}

export const api = {
  syncAuth: () => requestJson<{ user: UserProfile }>('/api/auth/sync', { method: 'POST' }),
  getMe: () => requestJson<{ user: UserProfile }>('/api/users/me'),
  patchMe: (payload: { displayName?: string; bio?: string | null }) =>
    requestJson<{ user: UserProfile }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getMyPosts: (cursor?: string | null) =>
    requestJson<PaginatedResponse<PostItem>>(
      `/api/users/me/posts${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getMyStars: (cursor?: string | null) =>
    requestJson<PaginatedResponse<PostItem>>(
      `/api/users/me/stars${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getUserProfile: (userId: string) =>
    requestJson<{ user: PublicUserProfile }>(`/api/users/${userId}`),
  getUserPosts: (userId: string, cursor?: string | null) =>
    requestJson<PaginatedResponse<PostItem>>(
      `/api/users/${userId}/posts${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  followUser: (userId: string) =>
    requestJson<{ isFollowing: boolean; followersCount: number }>(`/api/users/${userId}/follow`, {
      method: 'POST',
    }),
  unfollowUser: (userId: string) =>
    requestJson<{ isFollowing: boolean; followersCount: number }>(`/api/users/${userId}/follow`, {
      method: 'DELETE',
    }),

  getFeed: (params: { tab: 'all' | 'following'; q?: string; cursor?: string | null; limit?: number }) => {
    const qs = new URLSearchParams({ tab: params.tab, limit: String(params.limit ?? 20) })
    if (params.q?.trim()) qs.set('q', params.q.trim())
    if (params.cursor) qs.set('cursor', params.cursor)
    return requestJson<PaginatedResponse<PostItem>>(`/api/posts?${qs.toString()}`)
  },
  getPost: (postId: string) => requestJson<{ post: PostItem; cached?: boolean }>(`/api/posts/${postId}`),
  createPost: (payload: {
    content: string
    images: Array<{ objectKey: string; url: string }>
  }) =>
    requestJson<{ post: PostItem }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePost: (postId: string) =>
    requestJson<{ ok: boolean }>(`/api/posts/${postId}`, { method: 'DELETE' }),
  likePost: (postId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/posts/${postId}/like`, {
      method: 'POST',
    }),
  unlikePost: (postId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/posts/${postId}/like`, {
      method: 'DELETE',
    }),
  starPost: (postId: string) =>
    requestJson<{ starCount: number; isStarred: boolean }>(`/api/posts/${postId}/star`, {
      method: 'POST',
    }),
  unstarPost: (postId: string) =>
    requestJson<{ starCount: number; isStarred: boolean }>(`/api/posts/${postId}/star`, {
      method: 'DELETE',
    }),

  getComments: (postId: string, cursor?: string | null) =>
    requestJson<PaginatedResponse<CommentItem>>(
      `/api/posts/${postId}/comments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  getCommentReplies: (commentId: string, cursor?: string | null) =>
    requestJson<PaginatedResponse<CommentItem>>(
      `/api/comments/${commentId}/replies${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  createComment: (
    postId: string,
    payload: { content: string; parentId?: string; replyToUserId?: string },
  ) =>
    requestJson<{ comment: CommentItem }>(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  likeComment: (commentId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/comments/${commentId}/like`, {
      method: 'POST',
    }),
  unlikeComment: (commentId: string) =>
    requestJson<{ likeCount: number; isLiked: boolean }>(`/api/comments/${commentId}/like`, {
      method: 'DELETE',
    }),
  deleteComment: (commentId: string) =>
    requestJson<{ ok: boolean }>(`/api/comments/${commentId}`, { method: 'DELETE' }),

  presignUpload: (mimeType: string, sizeBytes: number) =>
    requestJson<PresignResponse>('/api/uploads/presign', {
      method: 'POST',
      body: JSON.stringify({ mimeType, sizeBytes }),
    }),
}

export async function uploadPhotoFile(file: File): Promise<{ objectKey: string; url: string }> {
  const presign = await api.presignUpload(file.type, file.size)
  const putRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  if (!putRes.ok) {
    throw new Error('Failed to upload photo to storage.')
  }
  return { objectKey: presign.objectKey, url: presign.publicUrl }
}
