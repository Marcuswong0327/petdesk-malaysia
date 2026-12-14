import { describe, expect, it } from 'vitest'
import {
  formatMonthHeading,
  formatPetAgeAtMonth,
  groupGalleryPhotosByMonth,
} from './galleryUtils'
import type { GalleryPhotoItem } from './api'

describe('Monthly Growth Gallery helpers', () => {
  it('formats YYYY-MM headings cleanly', () => {
    expect(formatMonthHeading('2026-12')).toBe('December 2026')
    expect(formatMonthHeading('2026-01')).toBe('January 2026')
  })

  it('calculates pet age badge across newborn, months, years, and edge cases', () => {
    expect(formatPetAgeAtMonth(null, '2026-12')).toBeNull()
    expect(formatPetAgeAtMonth('2026-12-10', '2026-11')).toBeNull()
    expect(formatPetAgeAtMonth('2026-12-10', '2026-12')).toBe('Newborn')
    expect(formatPetAgeAtMonth('2026-11-01', '2026-12')).toBe('1 mo old')
    expect(formatPetAgeAtMonth('2026-08-15', '2026-12')).toBe('4 mos old')
    expect(formatPetAgeAtMonth('2025-12-01', '2026-12')).toBe('1 yr old')
    expect(formatPetAgeAtMonth('2025-10-01', '2026-12')).toBe('1 yr 2 mos old')
    expect(formatPetAgeAtMonth('2024-06-01', '2026-12')).toBe('2 yrs 6 mos old')
  })

  it('groups photos in reverse-chronological monthly order with age badges', () => {
    const photos: GalleryPhotoItem[] = [
      {
        id: 'p1',
        petId: 'pet1',
        monthKey: '2026-10',
        takenAt: '2026-10-12T12:00:00.000Z',
        objectKey: 'gallery/1.jpg',
        url: 'https://cdn.example.invalid/1.jpg',
        caption: 'Puppy days',
        createdAt: '2026-10-12T12:00:00.000Z',
      },
      {
        id: 'p2',
        petId: 'pet1',
        monthKey: '2026-12',
        takenAt: '2026-12-09T12:00:00.000Z',
        objectKey: 'gallery/2.jpg',
        url: 'https://cdn.example.invalid/2.jpg',
        caption: 'So fluffy',
        createdAt: '2026-12-09T12:00:00.000Z',
      },
      {
        id: 'p3',
        petId: 'pet1',
        monthKey: '2026-12',
        takenAt: '2026-12-02T12:00:00.000Z',
        objectKey: 'gallery/3.jpg',
        url: 'https://cdn.example.invalid/3.jpg',
        caption: null,
        createdAt: '2026-12-02T12:00:00.000Z',
      },
    ]

    const groups = groupGalleryPhotosByMonth(photos, '2026-08-01')
    expect(groups).toHaveLength(2)
    expect(groups[0].monthKey).toBe('2026-12')
    expect(groups[0].heading).toBe('December 2026')
    expect(groups[0].ageBadge).toBe('4 mos old')
    expect(groups[0].photos).toHaveLength(2)

    expect(groups[1].monthKey).toBe('2026-10')
    expect(groups[1].ageBadge).toBe('2 mos old')
    expect(groups[1].photos).toHaveLength(1)
  })

  it('formats month headings and pet ages in Chinese (zh) and Malay (ms)', () => {
    expect(formatMonthHeading('2026-12', 'zh')).toBe('2026年12月')
    expect(formatMonthHeading('2026-03', 'ms')).toBe('Mac 2026')
    expect(formatPetAgeAtMonth('2026-12-10', '2026-12', 'zh')).toBe('刚出生')
    expect(formatPetAgeAtMonth('2025-10-01', '2026-12', 'zh')).toBe('1岁2个月')
    expect(formatPetAgeAtMonth('2026-12-10', '2026-12', 'ms')).toBe('Baru lahir')
    expect(formatPetAgeAtMonth('2025-10-01', '2026-12', 'ms')).toBe('1 thn 2 bln')
  })
})
