import { useState } from 'react'
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react'
import { BellColorIcon } from '../Icons/PetColorIcons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type NotificationPreferences } from '../../lib/api'
import { sharedToggleQueue } from '../../lib/latestIntentQueue'
import { useNotifications } from '../../contexts/NotificationContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { useToast } from '../../contexts/ToastContext'
import type { TranslationKey } from '../../i18n'

interface ToggleConfig {
  key: keyof NotificationPreferences
  labelKey: TranslationKey
  descriptionKey: TranslationKey
}

const PREF_TOGGLES: ToggleConfig[] = [
  {
    key: 'notifyReplies',
    labelKey: 'notifSettings.repliesLabel',
    descriptionKey: 'notifSettings.repliesDesc',
  },
  {
    key: 'notifyLikes',
    labelKey: 'notifSettings.likesLabel',
    descriptionKey: 'notifSettings.likesDesc',
  },
  {
    key: 'notifyFollows',
    labelKey: 'notifSettings.followsLabel',
    descriptionKey: 'notifSettings.followsDesc',
  },
  {
    key: 'notifyReminders',
    labelKey: 'notifSettings.remindersLabel',
    descriptionKey: 'notifSettings.remindersDesc',
  },
  {
    key: 'notifyMessages',
    labelKey: 'notifSettings.messagesLabel',
    descriptionKey: 'notifSettings.messagesDesc',
  },
  {
    key: 'notifyPromotions',
    labelKey: 'notifSettings.promotionsLabel',
    descriptionKey: 'notifSettings.promotionsDesc',
  },
]

export function NotificationSettingsCard() {
  const queryClient = useQueryClient()
  const { t } = useLanguage()
  const { openSetupSheet, permissionState, isInstalledPwa } = useNotifications()
  const { showToast } = useToast()
  const [showPreferences, setShowPreferences] = useState(false)

  const prefsQuery = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => api.getNotificationPreferences(),
  })

  const handleTogglePreference = (key: keyof NotificationPreferences, currentValue: boolean) => {
    const nextValue = !currentValue
    const prevValue = currentValue

    queryClient.setQueryData<{
      preferences: NotificationPreferences
      registeredDeviceCount: number
    }>(['notifications', 'preferences'], (old) =>
      old
        ? {
            ...old,
            preferences: { ...old.preferences, [key]: nextValue },
          }
        : old,
    )

    sharedToggleQueue.enqueue(
      `notif-pref:${key}`,
      nextValue,
      (desired) => api.updateNotificationPreferences({ [key]: desired }),
      {
        captureBaseline: () => prevValue,
        onReconcile: (data) => {
          queryClient.setQueryData<{
            preferences: NotificationPreferences
            registeredDeviceCount: number
          }>(['notifications', 'preferences'], (old) =>
            old
              ? {
                  ...old,
                  registeredDeviceCount: data.registeredDeviceCount,
                  preferences: { ...old.preferences, [key]: data.preferences[key] },
                }
              : data,
          )
        },
        onError: (_err, _state, baselineVal) => {
          queryClient.setQueryData<{
            preferences: NotificationPreferences
            registeredDeviceCount: number
          }>(['notifications', 'preferences'], (old) =>
            old
              ? {
                  ...old,
                  preferences: { ...old.preferences, [key]: baselineVal },
                }
              : old,
          )
          showToast(t('notifSettings.saveFailed'))
        },
      },
    )
  }

  const prefs = prefsQuery.data?.preferences
  const deviceCount = prefsQuery.data?.registeredDeviceCount ?? 0
  const enabledCount = prefs ? PREF_TOGGLES.filter((item) => prefs[item.key]).length : null

  return (
    <section className="petdesk-card mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary-soft)]">
            <BellColorIcon className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-heading text-base font-extrabold text-[var(--color-text)]">
              {t('notifSettings.title')}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {deviceCount > 0
                ? deviceCount === 1
                  ? t('notifSettings.devicesConnectedSingle')
                  : t('notifSettings.devicesConnectedPlural', { count: deviceCount })
                : t('notifSettings.noDevicesSubtitle')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openSetupSheet}
          className="petdesk-pill motion-press inline-flex items-center gap-1.5 bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
        >
          {permissionState === 'granted' && isInstalledPwa ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <Smartphone className="h-3.5 w-3.5" />
          )}
          {permissionState === 'granted'
            ? t('notifSettings.setupButtonGranted')
            : t('notifSettings.setupButtonEnable')}
        </button>
      </div>

      <div className="mt-4 rounded-2xl border border-[var(--color-divider)] bg-[var(--color-bg)] p-3.5">
        <button
          type="button"
          onClick={() => setShowPreferences((prev) => !prev)}
          aria-expanded={showPreferences}
          className="motion-press flex w-full items-center gap-2 text-left cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
          <span className="truncate font-heading text-sm font-extrabold text-[var(--color-text)]">
            {t('notifSettings.alertPreferences')}
          </span>
          {enabledCount !== null && (
            <span className="rounded-full bg-[var(--color-primary-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--color-primary)]">
              {enabledCount}/{PREF_TOGGLES.length}
            </span>
          )}
          {showPreferences ? (
            <ChevronUp className="ml-auto h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
          ) : (
            <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
          )}
        </button>

        {showPreferences && (
          <div className="motion-dropdown-enter mt-3">
            {prefsQuery.isLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
              </div>
            ) : prefs ? (
              <div className="divide-y divide-[var(--color-divider)]">
                {PREF_TOGGLES.map((item) => {
                  const enabled = prefs[item.key]
                  const label = t(item.labelKey)
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--color-text)]">{label}</p>
                        <p className="text-xs text-[var(--color-text-muted)]">
                          {t(item.descriptionKey)}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={t('notifSettings.toggleAria', { label })}
                        onClick={() => handleTogglePreference(item.key, enabled)}
                        className={`motion-press relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                          enabled ? 'bg-[var(--color-secondary)]' : 'bg-[var(--color-border)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-6 w-6 rounded-full bg-[#ffffff] shadow-sm transition-transform duration-200 ${
                            enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {permissionState === 'denied' && (
        <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          <BellRing className="h-3.5 w-3.5 shrink-0" />
          {t('notifSettings.blockedWarning')}
        </p>
      )}
    </section>
  )
}
