import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  api,
  uploadPhotoFiles,
  type CareLogItem,
  type GalleryPhotoItem,
  type PostItem,
} from '../lib/api'
import { preloadImageUrl } from '../lib/imageCompression'
import { notifyRewardEarned } from '../lib/rewardToast'
import { toMonthKeyFromDateInput } from '../lib/galleryUtils'
import {
  insertGalleryPhotosOptimistically,
  patchAuthMe,
  patchGalleryCache,
  patchPostAcrossCaches,
  prependPostToFeedAndMyPosts,
  removeCareLogFromCalendarCaches,
  removePostAcrossCaches,
  replacePostAcrossCaches,
  sortGalleryPhotosDesc,
  upsertCareLogInCalendarCaches,
} from '../lib/optimisticCache'
import { useToast } from './ToastContext'
import { useLanguage } from './LanguageContext'

export interface EnqueuePostUploadInput {
  content: string
  files: File[]
  previewUrls: string[]
  author: {
    id: string
    displayName: string
    avatarUrl: string | null
  }
}

export interface EnqueueGalleryUploadInput {
  petId: string
  takenAt: string
  caption: string | null
  files: File[]
  previewUrls: string[]
}

export interface EnqueueCareLogUploadInput {
  categoryKey: string
  customTypeId: string | null
  categoryLabel: string
  petId: string
  pet: { id: string; name: string; species: string; avatarUrl?: string | null }
  loggedAt: string
  note: string | null
  file: File | null
  previewUrl: string | null
}

type StoredJob =
  | { kind: 'post'; tempId: string; input: EnqueuePostUploadInput }
  | { kind: 'gallery'; tempId: string; monthKey: string; input: EnqueueGalleryUploadInput }
  | { kind: 'care-log'; tempId: string; input: EnqueueCareLogUploadInput }

interface UploadQueueContextValue {
  enqueuePostUpload: (input: EnqueuePostUploadInput) => string
  enqueueGalleryUpload: (input: EnqueueGalleryUploadInput) => string
  enqueueCareLogUpload: (input: EnqueueCareLogUploadInput) => string
  retryUpload: (tempId: string) => void
  dismissUpload: (tempId: string) => void
}

const UploadQueueContext = createContext<UploadQueueContextValue | null>(null)

let activePendingUploadCount = 0

export function hasPendingUploads(): boolean {
  return activePendingUploadCount > 0
}

function makeTempId(prefix: string): string {
  return `optimistic-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function revokeAll(urls: Array<string | null | undefined>) {
  for (const url of urls) {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url)
    }
  }
}

export function UploadQueueProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useLanguage()
  const jobsRef = useRef<Map<string, StoredJob>>(new Map())

  const registerJob = useCallback((tempId: string, job: StoredJob) => {
    if (!jobsRef.current.has(tempId)) {
      activePendingUploadCount += 1
    }
    jobsRef.current.set(tempId, job)
  }, [])

  const unregisterJob = useCallback((tempId: string) => {
    if (jobsRef.current.delete(tempId)) {
      activePendingUploadCount = Math.max(0, activePendingUploadCount - 1)
    }
  }, [])

  useEffect(() => {
    const jobs = jobsRef.current
    return () => {
      if (jobs.size > 0) {
        activePendingUploadCount = Math.max(0, activePendingUploadCount - jobs.size)
        jobs.clear()
      }
    }
  }, [])

  const runPostJob = useCallback(
    async (job: Extract<StoredJob, { kind: 'post' }>) => {
      const { tempId, input } = job
      try {
        const uploadedImages =
          input.files.length > 0 ? await uploadPhotoFiles(input.files, 'posts') : []
        const { post, rewardEarned, starterPointsAwarded } = await api.createPost({
          content: input.content,
          images: uploadedImages,
        })

        // If user dismissed while in flight, clean up without re-adding
        if (!jobsRef.current.has(tempId)) {
          revokeAll(input.previewUrls)
          return
        }

        await Promise.all(post.images.map((img) => preloadImageUrl(img.url)))
        replacePostAcrossCaches(queryClient, tempId, post)
        revokeAll(input.previewUrls)
        unregisterJob(tempId)

        notifyRewardEarned({
          reward: rewardEarned,
          starterPointsAwarded,
          showToast,
          queryClient,
        })

        // Mark secondary feed tabs stale without forcing an immediate refetch flash
        void queryClient.invalidateQueries({
          queryKey: ['feed'],
          refetchType: 'none',
        })
      } catch (err) {
        if (!jobsRef.current.has(tempId)) {
          revokeAll(input.previewUrls)
          return
        }
        const message = err instanceof Error ? err.message : 'Could not publish post'
        patchPostAcrossCaches(queryClient, tempId, (existing) => ({
          ...existing,
          _optimistic: { tempId, status: 'failed', error: message },
        }))
        showToast({ message: `${t('toast.postPublishFailed')} (${message})`, tone: 'error' })
      }
    },
    [queryClient, showToast, t, unregisterJob],
  )

  const runGalleryJob = useCallback(
    async (job: Extract<StoredJob, { kind: 'gallery' }>) => {
      const { tempId, input } = job
      try {
        const uploaded = await uploadPhotoFiles(input.files, 'gallery')
        const res = await api.createGalleryPhotos({
          petId: input.petId,
          takenAt: input.takenAt,
          caption: input.caption,
          photos: uploaded.map((u) => ({ objectKey: u.objectKey, url: u.url })),
        })

        if (!jobsRef.current.has(tempId)) {
          revokeAll(input.previewUrls)
          return
        }

        await Promise.all(res.photos.map((photo) => preloadImageUrl(photo.url)))

        patchGalleryCache(queryClient, input.petId, (old) => {
          if (old.pages.length === 0) return old
          const [first, ...rest] = old.pages
          const cleaned = first.photos.filter((p) => p._optimistic?.tempId !== tempId)
          return {
            ...old,
            pages: [
              {
                ...first,
                photos: sortGalleryPhotosDesc([...res.photos, ...cleaned]),
                countsByMonth: {
                  ...first.countsByMonth,
                  [res.monthKey]: res.monthCount,
                },
              },
              ...rest,
            ],
          }
        })

        revokeAll(input.previewUrls)
        unregisterJob(tempId)
      } catch (err) {
        if (!jobsRef.current.has(tempId)) {
          revokeAll(input.previewUrls)
          return
        }
        const message = err instanceof Error ? err.message : 'Could not upload growth photos'
        patchGalleryCache(queryClient, input.petId, (old) => ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            photos: page.photos.map((photo) =>
              photo._optimistic?.tempId === tempId
                ? { ...photo, _optimistic: { tempId, status: 'failed', error: message } }
                : photo,
            ),
          })),
        }))
        showToast({ message: `${t('toast.galleryUploadFailed')} (${message})`, tone: 'error' })
      }
    },
    [queryClient, showToast, t, unregisterJob],
  )

  const runCareLogJob = useCallback(
    async (job: Extract<StoredJob, { kind: 'care-log' }>) => {
      const { tempId, input } = job
      try {
        const uploaded = input.file ? await uploadPhotoFiles([input.file], 'logs') : []
        const { log, rewardEarned } = await api.createCareLog({
          categoryKey: input.categoryKey,
          customTypeId: input.customTypeId,
          petId: input.petId,
          loggedAt: input.loggedAt,
          note: input.note,
          images: uploaded.map((u) => ({ objectKey: u.objectKey, url: u.url })),
        })

        if (!jobsRef.current.has(tempId)) {
          revokeAll([input.previewUrl])
          return
        }

        await Promise.all(log.images.map((img) => preloadImageUrl(img.url)))
        upsertCareLogInCalendarCaches(queryClient, log, tempId)
        revokeAll([input.previewUrl])
        unregisterJob(tempId)

        notifyRewardEarned({
          reward: rewardEarned,
          showToast,
          queryClient,
        })
      } catch (err) {
        if (!jobsRef.current.has(tempId)) {
          revokeAll([input.previewUrl])
          return
        }
        const message = err instanceof Error ? err.message : 'Could not save care log'
        const failedLog: CareLogItem = {
          id: tempId,
          petId: input.petId,
          categoryKey: input.categoryKey,
          categoryLabel: input.categoryLabel,
          customTypeId: input.customTypeId,
          loggedAt: input.loggedAt,
          note: input.note,
          createdAt: new Date().toISOString(),
          pet: input.pet,
          images: input.previewUrl
            ? [{ id: `${tempId}-img`, objectKey: tempId, url: input.previewUrl, sortOrder: 0 }]
            : [],
          _optimistic: { tempId, status: 'failed', error: message },
        }
        upsertCareLogInCalendarCaches(queryClient, failedLog, tempId)
        showToast({ message: `${t('toast.careLogSaveFailed')} (${message})`, tone: 'error' })
      }
    },
    [queryClient, showToast, t, unregisterJob],
  )

  const enqueuePostUpload = useCallback(
    (input: EnqueuePostUploadInput): string => {
      const tempId = makeTempId('post')
      const nowIso = new Date().toISOString()

      const tempPost: PostItem = {
        id: tempId,
        authorId: input.author.id,
        content: input.content,
        likeCount: 0,
        starCount: 0,
        commentCount: 0,
        createdAt: nowIso,
        author: input.author,
        images: input.previewUrls.map((url, idx) => ({
          id: `${tempId}-img-${idx}`,
          objectKey: `${tempId}-img-${idx}`,
          url,
          sortOrder: idx,
          width: null,
          height: null,
        })),
        isLiked: false,
        isStarred: false,
        isFollowingAuthor: false,
        _optimistic: { tempId, status: 'uploading' },
      }

      const job: StoredJob = { kind: 'post', tempId, input }
      registerJob(tempId, job)

      prependPostToFeedAndMyPosts(queryClient, tempPost)
      patchAuthMe(queryClient, (me) => ({ ...me, postsCount: me.postsCount + 1 }))

      void runPostJob(job)
      return tempId
    },
    [queryClient, registerJob, runPostJob],
  )

  const enqueueGalleryUpload = useCallback(
    (input: EnqueueGalleryUploadInput): string => {
      const tempId = makeTempId('gallery')
      const monthKey = toMonthKeyFromDateInput(input.takenAt)
      const nowIso = new Date().toISOString()
      const takenAtIso = `${input.takenAt}T12:00:00.000Z`

      const tempPhotos: GalleryPhotoItem[] = input.previewUrls.map((url, idx) => ({
        id: `${tempId}-${idx}`,
        petId: input.petId,
        monthKey,
        takenAt: takenAtIso,
        objectKey: `${tempId}-${idx}`,
        url,
        caption: input.caption,
        createdAt: nowIso,
        _optimistic: { tempId, status: 'uploading' },
      }))

      const job: StoredJob = { kind: 'gallery', tempId, monthKey, input }
      registerJob(tempId, job)

      insertGalleryPhotosOptimistically(queryClient, input.petId, monthKey, tempPhotos)
      void runGalleryJob(job)
      return tempId
    },
    [queryClient, registerJob, runGalleryJob],
  )

  const enqueueCareLogUpload = useCallback(
    (input: EnqueueCareLogUploadInput): string => {
      const tempId = makeTempId('log')
      const nowIso = new Date().toISOString()

      const tempLog: CareLogItem = {
        id: tempId,
        petId: input.petId,
        categoryKey: input.categoryKey,
        categoryLabel: input.categoryLabel,
        customTypeId: input.customTypeId,
        loggedAt: input.loggedAt,
        note: input.note,
        createdAt: nowIso,
        pet: input.pet,
        images: input.previewUrl
          ? [{ id: `${tempId}-img`, objectKey: tempId, url: input.previewUrl, sortOrder: 0 }]
          : [],
        _optimistic: { tempId, status: 'uploading' },
      }

      const job: StoredJob = { kind: 'care-log', tempId, input }
      registerJob(tempId, job)

      upsertCareLogInCalendarCaches(queryClient, tempLog)
      void runCareLogJob(job)
      return tempId
    },
    [queryClient, registerJob, runCareLogJob],
  )

  const retryUpload = useCallback(
    (tempId: string) => {
      const job = jobsRef.current.get(tempId)
      if (!job) return

      if (job.kind === 'post') {
        patchPostAcrossCaches(queryClient, tempId, (existing) => ({
          ...existing,
          _optimistic: { tempId, status: 'uploading' },
        }))
        void runPostJob(job)
        return
      }

      if (job.kind === 'gallery') {
        patchGalleryCache(queryClient, job.input.petId, (old) => ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            photos: page.photos.map((photo) =>
              photo._optimistic?.tempId === tempId
                ? { ...photo, _optimistic: { tempId, status: 'uploading' } }
                : photo,
            ),
          })),
        }))
        void runGalleryJob(job)
        return
      }

      const retryingLog: CareLogItem = {
        id: tempId,
        petId: job.input.petId,
        categoryKey: job.input.categoryKey,
        categoryLabel: job.input.categoryLabel,
        customTypeId: job.input.customTypeId,
        loggedAt: job.input.loggedAt,
        note: job.input.note,
        createdAt: new Date().toISOString(),
        pet: job.input.pet,
        images: job.input.previewUrl
          ? [{ id: `${tempId}-img`, objectKey: tempId, url: job.input.previewUrl, sortOrder: 0 }]
          : [],
        _optimistic: { tempId, status: 'uploading' },
      }
      upsertCareLogInCalendarCaches(queryClient, retryingLog, tempId)
      void runCareLogJob(job)
    },
    [queryClient, runCareLogJob, runGalleryJob, runPostJob],
  )

  const dismissUpload = useCallback(
    (tempId: string) => {
      const job = jobsRef.current.get(tempId)
      unregisterJob(tempId)
      if (!job) return

      if (job.kind === 'post') {
        removePostAcrossCaches(queryClient, tempId)
        patchAuthMe(queryClient, (me) => ({ ...me, postsCount: Math.max(0, me.postsCount - 1) }))
        revokeAll(job.input.previewUrls)
        return
      }

      if (job.kind === 'gallery') {
        patchGalleryCache(queryClient, job.input.petId, (old) => {
          if (old.pages.length === 0) return old
          const [first, ...rest] = old.pages
          const remaining = first.photos.filter((p) => p._optimistic?.tempId !== tempId)
          const removedCount = first.photos.length - remaining.length
          const nextMonthCount = Math.max(
            0,
            (first.countsByMonth[job.monthKey] ?? 0) - removedCount,
          )
          const nextCounts = { ...first.countsByMonth }
          if (nextMonthCount === 0) {
            delete nextCounts[job.monthKey]
          } else {
            nextCounts[job.monthKey] = nextMonthCount
          }
          return {
            ...old,
            pages: [
              { ...first, photos: remaining, countsByMonth: nextCounts },
              ...rest,
            ],
          }
        })
        revokeAll(job.input.previewUrls)
        return
      }

      removeCareLogFromCalendarCaches(queryClient, tempId)
      revokeAll([job.input.previewUrl])
    },
    [queryClient, unregisterJob],
  )

  return (
    <UploadQueueContext.Provider
      value={{
        enqueuePostUpload,
        enqueueGalleryUpload,
        enqueueCareLogUpload,
        retryUpload,
        dismissUpload,
      }}
    >
      {children}
    </UploadQueueContext.Provider>
  )
}

export function useUploadQueue(): UploadQueueContextValue {
  const ctx = useContext(UploadQueueContext)
  if (!ctx) throw new Error('useUploadQueue must be used inside UploadQueueProvider')
  return ctx
}
