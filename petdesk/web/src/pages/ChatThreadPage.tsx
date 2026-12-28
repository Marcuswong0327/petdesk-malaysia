import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  PawPrint,
  Send,
  ShieldAlert,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import {
  api,
  uploadPhotoFiles,
  type DmConversationDetail,
  type DmMessageItem,
  type DmPetCardMetadata,
  type PetItem,
} from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { PlusUpgradeButton } from '../components/Billing/PlusUpgradeButton'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useToast } from '../contexts/ToastContext'
import { useDmStream } from '../hooks/useDmStream'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { formatShortMonthYear } from '../lib/galleryUtils'
import { formatShortTime } from '../lib/calendarDates'
import { getLocalizedSpeciesLabel } from '../i18n'
import { hasCustomPetAvatar } from '../lib/mochiAvatar'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PetAvatar } from '../components/Pets/PetAvatar'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

interface PendingPhoto {
  id: string
  file: File
  previewUrl: string
}

function appendUniqueMessage(
  old: InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }> | undefined,
  incoming: DmMessageItem,
): InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }> {
  if (!old || old.pages.length === 0) {
    return {
      pages: [{ items: [incoming], nextCursor: null }],
      pageParams: [null],
    }
  }
  const alreadyExists = old.pages.some((p) => p.items.some((m) => m.id === incoming.id))
  if (alreadyExists) return old
  const [first, ...rest] = old.pages
  return {
    ...old,
    pages: [{ ...first, items: [incoming, ...first.items] }, ...rest],
  }
}

function replaceOptimisticMessage(
  old: InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }> | undefined,
  tempId: string,
  real: DmMessageItem,
): InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }> | undefined {
  if (!old) return old
  const alreadyHasReal = old.pages.some((p) => p.items.some((m) => m.id === real.id))
  return {
    ...old,
    pages: old.pages.map((page) => ({
      ...page,
      items: alreadyHasReal
        ? page.items.filter((m) => m.id !== tempId)
        : page.items.map((m) => (m.id === tempId ? real : m)),
    })),
  }
}

function removeOptimisticMessage(
  old: InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }> | undefined,
  tempId: string,
): InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }> | undefined {
  if (!old) return old
  return {
    ...old,
    pages: old.pages.map((page) => ({
      ...page,
      items: page.items.filter((m) => m.id !== tempId),
    })),
  }
}

export function ChatThreadPage() {
  const { conversationId = '' } = useParams<{ conversationId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const { pets } = useQuickAction()
  const { showToast } = useToast()

  const [text, setText] = useState('')
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([])
  const [petPickerOpen, setPetPickerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [photoPlusNote, setPhotoPlusNote] = useState(false)
  const [peerTyping, setPeerTyping] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const bottomAnchorRef = useRef<HTMLDivElement | null>(null)
  const typingClearTimerRef = useRef<number | null>(null)
  const lastTypingSentAtRef = useRef<number>(0)
  const stopTypingTimerRef = useRef<number | null>(null)

  useBodyScrollLock(Boolean(lightboxUrl))

  const convQuery = useQuery({
    queryKey: ['dm', 'conversation', conversationId],
    queryFn: () => api.getDmConversation(conversationId),
    enabled: Boolean(conversationId),
    staleTime: 15_000,
  })

  const quotaQuery = useQuery({
    queryKey: ['dm', 'quota'],
    queryFn: () => api.getDmQuota(),
    staleTime: 30_000,
  })

  const messagesQuery = useInfiniteQuery({
    queryKey: ['dm', 'messages', conversationId],
    queryFn: ({ pageParam }) =>
      api.getDmMessages(conversationId, pageParam ?? undefined, 30),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(conversationId),
    staleTime: 10_000,
  })

  const conv = convQuery.data?.conversation
  const photoLimit = quotaQuery.data?.photoLimit ?? 1
  const freePhotoLimit = quotaQuery.data?.freePhotoLimit ?? 1
  const plusPhotoLimit = quotaQuery.data?.plusPhotoLimit ?? 4

  // Live SSE for sub-second message delivery, typing indicator & read receipts
  useDmStream({
    enabled: Boolean(conversationId),
    conversationId,
    onMessageNew: (event) => {
      if (event.conversationId !== conversationId) {
        void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
        return
      }
      setPeerTyping(false)
      queryClient.setQueryData<InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }>>(
        ['dm', 'messages', conversationId],
        (old) => appendUniqueMessage(old, event.message),
      )
      if (event.message.senderId !== user?.id) {
        void api.markDmRead(conversationId).then(() => {
          void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
        })
      }
      window.requestAnimationFrame(() => {
        bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
      })
    },
    onMessageRead: (event) => {
      if (event.conversationId !== conversationId || event.readerId === user?.id) return
      queryClient.setQueryData<{ conversation: DmConversationDetail }>(
        ['dm', 'conversation', conversationId],
        (old) =>
          old
            ? {
                conversation: {
                  ...old.conversation,
                  otherLastReadAt: event.readAt,
                },
              }
            : old,
      )
    },
    onTyping: (event) => {
      if (event.conversationId !== conversationId || event.userId === user?.id) return
      if (typingClearTimerRef.current !== null) {
        window.clearTimeout(typingClearTimerRef.current)
        typingClearTimerRef.current = null
      }
      setPeerTyping(event.isTyping)
      if (event.isTyping) {
        typingClearTimerRef.current = window.setTimeout(() => {
          setPeerTyping(false)
        }, 4500)
      }
    },
    onRequestUpdated: (event) => {
      if (event.conversationId !== conversationId) return
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversation', conversationId] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
    },
  })

  // External sync: mark thread read when opened & clean up timers on unmount
  useEffect(() => {
    if (!conversationId || !conv || conv.status !== 'ACTIVE') return
    void api.markDmRead(conversationId).then(() => {
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
    })
  }, [conversationId, conv?.status, conv, queryClient])

  useEffect(() => {
    return () => {
      if (typingClearTimerRef.current !== null) window.clearTimeout(typingClearTimerRef.current)
      if (stopTypingTimerRef.current !== null) window.clearTimeout(stopTypingTimerRef.current)
    }
  }, [])

  // Reverse API pages (newest-first) into chronological order for chat bubbles
  const allMessagesDesc = messagesQuery.data?.pages.flatMap((p) => p.items) ?? []
  const chronologicalMessages = [...allMessagesDesc].reverse()
  const latestMessageId = chronologicalMessages[chronologicalMessages.length - 1]?.id

  // Scroll to bottom when opening thread or sending new message
  useEffect(() => {
    if (!latestMessageId) return
    bottomAnchorRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [latestMessageId])

  const notifyTyping = (isTyping: boolean) => {
    if (!conversationId || conv?.status !== 'ACTIVE' || conv.peerStatus !== 'ACTIVE') return
    const now = Date.now()
    if (isTyping && now - lastTypingSentAtRef.current < 2000) return
    lastTypingSentAtRef.current = now
    void api.sendDmTyping(conversationId, isTyping).catch(() => {})
  }

  const handleTextChange = (value: string) => {
    setText(value)
    if (stopTypingTimerRef.current !== null) {
      window.clearTimeout(stopTypingTimerRef.current)
    }
    if (value.trim().length > 0) {
      notifyTyping(true)
      stopTypingTimerRef.current = window.setTimeout(() => {
        notifyTyping(false)
      }, 3000)
    } else {
      notifyTyping(false)
    }
  }

  const handlePhotoSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    const validFiles: File[] = []
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        showToast(t('quickAction.photoTypeError'))
        continue
      }
      if (file.size > 10 * 1024 * 1024) {
        showToast(t('quickAction.photoSizeError'))
        continue
      }
      validFiles.push(file)
    }

    const total = pendingPhotos.length + validFiles.length
    if (total > photoLimit) {
      if (photoLimit < plusPhotoLimit) {
        setPhotoPlusNote(true)
      } else {
        showToast(t('messages.maxPhotosReached', { limit: photoLimit }))
      }
    }

    const slotsRemaining = Math.max(0, photoLimit - pendingPhotos.length)
    const accepted = validFiles.slice(0, slotsRemaining).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }))
    if (accepted.length > 0) {
      setPendingPhotos((prev) => [...prev, ...accepted])
    }
  }

  const removePendingPhoto = (id: string) => {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  const sendPayloadOptimistically = async (opts: {
    body?: string | null
    pet?: PetItem | null
    photos?: PendingPhoto[]
  }) => {
    if (!user || !conversationId || sending) return
    const cleanBody = opts.body?.trim() || null
    const photosToSend = opts.photos ?? []
    if (!cleanBody && photosToSend.length === 0 && !opts.pet) return

    setSending(true)
    notifyTyping(false)

    const tempId = `optimistic-dm-${Date.now()}`
    const optimisticMsg: DmMessageItem = {
      id: tempId,
      conversationId,
      senderId: user.id,
      kind: opts.pet ? 'PET_CARD' : photosToSend.length > 0 && !cleanBody ? 'IMAGE' : 'TEXT',
      body: cleanBody,
      metadata: opts.pet
        ? {
            petId: opts.pet.id,
            name: opts.pet.name,
            species: opts.pet.species,
            breed: opts.pet.breed,
            birthdate: opts.pet.birthdate,
            avatarUrl: opts.pet.avatarUrl,
          }
        : null,
      createdAt: new Date().toISOString(),
      sender: {
        id: user.id,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
      },
      images: photosToSend.map((p, idx) => ({
        id: p.id,
        objectKey: p.id,
        url: p.previewUrl,
        sortOrder: idx,
      })),
      _optimistic: true,
    }

    // Clear composer immediately for instant native feel
    setText('')
    setPendingPhotos([])
    setPetPickerOpen(false)
    setPhotoPlusNote(false)

    queryClient.setQueryData<InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }>>(
      ['dm', 'messages', conversationId],
      (old) => appendUniqueMessage(old, optimisticMsg),
    )

    try {
      const uploadedImages =
        photosToSend.length > 0
          ? await uploadPhotoFiles(
              photosToSend.map((p) => p.file),
              'messages',
            )
          : []

      const { message } = await api.sendDmMessage(conversationId, {
        body: cleanBody,
        petId: opts.pet?.id ?? null,
        images: uploadedImages.map((img) => ({ objectKey: img.objectKey, url: img.url })),
      })

      for (const p of photosToSend) {
        URL.revokeObjectURL(p.previewUrl)
      }

      queryClient.setQueryData<InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }>>(
        ['dm', 'messages', conversationId],
        (old) => replaceOptimisticMessage(old, tempId, message),
      )
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
    } catch (err) {
      queryClient.setQueryData<InfiniteData<{ items: DmMessageItem[]; nextCursor: string | null }>>(
        ['dm', 'messages', conversationId],
        (old) => removeOptimisticMessage(old, tempId),
      )
      if (cleanBody) setText(cleanBody)
      if (photosToSend.length > 0) setPendingPhotos(photosToSend)
      showToast(err instanceof Error ? err.message : t('messages.sendFailed'))
    } finally {
      setSending(false)
    }
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void sendPayloadOptimistically({ body: text, photos: pendingPhotos })
  }

  const acceptMutation = useMutation({
    mutationFn: () => api.acceptDmRequest(conversationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversation', conversationId] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
      showToast({ message: t('messages.requestAccepted'), tone: 'success' })
    },
    onError: (err) => showToast(err instanceof Error ? err.message : t('messages.actionFailed')),
  })

  const declineMutation = useMutation({
    mutationFn: () => api.declineDmRequest(conversationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
      showToast({ message: t('messages.requestDeclined'), tone: 'success' })
      navigate('/messages?tab=requests', { replace: true })
    },
    onError: (err) => showToast(err instanceof Error ? err.message : t('messages.actionFailed')),
  })

  const blockMutation = useMutation({
    mutationFn: (block: boolean) =>
      block ? api.blockDmUser(conv!.peer.id) : api.unblockDmUser(conv!.peer.id),
    onSuccess: (_res, blocked) => {
      setMenuOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversation', conversationId] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'conversations'] })
      void queryClient.invalidateQueries({ queryKey: ['dm', 'unread-count'] })
      showToast({
        message: blocked ? t('messages.userBlocked') : t('messages.userUnblocked'),
        tone: 'success',
      })
      if (blocked) {
        navigate('/messages', { replace: true })
      }
    },
    onError: (err) => showToast(err instanceof Error ? err.message : t('messages.actionFailed')),
  })

  const isPendingRequestForMe = conv?.status === 'REQUEST'
  const isBlockedEither = Boolean(conv?.isBlockedByMe || conv?.isBlockedByPeer)
  const isDeclinedByPeer = conv?.peerStatus === 'DECLINED'
  const canType = Boolean(
    conv && !isPendingRequestForMe && !isBlockedEither && !isDeclinedByPeer,
  )

  // Determine the latest sent message seen by peer
  const lastMyMessage = [...chronologicalMessages].reverse().find((m) => m.senderId === user?.id)
  const isLastMyMessageSeen = Boolean(
    lastMyMessage &&
      !lastMyMessage._optimistic &&
      conv?.otherLastReadAt &&
      new Date(conv.otherLastReadAt).getTime() >= new Date(lastMyMessage.createdAt).getTime(),
  )

  return (
    <AppShell hideMobileNav>
      <div className="flex h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-xs md:h-[calc(100dvh-4rem)]">
        {/* Sticky Chat Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-divider)] bg-[var(--color-surface)] px-3 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/messages')}
              aria-label={t('common.back')}
              className="motion-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text)] hover:text-[var(--color-primary)] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            {conv ? (
              <Link
                to={`/users/${encodeURIComponent(conv.peer.id)}`}
                className="flex min-w-0 items-center gap-2.5"
              >
                <Avatar name={conv.peer.displayName} src={conv.peer.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {conv.peer.displayName}
                  </p>
                  {peerTyping ? (
                    <p className="text-[11px] font-bold text-[var(--color-secondary-hover)]">
                      {t('messages.typing')}
                    </p>
                  ) : conv.peerStatus === 'REQUEST' ? (
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {t('messages.waitingAccept')}
                    </p>
                  ) : null}
                </div>
              </Link>
            ) : (
              <div className="h-5 w-28 animate-pulse rounded-full bg-[var(--color-cream-soft)]" />
            )}
          </div>

          {conv && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={t('messages.chatMenuAria')}
                className="motion-press flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div className="motion-dropdown-enter absolute right-0 top-10 z-30 w-44 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-1.5 shadow-xl">
                  <Link
                    to={`/users/${encodeURIComponent(conv.peer.id)}`}
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]"
                  >
                    <UserRound className="h-3.5 w-3.5" />
                    {t('messages.viewProfile')}
                  </Link>
                  <button
                    type="button"
                    disabled={blockMutation.isPending}
                    onClick={() => blockMutation.mutate(!conv.isBlockedByMe)}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/15 cursor-pointer"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {conv.isBlockedByMe ? t('messages.unblockUser') : t('messages.blockUser')}
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Scrollable Chat History */}
        <div className="flex-1 overflow-y-auto bg-[var(--color-bg)] px-3 py-4 sm:px-5">
          {messagesQuery.hasNextPage && (
            <div className="mb-4 text-center">
              <button
                type="button"
                disabled={messagesQuery.isFetchingNextPage}
                onClick={() => void messagesQuery.fetchNextPage()}
                className="motion-press petdesk-pill border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-1.5 text-[11px] font-bold text-[var(--color-text-soft)] cursor-pointer"
              >
                {messagesQuery.isFetchingNextPage
                  ? t('common.loading')
                  : t('messages.loadOlder')}
              </button>
            </div>
          )}

          {messagesQuery.isLoading || convQuery.isLoading ? (
            <div className="flex justify-center py-14">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : chronologicalMessages.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              {conv && (
                <Avatar name={conv.peer.displayName} src={conv.peer.avatarUrl} size="lg" />
              )}
              <p className="mt-3 font-heading text-sm font-extrabold text-[var(--color-text)]">
                {conv ? conv.peer.displayName : ''}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--color-text-muted)]">
                {t('messages.sayHelloPrompt')}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {chronologicalMessages.map((msg) => {
                const isMine = msg.senderId === user?.id
                const petMeta =
                  msg.kind === 'PET_CARD' ? (msg.metadata as DmPetCardMetadata | null) : null
                const isSeen = isMine && msg.id === lastMyMessage?.id && isLastMyMessageSeen

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] space-y-1.5 sm:max-w-[72%] ${
                        msg._optimistic ? 'opacity-70' : ''
                      }`}
                    >
                      {/* Pet Card Bubble */}
                      {petMeta && (
                        <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-3 shadow-2xs">
                          <div className="flex items-center gap-3">
                            <PetAvatar
                              pet={{
                                name: petMeta.name,
                                species: petMeta.species,
                                avatarUrl: petMeta.avatarUrl,
                              }}
                              size="md"
                              shape="squircle"
                              fallback="emoji"
                              ring={hasCustomPetAvatar(petMeta.avatarUrl)}
                            />
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-[var(--color-primary)]">
                                <PawPrint className="h-3 w-3" />
                                {t('messages.petCardLabel')}
                              </span>
                              <p className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
                                {petMeta.name}
                              </p>
                              <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                                {getLocalizedSpeciesLabel(language, petMeta.species)}
                                {petMeta.breed ? ` · ${petMeta.breed}` : ''}
                              </p>
                              {petMeta.birthdate && (
                                <p className="text-[10px] text-[var(--color-text-muted)]">
                                  {t('pets.born', {
                                    date: formatShortMonthYear(petMeta.birthdate, language),
                                  })}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Photo Grid */}
                      {msg.images.length > 0 && (
                        <div
                          className={`grid gap-1.5 ${
                            msg.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                          }`}
                        >
                          {msg.images.map((img) => (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() => setLightboxUrl(img.url)}
                              className="overflow-hidden rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] cursor-zoom-in"
                            >
                              <img
                                src={img.url}
                                alt={t('messages.photoAlt')}
                                className={`w-full object-cover ${
                                  msg.images.length === 1 ? 'max-h-64' : 'h-32'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Text Bubble */}
                      {msg.body && (
                        <div
                          className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-2xs ${
                            isMine
                              ? 'rounded-br-md bg-[var(--color-primary)] text-white'
                              : 'rounded-bl-md border border-[var(--color-divider)] bg-[var(--color-surface)] text-[var(--color-text)]'
                          }`}
                        >
                          {msg.body}
                        </div>
                      )}
                    </div>

                    <div className="mt-0.5 flex items-center gap-1 px-1 text-[10px] text-[var(--color-text-muted)]">
                      <span>{formatShortTime(msg.createdAt, language)}</span>
                      {isMine && !msg._optimistic && (
                        isSeen ? (
                          <CheckCheck className="h-3 w-3 text-[var(--color-secondary-hover)]" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )
                      )}
                    </div>
                  </div>
                )
              })}

              {/* Live Peer Typing Bubble */}
              {peerTyping && (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md border border-[var(--color-divider)] bg-[var(--color-surface)] px-3.5 py-2.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-text-muted)] [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-text-muted)] [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-text-muted)] [animation-delay:300ms]" />
                  </div>
                </div>
              )}

              <div ref={bottomAnchorRef} />
            </div>
          )}
        </div>

        {/* Bottom Area: Request Accept/Decline/Block OR Blocked Notice OR Composer */}
        <div className="shrink-0 border-t border-[var(--color-divider)] bg-[var(--color-surface)] px-3 py-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] sm:px-4 sm:pb-3">
          {isPendingRequestForMe && conv ? (
            <div className="space-y-2.5 text-center">
              <p className="text-xs font-semibold text-[var(--color-text-soft)]">
                {t('messages.requestBannerText', { name: conv.peer.displayName })}
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={acceptMutation.isPending}
                  onClick={() => acceptMutation.mutate()}
                  className="motion-press petdesk-pill bg-[var(--color-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {t('messages.accept')}
                </button>
                <button
                  type="button"
                  disabled={declineMutation.isPending}
                  onClick={() => declineMutation.mutate()}
                  className="motion-press petdesk-pill border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-xs font-bold text-[var(--color-text)] hover:bg-[var(--color-cream-soft)] cursor-pointer"
                >
                  {t('messages.decline')}
                </button>
                <button
                  type="button"
                  disabled={blockMutation.isPending}
                  onClick={() => blockMutation.mutate(true)}
                  className="motion-press petdesk-pill border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 cursor-pointer"
                >
                  {t('messages.block')}
                </button>
              </div>
            </div>
          ) : isBlockedEither || isDeclinedByPeer ? (
            <div className="flex items-center justify-center gap-2 py-2 text-xs font-semibold text-[var(--color-text-muted)]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                {conv?.isBlockedByMe
                  ? t('messages.youBlockedBanner')
                  : isDeclinedByPeer
                    ? t('messages.requestDeclinedBanner')
                    : t('messages.cannotMessageBanner')}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {photoPlusNote && (
                <div className="motion-modal-enter flex items-start justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-500/30 dark:bg-amber-500/15">
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                    <div>
                      <p className="text-amber-900 dark:text-amber-200">
                        {t('messages.plusPhotoNote', {
                          free: freePhotoLimit,
                          plus: plusPhotoLimit,
                        })}
                      </p>
                      <PlusUpgradeButton compact className="mt-1.5" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhotoPlusNote(false)}
                    aria-label={t('common.close')}
                    className="rounded-full p-0.5 text-amber-700 dark:text-amber-300 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {pendingPhotos.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {pendingPhotos.map((p) => (
                    <div key={p.id} className="relative h-14 w-14 shrink-0">
                      <img
                        src={p.previewUrl}
                        alt={t('messages.photoAlt')}
                        className="h-full w-full rounded-xl border border-[var(--color-divider)] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(p.id)}
                        aria-label={t('common.close')}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <span className="shrink-0 text-[10px] font-bold text-[var(--color-text-muted)]">
                    {t('messages.photoLimitBadge', {
                      free: freePhotoLimit,
                      plus: plusPhotoLimit,
                    })}
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="relative flex items-center gap-1.5">
                {/* Photo Upload Button */}
                <label
                  title={t('messages.photoLimitBadge', {
                    free: freePhotoLimit,
                    plus: plusPhotoLimit,
                  })}
                  className="motion-press flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] hover:text-[var(--color-primary)]"
                >
                  <ImagePlus className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={!canType || sending}
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>

                {/* 1-Tap Pet Card Button */}
                {pets.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      disabled={!canType || sending}
                      onClick={() => setPetPickerOpen((prev) => !prev)}
                      aria-label={t('messages.sendPetCardAria')}
                      className="motion-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] disabled:opacity-50 cursor-pointer"
                    >
                      <PawPrint className="h-4 w-4" />
                    </button>

                    {petPickerOpen && (
                      <div className="motion-dropdown-enter absolute bottom-11 left-0 z-30 w-56 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] p-2 shadow-xl">
                        <p className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-[var(--color-text-muted)]">
                          {t('messages.sendPetCardHeading')}
                        </p>
                        <div className="mt-1 space-y-1">
                          {pets.map((pet) => (
                            <button
                              key={pet.id}
                              type="button"
                              onClick={() => void sendPayloadOptimistically({ pet })}
                              className="motion-press flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--color-cream-soft)] cursor-pointer"
                            >
                              <PetAvatar
                                pet={pet}
                                size="sm"
                                shape="squircle"
                                fallback="emoji"
                                ring={hasCustomPetAvatar(pet.avatarUrl)}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-extrabold text-[var(--color-text)]">
                                  {pet.name}
                                </p>
                                <p className="truncate text-[10px] text-[var(--color-text-muted)]">
                                  {getLocalizedSpeciesLabel(language, pet.species)}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  value={text}
                  disabled={!canType || sending}
                  onChange={(e) => handleTextChange(e.target.value)}
                  onBlur={() => notifyTyping(false)}
                  placeholder={t('messages.inputPlaceholder')}
                  maxLength={2000}
                  className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={!canType || sending || (!text.trim() && pendingPhotos.length === 0)}
                  aria-label={t('messages.sendAria')}
                  className="motion-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-45 cursor-pointer"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {lightboxUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('messages.photoAlt')}
            className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label={t('common.close')}
              className="motion-press absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxUrl}
              alt={t('messages.photoAlt')}
              className="motion-modal-enter max-h-[85dvh] max-w-[92vw] rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body,
        )}
    </AppShell>
  )
}
