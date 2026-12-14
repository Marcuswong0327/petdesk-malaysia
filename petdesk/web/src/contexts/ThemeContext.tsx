import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  applyThemeToDocument,
  getSystemPrefersDark,
  parseThemePreference,
  readStoredThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  writeStoredThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '../lib/theme'

interface ThemeContextValue {
  preference: ThemePreference
  resolvedTheme: ResolvedTheme
  setPreference: (next: ThemePreference) => void
  hydrateFromAccount: (raw: string | null | undefined) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    readStoredThemePreference(),
  )
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemPrefersDark(),
  )

  const resolvedTheme = resolveTheme(preference, systemPrefersDark)

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    writeStoredThemePreference(next)
    applyThemeToDocument(resolveTheme(next, getSystemPrefersDark()))
  }, [])

  const hydrateFromAccount = useCallback((raw: string | null | undefined) => {
    if (!raw) return
    const parsed = parseThemePreference(raw)
    setPreferenceState((prev) => (prev === parsed ? prev : parsed))
    writeStoredThemePreference(parsed)
    applyThemeToDocument(resolveTheme(parsed, getSystemPrefersDark()))
  }, [])

  // External sync: keep <html> class, color-scheme, and meta[name="theme-color"] updated
  useEffect(() => {
    applyThemeToDocument(resolvedTheme)
  }, [resolvedTheme])

  // External sync: subscribe to OS color-scheme changes and cross-tab storage updates
  useEffect(() => {
    if (typeof window === 'undefined') return

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null

    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches)
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        setPreferenceState(parseThemePreference(event.newValue))
      }
    }

    mediaQuery?.addEventListener('change', handleMediaChange)
    window.addEventListener('storage', handleStorage)

    return () => {
      mediaQuery?.removeEventListener('change', handleMediaChange)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  return (
    <ThemeContext.Provider
      value={{ preference, resolvedTheme, setPreference, hydrateFromAccount }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return ctx
}
