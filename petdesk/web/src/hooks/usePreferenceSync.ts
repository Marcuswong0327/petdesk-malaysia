import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { LanguageCode } from '../lib/i18n'
import type { ThemePreference } from '../lib/theme'
import { sharedToggleQueue } from '../lib/latestIntentQueue'
import { patchAuthMe, restoreQueryCaches, snapshotQueryCaches } from '../lib/optimisticCache'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'

export function usePreferenceSync() {
  const { user } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const { preference: themePreference, setPreference: setThemePreference } = useTheme()
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  const selectLanguage = useCallback(
    (next: LanguageCode) => {
      const previousLanguage = language
      setLanguage(next)

      if (!user) return

      const baseline = {
        language: previousLanguage,
        cache: snapshotQueryCaches(queryClient, [['auth', 'me']]),
      }

      patchAuthMe(queryClient, (me) => ({ ...me, locale: next }))

      sharedToggleQueue.enqueue(
        'account:locale',
        next,
        (desired) => api.patchMe({ locale: desired }),
        {
          captureBaseline: () => baseline,
          onReconcile: ({ user: updated }) => {
            patchAuthMe(queryClient, () => updated)
          },
          onError: (_err, _failed, snap) => {
            restoreQueryCaches(queryClient, snap.cache)
            setLanguage(snap.language)
            showToast(t('settings.language.saveFailed'))
          },
        },
      )
    },
    [language, setLanguage, user, queryClient, showToast, t],
  )

  const selectTheme = useCallback(
    (next: ThemePreference) => {
      const previousTheme = themePreference
      setThemePreference(next)

      if (!user) return

      const baseline = {
        theme: previousTheme,
        cache: snapshotQueryCaches(queryClient, [['auth', 'me']]),
      }

      patchAuthMe(queryClient, (me) => ({ ...me, theme: next }))

      sharedToggleQueue.enqueue(
        'account:theme',
        next,
        (desired) => api.patchMe({ theme: desired }),
        {
          captureBaseline: () => baseline,
          onReconcile: ({ user: updated }) => {
            patchAuthMe(queryClient, () => updated)
          },
          onError: (_err, _failed, snap) => {
            restoreQueryCaches(queryClient, snap.cache)
            setThemePreference(snap.theme)
            showToast(t('settings.appearance.saveFailed'))
          },
        },
      )
    },
    [themePreference, setThemePreference, user, queryClient, showToast, t],
  )

  return { selectLanguage, selectTheme }
}
