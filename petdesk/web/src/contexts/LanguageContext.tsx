import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  applyLanguageToDocument,
  getIntlLocale,
  LANGUAGE_STORAGE_KEY,
  parseLanguageCode,
  readStoredLanguage,
  writeStoredLanguage,
  type LanguageCode,
  type TranslationParams,
} from '../lib/i18n'
import { translate, type TranslationKey } from '../i18n'

interface LanguageContextValue {
  language: LanguageCode
  intlLocale: string
  t: (key: TranslationKey, params?: TranslationParams) => string
  setLanguage: (next: LanguageCode) => void
  hydrateFromAccount: (raw: string | null | undefined) => void
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => readStoredLanguage())

  const setLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next)
    writeStoredLanguage(next)
    applyLanguageToDocument(next)
  }, [])

  const hydrateFromAccount = useCallback((raw: string | null | undefined) => {
    if (!raw) return
    const parsed = parseLanguageCode(raw)
    setLanguageState((prev) => (prev === parsed ? prev : parsed))
    writeStoredLanguage(parsed)
    applyLanguageToDocument(parsed)
  }, [])

  // External sync: keep <html lang> and document.title aligned with active language
  useEffect(() => {
    applyLanguageToDocument(language)
  }, [language])

  // External sync: listen for cross-tab localStorage updates
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LANGUAGE_STORAGE_KEY) {
        const next = parseLanguageCode(event.newValue)
        setLanguageState(next)
        applyLanguageToDocument(next)
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(language, key, params),
    [language],
  )

  const intlLocale = getIntlLocale(language)

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      intlLocale,
      t,
      setLanguage,
      hydrateFromAccount,
    }),
    [language, intlLocale, t, setLanguage, hydrateFromAccount],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext)
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return ctx
}
