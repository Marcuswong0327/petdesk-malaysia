import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Heart, Trash2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { api, type CommentItem as CommentDto } from '../../lib/api'
import { formatRelativeTime } from '../../lib/time'
import { useLanguage } from '../../contexts/LanguageContext'
import { Avatar } from '../Common/Avatar'

interface CommentItemProps {
  comment: CommentDto
  postAuthorId: string
  currentUserId: string
  onReplyClick: (target: { parentId: string; replyToUserId: string; replyToName: string }) => void
  onToggleLike: (comment: CommentDto) => void
  onDelete: (commentId: string) => void
}

export function CommentItem({
  comment,
  postAuthorId,
  currentUserId,
  onReplyClick,
  onToggleLike,
  onDelete,
}: CommentItemProps) {
  const { language, t } = useLanguage()
  const [expanded, setExpanded] = useState(false)

  const expandedRepliesQuery = useQuery({
    queryKey: ['comment-replies', comment.id],
    queryFn: () => api.getCommentReplies(comment.id),
    enabled: expanded,
    staleTime: 30_000,
  })

  const replies = expanded
    ? (expandedRepliesQuery.data?.items ?? comment.repliesPreview ?? [])
    : (comment.repliesPreview ?? [])

  const remainingReplies = Math.max(0, comment.replyCount - (comment.repliesPreview?.length ?? 0))

  const commentProfileHref =
    comment.authorId === currentUserId ? '/profile' : `/users/${comment.authorId}`

  return (
    <div className="border-b border-[var(--color-divider)] py-4 last:border-b-0">
      <div className="flex gap-3">
        <Link to={commentProfileHref} className="shrink-0">
          <Avatar name={comment.author.displayName} src={comment.author.avatarUrl} size="sm" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                to={commentProfileHref}
                className="truncate text-sm font-bold text-[var(--color-text)] hover:text-[var(--color-primary)]"
              >
                {comment.author.displayName}
              </Link>
              {comment.authorId === postAuthorId && (
                <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                  {t('comment.authorBadge')}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onToggleLike(comment)}
              className={`flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
                comment.isLiked
                  ? 'text-[var(--color-like)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-like)]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${comment.isLiked ? 'fill-current' : ''}`} />
              <span>{comment.likeCount}</span>
            </button>
          </div>

          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text)]">
            {comment.content}
          </p>

          <div className="mt-1.5 flex items-center gap-4 text-xs text-[var(--color-text-muted)]">
            <span>{formatRelativeTime(comment.createdAt, language)}</span>
            <button
              type="button"
              onClick={() =>
                onReplyClick({
                  parentId: comment.id,
                  replyToUserId: comment.authorId,
                  replyToName: comment.author.displayName,
                })
              }
              className="font-semibold text-[var(--color-text-soft)] hover:text-[var(--color-primary)] cursor-pointer"
            >
              {t('comment.reply')}
            </button>
            {comment.authorId === currentUserId && (
              <button
                type="button"
                onClick={() => onDelete(comment.id)}
                className="flex items-center gap-1 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                {t('common.delete')}
              </button>
            )}
          </div>

          {/* 1-Level Nested Replies */}
          {replies.length > 0 && (
            <div className="mt-3 space-y-3 rounded-xl bg-[var(--color-bg)] p-3">
              {replies.map((reply) => {
                const replyProfileHref =
                  reply.authorId === currentUserId ? '/profile' : `/users/${reply.authorId}`
                return (
                  <div key={reply.id} className="flex gap-2.5">
                    <Link to={replyProfileHref} className="shrink-0">
                      <Avatar name={reply.author.displayName} src={reply.author.avatarUrl} size="sm" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Link
                            to={replyProfileHref}
                            className="truncate text-xs font-bold text-[var(--color-text)] hover:text-[var(--color-primary)]"
                          >
                            {reply.author.displayName}
                          </Link>
                          {reply.authorId === postAuthorId && (
                            <span className="rounded-full bg-[var(--color-primary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                              {t('comment.authorBadge')}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleLike(reply)}
                          className={`flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                            reply.isLiked
                              ? 'text-[var(--color-like)]'
                              : 'text-[var(--color-text-muted)] hover:text-[var(--color-like)]'
                          }`}
                        >
                          <Heart className={`h-3 w-3 ${reply.isLiked ? 'fill-current' : ''}`} />
                          <span>{reply.likeCount}</span>
                        </button>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--color-text)]">
                        {reply.replyToUser && (
                          <Link
                            to={
                              reply.replyToUser.id === currentUserId
                                ? '/profile'
                                : `/users/${reply.replyToUser.id}`
                            }
                            className="mr-1 font-semibold text-[var(--color-primary)] hover:underline"
                          >
                            @{reply.replyToUser.displayName}
                          </Link>
                        )}
                        {reply.content}
                      </p>
                      <div className="mt-1 flex items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
                        <span>{formatRelativeTime(reply.createdAt, language)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onReplyClick({
                              parentId: comment.id,
                              replyToUserId: reply.authorId,
                              replyToName: reply.author.displayName,
                            })
                          }
                          className="font-semibold hover:text-[var(--color-primary)] cursor-pointer"
                        >
                          {t('comment.reply')}
                        </button>
                        {reply.authorId === currentUserId && (
                          <button
                            type="button"
                            onClick={() => onDelete(reply.id)}
                            className="hover:text-red-500 cursor-pointer"
                          >
                            {t('common.delete')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}

              {remainingReplies > 0 && !expanded && (
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className="flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  {remainingReplies === 1
                    ? t('comment.viewOneMoreReply')
                    : t('comment.viewMoreReplies', { count: remainingReplies })}
                </button>
              )}

              {expanded && comment.replyCount > 2 && (
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="flex items-center gap-1 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  {t('comment.hideExtraReplies')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
