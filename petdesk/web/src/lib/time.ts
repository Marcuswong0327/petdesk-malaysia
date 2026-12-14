import { getIntlLocale, type LanguageCode } from './i18n'
import { translate } from '../i18n'

export function formatRelativeTime(isoDate: string, language: LanguageCode = 'en'): string {
  const diffMs = Date.now() - Date.parse(isoDate)
  const sec = Math.max(0, Math.floor(diffMs / 1000))
  if (sec < 60) return translate(language, 'time.justNow')
  const min = Math.floor(sec / 60)
  if (min < 60) return translate(language, 'time.minutesAgo', { count: min })
  const hrs = Math.floor(min / 60)
  if (hrs < 24) return translate(language, 'time.hoursAgo', { count: hrs })
  const days = Math.floor(hrs / 24)
  if (days < 7) return translate(language, 'time.daysAgo', { count: days })
  return new Date(isoDate).toLocaleDateString(getIntlLocale(language), {
    month: 'short',
    day: 'numeric',
  })
}

export function getGreeting(language: LanguageCode = 'en'): string {
  const hour = new Date().getHours()
  if (hour < 12) return translate(language, 'greeting.morning')
  if (hour < 18) return translate(language, 'greeting.afternoon')
  return translate(language, 'greeting.evening')
}
