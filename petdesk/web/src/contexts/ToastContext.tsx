import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastTone = 'error' | 'info' | 'success'

export interface ToastInput {
  message: string
  tone?: ToastTone
  durationMs?: number
}

interface ToastEntry {
  id: string
  message: string
  tone: ToastTone
}

interface ToastContextValue {
  showToast: (input: ToastInput | string) => void
  dismissToast: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([])
  const timersRef = useRef<Map<string, number>>(new Map())

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    (input: ToastInput | string) => {
      const opts = typeof input === 'string' ? { message: input } : input
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const tone: ToastTone = opts.tone ?? 'error'
      const durationMs = opts.durationMs ?? (tone === 'error' ? 4500 : 3000)

      setToasts((prev) => [...prev.slice(-2), { id, message: opts.message, tone }])

      const timer = window.setTimeout(() => {
        timersRef.current.delete(id)
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, durationMs)
      timersRef.current.set(id, timer)
    },
    [],
  )

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-sm flex-col gap-2 md:bottom-5 md:right-5 md:left-auto md:mx-0"
        >
          {toasts.map((toast) => {
            const Icon =
              toast.tone === 'error'
                ? AlertCircle
                : toast.tone === 'success'
                  ? CheckCircle2
                  : Info
            const toneStyles =
              toast.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/35 dark:bg-red-950/90 dark:text-red-200'
                : toast.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-950/90 dark:text-emerald-200'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'

            return (
              <div
                key={toast.id}
                role="status"
                className={`motion-dropdown-enter pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold shadow-lg ${toneStyles}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="motion-press rounded-full p-1 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
