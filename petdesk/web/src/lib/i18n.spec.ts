import { describe, expect, it } from 'vitest'
import {
  getIntlLocale,
  interpolate,
  parseLanguageCode,
  type LanguageCode,
} from './i18n'
import { DICTIONARIES, getLocalizedCareCategoryLabel, translate } from '../i18n'

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{\{\w+\}\}/g) ?? []
  return Array.from(new Set(matches)).sort()
}

describe('i18n helpers & dictionary integrity', () => {
  it('parses valid language codes and falls back to en for unknown values', () => {
    expect(parseLanguageCode('en')).toBe('en')
    expect(parseLanguageCode('zh')).toBe('zh')
    expect(parseLanguageCode('ms')).toBe('ms')
    expect(parseLanguageCode(null)).toBe('en')
    expect(parseLanguageCode(undefined)).toBe('en')
    expect(parseLanguageCode('fr')).toBe('en')
  })

  it('resolves Intl locales for en, zh, and ms', () => {
    expect(getIntlLocale('en')).toBe('en-MY')
    expect(getIntlLocale('zh')).toBe('zh-CN')
    expect(getIntlLocale('ms')).toBe('ms-MY')
  })

  it('interpolates named placeholders cleanly', () => {
    expect(interpolate('Hello {{name}}, {{count}} pts', { name: 'Mochi', count: 25 })).toBe(
      'Hello Mochi, 25 pts',
    )
    expect(translate('zh', 'login.invitedBy', { name: 'Sarah' })).toBe('由 Sarah 邀请')
    expect(translate('ms', 'login.invitedBy', { name: 'Sarah' })).toBe('Dijemput oleh Sarah')
  })

  it('keeps identical key sets, non-empty strings, and placeholder parity across en, zh, and ms', () => {
    const enKeys = Object.keys(DICTIONARIES.en).sort()
    const locales: LanguageCode[] = ['zh', 'ms']

    for (const locale of locales) {
      const localeDict = DICTIONARIES[locale]
      expect(Object.keys(localeDict).sort()).toEqual(enKeys)

      for (const key of enKeys) {
        const enValue = DICTIONARIES.en[key as keyof typeof DICTIONARIES.en]
        const locValue = localeDict[key as keyof typeof DICTIONARIES.en]
        expect(locValue.trim().length, `Empty value for ${locale}:${key}`).toBeGreaterThan(0)
        expect(
          extractPlaceholders(locValue),
          `Placeholder mismatch for ${locale}:${key}`,
        ).toEqual(extractPlaceholders(enValue))
      }
    }
  })

  it('maps built-in care categories to localized labels and preserves custom labels', () => {
    expect(getLocalizedCareCategoryLabel('zh', 'deworming', 'Deworming')).toBe('驱虫')
    expect(getLocalizedCareCategoryLabel('ms', 'deworming', 'Deworming')).toBe('Ubat Cacing')
    expect(getLocalizedCareCategoryLabel('zh', 'custom_123', 'Ear Drops')).toBe('Ear Drops')
  })
})
