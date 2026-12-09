import { Camera, Images, Sparkles } from 'lucide-react'
import { AppShell } from '../components/Layout/AppShell'

const SAMPLE_MONTHS = [
  { month: 'Month 1', label: 'First day home', count: 'Multi-photo album' },
  { month: 'Month 2', label: 'First vaccine milestone', count: 'Multi-photo album' },
  { month: 'Month 3', label: 'Growing fast!', count: 'Multi-photo album' },
]

export function GalleryPage() {
  return (
    <AppShell>
      <header className="mb-4">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
          Monthly Growth <span className="text-[var(--color-primary)]">Gallery</span>
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Coming in Phase 2 — insert multiple photos every month and watch your pet grow.
        </p>
      </header>

      <div className="petdesk-card p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-accent-soft)] text-[var(--color-accent-dark)]">
              <Images className="h-6 w-6" />
            </span>
            <div>
              <span className="rounded-full bg-[var(--color-accent)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--color-text)]">
                Phase 2 Roadmap
              </span>
              <h2 className="mt-1 font-heading text-lg font-bold text-[var(--color-text)]">
                Watch Them Grow, Month by Month
              </h2>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {SAMPLE_MONTHS.map((item) => (
            <div
              key={item.month}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-6 text-center"
            >
              <Camera className="h-7 w-7 text-[var(--color-primary)]" />
              <p className="mt-2 font-heading text-sm font-bold text-[var(--color-text)]">
                {item.month}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">{item.label}</p>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-text-soft)]">
                <Sparkles className="h-3 w-3 text-[var(--color-secondary)]" />
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  )
}
