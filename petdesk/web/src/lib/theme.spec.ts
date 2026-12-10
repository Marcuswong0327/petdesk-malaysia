import { describe, expect, it } from 'vitest'
import {
  DARK_THEME_COLOR,
  getThemeMetaColor,
  LIGHT_THEME_COLOR,
  parseThemePreference,
  resolveTheme,
} from './theme'

describe('theme helpers', () => {
  it('parses valid theme preferences and falls back to system for unknown values', () => {
    expect(parseThemePreference('light')).toBe('light')
    expect(parseThemePreference('dark')).toBe('dark')
    expect(parseThemePreference('system')).toBe('system')
    expect(parseThemePreference(null)).toBe('system')
    expect(parseThemePreference(undefined)).toBe('system')
    expect(parseThemePreference('sepia')).toBe('system')
  })

  it('resolves explicit preferences and follows OS color scheme for system mode', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('returns matching PWA theme-color meta values for light and dark themes', () => {
    expect(getThemeMetaColor('light')).toBe(LIGHT_THEME_COLOR)
    expect(getThemeMetaColor('dark')).toBe(DARK_THEME_COLOR)
  })
})
