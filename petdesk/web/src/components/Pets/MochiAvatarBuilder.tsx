import { useState } from 'react'
import { Check, Shuffle, Sparkles } from 'lucide-react'
import {
  MOCHI_ACCESSORY_OPTIONS,
  MOCHI_BG_PALETTES,
  MOCHI_COAT_PALETTES,
  MOCHI_EARS_OPTIONS,
  MOCHI_FACE_OPTIONS,
  MOCHI_PATTERN_OPTIONS,
  defaultEarsForSpecies,
  randomizeMochiAvatar,
  type MochiAvatarConfig,
} from '../../lib/mochiAvatar'
import { MochiAvatarSvg } from './PetAvatar'

type BuilderTab = 'ears' | 'coat' | 'pattern' | 'face' | 'accessory' | 'bg'

const BUILDER_TABS: ReadonlyArray<{ id: BuilderTab; label: string }> = [
  { id: 'ears', label: 'Ears' },
  { id: 'coat', label: 'Coat' },
  { id: 'pattern', label: 'Pattern' },
  { id: 'face', label: 'Face' },
  { id: 'accessory', label: 'Extras' },
  { id: 'bg', label: 'Backdrop' },
]

export interface MochiAvatarBuilderProps {
  value: MochiAvatarConfig
  onChange: (next: MochiAvatarConfig) => void
  petName?: string
  species?: string
  compact?: boolean
}

export function MochiAvatarBuilder({
  value,
  onChange,
  petName,
  species,
  compact = false,
}: MochiAvatarBuilderProps) {
  const [activeTab, setActiveTab] = useState<BuilderTab>('ears')
  const [popKey, setPopKey] = useState(0)

  const applyChange = (next: MochiAvatarConfig) => {
    setPopKey((k) => k + 1)
    onChange(next)
  }

  const handleShuffle = () => {
    applyChange(randomizeMochiAvatar(species))
  }

  const handleMatchSpecies = () => {
    applyChange({
      ...value,
      ears: defaultEarsForSpecies(species),
    })
  }

  return (
    <div className="space-y-3.5">
      {/* Live Mochi Preview Stage */}
      <div className="flex flex-col items-center rounded-2xl border border-[var(--color-divider)] bg-[var(--color-cream-soft)] px-4 py-4">
        <div className="relative">
          <div
            key={popKey}
            className={`${popKey > 0 ? 'motion-pop' : ''} ${
              compact ? 'h-24 w-24' : 'h-28 w-28'
            } overflow-hidden rounded-3xl border-2 border-[var(--color-surface)] shadow-md dark:border-[var(--color-border)]`}
          >
            <MochiAvatarSvg
              config={value}
              title={petName ? `${petName} Mochi preview` : 'Mochi pet avatar preview'}
            />
          </div>
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </span>
        </div>

        {petName?.trim() && (
          <p className="mt-2 font-heading text-sm font-extrabold text-[var(--color-text)]">
            {petName.trim()}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--color-text)] shadow-2xs hover:border-[var(--color-primary)] cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            Surprise Me
          </button>
          {species && (
            <button
              type="button"
              onClick={handleMatchSpecies}
              className="motion-press petdesk-pill inline-flex items-center gap-1.5 border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-soft)] hover:border-[var(--color-secondary)] cursor-pointer"
            >
              Match {species} Ears
            </button>
          )}
        </div>
      </div>

      {/* Category Pill Tabs */}
      <div
        role="tablist"
        aria-label="Mochi avatar traits"
        className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {BUILDER_TABS.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`motion-press petdesk-pill shrink-0 px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                active
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-soft)] hover:border-[var(--color-primary)]'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Trait Swatch Grid */}
      <div key={activeTab} className="motion-step-forward">
        {activeTab === 'ears' && (
          <div className="grid grid-cols-3 gap-2">
            {MOCHI_EARS_OPTIONS.map((opt) => {
              const selected = value.ears === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyChange({ ...value, ears: opt.id })}
                  className={`motion-press flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-2xs'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                  }`}
                >
                  <span className="h-12 w-12 overflow-hidden rounded-xl">
                    <MochiAvatarSvg config={{ ...value, ears: opt.id }} />
                  </span>
                  <span className="text-[11px] font-bold text-[var(--color-text)]">
                    {opt.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {activeTab === 'coat' && (
          <div className="grid grid-cols-5 gap-2">
            {MOCHI_COAT_PALETTES.map((palette) => {
              const selected = value.coat === palette.id
              return (
                <button
                  key={palette.id}
                  type="button"
                  onClick={() => applyChange({ ...value, coat: palette.id })}
                  aria-label={`Coat color ${palette.label}`}
                  className={`motion-press flex flex-col items-center gap-1 rounded-2xl border px-1.5 py-2 cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-2xs'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                  }`}
                >
                  <span
                    className="relative flex h-9 w-9 items-center justify-center rounded-full border border-black/15 shadow-inner dark:border-white/20"
                    style={{
                      background: `radial-gradient(circle at 35% 30%, ${palette.highlight}, ${palette.main} 60%, ${palette.shadow})`,
                    }}
                  >
                    {selected && (
                      <Check
                        className={`h-4 w-4 ${
                          palette.id === 'cocoa' || palette.id === 'sesame'
                            ? 'text-white'
                            : 'text-[#3B2F2F]'
                        }`}
                      />
                    )}
                  </span>
                  <span className="max-w-full truncate text-[10px] font-bold text-[var(--color-text)]">
                    {palette.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {activeTab === 'pattern' && (
          <div className="grid grid-cols-3 gap-2">
            {MOCHI_PATTERN_OPTIONS.map((opt) => {
              const selected = value.pattern === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyChange({ ...value, pattern: opt.id })}
                  className={`motion-press flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-2xs'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                  }`}
                >
                  <span className="h-12 w-12 overflow-hidden rounded-xl">
                    <MochiAvatarSvg config={{ ...value, pattern: opt.id }} />
                  </span>
                  <span className="text-[11px] font-bold text-[var(--color-text)]">
                    {opt.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {activeTab === 'face' && (
          <div className="grid grid-cols-4 gap-2">
            {MOCHI_FACE_OPTIONS.map((opt) => {
              const selected = value.face === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyChange({ ...value, face: opt.id })}
                  className={`motion-press flex flex-col items-center gap-1 rounded-2xl border p-1.5 text-center cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-2xs'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                  }`}
                >
                  <span className="h-11 w-11 overflow-hidden rounded-xl">
                    <MochiAvatarSvg config={{ ...value, face: opt.id }} />
                  </span>
                  <span className="max-w-full truncate text-[10px] font-bold text-[var(--color-text)]">
                    {opt.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {activeTab === 'accessory' && (
          <div className="grid grid-cols-4 gap-2">
            {MOCHI_ACCESSORY_OPTIONS.map((opt) => {
              const selected = value.accessory === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyChange({ ...value, accessory: opt.id })}
                  className={`motion-press flex flex-col items-center gap-1 rounded-2xl border p-1.5 text-center cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-2xs'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                  }`}
                >
                  <span className="h-11 w-11 overflow-hidden rounded-xl">
                    <MochiAvatarSvg config={{ ...value, accessory: opt.id }} />
                  </span>
                  <span className="max-w-full truncate text-[10px] font-bold text-[var(--color-text)]">
                    {opt.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {activeTab === 'bg' && (
          <div className="grid grid-cols-4 gap-2">
            {MOCHI_BG_PALETTES.map((palette) => {
              const selected = value.bg === palette.id
              return (
                <button
                  key={palette.id}
                  type="button"
                  onClick={() => applyChange({ ...value, bg: palette.id })}
                  aria-label={`Backdrop ${palette.label}`}
                  className={`motion-press flex flex-col items-center gap-1 rounded-2xl border px-2 py-2 cursor-pointer ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] shadow-2xs'
                      : 'border-[var(--color-divider)] bg-[var(--color-surface)] hover:border-[var(--color-border)]'
                  }`}
                >
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 dark:border-white/15"
                    style={{
                      background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`,
                    }}
                  >
                    {selected && (
                      <Check
                        className={`h-4 w-4 ${palette.isDark ? 'text-[#F6CE5B]' : 'text-[#3B2F2F]'}`}
                      />
                    )}
                  </span>
                  <span className="text-[10px] font-bold text-[var(--color-text)]">
                    {palette.label}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
