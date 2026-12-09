import { CalendarDays, ShieldCheck, Syringe, Scale } from 'lucide-react'
import { AppShell } from '../components/Layout/AppShell'

export function CalendarPage() {
  return (
    <AppShell>
      <header className="mb-4">
        <h1 className="font-heading text-2xl font-extrabold text-[var(--color-text)]">
          Vaccine &amp; Care <span className="text-[var(--color-primary)]">Calendar</span>
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Coming in Phase 2 — stay ahead of vaccines, deworming, and repeating care reminders.
        </p>
      </header>

      <div className="petdesk-card p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <CalendarDays className="h-6 w-6" />
          </span>
          <div>
            <span className="rounded-full bg-[var(--color-secondary)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
              Phase 2 Roadmap
            </span>
            <h2 className="mt-1 font-heading text-lg font-bold text-[var(--color-text)]">
              Unified Pet Health Schedule
            </h2>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[var(--color-cream-soft)] p-4">
            <Syringe className="h-5 w-5 text-[var(--color-primary)]" />
            <p className="mt-2 font-heading text-sm font-bold text-[var(--color-text)]">
              Vaccine Calendar
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Annual boosters, puppy/kitten series, and clinic due dates in one view.
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-cream-soft)] p-4">
            <ShieldCheck className="h-5 w-5 text-[var(--color-secondary-hover)]" />
            <p className="mt-2 font-heading text-sm font-bold text-[var(--color-text)]">
              19 Care Log Types
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Tap the center <strong>+</strong> button now to preview scheduling Deworming,
              Medication, Flea, Bath, and more.
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-cream-soft)] p-4">
            <Scale className="h-5 w-5 text-[var(--color-accent-dark)]" />
            <p className="mt-2 font-heading text-sm font-bold text-[var(--color-text)]">
              Weight Alerts
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Monthly weight trend checks to spot early health changes sooner.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
