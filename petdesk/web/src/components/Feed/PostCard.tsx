import { Link } from 'react-router-dom'
import { AlertCircle, Heart, Loader2, MessageCircle, RotateCw, Star, Trash2, X } from 'lucide-react'
import type { PostItem } from '../../lib/api'
import { formatRelativeTime } from '../../lib/time'
import { useLanguage } from '../../contexts/LanguageContext'
import { useUploadQueue } from '../../contexts/UploadQueueContext'
import { Avatar } from '../Common/Avatar'
import { PhotoGrid } from './PhotoGrid'

interface PostCardProps {
  post: PostItem
  currentUserId: string
  onToggleLike: (post: PostItem) => void
  onToggleStar: (post: PostItem) => void
  onDelete?: (postId: string) => void
}

export function PostCard({
  post,
  currentUserId,
  onToggleLike,
  onToggleStar,
  onDelete,
}: PostCardProps) {
  const { language, t } = useLanguage()
  const { retryUpload, dismissUpload } = useUploadQueue()
  const isOwner = post.authorId === currentUserId
  const authorProfileHref = isOwner ? '/profile' : `/users/${post.authorId}`
  const optimistic = post._optimistic
  const isUploading = optimistic?.status === 'uploading'
  const isFailed = optimistic?.status === 'failed'

  const bodyContent = (
    <>
      {post.content && (
        <p className="line-clamp-4 whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--color-text)]">
          {post.content}
        </p>
      )}
      <PhotoGrid images={post.images} />
    </>
  )

  return (
    <article
      className={`petdesk-card p-4 transition hover:shadow-md ${isUploading ? 'opacity-90' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <Link
          to={authorProfileHref}
          className="group flex items-center gap-3 min-w-0 focus:outline-none"
        >
          <Avatar name={post.author.displayName} src={post.author.avatarUrl} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--color-text)] transition group-hover:text-[var(--color-primary)]">
              {post.author.displayName}
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {isUploading ? t('post.postingNow') : formatRelativeTime(post.createdAt, language)}
            </p>
          </div>
        </Link>

        {isUploading ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-primary-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-primary)]">
            <Loader2 className="h-3 w-3 animate-spin" />
            {t('post.uploading')}
          </span>
        ) : isFailed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600">
            <AlertCircle className="h-3 w-3" />
            {t('post.failed')}
          </span>
        ) : (
          isOwner &&
          onDelete && (
            <button
              type="button"
              onClick={() => onDelete(post.id)}
              aria-label={t('post.deleteAria')}
              className="rounded-full p-1.5 text-[var(--color-text-muted)] transition hover:bg-red-50 hover:text-red-500 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {optimistic ? (
        <div className="mt-3 block">{bodyContent}</div>
      ) : (
        <Link to={`/posts/${post.id}`} className="mt-3 block focus:outline-none">
          {bodyContent}
        </Link>
      )}

      {isFailed && optimistic ? (
        <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
          <span className="min-w-0 truncate font-semibold">
            {optimistic.error || t('post.couldNotPublish')}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => retryUpload(optimistic.tempId)}
              className="motion-press petdesk-pill inline-flex items-center gap-1 bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer"
            >
              <RotateCw className="h-3 w-3" />
              {t('common.retry')}
            </button>
            <button
              type="button"
              onClick={() => dismissUpload(optimistic.tempId)}
              aria-label={t('post.dismissFailedUploadAria')}
              className="motion-press rounded-full p-1 text-red-500 hover:bg-red-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3.5 flex items-center justify-end gap-5 border-t border-[var(--color-divider)] pt-3 text-xs font-semibold text-[var(--color-text-muted)]">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => onToggleLike(post)}
            className={`motion-press flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${
              post.isLiked ? 'text-[var(--color-like)]' : 'hover:text-[var(--color-like)]'
            }`}
          >
            <Heart
              key={post.isLiked ? 'liked' : 'unliked'}
              className={`h-4 w-4 ${post.isLiked ? 'motion-pop fill-current' : ''}`}
            />
            <span>{post.likeCount}</span>
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => onToggleStar(post)}
            className={`motion-press flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${
              post.isStarred ? 'text-[var(--color-accent-dark)]' : 'hover:text-[var(--color-accent-dark)]'
            }`}
          >
            <Star
              key={post.isStarred ? 'starred' : 'unstarred'}
              className={`h-4 w-4 ${post.isStarred ? 'motion-pop fill-[var(--color-accent)] dark:fill-[var(--color-accent-dark)] text-[var(--color-accent-dark)]' : ''}`}
            />
            <span>{post.starCount}</span>
          </button>

          {isUploading ? (
            <span className="flex items-center gap-1.5 opacity-50">
              <MessageCircle className="h-4 w-4" />
              <span>{post.commentCount}</span>
            </span>
          ) : (
            <Link
              to={`/posts/${post.id}`}
              className="motion-press flex items-center gap-1.5 hover:text-[var(--color-primary)]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{post.commentCount}</span>
            </Link>
          )}
        </div>
      )}
    </article>
  )
}
