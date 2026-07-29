import { useRef, useState } from 'react'
import type { Appointment, Pet, Provider, Todo, User } from '../api/client'
import { AppHeader, BottomNav, Field, PrimaryButton, Toggle, inputStyle, type TabId } from '../components/ui'
import { colors, reminderTypes, reminderProviderCategory, followUpReminders, locationRadii, todoColors, type ProviderSearchCategory } from '../theme'

type Nav = {
  tab: TabId
  setTab: (t: TabId) => void
  openMessages: () => void
  openAddPet: (fromFab?: boolean) => void
  openCreateTodo: (petId?: number) => void
  openTodoDetails: (todo: Todo) => void
  openRequestAppt: (petId?: number) => void
  openProfile: () => void
}

export function PetsTab({
  pets,
  nav,
  showMedPrompt,
  onDismissMedPrompt,
  onMedPromptYes,
}: {
  pets: Pet[]
  nav: Nav
  showMedPrompt: boolean
  onDismissMedPrompt: () => void
  onMedPromptYes?: () => void
}) {
  const [sheet, setSheet] = useState(false)

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: colors.bg }}>
      <AppHeader
        title="Pets"
        right={
          <button type="button" onClick={nav.openMessages} style={mailBtn}>
            ✉
          </button>
        }
      />
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 88px' }}>
        {showMedPrompt && (
          <div style={{ background: colors.softBg, borderRadius: 14, padding: 14, marginBottom: 14 }}>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: '#374151', lineHeight: 1.4 }}>
              Do you give your pets any medication that you would like to be reminded about?
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={onDismissMedPrompt}
                style={{ flex: 1, border: `1px solid ${colors.border}`, borderRadius: 999, padding: 8, background: '#fff', fontWeight: 600, cursor: 'pointer' }}
              >
                No
              </button>
              <button
                type="button"
                onClick={() => {
                  onDismissMedPrompt()
                  onMedPromptYes?.()
                  nav.openCreateTodo()
                }}
                style={{ flex: 1, border: `1px solid ${colors.border}`, borderRadius: 999, padding: 8, background: '#fff', fontWeight: 600, cursor: 'pointer' }}
              >
                Yes
              </button>
            </div>
          </div>
        )}

        {pets.map((pet) => (
          <div key={pet.id} style={{ border: `1px solid ${colors.border}`, borderRadius: 16, overflow: 'hidden', marginBottom: 14 }}>
            <div style={{ height: 160, background: '#ddd6fe', position: 'relative' }}>
              {pet.img ? (
                <img src={pet.img} alt={pet.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ height: '100%', display: 'grid', placeItems: 'center', fontSize: 40 }}>🐾</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => nav.openRequestAppt(pet.id)}
              style={{ width: '100%', border: 'none', background: '#2563eb', color: '#fff', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', fontWeight: 600, cursor: 'pointer' }}
            >
              <span>ℹ Insure {pet.name}</span>
              <span>›</span>
            </button>
            <div style={{ padding: 14 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 20 }}>
                {pet.name}
                {pet.nickname ? ` (${pet.nickname})` : ''}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13, color: '#374151' }}>
                <span>⚥ {pet.sex || '—'}</span>
                <span>🎂 {ageLabel(pet.birthdate)}</span>
                <span>⏳ {pet.breed || '—'}</span>
                <span>⚖ {pet.weight || '—'}</span>
              </div>
            </div>
          </div>
        ))}
        {pets.length === 0 && (
          <p style={{ textAlign: 'center', color: colors.muted, marginTop: 40 }}>No pets yet. Tap + to add one.</p>
        )}
      </div>

      <button type="button" onClick={() => setSheet(true)} style={fabStyle}>
        +
      </button>

      {sheet && (
        <div style={sheetBackdrop} onClick={() => setSheet(false)}>
          <div style={sheetPanel} onClick={(e) => e.stopPropagation()}>
            {[
              { label: 'Request Appointment', icon: '📅', action: () => { setSheet(false); nav.openRequestAppt() } },
              { label: 'Create To Do', icon: '☑️', action: () => { setSheet(false); nav.openCreateTodo() } },
              { label: 'Add Pet', icon: '🐾', action: () => { setSheet(false); nav.openAddPet(true) } },
            ].map((item) => (
              <button key={item.label} type="button" onClick={item.action} style={sheetItem}>
                <span style={{ fontSize: 20 }}>{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </div>
  )
}

export function TodosTab({ pets, todos, nav, onToggle }: { pets: Pet[]; todos: Todo[]; nav: Nav; onToggle: (t: Todo) => void }) {
  const [mode, setMode] = useState<'upcoming' | 'completed'>('upcoming')
  const list = todos.filter((t) => (mode === 'completed' ? t.done : !t.done))

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: colors.header, padding: '44px 16px 18px', color: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ width: 28 }} />
          <h1 style={{ margin: 0, fontSize: 17 }}>To Do&apos;s</h1>
          <button type="button" onClick={nav.openMessages} style={mailBtn}>✉</button>
        </div>
        <p style={{ fontSize: 13, opacity: 0.85, lineHeight: 1.4, margin: '14px 0 12px' }}>
          With To Do&apos;s, create one time or repeating reminders to help be more proactive in your pet&apos;s health.
        </p>
        <button
          type="button"
          onClick={() => nav.openCreateTodo()}
          style={{ width: '100%', border: 'none', borderRadius: 10, padding: 12, background: colors.primarySoft, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
        >
          Create To Do
        </button>
      </div>

      <div style={{ display: 'flex', borderBottom: `1px solid ${colors.border}` }}>
        {(['upcoming', 'completed'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            style={{
              flex: 1,
              padding: 12,
              border: 'none',
              background: 'none',
              fontWeight: 700,
              color: mode === m ? colors.primary : colors.muted,
              borderBottom: mode === m ? `3px solid ${colors.primary}` : '3px solid transparent',
              textTransform: 'capitalize',
              cursor: 'pointer',
            }}
          >
            {m}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 88px' }}>
        <p style={{ fontSize: 12, color: colors.muted, fontWeight: 600, margin: '0 0 8px' }}>{mode === 'upcoming' ? 'Due Later' : 'Done'}</p>
        {list.map((todo) => {
          const pet = pets.find((p) => p.id === todo.petId)
          return (
            <button
              key={todo.id}
              type="button"
              onClick={() => nav.openTodoDetails(todo)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                border: `1px solid ${colors.border}`,
                borderRadius: 12,
                padding: '10px 12px',
                marginBottom: 10,
                background: '#fff',
                textAlign: 'left',
                cursor: 'pointer',
                borderLeft: `4px solid ${todo.color}`,
                fontFamily: 'inherit',
              }}
            >
              <div style={{ width: 40, height: 40, borderRadius: '50%', overflow: 'hidden', background: '#ede9fe', flexShrink: 0 }}>
                {pet?.img ? <img src={pet.img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '🐾'}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: 14 }}>{todo.name}</p>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: colors.muted }}>
                  {todo.dueTime || '—'}
                  {todo.dueDate ? ` on ${formatDate(todo.dueDate)}` : ''}
                </p>
              </div>
              <span
                onClick={(e) => {
                  e.stopPropagation()
                  onToggle(todo)
                }}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 4,
                  border: `2px solid ${colors.primary}`,
                  background: todo.done ? colors.primary : '#fff',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                {todo.done ? '✓' : ''}
              </span>
            </button>
          )
        })}
        {list.length === 0 && <p style={{ textAlign: 'center', color: colors.muted, marginTop: 32 }}>No {mode} to-dos.</p>}
      </div>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </div>
  )
}

export function ProvidersTab({
  myProviders,
  allProviders,
  nav,
  onLink,
  onUnlink,
}: {
  myProviders: Provider[]
  allProviders: Provider[]
  nav: Nav
  onLink: (id: number) => void
  onUnlink: (id: number) => void
}) {
  const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  const focus = myProviders[0] || allProviders.find((p) => p.type === 'veterinarian')

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Providers" right={<button type="button" onClick={nav.openMessages} style={mailBtn}>✉</button>} />
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 88px' }}>
        {myProviders.map((p) => (
          <div key={p.id} style={{ border: `1px solid ${colors.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14 }}>
            <ProviderMap provider={p} apiKey={mapsKey} />
            <div style={{ padding: 14 }}>
              <h3 style={{ margin: '0 0 4px', fontSize: 18 }}>{p.name}</h3>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address || p.name)}`} target="_blank" rel="noreferrer" style={{ color: colors.link, fontSize: 13 }}>
                {p.address}
              </a>
              <p style={{ margin: '8px 0', color: colors.primary, fontWeight: 600, fontSize: 13 }}>📞 Call for Hours</p>
              <a href={`tel:${p.phone}`} style={{ display: 'flex', justifyContent: 'space-between', textDecoration: 'none', color: '#111', padding: '10px 0', borderTop: `1px solid ${colors.border}`, fontWeight: 600 }}>
                <span>Call {p.phone}</span>
                <span>›</span>
              </a>
              <button type="button" onClick={() => onUnlink(p.id)} style={{ width: '100%', border: 'none', background: 'none', color: colors.danger, fontWeight: 600, padding: '10px 0', cursor: 'pointer' }}>
                🗑 Delete provider
              </button>
            </div>
          </div>
        ))}

        <h3 style={{ margin: '8px 0 12px' }}>Add Your Providers</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {[
            { type: 'veterinarian', label: 'Veterinarian', color: '#7c3aed', icon: '🏥' },
            { type: 'boarder', label: 'Boarder', color: '#db2777', icon: '🏠' },
            { type: 'groomer', label: 'Groomer', color: '#2563eb', icon: '✂' },
          ].map((cat) => (
            <button
              key={cat.type}
              type="button"
              onClick={() => {
                const next = allProviders.find((p) => p.type === cat.type && !myProviders.some((m) => m.id === p.id))
                if (next) onLink(next.id)
              }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: cat.color, color: '#fff', display: 'grid', placeItems: 'center', margin: '0 auto 6px', fontSize: 24 }}>
                {cat.icon}
              </div>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{cat.label}</span>
            </button>
          ))}
        </div>

        {focus && (
          <p style={{ marginTop: 16, fontSize: 11, color: colors.muted }}>
            Maps: {mapsKey ? 'Google Maps Embed' : 'OSM fallback — set VITE_GOOGLE_MAPS_API_KEY for Google Maps SDK embed'}
          </p>
        )}
      </div>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </div>
  )
}

function ProviderMap({ provider, apiKey }: { provider: Provider; apiKey?: string }) {
  const q = encodeURIComponent(provider.address || provider.name)
  if (apiKey && provider.lat && provider.lng) {
    const src = `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${provider.lat},${provider.lng}&zoom=14`
    return <iframe title={provider.name} src={src} style={{ width: '100%', height: 140, border: 'none' }} />
  }
  return (
    <a
      href={`https://www.google.com/maps/search/?api=1&query=${q}`}
      target="_blank"
      rel="noreferrer"
      style={{
        display: 'block',
        height: 140,
        background: 'linear-gradient(135deg, #4c1d95, #7c3aed)',
        color: '#fff',
        textDecoration: 'none',
        padding: 16,
      }}
    >
      <div style={{ fontSize: 28, marginBottom: 8 }}>🗺️</div>
      <strong>Open in Maps</strong>
      <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.85 }}>{provider.address}</p>
    </a>
  )
}

export function AppointmentsTab({
  appointments,
  nav,
}: {
  appointments: Appointment[]
  nav: Nav
}) {
  const [mode, setMode] = useState<'upcoming' | 'past'>('upcoming')
  const list = appointments.filter((a) => a.status === mode)

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Appointments" right={<button type="button" onClick={nav.openMessages} style={mailBtn}>✉</button>} />
      <div style={{ display: 'flex', borderBottom: `1px solid ${colors.border}` }}>
        {(['upcoming', 'past'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            style={{
              flex: 1,
              padding: 12,
              border: 'none',
              background: 'none',
              fontWeight: 700,
              color: mode === m ? colors.primary : '#111',
              borderBottom: mode === m ? `3px solid ${colors.primary}` : '3px solid transparent',
              textTransform: 'capitalize',
              cursor: 'pointer',
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 16px 88px' }}>
        {list.length === 0 ? (
          <div style={{ textAlign: 'center', marginTop: 40 }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>📅</div>
            <p style={{ fontWeight: 700, margin: '0 0 8px' }}>You have no {mode} appointments.</p>
            <p style={{ color: colors.muted, fontSize: 14 }}>
              You can book an appointment from the{' '}
              <button type="button" onClick={() => nav.setTab('providers')} style={{ background: 'none', border: 'none', color: colors.link, textDecoration: 'underline', cursor: 'pointer', padding: 0, font: 'inherit' }}>
                Providers page.
              </button>
            </p>
          </div>
        ) : (
          list.map((a) => (
            <div key={a.id} style={{ border: `1px solid ${colors.border}`, borderRadius: 12, padding: 14, marginBottom: 10 }}>
              <p style={{ margin: 0, fontWeight: 700 }}>{a.title}</p>
              <p style={{ margin: '4px 0 0', color: colors.muted, fontSize: 13 }}>{new Date(a.startsAt).toLocaleString()}</p>
            </div>
          ))
        )}
      </div>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </div>
  )
}

export function YouTab({
  user,
  pets,
  nav,
  onToast,
}: {
  user: User
  pets: Pet[]
  nav: Nav
  onToast?: (msg: string) => void
}) {
  const [careFilter, setCareFilter] = useState('All')
  const firstName = user.name.split(' ')[0] || 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  const careArticles = [
    {
      id: 1,
      tag: 'Wellness',
      title: "5 Facts You Didn't Know, But Should, About Fleas",
      img: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=400&h=280&fit=crop&auto=format',
    },
    {
      id: 2,
      tag: 'Wellness',
      title: 'Heartworm Prevention',
      img: 'https://images.unsplash.com/photo-1558788353-f76d92427f16?w=400&h=280&fit=crop&auto=format',
    },
    {
      id: 3,
      tag: 'Nutrition',
      title: 'What to Feed Your Pet for a Healthy Coat',
      img: 'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?w=400&h=280&fit=crop&auto=format',
    },
    {
      id: 4,
      tag: 'Costs of Care',
      title: 'Planning Ahead for Vet Visit Costs',
      img: 'https://images.unsplash.com/photo-1628009368231-7bb7cfcb0def?w=400&h=280&fit=crop&auto=format',
    },
  ].filter((a) => careFilter === 'All' || a.tag === careFilter)

  const healthCards = [
    {
      id: 'insurance',
      label: 'Pet Insurance',
      body: 'Pumpkin expands the insurance options available for your pet.',
      cta: 'Get Quote',
      img: 'https://images.unsplash.com/photo-1574158622682-e40e69881006?w=600&h=360&fit=crop&auto=format',
      action: () => onToast?.('Insurance quote — prototype link'),
    },
    {
      id: 'profile',
      label: 'Pet Profile',
      body: pets[0]
        ? `Keep ${pets[0].name}'s records, weight, and care notes up to date.`
        : 'Add a pet to build their health profile.',
      cta: pets[0] ? 'View Pets' : 'Add Pet',
      img: pets[0]?.img || 'https://images.unsplash.com/photo-1450778869180-41d0601e046e?w=600&h=360&fit=crop&auto=format',
      action: () => (pets[0] ? nav.setTab('pets') : nav.openAddPet()),
    },
  ]

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#fff' }}>
      {/* Brand header */}
      <div
        style={{
          background: colors.header,
          padding: '44px 16px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: 'rgba(255,255,255,0.15)',
              display: 'grid',
              placeItems: 'center',
              fontSize: 14,
            }}
          >
            🐾
          </span>
          <span style={{ color: '#fff', fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em' }}>PetDesk</span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" onClick={nav.openMessages} style={mailBtn} aria-label="Messages">
            ✉
          </button>
          <button type="button" onClick={nav.openProfile} style={mailBtn} aria-label="Settings">
            ⚙
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 88 }}>
        {/* Greeting + quick actions */}
        <div style={{ padding: '18px 16px 8px' }}>
          <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: '#111827', letterSpacing: '-0.03em' }}>
            {greeting}, {firstName}!
          </h2>
          <p style={{ margin: '6px 0 16px', color: '#4b5563', fontSize: 15 }}>How can we help you today?</p>

          <div
            className="flex gap-2 overflow-x-auto pb-1"
            style={{ scrollbarWidth: 'none', marginLeft: -2, paddingLeft: 2 }}
          >
            {[
              { label: 'Request Appointment', bg: '#e11d8a', action: () => nav.openRequestAppt() },
              { label: 'Contact Provider', bg: '#16a34a', action: () => nav.setTab('providers') },
              { label: 'Create To Do', bg: colors.primary, action: () => nav.openCreateTodo() },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={btn.action}
                style={{
                  flexShrink: 0,
                  border: 'none',
                  borderRadius: 12,
                  padding: '14px 16px',
                  background: btn.bg,
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  minWidth: 128,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                }}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pet Health Support */}
        <div style={{ padding: '18px 0 8px' }}>
          <h3 style={{ margin: '0 16px 12px', fontSize: 20, fontWeight: 800, color: '#111827' }}>Pet Health Support</h3>
          <div className="flex gap-3 overflow-x-auto px-4 pb-2" style={{ scrollbarWidth: 'none' }}>
            {healthCards.map((card) => (
              <div
                key={card.id}
                style={{
                  flexShrink: 0,
                  width: 260,
                  borderRadius: 16,
                  overflow: 'hidden',
                  background: '#fff',
                  boxShadow: '0 8px 24px rgba(17,24,39,0.1)',
                  border: '1px solid #f3f4f6',
                }}
              >
                <div style={{ height: 130, position: 'relative' }}>
                  <img src={card.img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <span
                    style={{
                      position: 'absolute',
                      top: 10,
                      left: 10,
                      background: 'rgba(17,24,39,0.55)',
                      color: '#fff',
                      fontSize: 12,
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 8,
                    }}
                  >
                    {card.label}
                  </span>
                </div>
                <div style={{ padding: '12px 14px 14px' }}>
                  <p style={{ margin: '0 0 12px', fontSize: 13, color: '#4b5563', lineHeight: 1.45, minHeight: 38 }}>{card.body}</p>
                  <button
                    type="button"
                    onClick={card.action}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: colors.primary,
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      padding: 0,
                      fontFamily: 'inherit',
                    }}
                  >
                    {card.cta} →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pet Care */}
        <div style={{ padding: '12px 0 20px' }}>
          <h3 style={{ margin: '0 16px 12px', fontSize: 20, fontWeight: 800, color: '#111827' }}>Pet Care</h3>
          <div className="flex gap-2 overflow-x-auto px-4 pb-3" style={{ scrollbarWidth: 'none' }}>
            {['All', 'Costs of Care', 'Nutrition', 'Wellness'].map((chip) => {
              const on = careFilter === chip
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setCareFilter(chip)}
                  style={{
                    flexShrink: 0,
                    border: 'none',
                    borderRadius: 999,
                    padding: '8px 14px',
                    background: on ? '#e5e7eb' : '#f3f4f6',
                    color: '#111827',
                    fontWeight: on ? 700 : 600,
                    fontSize: 12,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {chip}
                </button>
              )
            })}
          </div>
          <div className="flex gap-3 overflow-x-auto px-4" style={{ scrollbarWidth: 'none' }}>
            {careArticles.map((article) => (
              <button
                key={article.id}
                type="button"
                onClick={() => onToast?.(article.title)}
                style={{
                  flexShrink: 0,
                  width: 148,
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                }}
              >
                <div style={{ height: 110, borderRadius: 12, overflow: 'hidden', marginBottom: 8, background: '#e5e7eb' }}>
                  <img src={article.img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#111827', lineHeight: 1.35 }}>{article.title}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </div>
  )
}


export function CreateTodoFlow({
  pets,
  providers,
  initialPetId,
  onBack,
  onAddPet,
  onSaveStep1,
}: {
  pets: Pet[]
  providers: Provider[]
  initialPetId?: number
  onBack: () => void
  onAddPet: () => void
  onSaveStep1: (draft: {
    petId: number
    reminderType: string
    name: string
    color: string
    providerId?: number
    providerName?: string
  }) => void
}) {
  const [petId, setPetId] = useState(initialPetId || pets[0]?.id || 0)
  const [reminderType, setReminderType] = useState('')
  const [name, setName] = useState('')
  const [color, setColor] = useState(todoColors[1])
  const [typeSheet, setTypeSheet] = useState(false)
  const [providerSearch, setProviderSearch] = useState<ProviderSearchCategory | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<Provider | null>(null)

  const pet = pets.find((p) => p.id === petId)

  const applyType = (t: string) => {
    setReminderType(t)
    setName(`${t} for ${pet?.name || 'pet'}`)
    setTypeSheet(false)
    setSelectedProvider(null)
    const cat = reminderProviderCategory[t]
    if (cat) setProviderSearch(cat)
  }

  const continueNext = () => {
    if (!petId || !reminderType) return
    const needsProvider = Boolean(reminderProviderCategory[reminderType])
    if (needsProvider && !selectedProvider) {
      setProviderSearch(reminderProviderCategory[reminderType] || 'veterinarian')
      return
    }
    onSaveStep1({
      petId,
      reminderType,
      name: name || `${reminderType} for ${pet?.name}`,
      color,
      providerId: selectedProvider?.id,
      providerName: selectedProvider?.name,
    })
  }

  if (providerSearch) {
    return (
      <ProviderSearchScreen
        category={providerSearch}
        providers={providers}
        initialQuery={
          providerSearch === 'veterinarian'
            ? 'veterinary'
            : providerSearch === 'groomer'
              ? 'Groomer'
              : 'Boarder'
        }
        onBack={() => setProviderSearch(null)}
        onSelect={(p) => {
          setSelectedProvider(p)
          setProviderSearch(null)
          if (!name && reminderType) setName(`${reminderType} at ${p.name}`)
          else if (reminderType) setName(`${reminderType} at ${p.name}`)
        }}
      />
    )
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: colors.bg }}>
      <AppHeader title="To Do's" onBack={onBack} />
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        <h2 style={{ margin: '0 0 16px', fontSize: 24 }}>Create To Do</h2>
        <div style={{ display: 'flex', gap: 12, marginBottom: 18, overflowX: 'auto' }}>
          {pets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPetId(p.id)
                if (reminderType) setName(`${reminderType} for ${p.name}`)
              }}
              style={{ background: 'none', border: 'none', cursor: 'pointer' }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  border: petId === p.id ? `3px solid ${colors.primary}` : '3px solid transparent',
                  overflow: 'hidden',
                  background: '#ede9fe',
                }}
              >
                {p.img ? <img src={p.img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '🐾'}
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 600 }}>{p.name}</p>
            </button>
          ))}
          <button type="button" onClick={onAddPet} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                border: `2px solid ${colors.primary}`,
                display: 'grid',
                placeItems: 'center',
                color: colors.primary,
                fontWeight: 700,
                fontSize: 12,
              }}
            >
              Add Pet
            </div>
          </button>
        </div>

        <Field label="Reminder type">
          <button type="button" onClick={() => setTypeSheet(true)} style={{ ...inputStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', color: reminderType ? '#111' : colors.muted, background: '#fff' }}>
            <span>{reminderType || 'Select'}</span>
            <span style={{ color: colors.muted }}>▾</span>
          </button>
        </Field>

        {selectedProvider && (
          <div style={{ marginBottom: 14, padding: 12, borderRadius: 12, background: colors.chip, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <p style={{ margin: 0, fontSize: 12, color: colors.primary, fontWeight: 700 }}>Provider</p>
              <p style={{ margin: '2px 0 0', fontWeight: 700, fontSize: 14 }}>{selectedProvider.name}</p>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: colors.muted }}>{selectedProvider.address}</p>
            </div>
            <button type="button" onClick={() => setProviderSearch(reminderProviderCategory[reminderType] || 'veterinarian')} style={{ border: 'none', background: '#fff', borderRadius: 8, padding: '8px 10px', fontWeight: 700, color: colors.primary, cursor: 'pointer' }}>
              Change
            </button>
          </div>
        )}

        <Field label="Reminder name">
          <input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} placeholder="e.g. Book Appointment for Teddy" />
        </Field>
        <p style={{ fontWeight: 600, marginBottom: 10 }}>Choose a color</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
          {todoColors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              style={{ width: 36, height: 36, borderRadius: '50%', background: c, border: color === c ? '3px solid #111' : '3px solid transparent', cursor: 'pointer' }}
            />
          ))}
        </div>
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton disabled={!petId || !reminderType} onClick={continueNext}>
          Continue
        </PrimaryButton>
      </div>

      {typeSheet && (
        <BottomSheet title="" onClose={() => setTypeSheet(false)}>
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            {reminderTypes.map((t) => (
              <button key={t} type="button" onClick={() => applyType(t)} style={sheetRow}>
                {t}
                {reminderProviderCategory[t] ? <span style={{ color: colors.muted, fontSize: 11, fontWeight: 600 }}> · map search</span> : null}
              </button>
            ))}
          </div>
        </BottomSheet>
      )}
    </div>
  )
}

export function ProviderSearchScreen({
  category,
  providers,
  initialQuery,
  onBack,
  onSelect,
}: {
  category: ProviderSearchCategory
  providers: Provider[]
  initialQuery: string
  onBack: () => void
  onSelect: (p: Provider) => void
}) {
  const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  const [query, setQuery] = useState(initialQuery)
  const [radius, setRadius] = useState<(typeof locationRadii)[number]>('20 miles')
  const [history, setHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('petdesk_provider_search_history') || '[]')
    } catch {
      return ['Groomer', 'veterinary']
    }
  })
  const [suggested, setSuggested] = useState(['veterinary', 'animal hospital', 'grooming', 'boarder'])
  const [searched, setSearched] = useState(false)
  const [radiusSheet, setRadiusSheet] = useState(false)

  const typedProviders = providers.filter((p) => p.type === category)
  const results = typedProviders.filter((p) => {
    if (!searched && !query) return true
    const q = query.toLowerCase()
    return (
      p.name.toLowerCase().includes(q) ||
      (p.address || '').toLowerCase().includes(q) ||
      p.type.includes(q) ||
      q.includes(p.type.slice(0, 4))
    )
  })

  const runSearch = () => {
    const next = [query.trim(), ...history.filter((h) => h.toLowerCase() !== query.trim().toLowerCase())].filter(Boolean).slice(0, 8)
    setHistory(next)
    localStorage.setItem('petdesk_provider_search_history', JSON.stringify(next))
    setSearched(true)
  }

  const label =
    category === 'veterinarian' ? 'Veterinarian' : category === 'groomer' ? 'Groomer' : 'Boarder'

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#f3f4f6' }}>
      <AppHeader title="" onBack={onBack} />
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 16px' }}>
        <div style={{ position: 'relative', marginBottom: 10 }}>
          <span style={{ position: 'absolute', left: 12, top: 12, color: colors.muted }}>🔍</span>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSearched(false)
            }}
            onKeyDown={(e) => e.key === 'Enter' && runSearch()}
            placeholder={label}
            style={{ ...inputStyle, paddingLeft: 36, paddingRight: 36 }}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} style={{ position: 'absolute', right: 10, top: 10, border: 'none', background: 'none', color: colors.muted, cursor: 'pointer', fontSize: 16 }}>
              ✕
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setRadiusSheet(true)}
          style={{ ...inputStyle, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, cursor: 'pointer' }}
        >
          <span>📍</span>
          <span style={{ flex: 1, textAlign: 'left', fontWeight: 600 }}>My location ({radius})</span>
        </button>

        {/* Map preview */}
        <div style={{ borderRadius: 14, overflow: 'hidden', marginBottom: 16, border: `1px solid ${colors.border}`, background: '#fff' }}>
          {mapsKey ? (
            <iframe
              title="Near me map"
              src={`https://www.google.com/maps/embed/v1/search?key=${mapsKey}&q=${encodeURIComponent(`${query || label} near me`)}&zoom=12`}
              style={{ width: '100%', height: 160, border: 'none' }}
            />
          ) : (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${query || label} near me`)}`}
              target="_blank"
              rel="noreferrer"
              style={{ display: 'block', padding: 16, background: 'linear-gradient(135deg,#4c1d95,#7c3aed)', color: '#fff', textDecoration: 'none' }}
            >
              <div style={{ fontSize: 22 }}>🗺️</div>
              <strong>Open Google Maps near me</strong>
              <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.9 }}>
                Set VITE_GOOGLE_MAPS_API_KEY for embedded Maps SDK / Embed API
              </p>
            </a>
          )}
        </div>

        {!searched && (
          <>
            <p style={{ margin: '0 0 8px', color: colors.primary, fontWeight: 700, fontSize: 14 }}>History</p>
            {history.map((h) => (
              <div key={h} style={{ display: 'flex', alignItems: 'center', borderBottom: `1px solid ${colors.border}`, padding: '10px 0' }}>
                <button type="button" onClick={() => { setQuery(h); setSearched(true) }} style={{ flex: 1, border: 'none', background: 'none', textAlign: 'left', color: colors.muted, cursor: 'pointer', fontSize: 15 }}>
                  {h}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = history.filter((x) => x !== h)
                    setHistory(next)
                    localStorage.setItem('petdesk_provider_search_history', JSON.stringify(next))
                  }}
                  style={{ border: 'none', background: 'none', color: colors.muted, cursor: 'pointer' }}
                >
                  ✕
                </button>
              </div>
            ))}
            <p style={{ margin: '16px 0 8px', color: colors.primary, fontWeight: 700, fontSize: 14 }}>Suggested</p>
            {suggested.map((s) => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', borderBottom: `1px solid ${colors.border}`, padding: '10px 0' }}>
                <button type="button" onClick={() => { setQuery(s); setSearched(true) }} style={{ flex: 1, border: 'none', background: 'none', textAlign: 'left', color: colors.muted, cursor: 'pointer', fontSize: 15 }}>
                  {s}
                </button>
                <button type="button" onClick={() => setSuggested((prev) => prev.filter((x) => x !== s))} style={{ border: 'none', background: 'none', color: colors.muted, cursor: 'pointer' }}>
                  ✕
                </button>
              </div>
            ))}
          </>
        )}

        {searched && (
          <div style={{ marginTop: 8 }}>
            <p style={{ margin: '0 0 8px', fontWeight: 700 }}>{results.length} near you · {radius}</p>
            {results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelect(p)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  border: `1px solid ${colors.border}`,
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 8,
                  background: '#fff',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <strong>{p.name}</strong>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: colors.muted }}>{p.address}</p>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: colors.primary }}>{p.phone}</p>
              </button>
            ))}
            {results.length === 0 && (
              <p style={{ color: colors.muted, fontSize: 14 }}>No {label.toLowerCase()}s match. Try another term or open Maps.</p>
            )}
          </div>
        )}
      </div>

      <div style={{ padding: 16, background: '#fff', borderTop: `1px solid ${colors.border}` }}>
        <PrimaryButton onClick={runSearch}>Search</PrimaryButton>
      </div>

      {radiusSheet && (
        <BottomSheet title="Search radius" onClose={() => setRadiusSheet(false)}>
          {locationRadii.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRadius(r)
                setRadiusSheet(false)
              }}
              style={sheetRow}
            >
              My location ({r})
            </button>
          ))}
        </BottomSheet>
      )}
    </div>
  )
}

function BottomSheet({ title, onClose, children }: { title?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 50, display: 'flex', alignItems: 'flex-end' }} onClick={onClose}>
      <div
        style={{ width: '100%', background: '#fff', borderRadius: '16px 16px 0 0', padding: '10px 0 20px', maxHeight: '70%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ width: 40, height: 4, borderRadius: 2, background: '#d1d5db', margin: '0 auto 12px' }} />
        {title ? <p style={{ textAlign: 'center', color: colors.muted, fontSize: 13, margin: '0 16px 8px', lineHeight: 1.4 }}>{title}</p> : null}
        {children}
      </div>
    </div>
  )
}

const sheetRow: React.CSSProperties = {
  width: '100%',
  border: 'none',
  borderBottom: `1px solid ${colors.border}`,
  background: '#fff',
  padding: '14px 20px',
  textAlign: 'left',
  fontSize: 16,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

export function TodoDetailsScreen({
  draft,
  existing,
  onBack,
  onSave,
}: {
  draft?: { petId: number; reminderType: string; name: string; color: string; providerId?: number; providerName?: string }
  existing?: Todo
  onBack: () => void
  onSave: (payload: FormData) => void
}) {
  const [dueDate, setDueDate] = useState(existing?.dueDate || '')
  const [dueTime, setDueTime] = useState(existing?.dueTime || '')
  const [remindMe, setRemindMe] = useState(existing?.remindMe || '')
  const [repeating, setRepeating] = useState(existing?.repeating || false)
  const [notes, setNotes] = useState(existing?.notes || '')
  const [sync, setSync] = useState(existing?.syncCalendar || false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [remindSheet, setRemindSheet] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="To Do's" onBack={onBack} />
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        <h2 style={{ margin: '0 0 16px', fontSize: 24 }}>Details</h2>
        {draft?.providerName && (
          <div style={{ marginBottom: 14, padding: 12, borderRadius: 12, background: colors.chip }}>
            <p style={{ margin: 0, fontSize: 12, color: colors.primary, fontWeight: 700 }}>Linked provider</p>
            <p style={{ margin: '2px 0 0', fontWeight: 700 }}>{draft.providerName}</p>
          </div>
        )}
        <Field label="Select date">
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} style={inputStyle} />
        </Field>
        <Field label="Select time">
          <input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} style={inputStyle} />
        </Field>
        <Field label="Remind me">
          <button type="button" onClick={() => setRemindSheet(true)} style={{ ...inputStyle, display: 'flex', justifyContent: 'space-between', cursor: 'pointer', color: remindMe ? '#111' : colors.muted }}>
            <span>{remindMe || 'Select'}</span>
            <span>▾</span>
          </button>
        </Field>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span style={{ fontWeight: 600 }}>Repeating?</span>
          <Toggle on={repeating} onChange={setRepeating} />
        </div>
        <Field label="Notes">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
        </Field>
        <button type="button" onClick={() => fileRef.current?.click()} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', color: colors.primary, fontWeight: 600, cursor: 'pointer', marginBottom: 14, padding: 0 }}>
          <span style={{ width: 36, height: 36, borderRadius: '50%', background: '#ede9fe', display: 'grid', placeItems: 'center' }}>📷</span>
          {photo ? photo.name : 'Add photo'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Sync with my phone&apos;s calendar</span>
          <Toggle on={sync} onChange={setSync} />
        </div>
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton
          onClick={() => {
            const form = new FormData()
            if (draft) {
              form.append('petId', String(draft.petId))
              form.append('reminderType', draft.reminderType)
              form.append('name', draft.name)
              form.append('color', draft.color)
              if (draft.providerId) form.append('providerId', String(draft.providerId))
            }
            if (dueDate) form.append('dueDate', dueDate)
            if (dueTime) form.append('dueTime', dueTime)
            if (remindMe) form.append('remindMe', remindMe)
            form.append('repeating', String(repeating))
            form.append('syncCalendar', String(sync))
            if (notes) form.append('notes', notes)
            if (photo) form.append('photo', photo)
            onSave(form)
          }}
        >
          Save
        </PrimaryButton>
      </div>

      {remindSheet && (
        <BottomSheet title="Create a follow-up reminder in case you miss the first one." onClose={() => setRemindSheet(false)}>
          {followUpReminders.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setRemindMe(opt === 'None' ? '' : opt)
                setRemindSheet(false)
              }}
              style={sheetRow}
            >
              {opt}
            </button>
          ))}
        </BottomSheet>
      )}
    </div>
  )
}

export function AddPetScreen({ onBack, onSave }: { onBack: () => void; onSave: (form: FormData) => void }) {
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [sheet, setSheet] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    name: '',
    nickname: '',
    species: 'Dog',
    breed: '',
    sex: '',
    birthdate: '',
    weight: '',
    insuranceProvider: '',
    policyNumber: '',
    food: '',
    microchip: '',
    rabiesTag: '',
    notes: '',
  })

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Add Your Pet" onBack={onBack} />
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 16 }}>
        <div style={{ height: 160, background: '#e5e7eb', position: 'relative', display: 'grid', placeItems: 'center' }}>
          {preview ? <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#fff', display: 'grid', placeItems: 'center', fontSize: 28 }}>🧳</div>}
          <button type="button" onClick={() => setSheet(true)} style={{ position: 'absolute', top: 12, right: 12, width: 36, height: 36, borderRadius: '50%', border: 'none', background: '#4b5563', color: '#fff', cursor: 'pointer' }}>📷</button>
        </div>
        <div style={{ padding: 16 }}>
          {([
            ['name', 'Name', '🐾'],
            ['nickname', 'Nickname', '💬'],
            ['species', 'Species', '🌿'],
            ['breed', 'Breed', '⏳'],
            ['sex', 'Sex', '⚥'],
            ['birthdate', 'Birthdate', '🎂'],
            ['weight', 'Weight', '⚖'],
            ['insuranceProvider', 'Insurance Provider', '🛡'],
            ['policyNumber', 'Policy #', '#'],
            ['food', 'Food', '🦴'],
            ['microchip', 'Microchip #', '💳'],
            ['rabiesTag', 'Rabies Tag #', '🏷'],
          ] as const).map(([key, label]) => (
            <Field key={key} label={label}>
              {key === 'species' || key === 'sex' ? (
                <select value={form[key]} onChange={(e) => set(key, e.target.value)} style={inputStyle}>
                  {key === 'species' ? (
                    <>
                      <option>Dog</option>
                      <option>Cat</option>
                      <option>Rabbit</option>
                      <option>Other</option>
                    </>
                  ) : (
                    <>
                      <option value="">Select</option>
                      <option>Female Spayed</option>
                      <option>Male Neutered</option>
                      <option>Female</option>
                      <option>Male</option>
                    </>
                  )}
                </select>
              ) : (
                <input
                  type={key === 'birthdate' ? 'date' : 'text'}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  style={inputStyle}
                />
              )}
            </Field>
          ))}
          <Field label="Notes">
            <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
          </Field>
        </div>
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton
          disabled={!form.name.trim()}
          onClick={() => {
            const fd = new FormData()
            Object.entries(form).forEach(([k, v]) => {
              if (v) fd.append(k, v)
            })
            if (photo) fd.append('photo', photo)
            onSave(fd)
          }}
        >
          Save
        </PrimaryButton>
      </div>

      {sheet && (
        <div style={sheetBackdrop} onClick={() => setSheet(false)}>
          <div style={{ ...sheetPanel, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <p style={{ color: colors.muted, margin: '0 0 8px' }}>Add a Background</p>
            {['Take photo', 'Choose from library'].map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setSheet(false)
                  fileRef.current?.click()
                }}
                style={{ ...sheetItem, color: colors.link, justifyContent: 'center' }}
              >
                {label}
              </button>
            ))}
            <button type="button" onClick={() => setSheet(false)} style={{ ...sheetItem, justifyContent: 'center', marginTop: 8, borderRadius: 12, background: '#fff' }}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (!f) return
          setPhoto(f)
          setPreview(URL.createObjectURL(f))
        }}
      />
    </div>
  )
}

export function ProfileScreen({
  user,
  onBack,
  onOpen,
}: {
  user: User
  onBack: () => void
  onOpen: (s: 'notifications' | 'edit' | 'history' | 'support' | 'inactive') => void
}) {
  const rows = [
    { id: 'notifications' as const, label: 'Notifications', icon: '🔔' },
    { id: 'inactive' as const, label: 'Inactive Pets', icon: '🐾' },
    { id: 'history' as const, label: 'Appointment History', icon: '📅' },
    { id: 'support' as const, label: 'Help Center', icon: '?' },
  ]
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="My Profile" onBack={onBack} />
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <button type="button" onClick={() => onOpen('edit')} style={{ width: '100%', display: 'flex', gap: 12, padding: 16, alignItems: 'center', border: 'none', borderBottom: `1px solid ${colors.border}`, background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#ede9fe', display: 'grid', placeItems: 'center', fontSize: 24 }}>👤</div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 800 }}>{user.name}</p>
            <p style={{ margin: '2px 0', color: colors.muted, fontSize: 13 }}>{user.email}</p>
            <p style={{ margin: 0, color: colors.muted, fontSize: 13 }}>{user.cellPhone}</p>
          </div>
          <span>›</span>
        </button>
        {rows.map((r) => (
          <button key={r.id} type="button" onClick={() => onOpen(r.id)} style={listRow}>
            <span>{r.icon}</span>
            <span style={{ flex: 1, textAlign: 'left' }}>{r.label}</span>
            <span>›</span>
          </button>
        ))}
        <button type="button" onClick={() => onOpen('support')} style={listRow}>
          <span>✉</span>
          <span style={{ flex: 1, textAlign: 'left' }}>PetDesk Mobile App Support</span>
          <span>›</span>
        </button>
        <p style={{ textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 24 }}>Version 10.0</p>
      </div>
    </div>
  )
}

export function NotificationsSettings({ user, onBack, onSave }: { user: User; onBack: () => void; onSave: (u: Partial<User>) => void }) {
  const [push, setPush] = useState(user.pushEnabled)
  const [email, setEmail] = useState(user.emailEnabled)
  const [sms, setSms] = useState(user.smsEnabled)
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Notifications" onBack={onBack} />
      <div style={{ padding: 16, flex: 1 }}>
        <h3 style={{ margin: '0 0 6px' }}>Preferences</h3>
        <p style={{ color: colors.muted, fontSize: 13, marginBottom: 16 }}>Manage your communication preferences for real-time updates and alerts.</p>
        {[
          { label: 'Push Notifications', desc: 'Appointments, health reminders, prescription pickups.', value: push, set: setPush },
          { label: 'Email Notifications', desc: 'Email for appointments and pet pickups.', value: email, set: setEmail },
          { label: 'SMS Notifications', desc: 'SMS alerts. Message rates may apply.', value: sms, set: setSms },
        ].map((item) => (
          <div key={item.label} style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: `1px solid ${colors.border}` }}>
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 700 }}>{item.label}</p>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: colors.muted, lineHeight: 1.4 }}>{item.desc}</p>
            </div>
            <Toggle on={item.value} onChange={item.set} />
          </div>
        ))}
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton onClick={() => onSave({ pushEnabled: push, emailEnabled: email, smsEnabled: sms })}>Save</PrimaryButton>
      </div>
    </div>
  )
}

export function EditProfileScreen({ user, onBack, onSave, onLogout }: { user: User; onBack: () => void; onSave: (u: Partial<User> & { cellPhone?: string }) => void; onLogout: () => void }) {
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email || '')
  const [cell, setCell] = useState(user.cellPhone || '')
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title={user.name} onBack={onBack} />
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ width: 88, height: 88, borderRadius: '50%', background: '#ede9fe', display: 'grid', placeItems: 'center', margin: '0 auto', fontSize: 36, position: 'relative' }}>
            👤
            <span style={{ position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: '50%', background: '#6b7280', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 14 }}>📷</span>
          </div>
        </div>
        <h3>User Info</h3>
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} /></Field>
        <Field label="Email"><input value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} /></Field>
        <Field label="Cell Phone"><input value={cell} onChange={(e) => setCell(e.target.value)} style={inputStyle} /></Field>
        <button type="button" style={listRow}>Change Password <span>›</span></button>
        <button type="button" style={listRow}>Delete Account <span>›</span></button>
        <button type="button" onClick={onLogout} style={{ ...listRow, color: colors.danger }}>Log out</button>
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton onClick={() => onSave({ name, email, cellPhone: cell })}>Save</PrimaryButton>
      </div>
    </div>
  )
}

export function HistoryScreen({ appointments, onBack, goProviders }: { appointments: Appointment[]; onBack: () => void; goProviders: () => void }) {
  const past = appointments.filter((a) => a.status === 'past')
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Appointment History" onBack={onBack} />
      <div style={{ flex: 1, padding: 16 }}>
        {past.length === 0 ? (
          <p style={{ color: '#374151', lineHeight: 1.5 }}>Looks like you don&apos;t have any past appointments yet! Tap below to request an appointment with your provider.</p>
        ) : (
          past.map((a) => (
            <div key={a.id} style={{ border: `1px solid ${colors.border}`, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <strong>{a.title}</strong>
              <p style={{ margin: '4px 0 0', color: colors.muted, fontSize: 13 }}>{new Date(a.startsAt).toLocaleString()}</p>
            </div>
          ))
        )}
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton onClick={goProviders}>Take me to my provider</PrimaryButton>
      </div>
    </div>
  )
}

export function SupportScreen({ onBack, onMessages }: { onBack: () => void; onMessages: () => void }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Support" onBack={onBack} />
      <div style={{ padding: 16 }}>
        <p style={{ fontWeight: 700, marginBottom: 16 }}>Which of the following best describes your situation:</p>
        {[
          { icon: '🏥', text: 'I want to contact my pet care provider about my pet', action: onBack },
          { icon: '📱', text: 'I am having a problem with my PetDesk app', action: onMessages },
        ].map((c) => (
          <button key={c.text} type="button" onClick={c.action} style={{ width: '100%', display: 'flex', gap: 12, alignItems: 'center', border: `1px solid ${colors.border}`, borderRadius: 12, padding: 14, marginBottom: 12, background: '#fff', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}>
            <span style={{ fontSize: 28 }}>{c.icon}</span>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{c.text}</span>
          </button>
        ))}
        <p style={{ textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 20 }}>If you are experiencing an emergency, please call your provider directly.</p>
      </div>
    </div>
  )
}

export function MessagesScreen({ messages, onBack }: { messages: { id: number; subject: string; body: string }[]; onBack: () => void }) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Messages" onBack={onBack} />
      <div style={{ flex: 1, padding: 16 }}>
        {messages.length === 0 ? (
          <div style={{ textAlign: 'center', marginTop: 48 }}>
            <div style={{ fontSize: 64 }}>📬</div>
            <p style={{ fontWeight: 700, margin: '12px 0 6px' }}>You don&apos;t have any messages</p>
            <p style={{ color: colors.muted, fontSize: 14 }}>View messages from pet providers here.</p>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} style={{ border: `1px solid ${colors.border}`, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <strong>{m.subject}</strong>
              <p style={{ margin: '4px 0 0', color: colors.muted, fontSize: 13 }}>{m.body}</p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function RequestAppointmentScreen({
  pets,
  providers,
  initialPetId,
  onBack,
  onSave,
}: {
  pets: Pet[]
  providers: Provider[]
  initialPetId?: number
  onBack: () => void
  onSave: (payload: { petId?: number; providerId?: number; title: string; startsAt: string }) => void
}) {
  const [petId, setPetId] = useState(initialPetId || pets[0]?.id)
  const [providerId, setProviderId] = useState(providers[0]?.id)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('10:00')
  const pet = pets.find((p) => p.id === petId)
  const provider = providers.find((p) => p.id === providerId)

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <AppHeader title="Request Appointment" onBack={onBack} />
      <div style={{ padding: 16, flex: 1 }}>
        <Field label="Pet">
          <select value={petId} onChange={(e) => setPetId(Number(e.target.value))} style={inputStyle}>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Provider">
          <select value={providerId} onChange={(e) => setProviderId(Number(e.target.value))} style={inputStyle}>
            {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} /></Field>
        <Field label="Time"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle} /></Field>
      </div>
      <div style={{ padding: 16 }}>
        <PrimaryButton
          disabled={!date || !provider}
          onClick={() =>
            onSave({
              petId,
              providerId,
              title: `${pet?.name || 'Pet'} @ ${provider?.name}`,
              startsAt: new Date(`${date}T${time}:00`).toISOString(),
            })
          }
        >
          Submit request
        </PrimaryButton>
      </div>
    </div>
  )
}

function ageLabel(birthdate: string | null) {
  if (!birthdate) return '—'
  const years = (Date.now() - new Date(birthdate).getTime()) / (365.25 * 24 * 3600 * 1000)
  if (years < 1) return `${Math.max(1, Math.round(years * 12))} mo`
  return `${Math.floor(years)} year${Math.floor(years) === 1 ? '' : 's'} old`
}

function formatDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`
}

const mailBtn: React.CSSProperties = { background: 'none', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer' }
const fabStyle: React.CSSProperties = {
  position: 'absolute',
  right: 18,
  bottom: 78,
  width: 56,
  height: 56,
  borderRadius: '50%',
  border: 'none',
  background: colors.primary,
  color: '#fff',
  fontSize: 28,
  fontWeight: 700,
  boxShadow: '0 8px 20px rgba(124,58,237,0.4)',
  cursor: 'pointer',
  zIndex: 25,
}
const sheetBackdrop: React.CSSProperties = { position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 40, display: 'flex', alignItems: 'flex-end' }
const sheetPanel: React.CSSProperties = { width: '100%', background: '#f9fafb', borderRadius: '16px 16px 0 0', padding: '12px 12px 24px' }
const sheetItem: React.CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: 14, border: 'none', background: '#fff', borderRadius: 10, marginBottom: 8, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15 }
const listRow: React.CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', border: 'none', borderBottom: `1px solid ${colors.border}`, background: '#fff', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 600 }
