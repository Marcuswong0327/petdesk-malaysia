import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ImagePlus, Loader2, Trash2, X } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  api,
  uploadPhotoFile,
  type ExpenseCategory,
  type PetExpenseItem,
  type PetItem,
} from '../../lib/api'
import { toLocalDateInputValue } from '../../lib/galleryUtils'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import { blurActiveFormControl, useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const EXPENSE_CATS: readonly ExpenseCategory[] = [
  'VET',
  'FOOD',
  'GROOMING',
  'MEDICATION',
  'SUPPLIES',
  'BOARDING',
  'INSURANCE',
  'OTHER',
]

export interface AddExpenseSheetProps {
  open: boolean
  pet: PetItem | null
  expense?: PetExpenseItem | null
  onClose: () => void
}

function AddExpenseSheetInner({
  pet,
  expense,
  onClose,
}: {
  pet: PetItem
  expense?: PetExpenseItem | null
  onClose: () => void
}) {
  const isEditing = Boolean(expense)
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const { showToast } = useToast()

  const [closing, setClosing] = useState(false)
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'VET')
  const [amountInput, setAmountInput] = useState(() =>
    expense ? (expense.amountCents / 100).toFixed(2) : '',
  )
  const [title, setTitle] = useState(expense?.title ?? '')
  const [spentAt, setSpentAt] = useState(
    () => expense?.spentAt ?? toLocalDateInputValue(new Date()),
  )
  const [vendorName, setVendorName] = useState(expense?.vendorName ?? '')
  const [note, setNote] = useState(expense?.note ?? '')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(expense?.receiptUrl ?? null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useBodyScrollLock(true)

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open: true,
    onDismiss: onClose,
    disabled: closing,
  })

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

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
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
    if (photoPreview && photoPreview.startsWith('blob:')) URL.revokeObjectURL(photoPreview)
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
    setPhotoRemoved(false)
  }

  const clearPhoto = () => {
    if (photoPreview && photoPreview.startsWith('blob:')) URL.revokeObjectURL(photoPreview)
    setPhotoFile(null)
    setPhotoPreview(null)
    setPhotoRemoved(true)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsedAmount = Number(amountInput.replace(/,/g, '').trim())
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new Error(t('vault.invalidAmountError'))
      }
      const amountCents = Math.round(parsedAmount * 100)
      const cleanTitle = title.trim()
      if (!cleanTitle) {
        throw new Error(t('vault.expenseTitleRequired'))
      }

      let receipt: { objectKey: string; url: string } | null | undefined = undefined
      if (photoFile) {
        const uploaded = await uploadPhotoFile(photoFile, 'vault')
        receipt = { objectKey: uploaded.objectKey, url: uploaded.url }
      } else if (photoRemoved) {
        receipt = null
      }

      if (expense) {
        return api.updatePetExpense(pet.id, expense.id, {
          category,
          title: cleanTitle,
          amountCents,
          spentAt,
          vendorName: vendorName.trim() || null,
          note: note.trim() || null,
          ...(receipt !== undefined ? { receipt } : {}),
        })
      }

      return api.createPetExpense(pet.id, {
        category,
        title: cleanTitle,
        amountCents,
        spentAt,
        vendorName: vendorName.trim() || null,
        note: note.trim() || null,
        receipt: receipt ?? null,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['vault-expenses', pet.id] })
      showToast({
        message: isEditing ? t('vault.expenseUpdated') : t('vault.expenseSaved'),
        tone: 'success',
      })
      requestClose()
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('vault.expenseSaveFailed'))
    },
  })

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    saveMutation.mutate()
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? t('vault.editExpenseTitle') : t('vault.addExpenseTitle')}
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
          if (closing && e.target === e.currentTarget) onClose()
        }}
        className={`flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--color-divider)] bg-[var(--color-surface)] shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
      >
        {/* Header */}
        <div
          data-sheet-drag-handle="true"
          className="shrink-0 border-b border-[var(--color-divider)] px-5 pb-3.5 pt-2.5"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-[var(--color-border)] sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
                {isEditing ? t('vault.editExpenseTitle') : t('vault.addExpenseTitle')}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">{pet.name}</p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('common.close')}
              className="motion-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-cream-soft)] text-[var(--color-text-soft)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Form */}
        <form
          id="add-expense-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
        >
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Category Chips */}
          <div>
            <p className="text-xs font-bold text-[var(--color-text-soft)]">
              {t('vault.expenseCategoryLabel')}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {EXPENSE_CATS.map((cat) => {
                const active = category === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`motion-press petdesk-pill px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      active
                        ? 'bg-[var(--color-primary)] text-white shadow-2xs'
                        : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {t(`vault.expenseCat.${cat}` as const)}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                {t('vault.amountLabel')}
              </label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--color-text-muted)]">
                  RM
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="petdesk-pill w-full border border-[var(--color-border)] bg-[var(--color-bg)] py-2 pl-10 pr-3.5 text-sm font-extrabold text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--color-text-soft)]">
                {t('vault.expenseDateLabel')}
              </label>
              <input
                type="date"
                required
                value={spentAt}
                onChange={(e) => setSpentAt(e.target.value)}
                className="petdesk-pill mt-1 w-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">
              {t('vault.titleLabel')}
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('vault.expenseTitlePlaceholder')}
              className="petdesk-pill mt-1 w-full border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">
              {t('vault.vendorLabel')}
            </label>
            <input
              type="text"
              maxLength={80}
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder={t('vault.vendorPlaceholder')}
              className="petdesk-pill mt-1 w-full border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-2 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--color-text-soft)]">
              {t('vault.notesLabel')}
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('vault.expenseNotesPlaceholder')}
              className="mt-1 w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>

          {/* Optional Receipt Photo */}
          <div>
            <p className="text-xs font-bold text-[var(--color-text-soft)]">
              {t('vault.receiptPhotoLabel')}
            </p>
            {photoPreview ? (
              <div className="mt-1.5 flex items-center gap-3 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] p-2.5">
                <img
                  src={photoPreview}
                  alt={t('vault.receiptPhotoAlt')}
                  className="h-14 w-14 rounded-xl object-cover"
                />
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="motion-press inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('vault.removePhoto')}
                </button>
              </div>
            ) : (
              <label className="motion-press mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-cream-soft)] px-4 py-3 text-xs font-bold text-[var(--color-text-soft)] hover:border-[var(--color-primary)]">
                <ImagePlus className="h-4 w-4 text-[var(--color-primary)]" />
                <span>{t('vault.uploadReceiptPhoto')}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="shrink-0 border-t border-[var(--color-divider)] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3">
          <button
            type="submit"
            form="add-expense-form"
            disabled={saveMutation.isPending}
            className="motion-press petdesk-pill flex w-full items-center justify-center gap-2 bg-[var(--color-primary)] py-2.5 text-sm font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
          >
            {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEditing ? t('vault.updateExpense') : t('vault.saveExpense')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function AddExpenseSheet({ open, pet, expense, onClose }: AddExpenseSheetProps) {
  if (!open || !pet) return null
  return (
    <AddExpenseSheetInner
      key={`${pet.id}-${expense?.id ?? 'new'}`}
      pet={pet}
      expense={expense}
      onClose={onClose}
    />
  )
}
