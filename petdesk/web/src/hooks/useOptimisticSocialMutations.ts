import { useCallback } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type PostItem } from '../lib/api'
import { notifyRewardEarned } from '../lib/rewardToast'
import { sharedToggleQueue } from '../lib/latestIntentQueue'
import {
  patchAuthMe,
  patchAuthorFollowAcrossCaches,
  patchAuthorLikesAndCollectionsAcrossCaches,
  patchPostAcrossCaches,
  removePostAcrossCaches,
  restoreQueryCaches,
  snapshotQueryCaches,
  upsertPostInMyStars,
  type QuerySnapshot,
} from '../lib/optimisticCache'
import { useToast } from '../contexts/ToastContext'
import { useLanguage } from '../contexts/LanguageContext'

export function useOptimisticSocialMutations() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useLanguage()

  const toggleLike = useCallback(
    (post: PostItem) => {
      if (post._optimistic) return
      const nextLiked = !post.isLiked
      const optimisticLikeCount = Math.max(0, post.likeCount + (nextLiked ? 1 : -1))
      const key = `post:${post.id}:like`

      void queryClient.cancelQueries({ queryKey: ['auth', 'me'] })
      void queryClient.cancelQueries({ queryKey: ['profile', 'me'] })
      void queryClient.cancelQueries({ queryKey: ['user-profile', post.authorId] })

      // Capture baseline before mutating cache (queue ignores snapshots after the first tap of a burst)
      const baseline = snapshotQueryCaches(queryClient, [
        ['feed'],
        ['my-posts'],
        ['my-stars'],
        ['user-posts'],
        ['post', post.id],
        ['user-profile', post.authorId],
        ['auth', 'me'],
      ])

      patchPostAcrossCaches(queryClient, post.id, (p) => ({
        ...p,
        isLiked: nextLiked,
        likeCount: Math.max(0, p.likeCount + (nextLiked ? 1 : -1)),
      }))
      patchAuthorLikesAndCollectionsAcrossCaches(queryClient, post.authorId, nextLiked ? 1 : -1)

      sharedToggleQueue.enqueue(
        key,
        nextLiked,
        (desired) => (desired ? api.likePost(post.id) : api.unlikePost(post.id)),
        {
          captureBaseline: () => baseline,
          onReconcile: (res) => {
            patchPostAcrossCaches(queryClient, post.id, (p) => ({
              ...p,
              isLiked: res.isLiked,
              likeCount: res.likeCount,
            }))
            const countDiff = res.likeCount - optimisticLikeCount
            if (countDiff !== 0) {
              patchAuthorLikesAndCollectionsAcrossCaches(queryClient, post.authorId, countDiff)
            }
            void queryClient.invalidateQueries({
              queryKey: ['user-profile', post.authorId],
              refetchType: 'active',
            })
            void queryClient.invalidateQueries({
              queryKey: ['profile', 'me'],
              refetchType: 'active',
            })
            if ('starterPointsAwarded' in res && typeof res.starterPointsAwarded === 'number') {
              notifyRewardEarned({
                starterPointsAwarded: res.starterPointsAwarded,
                showToast,
                queryClient,
              })
            }
          },
          onError: (_err, _failedState, snap) => {
            restoreQueryCaches(queryClient, snap)
            showToast(t('toast.likeFailed'))
          },
        },
      )
    },
    [queryClient, showToast, t],
  )

  const toggleStar = useCallback(
    (post: PostItem) => {
      if (post._optimistic) return
      const nextStarred = !post.isStarred
      const optimisticStarCount = Math.max(0, post.starCount + (nextStarred ? 1 : -1))
      const key = `post:${post.id}:star`

      void queryClient.cancelQueries({ queryKey: ['auth', 'me'] })
      void queryClient.cancelQueries({ queryKey: ['profile', 'me'] })
      void queryClient.cancelQueries({ queryKey: ['user-profile', post.authorId] })

      const baseline = snapshotQueryCaches(queryClient, [
        ['feed'],
        ['my-posts'],
        ['my-stars'],
        ['user-posts'],
        ['post', post.id],
        ['user-profile', post.authorId],
        ['auth', 'me'],
      ])

      const optimisticPost: PostItem = {
        ...post,
        isStarred: nextStarred,
        starCount: optimisticStarCount,
      }

      patchPostAcrossCaches(queryClient, post.id, (p) => ({
        ...p,
        isStarred: nextStarred,
        starCount: Math.max(0, p.starCount + (nextStarred ? 1 : -1)),
      }))
      upsertPostInMyStars(queryClient, optimisticPost, nextStarred)
      patchAuthorLikesAndCollectionsAcrossCaches(queryClient, post.authorId, nextStarred ? 1 : -1)
      patchAuthMe(queryClient, (me) => ({
        ...me,
        savedCount: Math.max(0, (me.savedCount ?? 0) + (nextStarred ? 1 : -1)),
      }))

      sharedToggleQueue.enqueue(
        key,
        nextStarred,
        (desired) => (desired ? api.starPost(post.id) : api.unstarPost(post.id)),
        {
          captureBaseline: () => baseline,
          onReconcile: (res) => {
            patchPostAcrossCaches(queryClient, post.id, (p) => ({
              ...p,
              isStarred: res.isStarred,
              starCount: res.starCount,
            }))
            const countDiff = res.starCount - optimisticStarCount
            if (countDiff !== 0) {
              patchAuthorLikesAndCollectionsAcrossCaches(queryClient, post.authorId, countDiff)
            }
            void queryClient.invalidateQueries({
              queryKey: ['user-profile', post.authorId],
              refetchType: 'active',
            })
            void queryClient.invalidateQueries({
              queryKey: ['profile', 'me'],
              refetchType: 'active',
            })
          },
          onError: (_err, _failedState, snap) => {
            restoreQueryCaches(queryClient, snap)
            showToast(t('toast.starFailed'))
          },
        },
      )
    },
    [queryClient, showToast, t],
  )

  const toggleFollow = useCallback(
    (authorId: string, currentIsFollowing: boolean) => {
      const nextFollowing = !currentIsFollowing
      const key = `user:${authorId}:follow`

      void queryClient.cancelQueries({ queryKey: ['auth', 'me'] })
      void queryClient.cancelQueries({ queryKey: ['profile', 'me'] })
      void queryClient.cancelQueries({ queryKey: ['user-profile', authorId] })

      const baseline = snapshotQueryCaches(queryClient, [
        ['feed'],
        ['my-stars'],
        ['post'],
        ['user-profile', authorId],
        ['user-posts', authorId],
        ['auth', 'me'],
      ])

      patchAuthorFollowAcrossCaches(queryClient, authorId, nextFollowing, {
        followingDelta: nextFollowing ? 1 : -1,
      })

      sharedToggleQueue.enqueue(
        key,
        nextFollowing,
        (desired) => (desired ? api.followUser(authorId) : api.unfollowUser(authorId)),
        {
          captureBaseline: () => baseline,
          onReconcile: (res) => {
            patchAuthorFollowAcrossCaches(queryClient, authorId, res.isFollowing, {
              followersCount: res.followersCount,
              followingCount: res.followingCount,
            })
            void queryClient.invalidateQueries({
              queryKey: ['feed', 'following'],
              refetchType: 'none',
            })
          },
          onError: (_err, _failedState, snap) => {
            restoreQueryCaches(queryClient, snap)
            showToast(t('toast.followFailed'))
          },
        },
      )
    },
    [queryClient, showToast, t],
  )

  const deletePostMutation = useMutation<
    { ok: boolean },
    Error,
    { postId: string; onOptimisticDone?: () => void },
    { snapshot: QuerySnapshot }
  >({
    mutationFn: ({ postId }) => api.deletePost(postId),
    onMutate: async ({ postId, onOptimisticDone }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['auth', 'me'] }),
        queryClient.cancelQueries({ queryKey: ['profile', 'me'] }),
      ])
      const snapshot = snapshotQueryCaches(queryClient, [
        ['feed'],
        ['my-posts'],
        ['my-stars'],
        ['user-posts'],
        ['post', postId],
        ['auth', 'me'],
      ])
      removePostAcrossCaches(queryClient, postId)
      patchAuthMe(queryClient, (me) => ({
        ...me,
        postsCount: Math.max(0, me.postsCount - 1),
      }))
      onOptimisticDone?.()
      return { snapshot }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] })
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshot) {
        restoreQueryCaches(queryClient, ctx.snapshot)
      }
      showToast(t('toast.postDeleteFailed'))
    },
  })

  const deletePost = useCallback(
    (postId: string, options?: { onOptimisticDone?: () => void }) => {
      deletePostMutation.mutate({ postId, onOptimisticDone: options?.onOptimisticDone })
    },
    [deletePostMutation],
  )

  return {
    toggleLike,
    toggleStar,
    toggleFollow,
    deletePost,
    isDeletingPost: deletePostMutation.isPending,
  }
}
