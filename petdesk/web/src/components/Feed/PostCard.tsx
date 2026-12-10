import { Link } from 'react-router-dom'
import { Heart, MessageCircle, Star, Trash2 } from 'lucide-react'
import type { PostItem } from '../../lib/api'
import { formatRelativeTime } from '../../lib/time'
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
  const isOwner = post.authorId === currentUserId
  const authorProfileHref = isOwner ? '/profile' : `/users/${post.authorId}`

  return (
    <article className="petdesk-card p-4 transition hover:shadow-md">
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
              {formatRelativeTime(post.createdAt)}
            </p>
          </div>
        </Link>

        {isOwner && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(post.id)}
            aria-label="Delete post"
            className="rounded-full p-1.5 text-[var(--color-text-muted)] transition hover:bg-red-50 hover:text-red-500 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <Link to={`/posts/${post.id}`} className="mt-3 block focus:outline-none">
        {post.content && (
          <p className="line-clamp-4 whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--color-text)]">
            {post.content}
          </p>
        )}
        <PhotoGrid images={post.images} />
      </Link>

      <div className="mt-3.5 flex items-center justify-end gap-5 border-t border-[var(--color-divider)] pt-3 text-xs font-semibold text-[var(--color-text-muted)]">
        <button
          type="button"
          onClick={() => onToggleLike(post)}
          className={`motion-press flex items-center gap-1.5 cursor-pointer ${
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
          onClick={() => onToggleStar(post)}
          className={`motion-press flex items-center gap-1.5 cursor-pointer ${
            post.isStarred ? 'text-[var(--color-accent-dark)]' : 'hover:text-[var(--color-accent-dark)]'
          }`}
        >
          <Star
            key={post.isStarred ? 'starred' : 'unstarred'}
            className={`h-4 w-4 ${post.isStarred ? 'motion-pop fill-[var(--color-accent)] dark:fill-[var(--color-accent-dark)] text-[var(--color-accent-dark)]' : ''}`}
          />
          <span>{post.starCount}</span>
        </button>

        <Link
          to={`/posts/${post.id}`}
          className="motion-press flex items-center gap-1.5 hover:text-[var(--color-primary)]"
        >
          <MessageCircle className="h-4 w-4" />
          <span>{post.commentCount}</span>
        </Link>
      </div>
    </article>
  )
}
