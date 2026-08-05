import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { AppHeader, Field, PrimaryButton, TextField, screen } from '../components/ui'
import { colors } from '../theme'

export function PhoneScreen({ onContinue }: { onContinue: (phone: string) => void }) {
  const [phone, setPhone] = useState('+60')
  return (
    <View style={screen}>
      <AppHeader title="PetDesk" />
      <View style={styles.body}>
        <Text style={styles.title}>Enter your phone</Text>
        <Text style={styles.sub}>
          We'll use this number to secure your pet records and appointment reminders.
        </Text>
        <Field label="Mobile number">
          <TextField
            value={phone}
            onChangeText={setPhone}
            placeholder="+60123456789"
            keyboardType="phone-pad"
            autoComplete="tel"
          />
        </Field>
        <PrimaryButton
          disabled={phone.replace(/\D/g, '').length < 8}
          onPress={() => onContinue(phone.trim())}
        >
          Continue
        </PrimaryButton>
      </View>
    </View>
  )
}

export function WelcomeScreen({ name, onContinue }: { name: string; onContinue: () => void }) {
  return (
    <View style={styles.welcome}>
      <View style={styles.welcomeInner}>
        <Text style={styles.welcomeEyebrow}>Welcome to</Text>
        <Text style={styles.welcomeBrand}>PetDesk</Text>
        <Text style={styles.welcomeCopy}>
          Hi {name.split(' ')[0]} — manage pets, providers, to-dos, and appointments in one place.
        </Text>
        <View style={styles.welcomeCta}>
          <PrimaryButton onPress={onContinue}>Get started</PrimaryButton>
        </View>
      </View>
    </View>
  )
}

export function PushScreen({ onEnable, onSkip }: { onEnable: () => void; onSkip: () => void }) {
  return (
    <View style={screen}>
      <AppHeader title="Notifications" />
      <View style={[styles.body, styles.pushBody]}>
        <Text style={styles.bell}>🔔</Text>
        <Text style={styles.pushTitle}>Enable push notifications</Text>
        <Text style={styles.pushSub}>
          Get alerts for appointments, medications, and messages from your providers.
        </Text>
        <View style={styles.pushCta}>
          <PrimaryButton onPress={onEnable}>Enable notifications</PrimaryButton>
          <Pressable onPress={onSkip} style={styles.skip}>
            <Text style={styles.skipText}>Not now</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  body: { padding: 24, flex: 1 },
  title: { marginTop: 8, marginBottom: 8, fontSize: 26, color: colors.header, fontWeight: '700' },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 21, marginBottom: 24 },
  welcome: {
    flex: 1,
    backgroundColor: colors.header,
  },
  welcomeInner: { flex: 1, paddingTop: 72, paddingHorizontal: 28, paddingBottom: 28, justifyContent: 'space-between' },
  welcomeEyebrow: {
    opacity: 0.8,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    fontSize: 12,
    color: '#fff',
  },
  welcomeBrand: { fontSize: 36, marginTop: 8, marginBottom: 16, fontWeight: '800', color: '#fff' },
  welcomeCopy: { fontSize: 16, lineHeight: 24, opacity: 0.92, color: '#fff', maxWidth: 280 },
  welcomeCta: { marginTop: 48 },
  pushBody: { alignItems: 'stretch', justifyContent: 'space-between' },
  bell: { fontSize: 56, textAlign: 'center', marginVertical: 24 },
  pushTitle: { textAlign: 'center', color: colors.header, fontSize: 22, fontWeight: '700' },
  pushSub: { textAlign: 'center', color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 10 },
  pushCta: { marginTop: 48, gap: 10 },
  skip: { padding: 12, alignItems: 'center' },
  skipText: { color: colors.muted, fontWeight: '600' },
})
