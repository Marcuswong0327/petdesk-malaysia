import { useState, type FormEvent } from 'react'
import { CheckCircle2, Gift, X } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { normalizeReferralCode } from '../../lib/referral'
import { useLanguage } from '../../contexts/LanguageContext'

function getDismissStorageKey(userId: string): string {
  return `petdesk_ref_nudge_dismissed_v1_${userId}`
}

export function ReferralCodeNudge({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(getDismissStorageKey(userId)) === '1'
    } catch {
      return false
    }
  })
  const [expanded, setExpanded] = useState(false)
  const [code, setCode] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [linkedName, setLinkedName] = useState<string | null>(null)

  const applyMutation = useMutation({
    mutationFn: (cleanCode: string) => api.applyReferralCode(cleanCode),
    onSuccess: async (res) => {
      setErrorMsg(null)
      setLinkedName(res.referredBy.displayName)
      setCode('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['referrals', 'me'] }),
      ])
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : t('referral.applyFailed'))
    },
  })

  if (dismissed) return null

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(getDismissStorageKey(userId), '1')
    } catch {
      // Ignore storage errors
    }
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMsg(null)
    const clean = normalizeReferralCode(code)
    if (clean.length < 3) {
      setErrorMsg(t('referral.invalidCodeError'))
      return
    }
    applyMutation.mutate(clean)
  }

  if (linkedName) {
    return (
      <div className="motion-pop mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
        <span className="flex items-center gap-2 min-w-0 truncate">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="truncate">{t('referral.linkedSuccess', { name: linkedName })}</span>
        </span>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t('referral.nudgeDismissAria')}
          className="motion-press flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )
  }

  return (
    <div className="petdesk-card mb-4 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Gift className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-xs font-extrabold text-[var(--color-text)]">
            {t('referral.haveCodeLabel')}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="petdesk-pill motion-press bg-[var(--color-secondary)] px-3 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-[var(--color-secondary-hover)] cursor-pointer"
            >
              {t('referral.nudgeEnter')}
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('referral.nudgeDismissAria')}
            className="motion-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-black/5 hover:text-[var(--color-text)] dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <form onSubmit={handleSubmit} className="motion-dropdown-enter mt-2.5 space-y-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={24}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase())
                if (errorMsg) setErrorMsg(null)
              }}
              placeholder={t('referral.enterCodePlaceholder')}
              className="petdesk-pill min-w-0 flex-1 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={applyMutation.isPending || code.trim().length < 3}
              className="petdesk-pill motion-press shrink-0 bg-[var(--color-primary)] px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              {applyMutation.isPending ? t('referral.applying') : t('referral.apply')}
            </button>
          </div>
          {errorMsg && (
            <p className="rounded-xl bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
              {errorMsg}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
