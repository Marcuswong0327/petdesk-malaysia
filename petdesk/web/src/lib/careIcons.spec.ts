import { describe, expect, it } from 'vitest'
import {
  CutePoopIcon,
  FoodBowlIcon,
  GroomingSparkleIcon,
  PawWalkIcon,
  WeightScaleIcon,
  deriveCandyGradient,
} from '../components/Icons/PetColorIcons'
import {
  CATEGORY_TO_ICON_KEY,
  CUSTOM_ICON_CHOICES,
  ICON_MAP,
  REMINDER_CATEGORY_META,
  getCareIcon,
  getCareIconForLog,
  getReminderCategoryMeta,
} from './careIcons'

const BUILT_IN_BACKEND_CATEGORIES = [
  'deworming',
  'flea',
  'food',
  'feces',
  'tick',
  'vomit',
  'urine',
  'grooming',
  'walk',
  'nails',
] as const

describe('careIcons registry', () => {
  it('maps every built-in backend categoryKey to a valid iconKey and component', () => {
    for (const category of BUILT_IN_BACKEND_CATEGORIES) {
      const iconKey = CATEGORY_TO_ICON_KEY[category]
      expect(iconKey).toBeTruthy()
      expect(ICON_MAP[iconKey]).toBeTypeOf('function')
      expect(getCareIconForLog(category)).toBe(ICON_MAP[iconKey])
    }

    expect(getCareIconForLog('feces')).toBe(CutePoopIcon)
    expect(getCareIconForLog('food')).toBe(FoodBowlIcon)
    expect(getCareIconForLog('walk')).toBe(PawWalkIcon)
  })

  it('prefers customIconKey when provided and falls back safely for unknown keys', () => {
    expect(getCareIconForLog('custom', 'scale')).toBe(WeightScaleIcon)
    expect(getCareIconForLog('unknown-cat', 'non-existent')).toBe(GroomingSparkleIcon)
    expect(getCareIcon('non-existent')).toBe(GroomingSparkleIcon)
  })

  it('covers all CUSTOM_ICON_CHOICES and REMINDER_CATEGORY_META entries', () => {
    for (const choice of CUSTOM_ICON_CHOICES) {
      expect(ICON_MAP[choice.key]).toBeTypeOf('function')
    }

    expect(REMINDER_CATEGORY_META).toHaveLength(4)
    for (const meta of REMINDER_CATEGORY_META) {
      expect(meta.icon).toBeTypeOf('function')
      expect(getReminderCategoryMeta(meta.key)).toEqual(meta)
    }
  })

  it('derives candy gradients safely from valid hex strings and falls back otherwise', () => {
    const fallback = ['#AAAAAA', '#555555'] as const
    const [light, deep] = deriveCandyGradient('#F5842B', fallback)
    expect(light).toMatch(/^#[0-9a-f]{6}$/i)
    expect(deep).toMatch(/^#[0-9a-f]{6}$/i)
    expect(light).not.toBe(deep)

    expect(deriveCandyGradient(undefined, fallback)).toEqual(fallback)
    expect(deriveCandyGradient('not-a-hex', fallback)).toEqual(fallback)
  })
})
