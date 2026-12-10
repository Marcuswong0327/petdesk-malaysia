import type { ComponentType, SVGProps } from 'react'
import DogFace from '~icons/fluent-emoji/dog-face'
import CatFace from '~icons/fluent-emoji/cat-face'
import RabbitFace from '~icons/fluent-emoji/rabbit-face'
import BirdEmoji from '~icons/fluent-emoji/bird'
import PawPrints from '~icons/fluent-emoji/paw-prints'
import SpiralCalendar from '~icons/fluent-emoji/spiral-calendar'
import CameraWithFlash from '~icons/fluent-emoji/camera-with-flash'
import SpeechBalloon from '~icons/fluent-emoji/speech-balloon'
import GlowingStar from '~icons/fluent-emoji/glowing-star'
import MemoEmoji from '~icons/fluent-emoji/memo'

type EmojiIconComponent = ComponentType<SVGProps<SVGSVGElement>>

const SPECIES_EMOJI_MAP: Record<string, EmojiIconComponent> = {
  dog: DogFace,
  cat: CatFace,
  rabbit: RabbitFace,
  bird: BirdEmoji,
  other: PawPrints,
}

export function PetSpeciesEmoji({
  species,
  className = 'h-4 w-4 shrink-0',
}: {
  species?: string | null
  className?: string
}) {
  const key = (species ?? 'other').trim().toLowerCase()
  const Emoji = SPECIES_EMOJI_MAP[key] ?? PawPrints
  return <Emoji className={className} aria-hidden="true" />
}

export type PetEmptyStateKind =
  | 'calendar'
  | 'no-pets'
  | 'gallery'
  | 'feed'
  | 'saved'
  | 'posts'

const EMPTY_STATE_CONFIG: Record<
  PetEmptyStateKind,
  { icon: EmojiIconComponent; bgClass: string }
> = {
  calendar: {
    icon: SpiralCalendar,
    bgClass: 'bg-[var(--color-primary-soft)]',
  },
  'no-pets': {
    icon: DogFace,
    bgClass: 'bg-[var(--color-primary-soft)]',
  },
  gallery: {
    icon: CameraWithFlash,
    bgClass: 'bg-[var(--color-accent-soft)]',
  },
  feed: {
    icon: SpeechBalloon,
    bgClass: 'bg-[var(--color-secondary-soft)]',
  },
  saved: {
    icon: GlowingStar,
    bgClass: 'bg-[var(--color-accent-soft)]',
  },
  posts: {
    icon: MemoEmoji,
    bgClass: 'bg-[var(--color-primary-soft)]',
  },
}

export function PetEmptyStateEmoji({
  kind,
  className = 'h-16 w-16',
}: {
  kind: PetEmptyStateKind
  className?: string
}) {
  const { icon: Emoji, bgClass } = EMPTY_STATE_CONFIG[kind]
  return (
    <span
      className={`inline-flex items-center justify-center rounded-3xl ${bgClass} ${className}`}
      aria-hidden="true"
    >
      <Emoji className="h-10 w-10 drop-shadow-xs" />
    </span>
  )
}
