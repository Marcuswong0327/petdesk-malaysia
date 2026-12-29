import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Share2,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type PetItem } from '../../lib/api'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { getLocalizedSpeciesLabel } from '../../i18n'
import { hasCustomPetAvatar } from '../../lib/mochiAvatar'
import { Avatar } from '../Common/Avatar'
import { PetAvatar } from './PetAvatar'
import { PlusUpgradeButton } from '../Billing/PlusUpgradeButton'

export interface PetFamilySheetProps {
  open: boolean
  pet: PetItem | null
  onClose: () => void
  onLeftPet?: (petId: string) => void
}

function formatExpiryDate(iso: string, language: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const locale = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-MY'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date)
}

interface InnerProps {
  pet: PetItem
  onClose: () => void
  onLeftPet?: (petId: string) => void
}

function PetFamilySheetInner({ pet, onClose, onLeftPet }: InnerProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const { showToast } = useToast()

  const [closing, setClosing] = useState(false)
  const [label, setLabel] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

  // External keyboard sync: close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosing(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const requestClose = () => {
    blurActiveFormControl()
    setClosing(true)
  }

  const familyQuery = useQuery({
    queryKey: ['pet-family', pet.id],
    queryFn: () => api.getPetFamily(pet.id),
    staleTime: 15_000,
  })

  const createInviteMutation = useMutation({
    mutationFn: (inviteLabel: string) =>
      api.createPetInvite(pet.id, { label: inviteLabel.trim() || null }),
    onSuccess: () => {
      setLabel('')
      setErrorMsg(null)
      void queryClient.invalidateQueries({ queryKey: ['pet-family', pet.id] })
      showToast({ message: t('family.inviteCreated'), tone: 'success' })
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('family.inviteCreateFailed'))
    },
  })

  const revokeInviteMutation = useMutation({
    mutationFn: (inviteId: string) => api.revokePetInvite(pet.id, inviteId),
    onSuccess: () => {
      setErrorMsg(null)
      void queryClient.invalidateQueries({ queryKey: ['pet-family', pet.id] })
      showToast({ message: t('family.inviteRevoked'), tone: 'success' })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('family.inviteRevokeFailed'))
    },
  })

  const removeMemberMutation = useMutation({
    mutationFn: (memberUserId: string) => api.removePetMember(pet.id, memberUserId),
    onSuccess: (_res, memberUserId) => {
      const leftSelf = memberUserId === user?.id
      void queryClient.invalidateQueries({ queryKey: ['pets'] })
      void queryClient.invalidateQueries({ queryKey: ['calendar'] })
      void queryClient.invalidateQueries({ queryKey: ['pet-family', pet.id] })
      if (leftSelf) {
        showToast({ message: t('family.leftSuccess', { name: pet.name }), tone: 'success' })
        onLeftPet?.(pet.id)
        requestClose()
      } else {
        showToast({ message: t('family.memberRemoved'), tone: 'success' })
      }
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('family.memberRemoveFailed'))
    },
  })

  const handleCreateInvite = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    createInviteMutation.mutate(label)
  }

  const handleCopyCode = async (inviteId: string, formattedCode: string) => {
    try {
      await navigator.clipboard.writeText(formattedCode)
      setCopiedId(inviteId)
      showToast({ message: t('family.linkCopied'), tone: 'success' })
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === inviteId ? null : curr))
      }, 2000)
    } catch {
      showToast({ message: formattedCode, tone: 'info' })
    }
  }

  const handleShareCode = async (formattedCode: string, petName: string) => {
    const text = t('family.shareMessage', { name: petName, code: formattedCode })
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t('family.shareTitle', { name: petName }),
          text,
        })
        return
      } catch {
        // Fall through to WhatsApp if user cancelled or share unavailable
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  const data = familyQuery.data
  const isOwner = (data?.pet.accessRole ?? pet.accessRole ?? 'OWNER') === 'OWNER'
  const quota = data?.quota
  const isFreeAtCapacity = Boolean(
    quota && !quota.canInviteMore && quota.ownerPlan.toUpperCase() !== 'PRO',
  )
  const hasCustom = hasCustomPetAvatar(pet.avatarUrl)

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('family.sheetTitle', { name: pet.name })}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose()
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            onClose()
          }
        }}
        className={`flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Drag grabber + header */}
        <div
          data-sheet-drag-handle="true"
          className="shrink-0 border-b border-[var(--color-divider)] px-5 pb-3.5 pt-2.5"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <PetAvatar pet={pet} size="md" shape="squircle" fallback="emoji" ring={hasCustom} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate font-heading text-base font-extrabold text-[var(--color-text)]">
                    {t('family.sheetTitle', { name: pet.name })}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--color-text-muted)]">
                  <span>{getLocalizedSpeciesLabel(language, pet.species)}</span>
                  {quota && (
                    <span>
                      {t('family.coParentCount', {
                        count: quota.currentCoParents,
                        limit: quota.effectiveLimit,
                      })}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={requestClose}
              aria-label={t('common.close')}
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] hover:text-[var(--color-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* What is shared helper strip */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-3.5 py-2.5">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-secondary-hover)]" />
            <p className="text-xs leading-relaxed text-[var(--color-text-soft)]">
              {t('family.sharedSummary')}
            </p>
          </div>

          {familyQuery.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : familyQuery.isError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              {familyQuery.error instanceof Error
                ? familyQuery.error.message
                : t('family.loadFailed')}
            </div>
          ) : data ? (
            <>
              {/* Members Section */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[var(--color-text-soft)]">
                    {t('family.membersHeading', { count: data.members.length + 1 })}
                  </h3>
                  <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                    {t('family.planBadge', {
                      free: data.quota.freeLimit,
                      plus: data.quota.plusLimit,
                    })}
                  </span>
                </div>

                <div className="space-y-2">
                  {/* Owner Row */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-3.5 py-2.5">
                    <Link
                      to={
                        data.owner.id === user?.id
                          ? '/profile'
                          : `/users/${encodeURIComponent(data.owner.id)}`
                      }
                      onClick={() => {
                        blurActiveFormControl()
                        onClose()
                      }}
                      className="motion-press group flex min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                    >
                      <Avatar name={data.owner.displayName} src={data.owner.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--color-text)] transition-colors group-hover:text-[var(--color-primary)]">
                          {data.owner.displayName}
                          {data.owner.id === user?.id ? ` (${t('family.you')})` : ''}
                        </p>
                      </div>
                    </Link>
                    <span className="shrink-0 rounded-full bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--color-primary)]">
                      {t('family.roleOwner')}
                    </span>
                  </div>

                  {/* Co-Parent Rows */}
                  {data.members.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[var(--color-border)] px-3.5 py-3 text-center text-xs text-[var(--color-text-muted)]">
                      {t('family.noCoParentsYet')}
                    </p>
                  ) : (
                    data.members.map((member) => {
                      const isSelf = member.userId === user?.id
                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-surface)] px-3.5 py-2.5"
                        >
                          <Link
                            to={
                              isSelf
                                ? '/profile'
                                : `/users/${encodeURIComponent(member.user.id)}`
                            }
                            onClick={() => {
                              blurActiveFormControl()
                              onClose()
                            }}
                            className="motion-press group flex min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                          >
                            <Avatar
                              name={member.user.displayName}
                              src={member.user.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[var(--color-text)] transition-colors group-hover:text-[var(--color-primary)]">
                                {member.user.displayName}
                                {isSelf ? ` (${t('family.you')})` : ''}
                              </p>
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                {t('family.roleCoParent')}
                              </p>
                            </div>
                          </Link>

                          {isOwner && !isSelf && (
                            <button
                              type="button"
                              disabled={removeMemberMutation.isPending}
                              onClick={() => removeMemberMutation.mutate(member.userId)}
                              className="motion-press petdesk-pill inline-flex shrink-0 items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
                            >
                              <UserMinus className="h-3 w-3" />
                              {t('family.remove')}
                            </button>
                          )}

                          {!isOwner && isSelf && (
                            <button
                              type="button"
                              disabled={removeMemberMutation.isPending}
                              onClick={() => removeMemberMutation.mutate(member.userId)}
                              className="motion-press petdesk-pill inline-flex shrink-0 items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
                            >
                              <LogOut className="h-3 w-3" />
                              {t('family.leave')}
                            </button>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              </div>

              {/* Owner Invite Section */}
              {isOwner && (
                <div className="border-t border-[var(--color-divider)] pt-4">
                  <h3 className="text-xs font-bold text-[var(--color-text-soft)]">
                    {t('family.inviteHeading')}
                  </h3>

                  {isFreeAtCapacity ? (
                    <div className="mt-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                        <div>
                          <p className="font-heading text-xs font-extrabold text-amber-900 dark:text-amber-200">
                            {t('family.plusTitle')}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200/90">
                            {t('family.plusBody', {
                              free: data.quota.freeLimit,
                              plus: data.quota.plusLimit,
                            })}
                          </p>
                          <PlusUpgradeButton onNavigate={onClose} />
                        </div>
                      </div>
                    </div>
                  ) : data.quota.canInviteMore ? (
                    <form onSubmit={handleCreateInvite} className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        maxLength={40}
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        placeholder={t('family.labelPlaceholder')}
                        className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={createInviteMutation.isPending}
                        className="motion-press petdesk-pill inline-flex shrink-0 items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                      >
                        {createInviteMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <KeyRound className="h-3.5 w-3.5" />
                        )}
                        {t('family.createInvite')}
                      </button>
                    </form>
                  ) : (
                    <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                      {t('family.maxReached', { limit: data.quota.effectiveLimit })}
                    </p>
                  )}

                  {errorMsg && (
                    <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-300">
                      {errorMsg}
                    </p>
                  )}

                  {/* Active Invites List */}
                  {data.invites.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] font-bold text-[var(--color-text-muted)]">
                        {t('family.activeInvitesHeading', { count: data.invites.length })}
                      </p>
                      {data.invites.map((inv) => {
                        const isCopied = copiedId === inv.id
                        return (
                          <div
                            key={inv.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <code className="font-mono text-sm font-extrabold tracking-wider text-[var(--color-text)]">
                                  {inv.formattedCode}
                                </code>
                                {inv.label && (
                                  <span className="truncate rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                                    {inv.label}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                                {t('family.expiresOn', {
                                  date: formatExpiryDate(inv.expiresAt, language),
                                })}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleCopyCode(inv.id, inv.formattedCode)}
                                className="motion-press petdesk-pill inline-flex items-center gap-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                              >
                                {isCopied ? (
                                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                {isCopied ? t('family.copied') : t('family.copyLink')}
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleShareCode(inv.formattedCode, pet.name)}
                                className="motion-press petdesk-pill inline-flex items-center gap-1 bg-[var(--color-secondary)] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[var(--color-secondary-hover)] cursor-pointer"
                              >
                                <Share2 className="h-3 w-3" />
                                {t('family.share')}
                              </button>

                              <button
                                type="button"
                                disabled={revokeInviteMutation.isPending}
                                onClick={() => revokeInviteMutation.mutate(inv.id)}
                                aria-label={t('family.revokeAria')}
                                className="motion-press flex h-7 w-7 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function PetFamilySheet({ open, pet, onClose, onLeftPet }: PetFamilySheetProps) {
  if (!open || !pet) return null
  return <PetFamilySheetInner key={pet.id} pet={pet} onClose={onClose} onLeftPet={onLeftPet} />
}
