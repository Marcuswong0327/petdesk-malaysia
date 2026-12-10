export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'petdesk_theme_v1'
export const LIGHT_THEME_COLOR = '#F5842B'
export const DARK_THEME_COLOR = '#151210'

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw
  }
  return 'system'
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light'
  }
  return preference
}

export function getThemeMetaColor(resolved: ResolvedTheme): string {
  return resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

export function writeStoredThemePreference(preference: ThemePreference): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function applyThemeToDocument(resolved: ResolvedTheme, doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined)
  if (!targetDoc) return

  const root = targetDoc.documentElement
  const isDark = resolved === 'dark'
  root.classList.toggle('dark', isDark)
  root.dataset.theme = resolved
  root.style.colorScheme = resolved

  const themeMeta = targetDoc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeMeta) {
    themeMeta.content = getThemeMetaColor(resolved)
  }
}
