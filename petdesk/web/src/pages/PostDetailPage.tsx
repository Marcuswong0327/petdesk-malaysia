import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { api, type CommentItem as CommentDto } from '../lib/api'
import { formatRelativeTime } from '../lib/time'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PhotoGrid } from '../components/Feed/PhotoGrid'
import { CommentItem } from '../components/Post/CommentItem'

interface ReplyTarget {
  parentId: string
  replyToUserId: string
  replyToName: string
}

export function PostDetailPage() {
  const { postId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()

  const inputRef = useRef<HTMLInputElement | null>(null)
  const commentsSectionRef = useRef<HTMLElement | null>(null)

  const [commentText, setCommentText] = useState('')
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null)

  const postQuery = useQuery({
    queryKey: ['post', postId],
    queryFn: () => api.getPost(postId),
    enabled: Boolean(postId),
  })

  const commentsQuery = useInfiniteQuery({
    queryKey: ['post-comments', postId],
    queryFn: ({ pageParam }) => api.getComments(postId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(postId),
  })

  const invalidatePostState = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['post', postId] }),
      queryClient.invalidateQueries({ queryKey: ['post-comments', postId] }),
      queryClient.invalidateQueries({ queryKey: ['feed'] }),
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      queryClient.invalidateQueries({ queryKey: ['my-stars'] }),
    ])
  }

  const followMutation = useMutation({
    mutationFn: (payload: { authorId: string; isFollowing: boolean }) =>
      payload.isFollowing
        ? api.unfollowUser(payload.authorId)
        : api.followUser(payload.authorId),
    onSuccess: invalidatePostState,
  })

  const likePostMutation = useMutation({
    mutationFn: (isLiked: boolean) => (isLiked ? api.unlikePost(postId) : api.likePost(postId)),
    onSuccess: invalidatePostState,
  })

  const starPostMutation = useMutation({
    mutationFn: (isStarred: boolean) => (isStarred ? api.unstarPost(postId) : api.starPost(postId)),
    onSuccess: invalidatePostState,
  })

  const deletePostMutation = useMutation({
    mutationFn: () => api.deletePost(postId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['feed'] })
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      navigate('/feed', { replace: true })
    },
  })

  const createCommentMutation = useMutation({
    mutationFn: () =>
      api.createComment(postId, {
        content: commentText.trim(),
        parentId: replyTarget?.parentId,
        replyToUserId: replyTarget?.replyToUserId,
      }),
    onSuccess: async () => {
      setCommentText('')
      if (replyTarget) {
        await queryClient.invalidateQueries({
          queryKey: ['comment-replies', replyTarget.parentId],
        })
      }
      setReplyTarget(null)
      await invalidatePostState()
    },
  })

  const likeCommentMutation = useMutation({
    mutationFn: (comment: CommentDto) =>
      comment.isLiked ? api.unlikeComment(comment.id) : api.likeComment(comment.id),
    onSuccess: async (_, comment) => {
      await queryClient.invalidateQueries({ queryKey: ['post-comments', postId] })
      if (comment.parentId) {
        await queryClient.invalidateQueries({ queryKey: ['comment-replies', comment.parentId] })
      }
    },
  })

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => api.deleteComment(commentId),
    onSuccess: async () => {
      await invalidatePostState()
      await queryClient.invalidateQueries({ queryKey: ['comment-replies'] })
    },
  })

  const post = postQuery.data?.post
  const comments = commentsQuery.data?.pages.flatMap((p) => p.items) ?? []
  const isOwner = Boolean(post && user && post.authorId === user.id)

  const handleSubmitComment = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!commentText.trim() || createCommentMutation.isPending) return
    createCommentMutation.mutate()
  }

  return (
    <AppShell hideMobileNav>
      {/* Interface 2 Sticky Header: Back + Author + Follow Button */}
      <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center justify-between gap-3 border-b border-[var(--color-divider)] bg-white/95 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="motion-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg)] text-[var(--color-text)] hover:text-[var(--color-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {post && (
            <Link
              to={isOwner ? '/profile' : `/users/${post.authorId}`}
              className="group flex items-center gap-2.5 min-w-0 focus:outline-none"
            >
              <Avatar name={post.author.displayName} src={post.author.avatarUrl} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--color-text)] transition group-hover:text-[var(--color-primary)]">
                  {post.author.displayName}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {formatRelativeTime(post.createdAt)}
                </p>
              </div>
            </Link>
          )}
        </div>

        {post && !isOwner && (
          <button
            type="button"
            disabled={followMutation.isPending}
            onClick={() =>
              followMutation.mutate({
                authorId: post.authorId,
                isFollowing: post.isFollowingAuthor,
              })
            }
            className={`motion-press petdesk-pill inline-flex shrink-0 items-center gap-1.5 px-4 py-1.5 text-xs font-bold cursor-pointer ${
              post.isFollowingAuthor
                ? 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-red-300 hover:text-red-500'
                : 'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]'
            }`}
          >
            {post.isFollowingAuthor ? (
              <>
                <UserCheck className="h-3.5 w-3.5" />
                Following
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" />
                Follow
              </>
            )}
          </button>
        )}

        {post && isOwner && (
          <button
            type="button"
            disabled={deletePostMutation.isPending}
            onClick={() => deletePostMutation.mutate()}
            aria-label="Delete post"
            className="rounded-full p-2 text-[var(--color-text-muted)] hover:bg-red-50 hover:text-red-500 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </header>

      {postQuery.isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
        </div>
      ) : !post ? (
        <div className="petdesk-card p-8 text-center">
          <p className="font-heading text-base font-bold text-[var(--color-text)]">
            Post not found
          </p>
          <button
            type="button"
            onClick={() => navigate('/feed')}
            className="petdesk-pill mt-4 bg-[var(--color-primary)] px-5 py-2 text-sm font-bold text-white cursor-pointer"
          >
            Back to Community
          </button>
        </div>
      ) : (
        <div className="pb-24">
          {/* Post Body & Photos (clean — no period/banner clutter) */}
          <article className="petdesk-card p-5">
            {post.content && (
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--color-text)]">
                {post.content}
              </p>
            )}
            <PhotoGrid images={post.images} allowLightbox />
          </article>

          {/* Replies Section */}
          <section ref={commentsSectionRef} className="petdesk-card mt-4 p-5">
            <div className="flex items-center justify-between border-b border-[var(--color-divider)] pb-3">
              <h2 className="font-heading text-base font-bold text-[var(--color-text)]">
                Replies <span className="text-[var(--color-primary)]">{post.commentCount}</span>
              </h2>
            </div>

            {/* Inline Prompt Bar */}
            <button
              type="button"
              onClick={() => inputRef.current?.focus()}
              className="mt-4 flex w-full items-center gap-3 rounded-full bg-[var(--color-cream-soft)] px-3 py-2 text-left transition hover:bg-[var(--color-cream)]/60 cursor-pointer"
            >
              {user && <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />}
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                Write a friendly reply, help each other out...
              </span>
            </button>

            {/* Comments List */}
            <div className="mt-2">
              {commentsQuery.isLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
                </div>
              ) : comments.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--color-text-muted)]">
                  No replies yet. Start the conversation below!
                </p>
              ) : (
                comments.map((comment) => (
                  <CommentItem
                    key={comment.id}
                    comment={comment}
                    postAuthorId={post.authorId}
                    currentUserId={user?.id ?? ''}
                    onReplyClick={(target) => {
                      setReplyTarget(target)
                      inputRef.current?.focus()
                    }}
                    onToggleLike={(c) => likeCommentMutation.mutate(c)}
                    onDelete={(id) => deleteCommentMutation.mutate(id)}
                  />
                ))
              )}

              {commentsQuery.hasNextPage && (
                <div className="pt-3 text-center">
                  <button
                    type="button"
                    disabled={commentsQuery.isFetchingNextPage}
                    onClick={() => void commentsQuery.fetchNextPage()}
                    className="petdesk-pill border border-[var(--color-border)] px-5 py-1.5 text-xs font-semibold text-[var(--color-text)] cursor-pointer"
                  >
                    {commentsQuery.isFetchingNextPage ? 'Loading...' : 'Load more replies'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Sticky Bottom Action Bar: Reply input + Heart Like + Star Collection + Comment Count */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-divider)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:left-64">
            <div className="mx-auto max-w-3xl px-3 py-2.5 sm:px-6">
              {replyTarget && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-[var(--color-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-primary)]">
                  <span>Replying to @{replyTarget.replyToName}</span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label="Cancel reply"
                    className="cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-3">
                <form onSubmit={handleSubmitComment} className="flex flex-1 items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    maxLength={1000}
                    placeholder={
                      replyTarget
                        ? `Reply to @${replyTarget.replyToName}...`
                        : 'Write a friendly reply...'
                    }
                    className="petdesk-pill flex-1 bg-[var(--color-bg)] px-4 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                  {commentText.trim().length > 0 && (
                    <button
                      type="submit"
                      disabled={createCommentMutation.isPending}
                      aria-label="Send reply"
                      className="motion-press motion-pop flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                </form>

                {/* Heart Like */}
                <button
                  type="button"
                  onClick={() => likePostMutation.mutate(post.isLiked)}
                  aria-label="Like post"
                  className={`motion-press flex items-center gap-1 text-xs font-bold cursor-pointer ${
                    post.isLiked
                      ? 'text-[var(--color-like)]'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-like)]'
                  }`}
                >
                  <Heart
                    key={post.isLiked ? 'liked' : 'unliked'}
                    className={`h-5 w-5 ${post.isLiked ? 'motion-pop fill-current' : ''}`}
                  />
                  <span>{post.likeCount}</span>
                </button>

                {/* Star Collection */}
                <button
                  type="button"
                  onClick={() => starPostMutation.mutate(post.isStarred)}
                  aria-label="Collect post"
                  className={`motion-press flex items-center gap-1 text-xs font-bold cursor-pointer ${
                    post.isStarred
                      ? 'text-[var(--color-accent-dark)]'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-accent-dark)]'
                  }`}
                >
                  <Star
                    key={post.isStarred ? 'starred' : 'unstarred'}
                    className={`h-5 w-5 ${post.isStarred ? 'motion-pop fill-[var(--color-accent)] dark:fill-[var(--color-accent-dark)] text-[var(--color-accent-dark)]' : ''}`}
                  />
                  <span>{post.starCount}</span>
                </button>

                {/* Total Comments */}
                <button
                  type="button"
                  onClick={() =>
                    commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                  }
                  aria-label="Jump to comments"
                  className="motion-press flex items-center gap-1 text-xs font-bold text-[var(--color-text-muted)] hover:text-[var(--color-primary)] cursor-pointer"
                >
                  <MessageCircle className="h-5 w-5" />
                  <span>{post.commentCount}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
