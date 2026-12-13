import { z } from 'zod'

export const MOCHI_VERSION = 'v1' as const

export const MOCHI_EARS = ['cat', 'dog', 'shiba', 'bunny', 'hamster', 'bird'] as const
export const MOCHI_COATS = [
  'oyen',
  'cream',
  'caramel',
  'cocoa',
  'mochi',
  'sesame',
  'mist',
  'peach',
  'matcha',
  'taro',
] as const
export const MOCHI_PATTERNS = ['solid', 'tabby', 'tuxedo', 'calico', 'spotted', 'shiba'] as const
export const MOCHI_FACES = [
  'happy',
  'joy',
  'blep',
  'sleepy',
  'sparkle',
  'grumpy',
  'derp',
  'love',
] as const
export const MOCHI_ACCESSORIES = [
  'none',
  'bell',
  'bandana',
  'bowtie',
  'leaf',
  'flower',
  'star',
  'glasses',
] as const
export const MOCHI_BACKGROUNDS = [
  'cream',
  'tangerine',
  'mint',
  'sunny',
  'blush',
  'sky',
  'lavender',
  'espresso',
] as const

const EARS_SET = new Set<string>(MOCHI_EARS)
const COATS_SET = new Set<string>(MOCHI_COATS)
const PATTERNS_SET = new Set<string>(MOCHI_PATTERNS)
const FACES_SET = new Set<string>(MOCHI_FACES)
const ACCESSORIES_SET = new Set<string>(MOCHI_ACCESSORIES)
const BACKGROUNDS_SET = new Set<string>(MOCHI_BACKGROUNDS)

export function isValidMochiAvatarUri(value: string): boolean {
  const parts = value.split(':')
  if (parts.length !== 8) return false
  const [prefix, version, ears, coat, pattern, face, accessory, bg] = parts
  if (prefix !== 'mochi' || version !== MOCHI_VERSION) return false
  return (
    EARS_SET.has(ears) &&
    COATS_SET.has(coat) &&
    PATTERNS_SET.has(pattern) &&
    FACES_SET.has(face) &&
    ACCESSORIES_SET.has(accessory) &&
    BACKGROUNDS_SET.has(bg)
  )
}

export function isValidHttpAvatarUrl(value: string): boolean {
  if (value.length > 1000) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function isValidPetAvatarUrl(value: string): boolean {
  return isValidMochiAvatarUri(value) || isValidHttpAvatarUrl(value)
}

export const petAvatarUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(isValidPetAvatarUrl, {
    message: 'Avatar must be a valid Mochi avatar code or HTTP(S) image URL',
  })
