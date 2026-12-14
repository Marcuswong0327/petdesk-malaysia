export const SUPPORTED_LOCALES = ['en', 'zh', 'ms'] as const
export type UserLocale = (typeof SUPPORTED_LOCALES)[number]

export const SUPPORTED_THEMES = ['light', 'dark', 'system'] as const
export type UserTheme = (typeof SUPPORTED_THEMES)[number]

export interface UserPreferencesPatch {
  locale?: UserLocale
  theme?: UserTheme
}
