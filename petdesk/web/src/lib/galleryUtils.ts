import type { GalleryPhotoItem } from './api'

const MONTH_NAMES = [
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
]

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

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

export function formatMonthHeading(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!match) return monthKey
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const name = MONTH_NAMES[monthIdx]
  return name ? `${name} ${year}` : monthKey
}

export function formatShortMonthYear(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(dateStr)
  if (!match) return dateStr
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const name = SHORT_MONTH_NAMES[monthIdx]
  return name ? `${name} ${year}` : dateStr
}

export function formatGalleryDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-MY', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatPetAgeAtMonth(
  birthdateStr: string | null | undefined,
  monthKey: string,
): string | null {
  if (!birthdateStr) return null
  const birthMatch = /^(\d{4})-(\d{2})/.exec(birthdateStr)
  const targetMatch = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!birthMatch || !targetMatch) return null

  const birthTotalMonths = Number(birthMatch[1]) * 12 + (Number(birthMatch[2]) - 1)
  const targetTotalMonths = Number(targetMatch[1]) * 12 + (Number(targetMatch[2]) - 1)
  const diff = targetTotalMonths - birthTotalMonths

  if (diff < 0) return null
  if (diff === 0) return 'Newborn'
  if (diff < 12) return diff === 1 ? '1 mo old' : `${diff} mos old`

  const years = Math.floor(diff / 12)
  const months = diff % 12
  const yrLabel = years === 1 ? '1 yr' : `${years} yrs`
  if (months === 0) return `${yrLabel} old`
  const moLabel = months === 1 ? '1 mo' : `${months} mos`
  return `${yrLabel} ${moLabel} old`
}

export interface GalleryMonthGroup {
  monthKey: string
  heading: string
  ageBadge: string | null
  photos: GalleryPhotoItem[]
}

export function groupGalleryPhotosByMonth(
  photos: GalleryPhotoItem[],
  birthdateStr: string | null | undefined,
): GalleryMonthGroup[] {
  const map = new Map<string, GalleryPhotoItem[]>()
  for (const photo of photos) {
    const list = map.get(photo.monthKey) ?? []
    list.push(photo)
    map.set(photo.monthKey, list)
  }

  const keys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a))
  return keys.map((monthKey) => ({
    monthKey,
    heading: formatMonthHeading(monthKey),
    ageBadge: formatPetAgeAtMonth(birthdateStr, monthKey),
    photos: map.get(monthKey) ?? [],
  }))
}
