import { useState } from 'react'
import { AppHeader, Field, PrimaryButton, inputStyle } from '../components/ui'
import { colors } from '../theme'

export function PhoneScreen({ onContinue }: { onContinue: (phone: string) => void }) {
  const [phone, setPhone] = useState('+60')
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: colors.bg }}>
      <AppHeader title="PetDesk" />
      <div style={{ padding: 24, flex: 1 }}>
        <h2 style={{ margin: '8px 0 8px', fontSize: 26, color: colors.header }}>Enter your phone</h2>
        <p style={{ color: colors.muted, fontSize: 14, lineHeight: 1.5, marginBottom: 24 }}>
          We&apos;ll use this number to secure your pet records and appointment reminders.
        </p>
        <Field label="Mobile number">
          <input value={phone} onChange={(e) => setPhone(e.target.value)} style={inputStyle} placeholder="+60123456789" inputMode="tel" />
        </Field>
        <PrimaryButton disabled={phone.replace(/\D/g, '').length < 8} onClick={() => onContinue(phone.trim())}>
          Continue
        </PrimaryButton>
      </div>
    </div>
  )
}

export function WelcomeScreen({ name, onContinue }: { name: string; onContinue: () => void }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: `linear-gradient(165deg, ${colors.header} 0%, #5b21b6 55%, #7c3aed 100%)` }}>
      <div style={{ flex: 1, padding: '72px 28px 28px', color: '#fff', display: 'flex', flexDirection: 'column' }}>
        <p style={{ opacity: 0.8, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: 12 }}>Welcome to</p>
        <h1 style={{ fontSize: 36, margin: '8px 0 16px', fontWeight: 800 }}>PetDesk</h1>
        <p style={{ fontSize: 16, lineHeight: 1.55, opacity: 0.92, maxWidth: 280 }}>
          Hi {name.split(' ')[0]} — manage pets, providers, to-dos, and appointments in one place.
        </p>
        <div style={{ marginTop: 'auto' }}>
          <PrimaryButton onClick={onContinue}>Get started</PrimaryButton>
        </div>
      </div>
    </div>
  )
}

export function PushScreen({ onEnable, onSkip }: { onEnable: () => void; onSkip: () => void }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: colors.bg }}>
      <AppHeader title="Notifications" />
      <div style={{ padding: 24, flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 56, textAlign: 'center', margin: '24px 0' }}>🔔</div>
        <h2 style={{ textAlign: 'center', color: colors.header, fontSize: 22 }}>Enable push notifications</h2>
        <p style={{ textAlign: 'center', color: colors.muted, fontSize: 14, lineHeight: 1.5, marginTop: 10 }}>
          Get alerts for appointments, medications, and messages from your providers.
        </p>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <PrimaryButton onClick={onEnable}>Enable notifications</PrimaryButton>
          <button type="button" onClick={onSkip} style={{ background: 'none', border: 'none', color: colors.muted, fontWeight: 600, cursor: 'pointer', padding: 12 }}>
            Not now
          </button>
        </div>
      </div>
    </div>
  )
}
