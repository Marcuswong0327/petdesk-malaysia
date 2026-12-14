import { getIntlLocale, type LanguageCode } from './i18n'

const WEEKDAY_SHORT: Record<LanguageCode, readonly string[]> = {
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  zh: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
  ms: ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'],
}

export function getWeekdayShortLabels(language: LanguageCode = 'en'): readonly string[] {
  return WEEKDAY_SHORT[language] ?? WEEKDAY_SHORT.en
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function toDateTimeLocalValue(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d}T${hh}:${mm}`
}

export function startOfWeekMonday(anchor: Date): Date {
  const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
  const day = d.getDay() // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

export function getWeekDays(anchor: Date): Date[] {
  const start = startOfWeekMonday(anchor)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
}

export function getMonthGridDays(anchor: Date): Date[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const gridStart = startOfWeekMonday(firstOfMonth)
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    return d
  })
}

export function getRangeBounds(days: Date[]): { from: string; to: string } {
  const first = days[0] ?? new Date()
  const last = days[days.length - 1] ?? first
  const start = new Date(first.getFullYear(), first.getMonth(), first.getDate(), 0, 0, 0, 0)
  const end = new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59, 59, 999)
  return { from: start.toISOString(), to: end.toISOString() }
}

export function formatShortTime(iso: string, language: LanguageCode = 'en'): string {
  return new Date(iso).toLocaleTimeString(getIntlLocale(language), {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDayHeading(date: Date, language: LanguageCode = 'en'): string {
  return date.toLocaleDateString(getIntlLocale(language), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatMonthHeading(date: Date, language: LanguageCode = 'en'): string {
  return date.toLocaleDateString(getIntlLocale(language), {
    month: 'long',
    year: 'numeric',
  })
}
