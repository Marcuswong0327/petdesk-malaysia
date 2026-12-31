import type { PetItem } from './api'

export type ComposerMode = 'free' | 'guided'

export const DEFAULT_COMPOSER_MODE: ComposerMode = 'free'

export function getDefaultComposerMode(): ComposerMode {
  return DEFAULT_COMPOSER_MODE
}

export interface FirstPostLines {
  intro: string
  moment: string
  question: string
}

export interface FirstPostIntroFormatters {
  withBreed: (petName: string, breed: string) => string
  nameOnly: (petName: string) => string
}

const STARTS_WITH_EMOJI_RE = /^[\p{Extended_Pictographic}\p{Regional_Indicator}]/u

function prefixLineWithEmoji(text: string, emoji: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  if (STARTS_WITH_EMOJI_RE.test(trimmed)) return trimmed
  return `${emoji} ${trimmed}`
}

/**
 * Returns true when a user qualifies for the first-time guided 3-line composer.
 * Shown strictly for signed-in users who have not published any post yet.
 */
export function isEligibleForFirstPostGuide(postsCount: number | null | undefined): boolean {
  return typeof postsCount === 'number' && postsCount === 0
}

/**
 * Builds a friendly Line 1 intro from a saved pet profile so first-time users
 * do not need to type their pet's name and breed from scratch.
 */
export function buildPetIntroLine(
  pet: Pick<PetItem, 'name' | 'breed'> | null | undefined,
  formatters: FirstPostIntroFormatters,
): string {
  if (!pet) return ''
  const name = pet.name.trim()
  if (!name) return ''
  const breed = pet.breed?.trim() ?? ''
  return breed ? formatters.withBreed(name, breed) : formatters.nameOnly(name)
}

/**
 * Joins the 3 guided first-post lines into a readable, discussion-friendly caption.
 * Skips blank lines and avoids duplicating emojis if the user already started a line with one.
 */
export function assembleFirstPostCaption(lines: FirstPostLines): string {
  const parts = [
    prefixLineWithEmoji(lines.intro, '👋'),
    prefixLineWithEmoji(lines.moment, '😈'),
    prefixLineWithEmoji(lines.question, '💬'),
  ].filter(Boolean)
  return parts.join('\n')
}

/**
 * Counts how many of the 3 guided lines currently contain non-whitespace text.
 */
export function countFilledFirstPostLines(lines: FirstPostLines): number {
  let count = 0
  if (lines.intro.trim()) count += 1
  if (lines.moment.trim()) count += 1
  if (lines.question.trim()) count += 1
  return count
}
