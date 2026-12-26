import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Loader2,
  Lock,
  Palette,
  PawPrint,
  Plus,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { BellColorIcon, GroomingSparkleIcon } from '../Icons/PetColorIcons'
import { PetEmptyStateEmoji, PetSpeciesEmoji } from '../Icons/PetEmoji'
import { PetAvatar } from '../Pets/PetAvatar'
import { MochiAvatarBuilder } from '../Pets/MochiAvatarBuilder'
import {
  defaultEarsForSpecies,
  defaultMochiForPet,
  hasCustomPetAvatar,
  serializeMochiAvatar,
  type MochiAvatarConfig,
} from '../../lib/mochiAvatar'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  api,
  type BuiltInLogType,
  type CustomLogTypeItem,
  type PetItem,
  type ReminderCategory,
  type ReminderItem,
  type RepeatInterval,
} from '../../lib/api'
import {
  CUSTOM_COLOR_CHOICES,
  CUSTOM_ICON_CHOICES,
  getCareIcon,
  REMINDER_CATEGORY_META,
} from '../../lib/careIcons'
import { toDateTimeLocalValue } from '../../lib/calendarDates'
import { useQuickAction, type ActionSheetView } from '../../contexts/QuickActionContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useUploadQueue } from '../../contexts/UploadQueueContext'
import { useToast } from '../../contexts/ToastContext'
import {
  getLocalizedCareCategoryLabel,
  getLocalizedCustomIconLabel,
  getLocalizedReminderCategoryLabel,
  getLocalizedReminderDefaultTitle,
  getLocalizedRepeatIntervalLabel,
  getLocalizedSpeciesLabel,
} from '../../i18n'
import {
  removeReminderFromCalendarCaches,
  upsertReminderInCalendarCaches,
} from '../../lib/optimisticCache'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { notifyRewardEarned } from '../../lib/rewardToast'

type InternalStep =
  | 'quick-logs'
  | 'create-log'
  | 'new-type'
  | 'reminder-category'
  | 'create-reminder'
  | 'add-pet'

interface SelectedLogTarget {
  categoryKey: string
  customTypeId?: string | null
  label: string
  iconKey: string
  color: string
}

const REPEAT_OPTIONS: Array<{ value: RepeatInterval; label: string }> = [
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'BIWEEKLY', label: 'Every 2 Weeks' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Every 3 Months' },
  { value: 'YEARLY', label: 'Yearly' },
]

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

interface QuickActionSheetInnerProps {
  initialView: ActionSheetView
  defaultDate: Date | null
  onClose: () => void
}

function QuickActionSheetInner({
  initialView,
  defaultDate,
  onClose,
}: QuickActionSheetInnerProps) {
  const queryClient = useQueryClient()
  const { language, t } = useLanguage()
  const { pets, petsLoading, petQuota, selectedPet, selectedPetId, setSelectedPetId } = useQuickAction()
  const { enqueueCareLogUpload } = useUploadQueue()
  const { showToast } = useToast()

  const [step, setStep] = useState<InternalStep>(initialView)
  const [stepDir, setStepDir] = useState<'forward' | 'back'>('forward')
  const [returnStepAfterPet, setReturnStepAfterPet] = useState<InternalStep>(initialView)
  const [petMenuOpen, setPetMenuOpen] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [upgradePromptOpen, setUpgradePromptOpen] = useState(false)
  const [customTypePlusOpen, setCustomTypePlusOpen] = useState(false)
  const [petLimitPlusOpen, setPetLimitPlusOpen] = useState(false)
  const [closing, setClosing] = useState(false)

  const requestClose = useCallback(() => {
    blurActiveFormControl()
    setClosing(true)
  }, [])

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

  const goForward = (nextStep: InternalStep) => {
    setStepDir('forward')
    setStep(nextStep)
  }

  // Quick Log creation state
  const [selectedLog, setSelectedLog] = useState<SelectedLogTarget | null>(null)
  const [logDateTime, setLogDateTime] = useState(() =>
    toDateTimeLocalValue(defaultDate ?? new Date()),
  )
  const [logNote, setLogNote] = useState('')
  const [logPhotoFile, setLogPhotoFile] = useState<File | null>(null)
  const [logPhotoPreview, setLogPhotoPreview] = useState<string | null>(null)

  // Custom Log Type state
  const [newTypeName, setNewTypeName] = useState('')
  const [newTypeIcon, setNewTypeIcon] = useState<string>('sparkles')
  const [newTypeColor, setNewTypeColor] = useState<string>('#F5842B')

  // Reminder creation state
  const [selectedReminderCat, setSelectedReminderCat] = useState<ReminderCategory>('vaccine')
  const [reminderSchedule, setReminderSchedule] = useState<'ONE_OFF' | 'REPEATING'>('ONE_OFF')
  const [reminderInterval, setReminderInterval] = useState<RepeatInterval>('MONTHLY')
  const [reminderTitle, setReminderTitle] = useState('')
  const [reminderNote, setReminderNote] = useState('')
  const [reminderDueAt, setReminderDueAt] = useState(() => {
    const base = defaultDate ? new Date(defaultDate) : new Date()
    if (defaultDate) base.setHours(9, 0, 0, 0)
    return toDateTimeLocalValue(base)
  })

  // Add Pet state
  const [petName, setPetName] = useState('')
  const [petSpecies, setPetSpecies] = useState<'Dog' | 'Cat' | 'Rabbit' | 'Bird' | 'Other'>('Dog')
  const [petBreed, setPetBreed] = useState('')
  const [petBirthdate, setPetBirthdate] = useState('')
  const [petMochi, setPetMochi] = useState<MochiAvatarConfig>(() =>
    defaultMochiForPet({ name: '', species: 'Dog' }),
  )
  const [petMochiOpen, setPetMochiOpen] = useState(false)
  const [petMochiCustomized, setPetMochiCustomized] = useState(false)

  const typesQuery = useQuery({
    queryKey: ['care-log-types'],
    queryFn: () => api.getCareLogTypes(),
    staleTime: 60_000,
  })

  // Escape key close listener (external system sync — AGENTS.md Section 4.6)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [requestClose])

  const createPetMutation = useMutation({
    mutationFn: () =>
      api.createPet({
        name: petName.trim(),
        species: petSpecies,
        breed: petBreed.trim() || null,
        birthdate: petBirthdate.trim() || null,
        avatarUrl: petMochiCustomized ? serializeMochiAvatar(petMochi) : null,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<{ items: PetItem[] }>(['pets'], (old) =>
        old ? { items: [...old.items, res.pet] } : { items: [res.pet] },
      )
      setSelectedPetId(res.pet.id)
      setPetName('')
      setPetBreed('')
      setPetBirthdate('')
      setPetMochi(defaultMochiForPet({ name: '', species: 'Dog' }))
      setPetMochiOpen(false)
      setPetMochiCustomized(false)
      setErrorMsg(null)
      setStepDir('back')
      setStep(returnStepAfterPet)
      showToast({
        message: t('pets.welcomePetToast', { name: res.pet.name }),
        tone: 'success',
      })
      notifyRewardEarned({
        starterPointsAwarded: res.starterPointsAwarded,
        showToast,
        queryClient,
      })
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('pets.addFailed'))
    },
  })

  const createCustomTypeMutation = useMutation({
    mutationFn: () =>
      api.createCustomLogType({
        name: newTypeName.trim(),
        iconKey: newTypeIcon,
        color: newTypeColor,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<{ builtIn: BuiltInLogType[]; custom: CustomLogTypeItem[] }>(
        ['care-log-types'],
        (old) => (old ? { ...old, custom: [...old.custom, res.type] } : old),
      )
      setNewTypeName('')
      setErrorMsg(null)
      setSelectedLog({
        categoryKey: 'custom',
        customTypeId: res.type.id,
        label: res.type.name,
        iconKey: res.type.iconKey,
        color: res.type.color,
      })
      goForward('create-log')
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('quickAction.createTypeFailed'))
    },
  })

  const deleteCustomTypeMutation = useMutation({
    mutationFn: (typeId: string) => api.deleteCustomLogType(typeId),
    onMutate: async (typeId) => {
      const prev = queryClient.getQueryData<{
        builtIn: BuiltInLogType[]
        custom: CustomLogTypeItem[]
      }>(['care-log-types'])
      queryClient.setQueryData<{ builtIn: BuiltInLogType[]; custom: CustomLogTypeItem[] }>(
        ['care-log-types'],
        (old) => (old ? { ...old, custom: old.custom.filter((t) => t.id !== typeId) } : old),
      )
      return { prev }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(['care-log-types'], ctx.prev)
      }
      showToast(t('quickAction.deleteTypeFailed'))
    },
  })

  const submitCareLogOptimistically = () => {
    if (!selectedPetId || !selectedPet) {
      setErrorMsg(t('quickAction.petRequiredError'))
      return
    }
    if (!selectedLog) {
      setErrorMsg(t('quickAction.selectCategoryError'))
      return
    }
    const iso = logDateTime ? new Date(logDateTime).toISOString() : new Date().toISOString()
    enqueueCareLogUpload({
      categoryKey: selectedLog.categoryKey,
      customTypeId: selectedLog.customTypeId ?? null,
      categoryLabel: selectedLog.label,
      petId: selectedPetId,
      pet: {
        id: selectedPet.id,
        name: selectedPet.name,
        species: selectedPet.species,
        avatarUrl: selectedPet.avatarUrl,
      },
      loggedAt: iso,
      note: logNote.trim() || null,
      file: logPhotoFile,
      previewUrl: logPhotoPreview,
    })
    // Transfer previewUrl ownership to UploadQueueContext
    setLogPhotoFile(null)
    setLogPhotoPreview(null)
    requestClose()
  }

  const submitReminderOptimistically = () => {
    if (!selectedPetId || !selectedPet) {
      setErrorMsg(t('quickAction.petRequiredError'))
      return
    }
    const cleanTitle = reminderTitle.trim()
    if (!cleanTitle) {
      setErrorMsg(t('quickAction.reminderTitleRequired'))
      return
    }
    const iso = reminderDueAt ? new Date(reminderDueAt).toISOString() : new Date().toISOString()
    const tempId = `optimistic-rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const petObj = {
      id: selectedPet.id,
      name: selectedPet.name,
      species: selectedPet.species,
      avatarUrl: selectedPet.avatarUrl,
    }
    const tempReminder: ReminderItem = {
      id: tempId,
      petId: selectedPetId,
      category: selectedReminderCat,
      title: cleanTitle,
      note: reminderNote.trim() || null,
      scheduleType: reminderSchedule,
      repeatInterval: reminderSchedule === 'REPEATING' ? reminderInterval : null,
      dueAt: iso,
      completedAt: null,
      createdAt: new Date().toISOString(),
      pet: petObj,
      notificationLabel: `${cleanTitle} - ${petObj.name}`,
    }

    upsertReminderInCalendarCaches(queryClient, tempReminder)
    requestClose()

    void api
      .createReminder({
        category: selectedReminderCat,
        title: cleanTitle,
        note: reminderNote.trim() || null,
        petId: selectedPetId,
        scheduleType: reminderSchedule,
        repeatInterval: reminderSchedule === 'REPEATING' ? reminderInterval : null,
        dueAt: iso,
      })
      .then(({ reminder, rewardEarned }) => {
        upsertReminderInCalendarCaches(queryClient, reminder, tempId)
        notifyRewardEarned({
          reward: rewardEarned,
          showToast,
          queryClient,
        })
      })
      .catch((err) => {
        removeReminderFromCalendarCaches(queryClient, tempId)
        showToast(err instanceof Error ? err.message : t('quickAction.scheduleReminderFailed'))
      })
  }

  const builtInTypes = typesQuery.data?.builtIn ?? []
  const customTypes = typesQuery.data?.custom ?? []
  const customTypeQuota = typesQuery.data?.quota ?? {
    currentCount: customTypes.length,
    freeLimit: 3,
    plusLimit: 30,
    effectiveLimit: 3,
    plan: 'FREE',
    canAddMore: customTypes.length < 3,
  }
  const needle = searchText.trim().toLowerCase()

  const filteredBuiltIn = needle
    ? builtInTypes.filter((item) => {
        const localized = getLocalizedCareCategoryLabel(language, item.key, item.label)
        return (
          item.label.toLowerCase().includes(needle) || localized.toLowerCase().includes(needle)
        )
      })
    : builtInTypes
  const filteredCustom = needle
    ? customTypes.filter((t) => t.name.toLowerCase().includes(needle))
    : customTypes

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErrorMsg(null)
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setErrorMsg(t('quickAction.photoTypeError'))
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg(t('quickAction.photoSizeError'))
      return
    }
    if (logPhotoPreview) URL.revokeObjectURL(logPhotoPreview)
    setLogPhotoFile(file)
    setLogPhotoPreview(URL.createObjectURL(file))
  }

  const removeLogPhoto = () => {
    if (logPhotoPreview) URL.revokeObjectURL(logPhotoPreview)
    setLogPhotoFile(null)
    setLogPhotoPreview(null)
  }

  const openAddPet = () => {
    setPetMenuOpen(false)
    setErrorMsg(null)
    if (!petQuota.canAddMore) {
      setPetLimitPlusOpen(true)
      return
    }
    setPetLimitPlusOpen(false)
    setReturnStepAfterPet(step === 'add-pet' ? 'quick-logs' : step)
    goForward('add-pet')
  }

  const handleBack = () => {
    setErrorMsg(null)
    setUpgradePromptOpen(false)
    setStepDir('back')
    if (step === 'create-log' || step === 'new-type' || step === 'reminder-category') {
      setStep('quick-logs')
    } else if (step === 'create-reminder') {
      setStep('reminder-category')
    } else if (step === 'add-pet') {
      setStep(returnStepAfterPet)
    }
  }

  const isLoadingPets = petsLoading && pets.length === 0
  const needsPetFirst = !petsLoading && pets.length === 0 && step !== 'add-pet'

  const headerTitle = needsPetFirst
    ? t('quickAction.petRequiredHeader')
    : step === 'quick-logs'
      ? t('quickAction.titleQuickLogs')
      : step === 'create-log'
        ? selectedLog
          ? getLocalizedCareCategoryLabel(language, selectedLog.categoryKey, selectedLog.label)
          : t('quickAction.titleCreateLog')
        : step === 'new-type'
          ? t('quickAction.titleNewType')
          : step === 'reminder-category'
            ? t('quickAction.titleReminderCategory')
            : step === 'create-reminder'
              ? t('quickAction.titleScheduleReminder')
              : t('pets.addNewPet')

  const showBack = !isLoadingPets && !needsPetFirst && step !== 'quick-logs'

  const SelectedLogIcon = selectedLog ? getCareIcon(selectedLog.iconKey) : GroomingSparkleIcon

  useBodyScrollLock(true)

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      {/* Safe-area-aware screen height drawer with spring pull-up & swipe-to-dismiss */}
      <div
        ref={sheetRef}
        className={`flex h-[88dvh] max-h-full w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[var(--color-bg)] shadow-2xl sm:h-[88dvh] sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) onClose()
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Brand Strip (matches warm #F6CE5B / #F1D5B6 sheet header; drag down to dismiss) */}
        <div
          data-sheet-drag-handle
          className="shrink-0 touch-none select-none bg-[var(--color-accent)] px-4 pb-3 pt-2.5"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-text)]/25" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {showBack ? (
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label={t('common.back')}
                  className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-white/75 text-[var(--color-text)] hover:bg-white cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-primary)] text-[var(--color-cream)]">
                  <PawPrint className="h-4 w-4" />
                </span>
              )}
              <h2 className="truncate font-heading text-base font-bold text-[var(--color-text)]">
                {headerTitle}
              </h2>
            </div>

            <button
              type="button"
              onClick={requestClose}
              aria-label={t('quickAction.closeDrawerAria')}
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-white/75 text-[var(--color-text)] hover:bg-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Pet Dropdown Switcher (shown once user has at least 1 pet) */}
          {step !== 'add-pet' && pets.length > 0 && (
            <div className="relative mt-3">
              <div className="inline-block">
                  <button
                    type="button"
                    onClick={() => setPetMenuOpen((prev) => !prev)}
                    className="motion-press petdesk-pill inline-flex items-center gap-2 bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-xs hover:bg-[var(--color-cream-soft)] cursor-pointer"
                  >
                    {selectedPet ? (
                      <PetAvatar
                        pet={selectedPet}
                        size={hasCustomPetAvatar(selectedPet.avatarUrl) ? 'sm' : 'xs'}
                        shape="rounded"
                        fallback="emoji"
                        ring={hasCustomPetAvatar(selectedPet.avatarUrl)}
                      />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-cream-soft)]">
                        <PetSpeciesEmoji species={undefined} className="h-4 w-4" />
                      </span>
                    )}
                    <span>{selectedPet?.name ?? t('pets.selectPet')}</span>
                    {selectedPet?.species && (
                      <span className="rounded-full bg-[var(--color-cream-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-soft)]">
                        {getLocalizedSpeciesLabel(language, selectedPet.species)}
                      </span>
                    )}
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform duration-200 ${
                        petMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {petMenuOpen && (
                    <div className="motion-dropdown-enter absolute left-0 top-11 z-30 w-64 space-y-1 rounded-2xl border border-[var(--color-divider)] bg-white p-2 shadow-xl">
                      <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                        {t('pets.switchPet')}
                      </p>
                      {pets.map((pet) => {
                        const active = pet.id === selectedPetId
                        const hasCustom = hasCustomPetAvatar(pet.avatarUrl)
                        return (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => {
                              setSelectedPetId(pet.id)
                              setPetMenuOpen(false)
                            }}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                              active
                                ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                                : 'text-[var(--color-text)] hover:bg-[var(--color-cream-soft)]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              <PetAvatar
                                pet={pet}
                                size="md"
                                shape="squircle"
                                fallback="emoji"
                                ring={hasCustom}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] font-extrabold">
                                  {pet.name}
                                </span>
                                <span className="block text-[11px] font-medium text-[var(--color-text-muted)]">
                                  {getLocalizedSpeciesLabel(language, pet.species)}
                                </span>
                              </span>
                            </span>
                            {active && <Check className="h-4 w-4 shrink-0" />}
                          </button>
                        )
                      })}
                      <div className="my-1 border-t border-[var(--color-divider)]" />
                      <button
                        type="button"
                        onClick={openAddPet}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[var(--color-primary)] transition hover:bg-[var(--color-primary-soft)] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {petQuota.canAddMore ? (
                            <PlusCircle className="h-4 w-4" />
                          ) : (
                            <Lock className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                          )}
                          <span>{t('pets.addNewPet')}</span>
                        </span>
                        <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                          {petQuota.ownedCount}/{petQuota.effectiveLimit}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
            </div>
          )}
        </div>

        {/* Scrollable Sheet Content */}
        <div
          className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 ${
            needsPetFirst || isLoadingPets || step === 'quick-logs' || step === 'reminder-category'
              ? 'pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5'
              : ''
          }`}
        >
          {errorMsg && (
            <div className="motion-modal-enter mb-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {petLimitPlusOpen && !petQuota.canAddMore && (
            <div className="motion-modal-enter mb-3 flex items-start justify-between gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
              <div className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                <div className="text-xs">
                  <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                    {t('pets.plusLimitTitle')}
                  </p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-200/90">
                    {t('pets.plusLimitBody', {
                      free: petQuota.freeLimit,
                      plus: petQuota.plusLimit,
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPetLimitPlusOpen(false)}
                aria-label={t('common.close')}
                className="rounded-full p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div
            key={isLoadingPets ? 'loading-pets' : needsPetFirst ? 'pet-required' : step}
            className={stepDir === 'forward' ? 'motion-step-forward' : 'motion-step-back'}
          >
          {isLoadingPets ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--color-primary)]" />
            </div>
          ) : needsPetFirst ? (
            <div className="petdesk-card flex flex-col items-center justify-center px-6 py-10 text-center">
              <PetEmptyStateEmoji kind="no-pets" className="h-16 w-16" />
              <h3 className="mt-4 font-heading text-lg font-bold text-[var(--color-text)]">
                {t('quickAction.petRequiredTitle')}
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--color-text-muted)]">
                {t('quickAction.petRequiredBody')}
              </p>
              <button
                type="button"
                onClick={openAddPet}
                className="motion-press petdesk-pill mt-5 inline-flex items-center gap-2 bg-[var(--color-primary)] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {t('quickAction.addFirstPet')}
              </button>
            </div>
          ) : (
          <>
          {/* VIEW 1: QUICK LOGS (DEFAULT WHEN CLICKING '+') */}
          {step === 'quick-logs' && (
            <div className="space-y-4">
              {/* Schedule a reminder banner */}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null)
                  goForward('reminder-category')
                }}
                className="motion-press flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--color-divider)] bg-white p-4 text-left shadow-xs hover:border-[var(--color-primary)] cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)]">
                    <BellColorIcon className="h-7 w-7" />
                  </span>
                  <div>
                    <p className="font-heading text-sm font-bold text-[var(--color-text)]">
                      {t('quickAction.scheduleReminderTitle')}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {t('quickAction.scheduleReminderBody')}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-muted)]" />
              </button>

              {/* Search Quick Logs */}
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-sm font-bold text-[var(--color-text)]">
                  {selectedPet
                    ? t('quickAction.quickLogsFor', { name: selectedPet.name })
                    : t('quickAction.titleQuickLogs')}
                </h3>
                <div className="relative w-44 sm:w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder={t('quickAction.filterPlaceholder')}
                    className="petdesk-pill w-full border border-[var(--color-border)] bg-white py-1.5 pl-8 pr-3 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
              </div>

              {/* 3-Column Quick Logs Tile Grid */}
              <div className="grid grid-cols-3 gap-3">
                {filteredBuiltIn.map((cat) => {
                  const Icon = getCareIcon(cat.iconKey)
                  const localizedLabel = getLocalizedCareCategoryLabel(language, cat.key, cat.label)
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setErrorMsg(null)
                        setSelectedLog({
                          categoryKey: cat.key,
                          customTypeId: null,
                          label: cat.label,
                          iconKey: cat.iconKey,
                          color: cat.color,
                        })
                        setLogDateTime(toDateTimeLocalValue(defaultDate ?? new Date()))
                        setLogNote('')
                        removeLogPhoto()
                        goForward('create-log')
                      }}
                      className="motion-press flex flex-col items-center gap-2 rounded-2xl border border-[var(--color-divider)] bg-white p-4 text-center shadow-xs hover:border-[var(--color-primary)] hover:bg-[var(--color-cream-soft)] cursor-pointer"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)]">
                        <Icon className="h-7 w-7" />
                      </span>
                      <span className="text-xs font-bold text-[var(--color-text)]">
                        {localizedLabel}
                      </span>
                    </button>
                  )
                })}

                {filteredCustom.map((cat) => {
                  const Icon = getCareIcon(cat.iconKey)
                  return (
                    <div
                      key={cat.id}
                      className="group relative flex flex-col items-center gap-2 rounded-2xl border border-[var(--color-divider)] bg-white p-4 text-center shadow-xs transition hover:border-[var(--color-primary)]"
                    >
                      <button
                        type="button"
                        onClick={() => deleteCustomTypeMutation.mutate(cat.id)}
                        aria-label={t('quickAction.deleteTypeAria', { name: cat.name })}
                        className="absolute right-1.5 top-1.5 rounded-full p-1 text-[var(--color-text-muted)] opacity-0 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null)
                          setSelectedLog({
                            categoryKey: 'custom',
                            customTypeId: cat.id,
                            label: cat.name,
                            iconKey: cat.iconKey,
                            color: cat.color,
                          })
                          setLogDateTime(toDateTimeLocalValue(defaultDate ?? new Date()))
                          setLogNote('')
                          removeLogPhoto()
                          goForward('create-log')
                        }}
                        className="motion-press flex flex-col items-center gap-2 cursor-pointer"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-cream-soft)]">
                          <Icon className="h-7 w-7" accentColor={cat.color} />
                        </span>
                        <span className="line-clamp-1 text-xs font-bold text-[var(--color-text)]">
                          {cat.name}
                        </span>
                      </button>
                    </div>
                  )
                })}

                {/* + New Type Tile */}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null)
                    if (!customTypeQuota.canAddMore) {
                      setCustomTypePlusOpen(true)
                      return
                    }
                    setCustomTypePlusOpen(false)
                    goForward('new-type')
                  }}
                  className={`motion-press flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-3.5 text-center cursor-pointer ${
                    customTypeQuota.canAddMore
                      ? 'border-[var(--color-border)] bg-[var(--color-cream-soft)]/70 hover:border-[var(--color-primary)] hover:bg-[var(--color-surface)]'
                      : 'border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10'
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-surface)] shadow-xs ${
                      customTypeQuota.canAddMore
                        ? 'text-[var(--color-primary)]'
                        : 'text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {customTypeQuota.canAddMore ? (
                      <PlusCircle className="h-6 w-6" />
                    ) : (
                      <Lock className="h-5 w-5" />
                    )}
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      customTypeQuota.canAddMore
                        ? 'text-[var(--color-primary)]'
                        : 'text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {t('quickAction.newTypeTile')}
                  </span>
                  <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-muted)]">
                    {customTypeQuota.currentCount}/{customTypeQuota.effectiveLimit}
                  </span>
                </button>
              </div>

              {customTypePlusOpen && !customTypeQuota.canAddMore && (
                <div className="motion-modal-enter flex items-start justify-between gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/15">
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                    <div className="text-xs">
                      <p className="font-heading font-extrabold text-amber-900 dark:text-amber-200">
                        {t('quickAction.customTypePlusTitle')}
                      </p>
                      <p className="mt-0.5 leading-relaxed text-amber-800 dark:text-amber-200/90">
                        {t('quickAction.customTypePlusBody', {
                          free: customTypeQuota.freeLimit,
                          plus: customTypeQuota.plusLimit,
                        })}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCustomTypePlusOpen(false)}
                    aria-label={t('common.close')}
                    className="rounded-full p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: CREATE QUICK LOG (Screenshot 4) */}
          {step === 'create-log' && selectedLog && (
            <form
              id="create-care-log-form"
              onSubmit={(e: FormEvent<HTMLFormElement>) => {
                e.preventDefault()
                setErrorMsg(null)
                submitCareLogOptimistically()
              }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white shadow-xs">
                    <SelectedLogIcon
                      className="h-7 w-7"
                      accentColor={selectedLog.customTypeId ? selectedLog.color : undefined}
                    />
                  </span>
                  <div>
                    <h3 className="font-heading text-lg font-bold text-[var(--color-text)]">
                      {t('quickAction.titleCreateLog')}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {getLocalizedCareCategoryLabel(
                        language,
                        selectedLog.categoryKey,
                        selectedLog.label,
                      )}
                      {selectedPet ? ` · ${t('quickAction.dedicatedTo', { name: selectedPet.name })}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* General: Date & Time */}
              <div className="petdesk-card p-4">
                <p className="font-heading text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                  {t('quickAction.sectionGeneral')}
                </p>
                <label className="mt-2.5 block text-xs font-semibold text-[var(--color-text-soft)]">
                  {t('quickAction.logDateTimeLabel')}
                </label>
                <input
                  type="datetime-local"
                  required
                  value={logDateTime}
                  onChange={(e) => setLogDateTime(e.target.value)}
                  className="mt-1.5 block w-full min-w-0 max-w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--color-text)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Note */}
              <div className="petdesk-card p-4">
                <label className="block font-heading text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                  {t('quickAction.sectionNote')}
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={logNote}
                  onChange={(e) => setLogNote(e.target.value)}
                  placeholder={t('quickAction.logNotePlaceholder')}
                  className="mt-2 w-full resize-none rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Upload Image (optional): 1 Free Slot + 3 Locked Paid Slots */}
              <div className="petdesk-card p-4">
                <div className="flex items-center justify-between">
                  <p className="font-heading text-xs font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                    {t('quickAction.uploadImageOptional')}
                  </p>
                  <span className="rounded-full bg-[var(--color-cream-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                    {t('quickAction.freePlusBadge')}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2.5">
                  {/* Slot 1: FREE */}
                  {logPhotoPreview ? (
                    <div className="relative aspect-square overflow-hidden rounded-2xl border border-[var(--color-divider)]">
                      <img
                        src={logPhotoPreview}
                        alt={t('quickAction.careLogAttachmentAlt')}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={removeLogPhoto}
                        aria-label={t('post.removePhotoAria')}
                        className="absolute right-1 top-1 rounded-full bg-black/65 p-1 text-white hover:bg-black cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <label className="motion-press flex aspect-square flex-col items-center justify-center rounded-2xl bg-[var(--color-accent)] text-[var(--color-text)] shadow-xs hover:brightness-95 cursor-pointer">
                      <ImagePlus className="h-6 w-6" />
                      <span className="mt-1 text-[10px] font-bold">{t('common.add')}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handlePhotoChange}
                      />
                    </label>
                  )}

                  {/* Slots 2, 3, 4: Locked Paid Tier */}
                  {[2, 3, 4].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setUpgradePromptOpen(true)}
                      aria-label={t('quickAction.paidPhotoSlotAria', { slot })}
                      className="motion-press flex aspect-square flex-col items-center justify-center rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-[var(--color-accent-dark)] hover:border-[var(--color-accent-dark)] cursor-pointer"
                    >
                      <Lock className="h-5 w-5" />
                      <span className="mt-1 text-[10px] font-bold">{t('quickAction.plusLabel')}</span>
                    </button>
                  ))}
                </div>

                {upgradePromptOpen && (
                  <div className="motion-modal-enter mt-3 flex items-start justify-between gap-2 rounded-xl bg-[var(--color-accent-soft)] p-3 text-xs text-[var(--color-text)]">
                    <div>
                      <p className="font-heading font-bold">{t('quickAction.plusPromptTitle')}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-soft)]">
                        {t('quickAction.plusPromptBody')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUpgradePromptOpen(false)}
                      aria-label={t('quickAction.dismissUpgradeAria')}
                      className="text-[var(--color-text-muted)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </form>
          )}

          {/* VIEW 3: CREATE CUSTOM LOG TYPE */}
          {step === 'new-type' && (
            <form
              id="create-custom-type-form"
              onSubmit={(e: FormEvent<HTMLFormElement>) => {
                e.preventDefault()
                setErrorMsg(null)
                createCustomTypeMutation.mutate()
              }}
              className="petdesk-card space-y-4 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('quickAction.logTypeNameLabel')}
                </label>
                <span className="rounded-full bg-[var(--color-cream-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-text-soft)]">
                  {t('quickAction.customTypeQuotaBadge', {
                    used: customTypeQuota.currentCount,
                    limit: customTypeQuota.effectiveLimit,
                  })}
                </span>
              </div>
              <div className="!mt-1.5">
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder={t('quickAction.logTypeNamePlaceholder')}
                  className="petdesk-pill w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div>
                <p className="text-xs font-bold text-[var(--color-text-soft)]">
                  {t('quickAction.chooseIcon')}
                </p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {CUSTOM_ICON_CHOICES.map((choice) => {
                    const Icon = getCareIcon(choice.key)
                    const active = newTypeIcon === choice.key
                    return (
                      <button
                        key={choice.key}
                        type="button"
                        onClick={() => setNewTypeIcon(choice.key)}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-[11px] font-semibold cursor-pointer ${
                          active
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                            : 'border-[var(--color-divider)] bg-[var(--color-bg)] text-[var(--color-text-soft)]'
                        }`}
                      >
                        <Icon className="h-6 w-6" accentColor={newTypeColor} />
                        <span>{getLocalizedCustomIconLabel(language, choice.key, choice.label)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-[var(--color-text-soft)]">
                  {t('quickAction.accentColor')}
                </p>
                <div className="mt-2 flex gap-2.5">
                  {CUSTOM_COLOR_CHOICES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewTypeColor(hex)}
                      aria-label={t('quickAction.selectColorAria', { hex })}
                      className={`h-8 w-8 rounded-full transition cursor-pointer ${
                        newTypeColor === hex ? 'ring-2 ring-[var(--color-text)] ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </form>
          )}

          {/* VIEW 4: REMINDER CATEGORY SELECTION (Screenshot 2: Weight, Vaccine, Appointment, Medication) */}
          {step === 'reminder-category' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-heading text-xl font-bold text-[var(--color-text)]">
                  {t('quickAction.reminderQuestion')}
                </h3>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {selectedPet
                    ? t('quickAction.reminderDedicated', { name: selectedPet.name })
                    : t('quickAction.reminderChooseCat')}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                {REMINDER_CATEGORY_META.map((cat) => {
                  const Icon = cat.icon
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setErrorMsg(null)
                        setSelectedReminderCat(cat.key)
                        setReminderTitle(getLocalizedReminderDefaultTitle(language, cat.key))
                        setReminderNote('')
                        goForward('create-reminder')
                      }}
                      className="motion-press flex flex-col items-center gap-3 rounded-2xl border border-[var(--color-divider)] bg-white p-6 text-center shadow-xs hover:border-[var(--color-primary)] hover:bg-[var(--color-cream-soft)] cursor-pointer"
                    >
                      <span
                        className="flex h-14 w-14 items-center justify-center rounded-2xl"
                        style={{ backgroundColor: cat.bg }}
                      >
                        <Icon className="h-9 w-9" />
                      </span>
                      <span className="font-heading text-sm font-bold text-[var(--color-text)]">
                        {getLocalizedReminderCategoryLabel(language, cat.key)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* VIEW 5: CREATE REMINDER FORM */}
          {step === 'create-reminder' && (
            <form
              id="create-reminder-form"
              onSubmit={(e: FormEvent<HTMLFormElement>) => {
                e.preventDefault()
                setErrorMsg(null)
                submitReminderOptimistically()
              }}
              className="space-y-4"
            >
              {/* Notification Preview */}
              <div className="flex items-center gap-3 rounded-2xl bg-[var(--color-cream-soft)] p-3.5">
                <BellColorIcon className="h-7 w-7 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
                    {t('quickAction.notificationPreview')}
                  </p>
                  <p className="truncate text-sm font-bold text-[var(--color-text)]">
                    {(reminderTitle.trim() || t('quickAction.defaultReminderLabel')) +
                      (selectedPet ? ` - ${selectedPet.name}` : '')}
                  </p>
                  <p className="truncate text-xs text-[var(--color-text-soft)]">
                    {(reminderNote.replace(/\s+/g, ' ').trim() ||
                      reminderTitle.trim() ||
                      t('quickAction.defaultReminderLabel')) +
                      (selectedPet ? ` - ${selectedPet.name}` : '')}
                  </p>
                </div>
              </div>

              {/* One-off / Repeating Toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-full bg-white p-1 border border-[var(--color-divider)]">
                <button
                  type="button"
                  onClick={() => setReminderSchedule('ONE_OFF')}
                  className={`petdesk-pill py-2 text-xs font-bold transition cursor-pointer ${
                    reminderSchedule === 'ONE_OFF'
                      ? 'bg-[var(--color-primary)] text-white shadow-xs'
                      : 'text-[var(--color-text-soft)]'
                  }`}
                >
                  {t('quickAction.oneOff')}
                </button>
                <button
                  type="button"
                  onClick={() => setReminderSchedule('REPEATING')}
                  className={`petdesk-pill py-2 text-xs font-bold transition cursor-pointer ${
                    reminderSchedule === 'REPEATING'
                      ? 'bg-[var(--color-secondary)] text-white shadow-xs'
                      : 'text-[var(--color-text-soft)]'
                  }`}
                >
                  {t('quickAction.repeating')}
                </button>
              </div>

              <div className="petdesk-card space-y-3.5 p-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                    {t('quickAction.whatNeedsDone')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={reminderTitle}
                    onChange={(e) => setReminderTitle(e.target.value)}
                    placeholder={t('quickAction.reminderTitlePlaceholder')}
                    className="petdesk-pill mt-1.5 block w-full min-w-0 max-w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                    {t('quickAction.reminderDateTimeLabel')}
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={reminderDueAt}
                    onChange={(e) => setReminderDueAt(e.target.value)}
                    className="petdesk-pill mt-1.5 block w-full min-w-0 max-w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>

                {reminderSchedule === 'REPEATING' && (
                  <div>
                    <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                      {t('quickAction.repeatEvery')}
                    </label>
                    <select
                      value={reminderInterval}
                      onChange={(e) => setReminderInterval(e.target.value as RepeatInterval)}
                      className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                    >
                      {REPEAT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {getLocalizedRepeatIntervalLabel(language, opt.value)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                    {t('quickAction.notesOptional')}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={reminderNote}
                    onChange={(e) => setReminderNote(e.target.value)}
                    placeholder={t('quickAction.reminderNotesPlaceholder')}
                    className="mt-1.5 w-full resize-none rounded-2xl border border-[var(--color-border)] p-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </form>
          )}

          {/* VIEW 6: ADD NEW PET */}
          {step === 'add-pet' && (
            <form
              id="add-pet-form"
              onSubmit={(e: FormEvent<HTMLFormElement>) => {
                e.preventDefault()
                setErrorMsg(null)
                createPetMutation.mutate()
              }}
              className="petdesk-card space-y-4 p-4"
            >
              {/* Live Mochi Avatar Preview + Inline Customizer */}
              <div className="rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <PetAvatar config={petMochi} size="lg" shape="squircle" ring />
                    <div>
                      <p className="font-heading text-xs font-extrabold text-[var(--color-text)]">
                        {petName.trim()
                          ? t('pets.mochiInlineTitle', { name: petName.trim() })
                          : t('pets.mochiInlineDefault')}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {t('pets.mochiInlineHint')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPetMochiOpen((prev) => !prev)
                      setPetMochiCustomized(true)
                    }}
                    className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-2xs hover:border-[var(--color-primary)] cursor-pointer"
                  >
                    <Palette className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                    {petMochiOpen ? t('common.done') : t('pets.style')}
                  </button>
                </div>

                {petMochiOpen && (
                  <div className="motion-modal-enter mt-3 border-t border-[var(--color-divider)] pt-3">
                    <MochiAvatarBuilder
                      value={petMochi}
                      onChange={(next) => {
                        setPetMochi(next)
                        setPetMochiCustomized(true)
                      }}
                      petName={petName}
                      species={petSpecies}
                      compact
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.nameLabel')}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={petName}
                  onChange={(e) => setPetName(e.target.value)}
                  placeholder={t('pets.namePlaceholder')}
                  className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.speciesLabel')}
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(['Dog', 'Cat', 'Rabbit', 'Bird', 'Other'] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setPetSpecies(sp)
                        setPetMochi((prev) => ({ ...prev, ears: defaultEarsForSpecies(sp) }))
                      }}
                      className={`motion-press petdesk-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                        petSpecies === sp
                          ? 'bg-[var(--color-secondary)] text-white'
                          : 'border border-[var(--color-border)] bg-white text-[var(--color-text-soft)]'
                      }`}
                    >
                      <PetSpeciesEmoji species={sp} className="h-4 w-4" />
                      <span>{getLocalizedSpeciesLabel(language, sp)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.breedLabel')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={petBreed}
                  onChange={(e) => setPetBreed(e.target.value)}
                  placeholder={t('pets.breedPlaceholder')}
                  className="petdesk-pill mt-1.5 w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                  {t('pets.birthdateLabel')}
                </label>
                <input
                  type="date"
                  value={petBirthdate}
                  onChange={(e) => setPetBirthdate(e.target.value)}
                  className="petdesk-pill mt-1.5 block w-full min-w-0 max-w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  {t('pets.birthdateHint')}
                </p>
              </div>
            </form>
          )}
          </>
          )}
          </div>
        </div>

        {/* Sticky Bottom Save Footer (shown on form steps) */}
        {!isLoadingPets &&
          !needsPetFirst &&
          (step === 'create-log' ||
            step === 'new-type' ||
            step === 'create-reminder' ||
            step === 'add-pet') && (
          <div className="shrink-0 border-t border-[var(--color-divider)] bg-white px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-4">
            <button
              type="submit"
              form={
                step === 'create-log'
                  ? 'create-care-log-form'
                  : step === 'new-type'
                    ? 'create-custom-type-form'
                    : step === 'create-reminder'
                      ? 'create-reminder-form'
                      : 'add-pet-form'
              }
              disabled={
                createCustomTypeMutation.isPending ||
                createPetMutation.isPending
              }
              className="motion-press petdesk-pill flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {(createCustomTypeMutation.isPending ||
                createPetMutation.isPending) && <Loader2 className="h-4 w-4 animate-spin" />}
              {step === 'create-log'
                ? t('common.save')
                : step === 'new-type'
                  ? t('quickAction.createLogType')
                  : step === 'create-reminder'
                    ? t('quickAction.saveReminder')
                    : t('pets.addPet')}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

export function QuickActionSheet() {
  const { sheetOpen, sheetInitialView, sheetDefaultDate, sheetSessionKey, closeSheet } =
    useQuickAction()

  if (!sheetOpen) return null

  return (
    <QuickActionSheetInner
      key={sheetSessionKey}
      initialView={sheetInitialView}
      defaultDate={sheetDefaultDate}
      onClose={closeSheet}
    />
  )
}
