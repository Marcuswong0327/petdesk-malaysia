export type LanguageCode = 'en' | 'zh' | 'ms'

export const LANGUAGE_STORAGE_KEY = 'petdesk_language_v1'
export const DEFAULT_LANGUAGE: LanguageCode = 'en'

export interface LanguageOptionMeta {
  value: LanguageCode
  label: string
  shortLabel: string
  htmlLang: string
  intlLocale: string
  documentTitle: string
}

export const LANGUAGE_OPTIONS: readonly LanguageOptionMeta[] = [
  {
    value: 'en',
    label: 'English',
    shortLabel: 'EN',
    htmlLang: 'en',
    intlLocale: 'en-MY',
    documentTitle: 'PetDesk — Pet Parents Community',
  },
  {
    value: 'zh',
    label: '中文',
    shortLabel: '中文',
    htmlLang: 'zh-Hans',
    intlLocale: 'zh-CN',
    documentTitle: 'PetDesk — 宠物家长社区',
  },
  {
    value: 'ms',
    label: 'Bahasa Melayu',
    shortLabel: 'BM',
    htmlLang: 'ms',
    intlLocale: 'ms-MY',
    documentTitle: 'PetDesk — Komuniti Ibu Bapa Haiwan',
  },
] as const

export function parseLanguageCode(raw: string | null | undefined): LanguageCode {
  if (raw === 'en' || raw === 'zh' || raw === 'ms') {
    return raw
  }
  return DEFAULT_LANGUAGE
}

export function getLanguageMeta(language: LanguageCode): LanguageOptionMeta {
  return LANGUAGE_OPTIONS.find((opt) => opt.value === language) ?? LANGUAGE_OPTIONS[0]
}

export function getIntlLocale(language: LanguageCode): string {
  return getLanguageMeta(language).intlLocale
}

export function readStoredLanguage(): LanguageCode {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE
  try {
    return parseLanguageCode(window.localStorage.getItem(LANGUAGE_STORAGE_KEY))
  } catch {
    return DEFAULT_LANGUAGE
  }
}

export function writeStoredLanguage(language: LanguageCode): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function applyLanguageToDocument(language: LanguageCode, doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined)
  if (!targetDoc) return

  const meta = getLanguageMeta(language)
  targetDoc.documentElement.lang = meta.htmlLang
  targetDoc.documentElement.dataset.lang = language
  targetDoc.title = meta.documentTitle
}

export type TranslationParams = Record<string, string | number>

export function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    const value = params[key]
    return value === undefined ? match : String(value)
  })
}
