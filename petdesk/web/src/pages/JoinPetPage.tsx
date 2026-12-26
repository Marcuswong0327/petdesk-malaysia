import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
  Loader2,
  Users,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useLanguage } from '../contexts/LanguageContext'
import { useQuickAction } from '../contexts/QuickActionContext'
import { useToast } from '../contexts/ToastContext'
import { getLocalizedSpeciesLabel } from '../i18n'
import { hasCustomPetAvatar } from '../lib/mochiAvatar'
import { AppShell } from '../components/Layout/AppShell'
import { Avatar } from '../components/Common/Avatar'
import { PetAvatar } from '../components/Pets/PetAvatar'

export function JoinPetPage() {
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { language, t } = useLanguage()
  const { setSelectedPetId } = useQuickAction()
  const { showToast } = useToast()

  const inviteQuery = useQuery({
    queryKey: ['pet-invite-preview', code],
    queryFn: () => api.lookupPetInvite(code ?? ''),
    enabled: Boolean(code?.trim()),
    retry: false,
  })

  const acceptMutation = useMutation({
    mutationFn: () => api.acceptPetInvite(code ?? ''),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['pets'] })
      void queryClient.invalidateQueries({ queryKey: ['calendar'] })
      setSelectedPetId(res.pet.id)
      showToast({ message: t('family.joinedToast', { name: res.pet.name }), tone: 'success' })
      navigate('/calendar', { replace: true })
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : t('family.joinFailed'))
    },
  })

  const invite = inviteQuery.data?.invite
  const canJoin = Boolean(
    invite &&
      invite.status === 'ACTIVE' &&
      !invite.isOwner &&
      !invite.alreadyMember &&
      !invite.petAtCapacity,
  )

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-4">
        <section className="petdesk-card overflow-hidden p-6 text-center">
          {inviteQuery.isLoading ? (
            <div className="flex flex-col items-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-[var(--color-primary)]" />
              <p className="mt-3 text-xs font-semibold text-[var(--color-text-muted)]">
                {t('family.loadingInvite')}
              </p>
            </div>
          ) : inviteQuery.isError || !invite ? (
            <div className="flex flex-col items-center py-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h1 className="mt-3 font-heading text-lg font-extrabold text-[var(--color-text)]">
                {t('family.invalidInviteTitle')}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-muted)]">
                {inviteQuery.error instanceof Error
                  ? inviteQuery.error.message
                  : t('family.invalidInviteBody')}
              </p>
              <Link
                to="/profile"
                className="motion-press petdesk-pill mt-5 inline-flex items-center justify-center bg-[var(--color-primary)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[var(--color-primary-hover)]"
              >
                {t('family.backToProfile')}
              </Link>
            </div>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-secondary-soft)] px-3 py-1 text-[11px] font-extrabold text-[var(--color-secondary-hover)]">
                <Users className="h-3.5 w-3.5" />
                {t('family.inviteBadge')}
              </span>

              <div className="mt-4 flex justify-center">
                <PetAvatar
                  pet={invite.pet}
                  size="xl"
                  shape="squircle"
                  fallback="emoji"
                  ring={hasCustomPetAvatar(invite.pet.avatarUrl)}
                />
              </div>

              <h1 className="mt-3 font-heading text-xl font-extrabold text-[var(--color-text)]">
                {t('family.joinTitle', { name: invite.pet.name })}
              </h1>

              <p className="mt-1 text-xs font-semibold text-[var(--color-text-muted)]">
                {getLocalizedSpeciesLabel(language, invite.pet.species)}
                {invite.pet.breed ? ` · ${invite.pet.breed}` : ''}
              </p>

              {/* Invited by owner chip */}
              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--color-divider)] bg-[var(--color-cream-soft)] py-1 pl-1.5 pr-3">
                <Avatar
                  name={invite.owner.displayName}
                  src={invite.owner.avatarUrl}
                  size="sm"
                />
                <span className="text-xs font-semibold text-[var(--color-text-soft)]">
                  {t('family.invitedBy', { name: invite.owner.displayName })}
                </span>
              </div>

              {/* Simple 3-item summary of what's shared */}
              <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-[var(--color-cream-soft)] p-2.5">
                  <Calendar className="mx-auto h-4 w-4 text-[var(--color-primary)]" />
                  <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">
                    {t('family.perkLogs')}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--color-cream-soft)] p-2.5">
                  <Bell className="mx-auto h-4 w-4 text-[var(--color-secondary-hover)]" />
                  <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">
                    {t('family.perkReminders')}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--color-cream-soft)] p-2.5">
                  <Camera className="mx-auto h-4 w-4 text-amber-600 dark:text-amber-300" />
                  <p className="mt-1 text-[11px] font-bold text-[var(--color-text)]">
                    {t('family.perkGallery')}
                  </p>
                </div>
              </div>

              {/* Status / CTA */}
              {invite.isOwner || invite.alreadyMember ? (
                <div className="mt-5 space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    {invite.isOwner
                      ? t('family.alreadyOwner')
                      : t('family.alreadyMember')}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPetId(invite.pet.id)
                        navigate('/calendar')
                      }}
                      className="motion-press petdesk-pill w-full bg-[var(--color-primary)] px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
                    >
                      {t('family.openCalendar')}
                    </button>
                  </div>
                </div>
              ) : !canJoin ? (
                <div className="mt-5 space-y-3">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                    {invite.status === 'EXPIRED'
                      ? t('family.statusExpired')
                      : invite.status === 'REVOKED'
                        ? t('family.statusRevoked')
                        : invite.status === 'ACCEPTED'
                          ? t('family.statusUsed')
                          : t('family.statusAtCapacity')}
                  </div>
                  <Link
                    to="/profile"
                    className="motion-press petdesk-pill inline-flex w-full items-center justify-center border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2.5 text-xs font-bold text-[var(--color-text)]"
                  >
                    {t('family.backToProfile')}
                  </Link>
                </div>
              ) : (
                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    disabled={acceptMutation.isPending}
                    onClick={() => acceptMutation.mutate()}
                    className="motion-press petdesk-pill inline-flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                  >
                    {acceptMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Users className="h-4 w-4" />
                    )}
                    {t('family.joinButton', { name: invite.pet.name })}
                  </button>
                  <Link
                    to="/calendar"
                    className="block text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                  >
                    {t('common.cancel')}
                  </Link>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </AppShell>
  )
}
