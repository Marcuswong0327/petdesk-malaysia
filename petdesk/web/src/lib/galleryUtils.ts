import type { GalleryPhotoItem } from './api'
import { getIntlLocale, type LanguageCode } from './i18n'

const MONTH_NAMES: Record<LanguageCode, readonly string[]> = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  zh: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  ms: [
    'Januari',
    'Februari',
    'Mac',
    'April',
    'Mei',
    'Jun',
    'Julai',
    'Ogos',
    'September',
    'Oktober',
    'November',
    'Disember',
  ],
}

const SHORT_MONTH_NAMES: Record<LanguageCode, readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  zh: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  ms: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'],
}

export function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function toMonthKeyFromDateInput(dateInput: string): string {
  if (/^\d{4}-\d{2}/.test(dateInput)) {
    return dateInput.slice(0, 7)
  }
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function defaultDateForMonthKey(monthKey: string): string {
  const today = toLocalDateInputValue(new Date())
  if (today.startsWith(monthKey)) return today
  return `${monthKey}-15`
}

export function formatMonthHeading(monthKey: string, language: LanguageCode = 'en'): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!match) return monthKey
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const name = MONTH_NAMES[language]?.[monthIdx]
  if (!name) return monthKey
  return language === 'zh' ? `${year}年${name}` : `${name} ${year}`
}

export function formatShortMonthYear(dateStr: string, language: LanguageCode = 'en'): string {
  const match = /^(\d{4})-(\d{2})/.exec(dateStr)
  if (!match) return dateStr
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const name = SHORT_MONTH_NAMES[language]?.[monthIdx]
  if (!name) return dateStr
  return language === 'zh' ? `${year}年${name}` : `${name} ${year}`
}

export function formatGalleryDate(iso: string, language: LanguageCode = 'en'): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(getIntlLocale(language), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatPetAgeAtMonth(
  birthdateStr: string | null | undefined,
  monthKey: string,
  language: LanguageCode = 'en',
): string | null {
  if (!birthdateStr) return null
  const birthMatch = /^(\d{4})-(\d{2})/.exec(birthdateStr)
  const targetMatch = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!birthMatch || !targetMatch) return null

  const birthTotalMonths = Number(birthMatch[1]) * 12 + (Number(birthMatch[2]) - 1)
  const targetTotalMonths = Number(targetMatch[1]) * 12 + (Number(targetMatch[2]) - 1)
  const diff = targetTotalMonths - birthTotalMonths

  if (diff < 0) return null
  if (diff === 0) {
    if (language === 'zh') return '刚出生'
    if (language === 'ms') return 'Baru lahir'
    return 'Newborn'
  }
  if (diff < 12) {
    if (language === 'zh') return `${diff}个月大`
    if (language === 'ms') return `${diff} bln`
    return diff === 1 ? '1 mo old' : `${diff} mos old`
  }

  const years = Math.floor(diff / 12)
  const months = diff % 12
  if (language === 'zh') {
    return months === 0 ? `${years}岁` : `${years}岁${months}个月`
  }
  if (language === 'ms') {
    return months === 0 ? `${years} thn` : `${years} thn ${months} bln`
  }
  const yrLabel = years === 1 ? '1 yr' : `${years} yrs`
  if (months === 0) return `${yrLabel} old`
  const moLabel = months === 1 ? '1 mo' : `${months} mos`
  return `${yrLabel} ${moLabel} old`
}

export interface GalleryMonthGroup<T extends { monthKey: string } = GalleryPhotoItem> {
  monthKey: string
  heading: string
  ageBadge: string | null
  photos: T[]
}

export function groupGalleryPhotosByMonth<T extends { monthKey: string } = GalleryPhotoItem>(
  photos: T[],
  birthdateStr: string | null | undefined,
  language: LanguageCode = 'en',
): GalleryMonthGroup<T>[] {
  const map = new Map<string, T[]>()
  for (const photo of photos) {
    const list = map.get(photo.monthKey) ?? []
    list.push(photo)
    map.set(photo.monthKey, list)
  }

  const keys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a))
  return keys.map((monthKey) => ({
    monthKey,
    heading: formatMonthHeading(monthKey, language),
    ageBadge: formatPetAgeAtMonth(birthdateStr, monthKey, language),
    photos: map.get(monthKey) ?? [],
  }))
}
