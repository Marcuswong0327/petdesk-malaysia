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
import { useLanguage } from '../contexts/LanguageContext'
import { useToast } from '../contexts/ToastContext'
import { api, type CommentItem as CommentDto } from '../lib/api'
import { notifyRewardEarned } from '../lib/rewardToast'
import { sharedToggleQueue } from '../lib/latestIntentQueue'
import {
  insertCommentIntoCaches,
  patchCommentAcrossCaches,
  patchPostAcrossCaches,
  removeCommentFromCaches,
  replaceCommentInCaches,
  restoreQueryCaches,
  snapshotQueryCaches,
  type QuerySnapshot,
} from '../lib/optimisticCache'
import { useOptimisticSocialMutations } from '../hooks/useOptimisticSocialMutations'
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
  const { language, t } = useLanguage()
  const { showToast } = useToast()
  const { toggleLike, toggleStar, toggleFollow, deletePost, isDeletingPost } =
    useOptimisticSocialMutations()

  const inputRef = useRef<HTMLInputElement | null>(null)
  const commentsSectionRef = useRef<HTMLElement | null>(null)

  const [commentText, setCommentText] = useState('')
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null)

  const postQuery = useQuery({
    queryKey: ['post', postId],
    queryFn: () => api.getPost(postId),
    enabled: Boolean(postId),
    refetchInterval: 25_000,
  })

  const commentsQuery = useInfiniteQuery({
    queryKey: ['post-comments', postId],
    queryFn: ({ pageParam }) => api.getComments(postId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(postId),
    refetchInterval: (query) => {
      const pages = query.state.data?.pages ?? []
      if (pages.length > 1) return false
      const hasOptimistic = pages.some((page) =>
        page.items.some((item) => item.id.startsWith('optimistic-')),
      )
      return hasOptimistic ? false : 25_000
    },
  })

  const createCommentMutation = useMutation<
    {
      comment: CommentDto
      starterPointsAwarded?: number
      rewardEarned?: import('../lib/api').RewardEarnedSummary | null
    },
    Error,
    { content: string; target: ReplyTarget | null },
    { snapshot: QuerySnapshot; tempId: string; prevText: string; prevTarget: ReplyTarget | null }
  >({
    mutationFn: ({ content, target }) =>
      api.createComment(postId, {
        content,
        parentId: target?.parentId,
        replyToUserId: target?.replyToUserId,
      }),
    onMutate: async ({ content, target }) => {
      const snapshot = snapshotQueryCaches(queryClient, [
        ['post', postId],
        ['post-comments', postId],
        ['comment-replies'],
        ['feed'],
        ['my-posts'],
        ['my-stars'],
        ['user-posts'],
      ])
      const tempId = `optimistic-comment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const prevText = content
      const prevTarget = target

      setCommentText('')
      setReplyTarget(null)

      if (user) {
        const tempComment: CommentDto = {
          id: tempId,
          postId,
          authorId: user.id,
          parentId: target?.parentId ?? null,
          replyToUserId: target?.replyToUserId ?? null,
          content,
          likeCount: 0,
          replyCount: 0,
          createdAt: new Date().toISOString(),
          author: {
            id: user.id,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
          },
          replyToUser: target
            ? { id: target.replyToUserId, displayName: target.replyToName, avatarUrl: null }
            : null,
          isLiked: false,
          repliesPreview: [],
        }
        insertCommentIntoCaches(queryClient, postId, tempComment)
        patchPostAcrossCaches(queryClient, postId, (p) => ({
          ...p,
          commentCount: p.commentCount + 1,
        }))
      }

      return { snapshot, tempId, prevText, prevTarget }
    },
    onSuccess: ({ comment, rewardEarned, starterPointsAwarded }, _vars, ctx) => {
      if (ctx) {
        replaceCommentInCaches(queryClient, postId, ctx.tempId, comment)
      }
      notifyRewardEarned({
        reward: rewardEarned,
        starterPointsAwarded,
        showToast,
        queryClient,
      })
    },
    onError: (err, _vars, ctx) => {
      if (ctx) {
        restoreQueryCaches(queryClient, ctx.snapshot)
        setCommentText(ctx.prevText)
        setReplyTarget(ctx.prevTarget)
      }
      showToast(err instanceof Error ? err.message : t('toast.replyPostFailed'))
    },
  })

  const handleToggleCommentLike = (comment: CommentDto) => {
    if (comment.id.startsWith('optimistic-')) return
    const nextLiked = !comment.isLiked
    const key = `comment:${comment.id}:like`
    const baseline = snapshotQueryCaches(queryClient, [
      ['post-comments', postId],
      ['comment-replies'],
    ])

    patchCommentAcrossCaches(queryClient, postId, comment.id, (c) => ({
      ...c,
      isLiked: nextLiked,
      likeCount: Math.max(0, c.likeCount + (nextLiked ? 1 : -1)),
    }))

    sharedToggleQueue.enqueue(
      key,
      nextLiked,
      (desired) => (desired ? api.likeComment(comment.id) : api.unlikeComment(comment.id)),
      {
        captureBaseline: () => baseline,
        onReconcile: (res) => {
          patchCommentAcrossCaches(queryClient, postId, comment.id, (c) => ({
            ...c,
            isLiked: res.isLiked,
            likeCount: res.likeCount,
          }))
        },
        onError: (_err, _state, snap) => {
          restoreQueryCaches(queryClient, snap)
          showToast(t('toast.commentLikeFailed'))
        },
      },
    )
  }

  const deleteCommentMutation = useMutation<
    { ok: boolean },
    Error,
    string,
    { snapshot: QuerySnapshot }
  >({
    mutationFn: (commentId: string) => api.deleteComment(commentId),
    onMutate: async (commentId) => {
      const snapshot = snapshotQueryCaches(queryClient, [
        ['post', postId],
        ['post-comments', postId],
        ['comment-replies'],
        ['feed'],
        ['my-posts'],
        ['my-stars'],
        ['user-posts'],
      ])
      const { removed } = removeCommentFromCaches(queryClient, postId, commentId)
      if (removed) {
        patchPostAcrossCaches(queryClient, postId, (p) => ({
          ...p,
          commentCount: Math.max(0, p.commentCount - 1),
        }))
      }
      return { snapshot }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.snapshot) {
        restoreQueryCaches(queryClient, ctx.snapshot)
      }
      showToast(t('toast.replyDeleteFailed'))
    },
  })

  const post = postQuery.data?.post
  const comments = commentsQuery.data?.pages.flatMap((p) => p.items) ?? []
  const isOwner = Boolean(post && user && post.authorId === user.id)

  const handleSubmitComment = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = commentText.trim()
    if (!trimmed) return
    createCommentMutation.mutate({ content: trimmed, target: replyTarget })
  }

  return (
    <AppShell hideMobileNav>
      {/* Interface 2 Sticky Header: Back + Author + Follow Button */}
      <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center justify-between gap-3 border-b border-[var(--color-divider)] bg-white/95 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={t('common.back')}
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
                  {formatRelativeTime(post.createdAt, language)}
                </p>
              </div>
            </Link>
          )}
        </div>

        {post && !isOwner && (
          <button
            type="button"
            onClick={() => toggleFollow(post.authorId, post.isFollowingAuthor)}
            className={`motion-press petdesk-pill inline-flex shrink-0 items-center gap-1.5 px-4 py-1.5 text-xs font-bold cursor-pointer ${
              post.isFollowingAuthor
                ? 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)] hover:border-red-300 hover:text-red-500'
                : 'bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]'
            }`}
          >
            {post.isFollowingAuthor ? (
              <>
                <UserCheck className="h-3.5 w-3.5" />
                {t('userProfile.following')}
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" />
                {t('userProfile.follow')}
              </>
            )}
          </button>
        )}

        {post && isOwner && (
          <button
            type="button"
            disabled={isDeletingPost}
            onClick={() =>
              deletePost(postId, {
                onOptimisticDone: () => navigate('/feed', { replace: true }),
              })
            }
            aria-label={t('post.deleteAria')}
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
            {t('post.notFound')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/feed')}
            className="petdesk-pill mt-4 bg-[var(--color-primary)] px-5 py-2 text-sm font-bold text-white cursor-pointer"
          >
            {t('userProfile.backToCommunity')}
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
                {t('post.repliesHeading')}{' '}
                <span className="text-[var(--color-primary)]">{post.commentCount}</span>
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
                {t('post.replyPromptBar')}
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
                  {t('post.noRepliesYet')}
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
                    onToggleLike={handleToggleCommentLike}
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
                    {commentsQuery.isFetchingNextPage
                      ? t('common.loading')
                      : t('post.loadMoreReplies')}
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
                  <span>{t('post.replyingTo', { name: replyTarget.replyToName })}</span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label={t('post.cancelReplyAria')}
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
                        ? t('post.replyToPlaceholder', { name: replyTarget.replyToName })
                        : t('post.replyPlaceholder')
                    }
                    className="petdesk-pill flex-1 bg-[var(--color-bg)] px-4 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  />
                  {commentText.trim().length > 0 && (
                    <button
                      type="submit"
                      disabled={createCommentMutation.isPending}
                      aria-label={t('post.sendReplyAria')}
                      className="motion-press motion-pop flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                </form>

                {/* Heart Like */}
                <button
                  type="button"
                  onClick={() => toggleLike(post)}
                  aria-label={t('post.likePostAria')}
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
                  onClick={() => toggleStar(post)}
                  aria-label={t('post.collectPostAria')}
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
                  aria-label={t('post.jumpToCommentsAria')}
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
