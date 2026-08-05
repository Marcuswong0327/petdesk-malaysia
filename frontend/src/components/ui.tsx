import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../theme'

export function AppHeader({
  title,
  onBack,
  right,
}: {
  title: string
  onBack?: () => void
  right?: React.ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
      <View style={styles.headerSide}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={8}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.headerTitle}>{title}</Text>
      <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
    </View>
  )
}

export function PrimaryButton({
  children,
  onPress,
  disabled,
}: {
  children: React.ReactNode
  onPress?: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.primaryBtn, disabled && styles.primaryBtnDisabled]}
    >
      <Text style={styles.primaryBtnText}>{children}</Text>
    </Pressable>
  )
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  )
}

export function TextField(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, props.style]} />
}

export type TabId = 'you' | 'pets' | 'providers' | 'todos' | 'appointments'

export function BottomNav({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const insets = useSafeAreaInsets()
  const tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'you', label: 'You', icon: '👤' },
    { id: 'pets', label: 'Pets', icon: '🐾' },
    { id: 'providers', label: 'Providers', icon: '🩺' },
    { id: 'todos', label: "To Do's", icon: '☑️' },
    { id: 'appointments', label: 'Appointments', icon: '📅' },
  ]
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map((t) => {
        const on = active === t.id
        return (
          <Pressable key={t.id} onPress={() => onChange(t.id)} style={styles.navItem}>
            {on ? <View style={styles.navIndicator} /> : null}
            <Text style={styles.navIcon}>{t.icon}</Text>
            <Text style={[styles.navLabel, on && styles.navLabelOn]}>{t.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!on)} style={[styles.toggle, { backgroundColor: on ? colors.primary : '#d1d5db' }]}>
      <View style={[styles.toggleKnob, { left: on ? 22 : 3 }]} />
    </Pressable>
  )
}

export function MailButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={styles.mail}>✉</Text>
    </Pressable>
  )
}

export const screen: ViewStyle = { flex: 1, backgroundColor: colors.bg }

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.header,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: { width: 40 },
  headerRight: { alignItems: 'flex-end' },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
  back: { color: '#fff', fontSize: 28, lineHeight: 28 },
  primaryBtn: {
    width: '100%',
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  primaryBtnDisabled: { backgroundColor: '#c4b5fd' },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  field: { marginBottom: 14 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    backgroundColor: '#fff',
    color: '#111',
  },
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 8,
    zIndex: 30,
  },
  navItem: { alignItems: 'center', gap: 2, minWidth: 56, position: 'relative', paddingHorizontal: 4 },
  navIndicator: {
    position: 'absolute',
    top: -8,
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  navIcon: { fontSize: 18 },
  navLabel: { fontSize: 10, fontWeight: '500', color: colors.muted },
  navLabelOn: { fontWeight: '700', color: colors.primary },
  toggle: { width: 48, height: 28, borderRadius: 999, position: 'relative' },
  toggleKnob: {
    position: 'absolute',
    top: 3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
  },
  mail: { color: '#fff', fontSize: 18 },
})
