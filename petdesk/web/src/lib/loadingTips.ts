import type { TranslationKey } from '../i18n'
import type { MochiAvatarConfig } from './mochiAvatar'

export const LOADING_TIP_KEYS: ReadonlyArray<TranslationKey> = [
  'loading.tip1',
  'loading.tip2',
  'loading.tip3',
  'loading.tip4',
  'loading.tip5',
  'loading.tip6',
  'loading.tip7',
  'loading.tip8',
]

export const LOADING_MASCOTS: ReadonlyArray<{
  id: string
  config: MochiAvatarConfig
}> = [
  {
    id: 'oyen',
    config: {
      ears: 'cat',
      coat: 'oyen',
      pattern: 'tabby',
      face: 'happy',
      accessory: 'bell',
      bg: 'cream',
    },
  },
  {
    id: 'shiba',
    config: {
      ears: 'shiba',
      coat: 'caramel',
      pattern: 'shiba',
      face: 'joy',
      accessory: 'bandana',
      bg: 'sunny',
    },
  },
  {
    id: 'mochi-bunny',
    config: {
      ears: 'bunny',
      coat: 'mochi',
      pattern: 'solid',
      face: 'sparkle',
      accessory: 'flower',
      bg: 'blush',
    },
  },
  {
    id: 'biscuit-pup',
    config: {
      ears: 'dog',
      coat: 'cream',
      pattern: 'spotted',
      face: 'blep',
      accessory: 'star',
      bg: 'mint',
    },
  },
]

export interface BootSplashHandle {
  dismiss: () => void
  getTipIndex?: () => number
}

declare global {
  interface Window {
    __petdeskBootSplash?: BootSplashHandle
  }
}

export function pickInitialIndex(count: number, randomFn: () => number = Math.random): number {
  if (count <= 1) return 0
  const raw = Math.floor(randomFn() * count)
  if (!Number.isFinite(raw) || raw < 0) return 0
  return raw % count
}

export function getNextCyclingIndex(current: number, count: number): number {
  if (count <= 1) return 0
  return (current + 1) % count
}

export function readBootSplashTipIndex(): number {
  if (typeof window === 'undefined') return 0
  const idx = window.__petdeskBootSplash?.getTipIndex?.()
  if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < LOADING_TIP_KEYS.length) {
    return idx
  }
  return pickInitialIndex(LOADING_TIP_KEYS.length)
}

export function dismissBootSplash(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const handle = window.__petdeskBootSplash
  if (handle && typeof handle.dismiss === 'function') {
    handle.dismiss()
    return
  }
  const el = document.getElementById('petdesk-boot-splash')
  if (el) {
    el.remove()
  }
}
