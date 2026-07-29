import { colors } from '../theme'

export function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto" style={{ width: 375, height: 780 }}>
      <div
        className="relative overflow-hidden rounded-[40px]"
        style={{
          width: 375,
          height: 780,
          background: '#fff',
          border: '10px solid #1a1228',
          boxShadow: '0 32px 64px rgba(47,27,77,0.35)',
        }}
      >
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 z-50"
          style={{ width: 120, height: 28, background: '#1a1228', borderRadius: '0 0 16px 16px' }}
        />
        <div className="w-full h-full overflow-hidden relative" style={{ background: colors.bg }}>
          {children}
        </div>
      </div>
    </div>
  )
}

export function AppHeader({
  title,
  onBack,
  right,
}: {
  title: string
  onBack?: () => void
  right?: React.ReactNode
}) {
  return (
    <div
      style={{
        background: colors.header,
        padding: '44px 16px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        color: '#fff',
        minHeight: 88,
      }}
    >
      <div style={{ width: 40 }}>
        {onBack && (
          <button type="button" onClick={onBack} style={iconBtn}>
            ‹
          </button>
        )}
      </div>
      <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{title}</h1>
      <div style={{ width: 40, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
    </div>
  )
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%',
        border: 'none',
        borderRadius: 999,
        padding: '14px 18px',
        background: disabled ? '#c4b5fd' : colors.primary,
        color: '#fff',
        fontWeight: 700,
        fontSize: 16,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontFamily: 'inherit',
      }}
    >
      {children}
    </button>
  )
}

export function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label style={{ display: 'block', marginBottom: 14 }}>
      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>{label}</span>
      {children}
    </label>
  )
}

export const inputStyle: React.CSSProperties = {
  width: '100%',
  border: `1px solid ${colors.border}`,
  borderRadius: 10,
  padding: '12px 12px',
  fontSize: 14,
  fontFamily: 'inherit',
  outline: 'none',
  background: '#fff',
}

const iconBtn: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#fff',
  fontSize: 28,
  lineHeight: 1,
  cursor: 'pointer',
  padding: 0,
}

export type TabId = 'you' | 'pets' | 'providers' | 'todos' | 'appointments'

export function BottomNav({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'you', label: 'You', icon: '👤' },
    { id: 'pets', label: 'Pets', icon: '🐾' },
    { id: 'providers', label: 'Providers', icon: '🩺' },
    { id: 'todos', label: "To Do's", icon: '☑️' },
    { id: 'appointments', label: 'Appointments', icon: '📅' },
  ]
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        background: '#fff',
        borderTop: `1px solid ${colors.border}`,
        display: 'flex',
        justifyContent: 'space-around',
        padding: '8px 4px 12px',
        zIndex: 30,
      }}
    >
      {tabs.map((t) => {
        const on = active === t.id
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: on ? colors.primary : colors.muted,
              fontSize: 10,
              fontWeight: on ? 700 : 500,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
              position: 'relative',
              fontFamily: 'inherit',
            }}
          >
            {on && (
              <span
                style={{
                  position: 'absolute',
                  top: -8,
                  width: 28,
                  height: 3,
                  borderRadius: 2,
                  background: colors.primary,
                }}
              />
            )}
            <span style={{ fontSize: 18 }}>{t.icon}</span>
            {t.label}
          </button>
        )
      })}
    </div>
  )
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      style={{
        width: 48,
        height: 28,
        borderRadius: 999,
        border: 'none',
        background: on ? colors.primary : '#d1d5db',
        position: 'relative',
        cursor: 'pointer',
        transition: 'background 0.15s',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: on ? 22 : 3,
          width: 22,
          height: 22,
          borderRadius: '50%',
          background: '#fff',
          transition: 'left 0.15s',
        }}
      />
    </button>
  )
}
