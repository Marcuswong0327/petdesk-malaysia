import { describe, expect, it } from 'vitest'
import {
  assembleFirstPostCaption,
  buildPetIntroLine,
  countFilledFirstPostLines,
  getDefaultComposerMode,
  isEligibleForFirstPostGuide,
} from './firstPostComposer'

describe('firstPostComposer', () => {
  describe('getDefaultComposerMode', () => {
    it('defaults the community post composer to Write freely mode', () => {
      expect(getDefaultComposerMode()).toBe('free')
    })
  })

  describe('isEligibleForFirstPostGuide', () => {
    it('returns true only when postsCount is strictly 0', () => {
      expect(isEligibleForFirstPostGuide(0)).toBe(true)
      expect(isEligibleForFirstPostGuide(1)).toBe(false)
      expect(isEligibleForFirstPostGuide(12)).toBe(false)
      expect(isEligibleForFirstPostGuide(null)).toBe(false)
      expect(isEligibleForFirstPostGuide(undefined)).toBe(false)
    })
  })

  describe('buildPetIntroLine', () => {
    const formatters = {
      withBreed: (petName: string, breed: string) =>
        `Hi everyone! Meet ${petName}, my ${breed}.`,
      nameOnly: (petName: string) => `Hi everyone! Meet ${petName}!`,
    }

    it('uses name and breed when both are present', () => {
      expect(
        buildPetIntroLine({ name: '  Mochi  ', breed: ' British Shorthair ' }, formatters),
      ).toBe('Hi everyone! Meet Mochi, my British Shorthair.')
    })

    it('falls back to name-only template when breed is empty or null', () => {
      expect(buildPetIntroLine({ name: 'Milo', breed: null }, formatters)).toBe(
        'Hi everyone! Meet Milo!',
      )
      expect(buildPetIntroLine({ name: 'Milo', breed: '   ' }, formatters)).toBe(
        'Hi everyone! Meet Milo!',
      )
    })

    it('returns empty string when pet or pet name is missing', () => {
      expect(buildPetIntroLine(null, formatters)).toBe('')
      expect(buildPetIntroLine(undefined, formatters)).toBe('')
      expect(buildPetIntroLine({ name: '   ', breed: 'Corgi' }, formatters)).toBe('')
    })
  })

  describe('assembleFirstPostCaption', () => {
    it('joins all three lines with emojis and newlines', () => {
      expect(
        assembleFirstPostCaption({
          intro: 'Hi everyone! Meet Mochi, my British Shorthair.',
          moment: 'Knocked my iced kopi off the table while staring at me.',
          question: 'How do you keep yours off the dining table?',
        }),
      ).toBe(
        [
          '👋 Hi everyone! Meet Mochi, my British Shorthair.',
          '😈 Knocked my iced kopi off the table while staring at me.',
          '💬 How do you keep yours off the dining table?',
        ].join('\n'),
      )
    })

    it('skips blank lines without leaving empty newlines', () => {
      expect(
        assembleFirstPostCaption({
          intro: 'Meet Milo!',
          moment: '   ',
          question: 'Any treat recommendations?',
        }),
      ).toBe('👋 Meet Milo!\n💬 Any treat recommendations?')
    })

    it('does not double-prefix lines that already start with an emoji', () => {
      expect(
        assembleFirstPostCaption({
          intro: '🐾 Meet Mochi!',
          moment: '😂 Zoomies at 3am nonstop',
          question: '❓ Any shampoo recommendations?',
        }),
      ).toBe('🐾 Meet Mochi!\n😂 Zoomies at 3am nonstop\n❓ Any shampoo recommendations?')
    })

    it('returns empty string when all lines are empty', () => {
      expect(assembleFirstPostCaption({ intro: '', moment: ' ', question: '\n' })).toBe('')
    })
  })

  describe('countFilledFirstPostLines', () => {
    it('counts non-empty trimmed lines accurately', () => {
      expect(countFilledFirstPostLines({ intro: '', moment: '', question: '' })).toBe(0)
      expect(countFilledFirstPostLines({ intro: 'Meet Mochi', moment: ' ', question: '' })).toBe(1)
      expect(
        countFilledFirstPostLines({
          intro: 'Meet Mochi',
          moment: 'Steals slippers',
          question: '',
        }),
      ).toBe(2)
      expect(
        countFilledFirstPostLines({
          intro: 'Meet Mochi',
          moment: 'Steals slippers',
          question: 'How to train?',
        }),
      ).toBe(3)
    })
  })
})
