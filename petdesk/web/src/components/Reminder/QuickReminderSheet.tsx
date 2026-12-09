import { useEffect, useState, type FormEvent } from 'react'
import {
  Activity,
  Bandage,
  Bath,
  Bug,
  CalendarClock,
  CheckCircle2,
  Droplets,
  Footprints,
  HeartPulse,
  Moon,
  Pill,
  PlusCircle,
  Scissors,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Utensils,
  AlertTriangle,
  ArrowLeft,
  X,
  type LucideIcon,
} from 'lucide-react'

export interface CareCategory {
  id: string
  label: string
  icon: LucideIcon
  tint: string
}

export const CARE_CATEGORIES: CareCategory[] = [
  { id: 'deworming', label: 'Deworming', icon: ShieldAlert, tint: '#F5842B' },
  { id: 'medication', label: 'Medication', icon: Pill, tint: '#E85D75' },
  { id: 'bath', label: 'Bath', icon: Bath, tint: '#66C5BD' },
  { id: 'flea', label: 'Flea', icon: Bug, tint: '#DF711B' },
  { id: 'food', label: 'Food', icon: Utensils, tint: '#52B2AA' },
  { id: 'appointment', label: 'Appointment', icon: CalendarClock, tint: '#F5842B' },
  { id: 'feces', label: 'Feces', icon: AlertTriangle, tint: '#B8743B' },
  { id: 'treatment', label: 'Treatment', icon: Stethoscope, tint: '#66C5BD' },
  { id: 'tick', label: 'Tick', icon: Bug, tint: '#D9534F' },
  { id: 'vomit', label: 'Vomit', icon: AlertTriangle, tint: '#EA6A2A' },
  { id: 'urine', label: 'Urine', icon: Droplets, tint: '#C99214' },
  { id: 'surgery', label: 'Surgery', icon: HeartPulse, tint: '#E85D75' },
  { id: 'grooming', label: 'Grooming', icon: Sparkles, tint: '#F5842B' },
  { id: 'walk', label: 'Walk', icon: Footprints, tint: '#52B2AA' },
  { id: 'behaviour', label: 'Behaviour', icon: Activity, tint: '#C99214' },
  { id: 'nails', label: 'Nails', icon: Scissors, tint: '#8A796E' },
  { id: 'sleep', label: 'Sleep', icon: Moon, tint: '#66C5BD' },
  { id: 'scar', label: 'Scar', icon: Bandage, tint: '#DF711B' },
  { id: 'new-type', label: 'New Type', icon: PlusCircle, tint: '#F5842B' },
]

interface QuickReminderSheetProps {
  open: boolean
  onClose: () => void
}

export function QuickReminderSheet({ open, onClose }: QuickReminderSheetProps) {
  const [frequency, setFrequency] = useState<'one-off' | 'repeating'>('one-off')
  const [selected, setSelected] = useState<CareCategory | null>(null)
  const [customTitle, setCustomTitle] = useState('')
  const [dateTime, setDateTime] = useState('')
  const [repeatEvery, setRepeatEvery] = useState('Monthly')
  const [notes, setNotes] = useState('')
  const [savedBanner, setSavedBanner] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const handleClose = () => {
    setSelected(null)
    setSavedBanner(null)
    onClose()
  }

  const handleSavePreview = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selected) return
    const label = selected.id === 'new-type' && customTitle.trim() ? customTitle.trim() : selected.label
    const cadence = frequency === 'repeating' ? `${repeatEvery} repeating` : 'One-off'
    setSavedBanner(`Preview saved: ${label} (${cadence}) — cloud reminder sync launches in Phase 2!`)
    setSelected(null)
    setCustomTitle('')
    setNotes('')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={handleClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            {selected && (
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Back to categories"
                className="rounded-full p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div>
              <h2 className="font-heading text-lg font-bold text-[var(--color-text)]">
                Schedule a Reminder
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Quick care log &amp; reminder preview
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close reminder sheet"
            className="rounded-full p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* One-off / Repeating Segmented Toggle */}
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-full bg-[var(--color-bg)] p-1">
          <button
            type="button"
            onClick={() => setFrequency('one-off')}
            className={`petdesk-pill py-2 text-xs font-bold transition cursor-pointer ${
              frequency === 'one-off'
                ? 'bg-[var(--color-primary)] text-white shadow-sm'
                : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
            }`}
          >
            One-off
          </button>
          <button
            type="button"
            onClick={() => setFrequency('repeating')}
            className={`petdesk-pill py-2 text-xs font-bold transition cursor-pointer ${
              frequency === 'repeating'
                ? 'bg-[var(--color-secondary)] text-white shadow-sm'
                : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'
            }`}
          >
            Repeating
          </button>
        </div>

        {savedBanner && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--color-secondary-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-text)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-secondary-hover)]" />
            <span>{savedBanner}</span>
          </div>
        )}

        {!selected ? (
          <div className="mt-4 grid grid-cols-4 gap-2.5 sm:grid-cols-5">
            {CARE_CATEGORIES.map((cat) => {
              const Icon = cat.icon
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSavedBanner(null)
                    setSelected(cat)
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-transparent bg-[var(--color-bg)] p-2.5 text-center transition hover:border-[var(--color-primary)] hover:bg-white cursor-pointer"
                >
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-xs"
                    style={{ color: cat.tint }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="line-clamp-1 text-[11px] font-semibold text-[var(--color-text)]">
                    {cat.label}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <form onSubmit={handleSavePreview} className="mt-4 space-y-3.5">
            <div className="flex items-center gap-3 rounded-xl bg-[var(--color-bg)] p-3">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white"
                style={{ color: selected.tint }}
              >
                <selected.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-heading text-sm font-bold text-[var(--color-text)]">
                  {selected.label}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {frequency === 'repeating' ? 'Repeating reminder' : 'One-off reminder'}
                </p>
              </div>
            </div>

            {selected.id === 'new-type' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">
                  Custom Care Type Name
                </label>
                <input
                  type="text"
                  required
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g., Ear Drops, Vitamin Supplement"
                  className="petdesk-pill w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">
                Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="petdesk-pill w-full border border-[var(--color-border)] px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            {frequency === 'repeating' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">
                  Repeat Interval
                </label>
                <select
                  value={repeatEvery}
                  onChange={(e) => setRepeatEvery(e.target.value)}
                  className="petdesk-pill w-full border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm focus:border-[var(--color-primary)] focus:outline-none"
                >
                  <option>Daily</option>
                  <option>Weekly</option>
                  <option>Every 2 Weeks</option>
                  <option>Monthly</option>
                  <option>Every 3 Months</option>
                  <option>Yearly</option>
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-text-soft)]">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Dosage, vet clinic note, or observation..."
                className="w-full rounded-2xl border border-[var(--color-border)] p-3 text-sm focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="petdesk-pill w-full bg-[var(--color-primary)] py-3 text-sm font-bold text-white transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              Save Reminder Preview
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
