import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CheckCircle2,
  ExternalLink,
  Gift,
  Loader2,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type RewardCatalogItem, type UserRedemptionItem } from '../../lib/api'
import { useLanguage } from '../../contexts/LanguageContext'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useSheetSwipeToDismiss } from '../../hooks/useSheetSwipeToDismiss'
import { RewardItemVisual } from './RewardItemVisual'

interface RedeemConfirmSheetProps {
  item: RewardCatalogItem | null
  currentPoints: number
  onClose: () => void
}

export function RedeemConfirmSheet({ item, currentPoints, onClose }: RedeemConfirmSheetProps) {
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const [closing, setClosing] = useState(false)
  const [completedRedemption, setCompletedRedemption] = useState<{
    redemption: UserRedemptionItem
    whatsappUrl: string
  } | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const open = Boolean(item)
  useBodyScrollLock(open)

  const redeemMutation = useMutation({
    mutationFn: (rewardItemId: string) => api.redeemReward(rewardItemId),
    onSuccess: async (res) => {
      setErrorMsg(null)
      setCompletedRedemption({
        redemption: res.redemption,
        whatsappUrl: res.whatsappUrl,
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rewards', 'overview'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ])
      // Immediately launch pre-filled WhatsApp handoff in a new tab/window
      window.open(res.whatsappUrl, '_blank', 'noopener,noreferrer')
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('redeemSheet.failed'))
    },
  })

  const { backdropRef, sheetRef } = useSheetSwipeToDismiss({
    open,
    onDismiss: () => {
      setClosing(false)
      setCompletedRedemption(null)
      setErrorMsg(null)
      onClose()
    },
    disabled: closing || redeemMutation.isPending,
  })

  if (!item) return null

  const remainingPoints = Math.max(0, currentPoints - item.pointsCost)
  const requestClose = () => {
    if (redeemMutation.isPending) return
    setClosing(true)
  }

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('redeemSheet.aria', { title: item.title })}
      className={`fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-black/50 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        closing ? 'motion-backdrop-exit' : 'motion-backdrop-enter'
      }`}
      onClick={requestClose}
    >
      <div
        ref={sheetRef}
        className={`flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${
          closing ? 'motion-sheet-exit' : 'motion-sheet-enter'
        }`}
        onAnimationEnd={(e) => {
          if (closing && e.target === e.currentTarget) {
            setClosing(false)
            setCompletedRedemption(null)
            setErrorMsg(null)
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          data-sheet-drag-handle
          className="shrink-0 touch-none select-none bg-[var(--color-accent)] px-5 py-4"
        >
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/15 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-soft)]">
                {completedRedemption
                  ? t('redeemSheet.pointsRedeemed')
                  : t('redeemSheet.confirmExchange')}
              </p>
              <h2 className="truncate font-heading text-lg font-extrabold text-[var(--color-text)]">
                {item.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('redeemSheet.closeAria')}
              className="motion-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/75 text-[var(--color-text)] hover:bg-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {completedRedemption ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center dark:border-emerald-500/30 dark:bg-emerald-500/15">
                <CheckCircle2 className="motion-pop mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2 font-heading text-base font-extrabold text-emerald-950 dark:text-emerald-200">
                  {t('redeemSheet.redemptionCode', {
                    code: completedRedemption.redemption.code,
                  })}
                </p>
                <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-100/90">
                  {t('redeemSheet.deductedMessage', {
                    points: completedRedemption.redemption.pointsSpent,
                  })}
                </p>
              </div>

              <a
                href={completedRedemption.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="petdesk-pill motion-press flex w-full items-center justify-center gap-2 bg-[#25D366] py-3 text-sm font-extrabold text-white shadow-sm hover:brightness-95"
              >
                <MessageCircle className="h-4.5 w-4.5" />
                {t('redeemSheet.openWhatsapp')}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <button
                type="button"
                onClick={requestClose}
                className="petdesk-pill motion-press w-full border border-[var(--color-border)] bg-white py-2.5 text-xs font-bold text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)] cursor-pointer"
              >
                {t('redeemSheet.doneHint')}
              </button>
            </div>
          ) : (
            <>
              <RewardItemVisual
                slug={item.slug}
                title={item.title}
                imageUrl={item.imageUrl}
                size="sheet"
              />

              <p className="text-xs leading-relaxed text-[var(--color-text-soft)]">
                {item.description}
              </p>

              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--color-cream-soft)] p-3 text-center">
                <div>
                  <p className="text-[10px] font-bold uppercase text-[var(--color-text-muted)]">
                    {t('redeemSheet.current')}
                  </p>
                  <p className="font-heading text-sm font-extrabold text-[var(--color-text)]">
                    {t('common.ptsValue', { count: currentPoints })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-[var(--color-text-muted)]">
                    {t('redeemSheet.giftCost')}
                  </p>
                  <p className="font-heading text-sm font-extrabold text-[var(--color-primary)]">
                    -{t('common.ptsValue', { count: item.pointsCost })}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-[var(--color-text-muted)]">
                    {t('redeemSheet.after')}
                  </p>
                  <p className="font-heading text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                    {t('common.ptsValue', { count: remainingPoints })}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100/90">
                <p className="flex items-center gap-1.5 font-extrabold text-emerald-950 dark:text-emerald-200">
                  <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  {t('redeemSheet.howWhatsappWorks')}
                </p>
                <p className="mt-1 leading-relaxed">
                  {t('redeemSheet.howWhatsappBody', { points: item.pointsCost })}
                </p>
              </div>

              {errorMsg && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                  {errorMsg}
                </p>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={redeemMutation.isPending}
                  onClick={requestClose}
                  className="petdesk-pill motion-press flex-1 border border-[var(--color-border)] bg-white py-2.5 text-xs font-bold text-[var(--color-text-soft)] hover:bg-[var(--color-cream-soft)] disabled:opacity-60 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={redeemMutation.isPending}
                  onClick={() => redeemMutation.mutate(item.id)}
                  className="petdesk-pill motion-press inline-flex flex-[1.6] items-center justify-center gap-1.5 bg-[var(--color-primary)] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {redeemMutation.isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {t('redeemSheet.redeeming')}
                    </>
                  ) : (
                    <>
                      <Gift className="h-3.5 w-3.5" />
                      {t('redeemSheet.confirmWhatsapp')}
                    </>
                  )}
                </button>
              </div>

              <p className="flex items-center justify-center gap-1 text-[11px] text-[var(--color-text-muted)]">
                <Sparkles className="h-3 w-3 text-[var(--color-primary)]" />
                {t('rewards.stockLeftMonth', {
                  remaining: item.stockRemaining,
                  cap: item.monthlyCap,
                })}
              </p>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
