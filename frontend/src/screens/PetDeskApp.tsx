import { useEffect, useState } from 'react'
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as ImagePicker from 'expo-image-picker'
import type { Appointment, Pet, Provider, Todo, User } from '../api/client'
import { appendImage, mediaUrl } from '../api/client'
import {
  AppHeader,
  BottomNav,
  Field,
  MailButton,
  PrimaryButton,
  TextField,
  Toggle,
  screen,
  type TabId,
} from '../components/ui'
import {
  colors,
  followUpReminders,
  locationRadii,
  reminderProviderCategory,
  reminderTypes,
  todoColors,
  type ProviderSearchCategory,
} from '../theme'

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

const HISTORY_KEY = 'petdesk_provider_search_history'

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
    <View style={screen}>
      <AppHeader title="Pets" right={<MailButton onPress={nav.openMessages} />} />
      <ScrollView contentContainerStyle={styles.scrollPad}>
        {showMedPrompt && (
          <View style={styles.medPrompt}>
            <Text style={styles.medPromptText}>
              Do you give your pets any medication that you would like to be reminded about?
            </Text>
            <View style={styles.rowGap}>
              <Pressable onPress={onDismissMedPrompt} style={styles.outlineBtn}>
                <Text style={styles.outlineBtnText}>No</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onDismissMedPrompt()
                  onMedPromptYes?.()
                  nav.openCreateTodo()
                }}
                style={styles.outlineBtn}
              >
                <Text style={styles.outlineBtnText}>Yes</Text>
              </Pressable>
            </View>
          </View>
        )}

        {pets.map((pet) => (
          <View key={pet.id} style={styles.card}>
            <View style={styles.petHero}>
              {pet.img ? (
                <Image source={{ uri: mediaUrl(pet.img) }} style={styles.petHeroImg} />
              ) : (
                <Text style={styles.heroEmoji}>🐾</Text>
              )}
            </View>
            <Pressable onPress={() => nav.openRequestAppt(pet.id)} style={styles.insureBar}>
              <Text style={styles.insureText}>ℹ Insure {pet.name}</Text>
              <Text style={styles.insureText}>›</Text>
            </Pressable>
            <View style={styles.pad14}>
              <Text style={styles.petName}>
                {pet.name}
                {pet.nickname ? ` (${pet.nickname})` : ''}
              </Text>
              <View style={styles.petMeta}>
                <Text style={styles.metaCell}>⚥ {pet.sex || '—'}</Text>
                <Text style={styles.metaCell}>🎂 {ageLabel(pet.birthdate)}</Text>
                <Text style={styles.metaCell}>⏳ {pet.breed || '—'}</Text>
                <Text style={styles.metaCell}>⚖ {pet.weight || '—'}</Text>
              </View>
            </View>
          </View>
        ))}
        {pets.length === 0 && (
          <Text style={styles.empty}>No pets yet. Tap + to add one.</Text>
        )}
      </ScrollView>

      <Pressable onPress={() => setSheet(true)} style={styles.fab}>
        <Text style={styles.fabText}>+</Text>
      </Pressable>

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSheet(false)}>
          <View style={styles.sheetPanel}>
            {[
              { label: 'Request Appointment', icon: '📅', action: () => { setSheet(false); nav.openRequestAppt() } },
              { label: 'Create To Do', icon: '☑️', action: () => { setSheet(false); nav.openCreateTodo() } },
              { label: 'Add Pet', icon: '🐾', action: () => { setSheet(false); nav.openAddPet(true) } },
            ].map((item) => (
              <Pressable key={item.label} onPress={item.action} style={styles.sheetItem}>
                <Text style={{ fontSize: 20 }}>{item.icon}</Text>
                <Text style={styles.sheetItemText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </View>
  )
}

export function TodosTab({
  pets,
  todos,
  nav,
  onToggle,
}: {
  pets: Pet[]
  todos: Todo[]
  nav: Nav
  onToggle: (t: Todo) => void
}) {
  const [mode, setMode] = useState<'upcoming' | 'completed'>('upcoming')
  const list = todos.filter((t) => (mode === 'completed' ? t.done : !t.done))

  return (
    <View style={screen}>
      <View style={styles.todosHeader}>
        <View style={styles.todosHeaderRow}>
          <View style={{ width: 28 }} />
          <Text style={styles.headerTitleWhite}>To Do's</Text>
          <MailButton onPress={nav.openMessages} />
        </View>
        <Text style={styles.todosBlurb}>
          With To Do's, create one time or repeating reminders to help be more proactive in your pet's health.
        </Text>
        <Pressable onPress={() => nav.openCreateTodo()} style={styles.createTodoBtn}>
          <Text style={styles.createTodoBtnText}>Create To Do</Text>
        </Pressable>
      </View>

      <View style={styles.modeRow}>
        {(['upcoming', 'completed'] as const).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={styles.modeTab}>
            <Text style={[styles.modeLabel, mode === m && styles.modeLabelOn]}>{m}</Text>
            <View style={[styles.modeUnderline, mode === m && styles.modeUnderlineOn]} />
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.scrollPad}>
        <Text style={styles.sectionMuted}>{mode === 'upcoming' ? 'Due Later' : 'Done'}</Text>
        {list.map((todo) => {
          const pet = pets.find((p) => p.id === todo.petId)
          return (
            <Pressable
              key={todo.id}
              onPress={() => nav.openTodoDetails(todo)}
              style={[styles.todoRow, { borderLeftColor: todo.color }]}
            >
              <View style={styles.avatar40}>
                {pet?.img ? (
                  <Image source={{ uri: mediaUrl(pet.img) }} style={styles.avatarImg} />
                ) : (
                  <Text>🐾</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.todoName}>{todo.name}</Text>
                <Text style={styles.todoMeta}>
                  {todo.dueTime || '—'}
                  {todo.dueDate ? ` on ${formatDate(todo.dueDate)}` : ''}
                </Text>
              </View>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation?.()
                  onToggle(todo)
                }}
                style={[styles.check, todo.done && styles.checkOn]}
              >
                <Text style={styles.checkMark}>{todo.done ? '✓' : ''}</Text>
              </Pressable>
            </Pressable>
          )
        })}
        {list.length === 0 && <Text style={styles.empty}>No {mode} to-dos.</Text>}
      </ScrollView>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </View>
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
  return (
    <View style={screen}>
      <AppHeader title="Providers" right={<MailButton onPress={nav.openMessages} />} />
      <ScrollView contentContainerStyle={styles.scrollPad}>
        {myProviders.map((p) => (
          <View key={p.id} style={styles.card}>
            <ProviderMap provider={p} />
            <View style={styles.pad14}>
              <Text style={styles.providerName}>{p.name}</Text>
              <Pressable
                onPress={() =>
                  void Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address || p.name)}`,
                  )
                }
              >
                <Text style={styles.link}>{p.address}</Text>
              </Pressable>
              <Text style={styles.callHours}>📞 Call for Hours</Text>
              <Pressable onPress={() => p.phone && void Linking.openURL(`tel:${p.phone}`)} style={styles.callRow}>
                <Text style={styles.callRowText}>Call {p.phone}</Text>
                <Text>›</Text>
              </Pressable>
              <Pressable onPress={() => onUnlink(p.id)}>
                <Text style={styles.danger}>🗑 Delete provider</Text>
              </Pressable>
            </View>
          </View>
        ))}

        <Text style={styles.addProvidersTitle}>Add Your Providers</Text>
        <View style={styles.catRow}>
          {[
            { type: 'veterinarian', label: 'Veterinarian', color: '#7c3aed', icon: '🏥' },
            { type: 'boarder', label: 'Boarder', color: '#db2777', icon: '🏠' },
            { type: 'groomer', label: 'Groomer', color: '#2563eb', icon: '✂' },
          ].map((cat) => (
            <Pressable
              key={cat.type}
              onPress={() => {
                const next = allProviders.find((p) => p.type === cat.type && !myProviders.some((m) => m.id === p.id))
                if (next) onLink(next.id)
              }}
              style={styles.catItem}
            >
              <View style={[styles.catCircle, { backgroundColor: cat.color }]}>
                <Text style={{ fontSize: 24 }}>{cat.icon}</Text>
              </View>
              <Text style={styles.catLabel}>{cat.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.mapsHint}>Maps: opens in Google Maps (Expo Linking)</Text>
      </ScrollView>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </View>
  )
}

function ProviderMap({ provider }: { provider: Provider }) {
  const q = encodeURIComponent(provider.address || provider.name)
  return (
    <Pressable
      onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`)}
      style={styles.mapFallback}
    >
      <Text style={{ fontSize: 28, marginBottom: 8 }}>🗺️</Text>
      <Text style={styles.mapTitle}>Open in Maps</Text>
      <Text style={styles.mapAddr}>{provider.address}</Text>
    </Pressable>
  )
}

export function AppointmentsTab({ appointments, nav }: { appointments: Appointment[]; nav: Nav }) {
  const [mode, setMode] = useState<'upcoming' | 'past'>('upcoming')
  const list = appointments.filter((a) => a.status === mode)

  return (
    <View style={screen}>
      <AppHeader title="Appointments" right={<MailButton onPress={nav.openMessages} />} />
      <View style={styles.modeRow}>
        {(['upcoming', 'past'] as const).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={styles.modeTab}>
            <Text style={[styles.modeLabel, mode === m && styles.modeLabelOn]}>{m}</Text>
            <View style={[styles.modeUnderline, mode === m && styles.modeUnderlineOn]} />
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={[styles.scrollPad, { paddingTop: 24 }]}>
        {list.length === 0 ? (
          <View style={{ alignItems: 'center', marginTop: 40 }}>
            <Text style={{ fontSize: 56, marginBottom: 12 }}>📅</Text>
            <Text style={{ fontWeight: '700', marginBottom: 8 }}>You have no {mode} appointments.</Text>
            <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center' }}>
              You can book an appointment from the{' '}
              <Text style={{ color: colors.link, textDecorationLine: 'underline' }} onPress={() => nav.setTab('providers')}>
                Providers page.
              </Text>
            </Text>
          </View>
        ) : (
          list.map((a) => (
            <View key={a.id} style={styles.apptCard}>
              <Text style={{ fontWeight: '700' }}>{a.title}</Text>
              <Text style={styles.todoMeta}>{new Date(a.startsAt).toLocaleString()}</Text>
            </View>
          ))
        )}
      </ScrollView>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </View>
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
      img: mediaUrl(pets[0]?.img) || 'https://images.unsplash.com/photo-1450778869180-41d0601e046e?w=600&h=360&fit=crop&auto=format',
      action: () => (pets[0] ? nav.setTab('pets') : nav.openAddPet()),
    },
  ]

  return (
    <View style={screen}>
      <View style={styles.youHeader}>
        <View style={styles.brandRow}>
          <View style={styles.brandBadge}>
            <Text>🐾</Text>
          </View>
          <Text style={styles.brandText}>PetDesk</Text>
        </View>
        <View style={styles.rowGap}>
          <MailButton onPress={nav.openMessages} />
          <Pressable onPress={nav.openProfile} hitSlop={8}>
            <Text style={{ color: '#fff', fontSize: 18 }}>⚙</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 88 }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8 }}>
          <Text style={styles.greeting}>
            {greeting}, {firstName}!
          </Text>
          <Text style={styles.helpLine}>How can we help you today?</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[
              { label: 'Request Appointment', bg: '#e11d8a', action: () => nav.openRequestAppt() },
              { label: 'Contact Provider', bg: '#16a34a', action: () => nav.setTab('providers') },
              { label: 'Create To Do', bg: colors.primary, action: () => nav.openCreateTodo() },
            ].map((btn) => (
              <Pressable key={btn.label} onPress={btn.action} style={[styles.quickBtn, { backgroundColor: btn.bg }]}>
                <Text style={styles.quickBtnText}>{btn.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <Text style={styles.sectionTitle}>Pet Health Support</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
          {healthCards.map((card) => (
            <View key={card.id} style={styles.healthCard}>
              <View style={{ height: 130, position: 'relative' }}>
                <Image source={{ uri: card.img }} style={styles.healthImg} />
                <View style={styles.healthBadge}>
                  <Text style={styles.healthBadgeText}>{card.label}</Text>
                </View>
              </View>
              <View style={{ padding: 14 }}>
                <Text style={styles.healthBody}>{card.body}</Text>
                <Pressable onPress={card.action}>
                  <Text style={styles.healthCta}>{card.cta} →</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>

        <Text style={[styles.sectionTitle, { marginTop: 12 }]}>Pet Care</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, marginBottom: 12 }}>
          {['All', 'Costs of Care', 'Nutrition', 'Wellness'].map((chip) => {
            const on = careFilter === chip
            return (
              <Pressable key={chip} onPress={() => setCareFilter(chip)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={styles.chipText}>{chip}</Text>
              </Pressable>
            )
          })}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 20 }}>
          {careArticles.map((article) => (
            <Pressable key={article.id} onPress={() => onToast?.(article.title)} style={{ width: 148 }}>
              <Image source={{ uri: article.img }} style={styles.articleImg} />
              <Text style={styles.articleTitle}>{article.title}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </ScrollView>
      <BottomNav active={nav.tab} onChange={nav.setTab} />
    </View>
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

  if (providerSearch) {
    return (
      <ProviderSearchScreen
        category={providerSearch}
        providers={providers}
        initialQuery={
          providerSearch === 'veterinarian' ? 'veterinary' : providerSearch === 'groomer' ? 'Groomer' : 'Boarder'
        }
        onBack={() => setProviderSearch(null)}
        onSelect={(p) => {
          setSelectedProvider(p)
          setProviderSearch(null)
          if (reminderType) setName(`${reminderType} at ${p.name}`)
        }}
      />
    )
  }

  return (
    <View style={screen}>
      <AppHeader title="To Do's" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={styles.pageTitle}>Create To Do</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, marginBottom: 18 }}>
          {pets.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => {
                setPetId(p.id)
                if (reminderType) setName(`${reminderType} for ${p.name}`)
              }}
            >
              <View style={[styles.petPick, petId === p.id && styles.petPickOn]}>
                {p.img ? <Image source={{ uri: mediaUrl(p.img) }} style={styles.avatarImg} /> : <Text>🐾</Text>}
              </View>
              <Text style={styles.petPickLabel}>{p.name}</Text>
            </Pressable>
          ))}
          <Pressable onPress={onAddPet}>
            <View style={styles.addPetCircle}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Add Pet</Text>
            </View>
          </Pressable>
        </ScrollView>

        <Field label="Reminder type">
          <Pressable onPress={() => setTypeSheet(true)} style={styles.selectLike}>
            <Text style={{ color: reminderType ? '#111' : colors.muted }}>{reminderType || 'Select'}</Text>
            <Text style={{ color: colors.muted }}>▾</Text>
          </Pressable>
        </Field>

        {selectedProvider && (
          <View style={styles.providerChip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.providerChipLabel}>Provider</Text>
              <Text style={{ fontWeight: '700', fontSize: 14 }}>{selectedProvider.name}</Text>
              <Text style={styles.todoMeta}>{selectedProvider.address}</Text>
            </View>
            <Pressable
              onPress={() => setProviderSearch(reminderProviderCategory[reminderType] || 'veterinarian')}
              style={styles.changeBtn}
            >
              <Text style={{ fontWeight: '700', color: colors.primary }}>Change</Text>
            </Pressable>
          </View>
        )}

        <Field label="Reminder name">
          <TextField value={name} onChangeText={setName} placeholder="e.g. Book Appointment for Teddy" />
        </Field>
        <Text style={{ fontWeight: '600', marginBottom: 10 }}>Choose a color</Text>
        <View style={styles.colorRow}>
          {todoColors.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              style={[styles.colorDot, { backgroundColor: c, borderColor: color === c ? '#111' : 'transparent' }]}
            />
          ))}
        </View>
      </ScrollView>
      <View style={{ padding: 16 }}>
        <PrimaryButton
          disabled={!petId || !reminderType}
          onPress={() => {
            if (!petId || !reminderType) return
            onSaveStep1({
              petId,
              reminderType,
              name: name || `${reminderType} for ${pet?.name}`,
              color,
              providerId: selectedProvider?.id,
              providerName: selectedProvider?.name,
            })
          }}
        >
          Continue
        </PrimaryButton>
      </View>

      <BottomSheet visible={typeSheet} onClose={() => setTypeSheet(false)}>
        <ScrollView style={{ maxHeight: 360 }}>
          {reminderTypes.map((t) => (
            <Pressable key={t} onPress={() => applyType(t)} style={styles.sheetRow}>
              <Text style={{ fontSize: 16 }}>
                {t}
                {reminderProviderCategory[t] ? (
                  <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '600' }}> · map search</Text>
                ) : null}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </BottomSheet>
    </View>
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
  const [query, setQuery] = useState(initialQuery)
  const [radius, setRadius] = useState<(typeof locationRadii)[number]>('20 miles')
  const [history, setHistory] = useState<string[]>(['Groomer', 'veterinary'])
  const [suggested, setSuggested] = useState(['veterinary', 'animal hospital', 'grooming', 'boarder'])
  const [searched, setSearched] = useState(false)
  const [radiusSheet, setRadiusSheet] = useState(false)

  useEffect(() => {
    void AsyncStorage.getItem(HISTORY_KEY).then((raw) => {
      if (!raw) return
      try {
        const parsed = JSON.parse(raw) as string[]
        if (Array.isArray(parsed)) setHistory(parsed)
      } catch {
        /* ignore */
      }
    })
  }, [])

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

  const runSearch = async () => {
    const next = [query.trim(), ...history.filter((h) => h.toLowerCase() !== query.trim().toLowerCase())]
      .filter(Boolean)
      .slice(0, 8)
    setHistory(next)
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next))
    setSearched(true)
  }

  const label = category === 'veterinarian' ? 'Veterinarian' : category === 'groomer' ? 'Groomer' : 'Boarder'

  return (
    <View style={[screen, { backgroundColor: '#f3f4f6' }]}>
      <AppHeader title="" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8 }}>
        <View style={{ marginBottom: 10 }}>
          <TextField
            value={query}
            onChangeText={(t) => {
              setQuery(t)
              setSearched(false)
            }}
            onSubmitEditing={() => void runSearch()}
            placeholder={label}
            style={{ paddingLeft: 12 }}
          />
        </View>
        <Pressable onPress={() => setRadiusSheet(true)} style={[styles.selectLike, { marginBottom: 16 }]}>
          <Text>📍</Text>
          <Text style={{ flex: 1, fontWeight: '600' }}>My location ({radius})</Text>
        </Pressable>

        <Pressable
          onPress={() =>
            void Linking.openURL(
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${query || label} near me`)}`,
            )
          }
          style={styles.mapFallback}
        >
          <Text style={{ fontSize: 22 }}>🗺️</Text>
          <Text style={styles.mapTitle}>Open Google Maps near me</Text>
          <Text style={styles.mapAddr}>Search {label.toLowerCase()}s around you</Text>
        </Pressable>

        {!searched && (
          <>
            <Text style={styles.historyTitle}>History</Text>
            {history.map((h) => (
              <View key={h} style={styles.historyRow}>
                <Pressable
                  onPress={() => {
                    setQuery(h)
                    setSearched(true)
                  }}
                  style={{ flex: 1 }}
                >
                  <Text style={{ color: colors.muted, fontSize: 15 }}>{h}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const next = history.filter((x) => x !== h)
                    setHistory(next)
                    void AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next))
                  }}
                >
                  <Text style={{ color: colors.muted }}>✕</Text>
                </Pressable>
              </View>
            ))}
            <Text style={[styles.historyTitle, { marginTop: 16 }]}>Suggested</Text>
            {suggested.map((s) => (
              <View key={s} style={styles.historyRow}>
                <Pressable
                  onPress={() => {
                    setQuery(s)
                    setSearched(true)
                  }}
                  style={{ flex: 1 }}
                >
                  <Text style={{ color: colors.muted, fontSize: 15 }}>{s}</Text>
                </Pressable>
                <Pressable onPress={() => setSuggested((prev) => prev.filter((x) => x !== s))}>
                  <Text style={{ color: colors.muted }}>✕</Text>
                </Pressable>
              </View>
            ))}
          </>
        )}

        {searched && (
          <View style={{ marginTop: 8 }}>
            <Text style={{ fontWeight: '700', marginBottom: 8 }}>
              {results.length} near you · {radius}
            </Text>
            {results.map((p) => (
              <Pressable key={p.id} onPress={() => onSelect(p)} style={styles.resultCard}>
                <Text style={{ fontWeight: '700' }}>{p.name}</Text>
                <Text style={styles.todoMeta}>{p.address}</Text>
                <Text style={{ marginTop: 4, fontSize: 12, color: colors.primary }}>{p.phone}</Text>
              </Pressable>
            ))}
            {results.length === 0 && (
              <Text style={{ color: colors.muted, fontSize: 14 }}>
                No {label.toLowerCase()}s match. Try another term or open Maps.
              </Text>
            )}
          </View>
        )}
      </ScrollView>
      <View style={{ padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border }}>
        <PrimaryButton onPress={() => void runSearch()}>Search</PrimaryButton>
      </View>
      <BottomSheet visible={radiusSheet} title="Search radius" onClose={() => setRadiusSheet(false)}>
        {locationRadii.map((r) => (
          <Pressable
            key={r}
            onPress={() => {
              setRadius(r)
              setRadiusSheet(false)
            }}
            style={styles.sheetRow}
          >
            <Text style={{ fontSize: 16 }}>My location ({r})</Text>
          </Pressable>
        ))}
      </BottomSheet>
    </View>
  )
}

function BottomSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean
  title?: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.bottomSheet} onPress={(e) => e.stopPropagation?.()}>
          <View style={styles.handle} />
          {title ? <Text style={styles.sheetTitle}>{title}</Text> : null}
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export function TodoDetailsScreen({
  draft,
  existing,
  onBack,
  onSave,
  onPatch,
}: {
  draft?: { petId: number; reminderType: string; name: string; color: string; providerId?: number; providerName?: string }
  existing?: Todo
  onBack: () => void
  onSave: (payload: FormData) => void
  onPatch?: (payload: Partial<Todo>) => void
}) {
  const [dueDate, setDueDate] = useState(existing?.dueDate || '')
  const [dueTime, setDueTime] = useState(existing?.dueTime || '')
  const [remindMe, setRemindMe] = useState(existing?.remindMe || '')
  const [repeating, setRepeating] = useState(existing?.repeating || false)
  const [notes, setNotes] = useState(existing?.notes || '')
  const [sync, setSync] = useState(existing?.syncCalendar || false)
  const [photoUri, setPhotoUri] = useState<string | null>(null)
  const [remindSheet, setRemindSheet] = useState(false)

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri)
  }

  return (
    <View style={screen}>
      <AppHeader title="To Do's" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={styles.pageTitle}>Details</Text>
        {draft?.providerName && (
          <View style={[styles.providerChip, { marginBottom: 14 }]}>
            <View>
              <Text style={styles.providerChipLabel}>Linked provider</Text>
              <Text style={{ fontWeight: '700' }}>{draft.providerName}</Text>
            </View>
          </View>
        )}
        <Field label="Select date">
          <TextField value={dueDate} onChangeText={setDueDate} placeholder="YYYY-MM-DD" />
        </Field>
        <Field label="Select time">
          <TextField value={dueTime} onChangeText={setDueTime} placeholder="HH:MM or 9:00 AM" />
        </Field>
        <Field label="Remind me">
          <Pressable onPress={() => setRemindSheet(true)} style={styles.selectLike}>
            <Text style={{ color: remindMe ? '#111' : colors.muted }}>{remindMe || 'Select'}</Text>
            <Text>▾</Text>
          </Pressable>
        </Field>
        <View style={styles.toggleRow}>
          <Text style={{ fontWeight: '600' }}>Repeating?</Text>
          <Toggle on={repeating} onChange={setRepeating} />
        </View>
        <Field label="Notes">
          <TextField value={notes} onChangeText={setNotes} multiline numberOfLines={3} style={{ minHeight: 72, textAlignVertical: 'top' }} />
        </Field>
        <Pressable onPress={() => void pickPhoto()} style={styles.photoLink}>
          <View style={styles.photoIcon}>
            <Text>📷</Text>
          </View>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>{photoUri ? 'Photo added' : 'Add photo'}</Text>
        </Pressable>
        <View style={styles.toggleRow}>
          <Text style={{ fontWeight: '600', fontSize: 14 }}>Sync with my phone's calendar</Text>
          <Toggle on={sync} onChange={setSync} />
        </View>
      </ScrollView>
      <View style={{ padding: 16 }}>
        <PrimaryButton
          onPress={() => {
            if (existing && onPatch) {
              onPatch({
                dueDate: dueDate || null,
                dueTime: dueTime || null,
                remindMe: remindMe || null,
                repeating,
                syncCalendar: sync,
                notes: notes || null,
              })
              return
            }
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
            appendImage(form, 'photo', photoUri)
            onSave(form)
          }}
        >
          Save
        </PrimaryButton>
      </View>
      <BottomSheet
        visible={remindSheet}
        title="Create a follow-up reminder in case you miss the first one."
        onClose={() => setRemindSheet(false)}
      >
        {followUpReminders.map((opt) => (
          <Pressable
            key={opt}
            onPress={() => {
              setRemindMe(opt === 'None' ? '' : opt)
              setRemindSheet(false)
            }}
            style={styles.sheetRow}
          >
            <Text style={{ fontSize: 16 }}>{opt}</Text>
          </Pressable>
        ))}
      </BottomSheet>
    </View>
  )
}

export function AddPetScreen({ onBack, onSave }: { onBack: () => void; onSave: (form: FormData) => void }) {
  const [photoUri, setPhotoUri] = useState<string | null>(null)
  const [sheet, setSheet] = useState(false)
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

  const pick = async (fromCamera: boolean) => {
    setSheet(false)
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri)
  }

  const optionField = (key: 'species' | 'sex', options: string[]) => (
    <View style={styles.optionWrap}>
      {options.map((opt) => (
        <Pressable
          key={opt}
          onPress={() => set(key, opt)}
          style={[styles.optionChip, form[key] === opt && styles.optionChipOn]}
        >
          <Text style={[styles.optionChipText, form[key] === opt && { color: '#fff' }]}>{opt || 'Select'}</Text>
        </Pressable>
      ))}
    </View>
  )

  return (
    <View style={screen}>
      <AppHeader title="Add Your Pet" onBack={onBack} />
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={styles.addPetHero}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} />
          ) : (
            <Text style={{ fontSize: 28 }}>🧳</Text>
          )}
          <Pressable onPress={() => setSheet(true)} style={styles.cameraFab}>
            <Text>📷</Text>
          </Pressable>
        </View>
        <View style={{ padding: 16 }}>
          {(
            [
              ['name', 'Name'],
              ['nickname', 'Nickname'],
              ['species', 'Species'],
              ['breed', 'Breed'],
              ['sex', 'Sex'],
              ['birthdate', 'Birthdate'],
              ['weight', 'Weight'],
              ['insuranceProvider', 'Insurance Provider'],
              ['policyNumber', 'Policy #'],
              ['food', 'Food'],
              ['microchip', 'Microchip #'],
              ['rabiesTag', 'Rabies Tag #'],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              {key === 'species'
                ? optionField('species', ['Dog', 'Cat', 'Rabbit', 'Other'])
                : key === 'sex'
                  ? optionField('sex', ['', 'Female Spayed', 'Male Neutered', 'Female', 'Male'])
                  : (
                    <TextField
                      value={form[key]}
                      onChangeText={(v) => set(key, v)}
                      placeholder={key === 'birthdate' ? 'YYYY-MM-DD' : undefined}
                    />
                  )}
            </Field>
          ))}
          <Field label="Notes">
            <TextField
              value={form.notes}
              onChangeText={(v) => set('notes', v)}
              multiline
              numberOfLines={3}
              style={{ minHeight: 72, textAlignVertical: 'top' }}
            />
          </Field>
        </View>
      </ScrollView>
      <View style={{ padding: 16 }}>
        <PrimaryButton
          disabled={!form.name.trim()}
          onPress={() => {
            const fd = new FormData()
            Object.entries(form).forEach(([k, v]) => {
              if (v) fd.append(k, v)
            })
            appendImage(fd, 'photo', photoUri)
            onSave(fd)
          }}
        >
          Save
        </PrimaryButton>
      </View>
      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSheet(false)}>
          <View style={[styles.sheetPanel, { alignItems: 'stretch' }]}>
            <Text style={{ color: colors.muted, marginBottom: 8, textAlign: 'center' }}>Add a Background</Text>
            <Pressable onPress={() => void pick(true)} style={[styles.sheetItem, { justifyContent: 'center' }]}>
              <Text style={{ color: colors.link, fontWeight: '600' }}>Take photo</Text>
            </Pressable>
            <Pressable onPress={() => void pick(false)} style={[styles.sheetItem, { justifyContent: 'center' }]}>
              <Text style={{ color: colors.link, fontWeight: '600' }}>Choose from library</Text>
            </Pressable>
            <Pressable onPress={() => setSheet(false)} style={[styles.sheetItem, { justifyContent: 'center' }]}>
              <Text style={{ fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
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
    <View style={screen}>
      <AppHeader title="My Profile" onBack={onBack} />
      <ScrollView>
        <Pressable onPress={() => onOpen('edit')} style={styles.profileHero}>
          <View style={styles.profileAvatar}>
            <Text style={{ fontSize: 24 }}>👤</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800' }}>{user.name}</Text>
            <Text style={styles.todoMeta}>{user.email}</Text>
            <Text style={styles.todoMeta}>{user.cellPhone}</Text>
          </View>
          <Text>›</Text>
        </Pressable>
        {rows.map((r) => (
          <Pressable key={r.id} onPress={() => onOpen(r.id)} style={styles.listRow}>
            <Text>{r.icon}</Text>
            <Text style={{ flex: 1, fontWeight: '600' }}>{r.label}</Text>
            <Text>›</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => onOpen('support')} style={styles.listRow}>
          <Text>✉</Text>
          <Text style={{ flex: 1, fontWeight: '600' }}>PetDesk Mobile App Support</Text>
          <Text>›</Text>
        </Pressable>
        <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 24 }}>Version 10.0</Text>
      </ScrollView>
    </View>
  )
}

export function NotificationsSettings({
  user,
  onBack,
  onSave,
}: {
  user: User
  onBack: () => void
  onSave: (u: Partial<User>) => void
}) {
  const [push, setPush] = useState(user.pushEnabled)
  const [email, setEmail] = useState(user.emailEnabled)
  const [sms, setSms] = useState(user.smsEnabled)
  return (
    <View style={screen}>
      <AppHeader title="Notifications" onBack={onBack} />
      <View style={{ padding: 16, flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 18, marginBottom: 6 }}>Preferences</Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 16 }}>
          Manage your communication preferences for real-time updates and alerts.
        </Text>
        {[
          { label: 'Push Notifications', desc: 'Appointments, health reminders, prescription pickups.', value: push, set: setPush },
          { label: 'Email Notifications', desc: 'Email for appointments and pet pickups.', value: email, set: setEmail },
          { label: 'SMS Notifications', desc: 'SMS alerts. Message rates may apply.', value: sms, set: setSms },
        ].map((item) => (
          <View key={item.label} style={styles.prefRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{item.label}</Text>
              <Text style={[styles.todoMeta, { marginTop: 4 }]}>{item.desc}</Text>
            </View>
            <Toggle on={item.value} onChange={item.set} />
          </View>
        ))}
      </View>
      <View style={{ padding: 16 }}>
        <PrimaryButton onPress={() => onSave({ pushEnabled: push, emailEnabled: email, smsEnabled: sms })}>
          Save
        </PrimaryButton>
      </View>
    </View>
  )
}

export function EditProfileScreen({
  user,
  onBack,
  onSave,
  onLogout,
}: {
  user: User
  onBack: () => void
  onSave: (u: Partial<User> & { cellPhone?: string }) => void
  onLogout: () => void
}) {
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email || '')
  const [cell, setCell] = useState(user.cellPhone || '')
  return (
    <View style={screen}>
      <AppHeader title={user.name} onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <View style={styles.editAvatar}>
            <Text style={{ fontSize: 36 }}>👤</Text>
          </View>
        </View>
        <Text style={{ fontWeight: '700', fontSize: 18, marginBottom: 8 }}>User Info</Text>
        <Field label="Name">
          <TextField value={name} onChangeText={setName} />
        </Field>
        <Field label="Email">
          <TextField value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        </Field>
        <Field label="Cell Phone">
          <TextField value={cell} onChangeText={setCell} keyboardType="phone-pad" />
        </Field>
        <Pressable style={styles.listRow}>
          <Text style={{ flex: 1, fontWeight: '600' }}>Change Password</Text>
          <Text>›</Text>
        </Pressable>
        <Pressable style={styles.listRow}>
          <Text style={{ flex: 1, fontWeight: '600' }}>Delete Account</Text>
          <Text>›</Text>
        </Pressable>
        <Pressable onPress={onLogout} style={styles.listRow}>
          <Text style={{ flex: 1, fontWeight: '600', color: colors.danger }}>Log out</Text>
        </Pressable>
      </ScrollView>
      <View style={{ padding: 16 }}>
        <PrimaryButton onPress={() => onSave({ name, email, cellPhone: cell })}>Save</PrimaryButton>
      </View>
    </View>
  )
}

export function HistoryScreen({
  appointments,
  onBack,
  goProviders,
}: {
  appointments: Appointment[]
  onBack: () => void
  goProviders: () => void
}) {
  const past = appointments.filter((a) => a.status === 'past')
  return (
    <View style={screen}>
      <AppHeader title="Appointment History" onBack={onBack} />
      <View style={{ flex: 1, padding: 16 }}>
        {past.length === 0 ? (
          <Text style={{ color: '#374151', lineHeight: 22 }}>
            Looks like you don't have any past appointments yet! Tap below to request an appointment with your provider.
          </Text>
        ) : (
          past.map((a) => (
            <View key={a.id} style={styles.apptCard}>
              <Text style={{ fontWeight: '700' }}>{a.title}</Text>
              <Text style={styles.todoMeta}>{new Date(a.startsAt).toLocaleString()}</Text>
            </View>
          ))
        )}
      </View>
      <View style={{ padding: 16 }}>
        <PrimaryButton onPress={goProviders}>Take me to my provider</PrimaryButton>
      </View>
    </View>
  )
}

export function SupportScreen({ onBack, onMessages }: { onBack: () => void; onMessages: () => void }) {
  return (
    <View style={screen}>
      <AppHeader title="Support" onBack={onBack} />
      <View style={{ padding: 16 }}>
        <Text style={{ fontWeight: '700', marginBottom: 16 }}>Which of the following best describes your situation:</Text>
        {[
          { icon: '🏥', text: 'I want to contact my pet care provider about my pet', action: onBack },
          { icon: '📱', text: 'I am having a problem with my PetDesk app', action: onMessages },
        ].map((c) => (
          <Pressable key={c.text} onPress={c.action} style={styles.supportCard}>
            <Text style={{ fontSize: 28 }}>{c.icon}</Text>
            <Text style={{ flex: 1, fontWeight: '600', fontSize: 14 }}>{c.text}</Text>
          </Pressable>
        ))}
        <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 20 }}>
          If you are experiencing an emergency, please call your provider directly.
        </Text>
      </View>
    </View>
  )
}

export function MessagesScreen({
  messages,
  onBack,
}: {
  messages: { id: number; subject: string; body: string }[]
  onBack: () => void
}) {
  return (
    <View style={screen}>
      <AppHeader title="Messages" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {messages.length === 0 ? (
          <View style={{ alignItems: 'center', marginTop: 48 }}>
            <Text style={{ fontSize: 64 }}>📬</Text>
            <Text style={{ fontWeight: '700', marginTop: 12, marginBottom: 6 }}>You don't have any messages</Text>
            <Text style={{ color: colors.muted, fontSize: 14 }}>View messages from pet providers here.</Text>
          </View>
        ) : (
          messages.map((m) => (
            <View key={m.id} style={styles.apptCard}>
              <Text style={{ fontWeight: '700' }}>{m.subject}</Text>
              <Text style={styles.todoMeta}>{m.body}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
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
    <View style={screen}>
      <AppHeader title="Request Appointment" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Field label="Pet">
          <View style={styles.optionWrap}>
            {pets.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => setPetId(p.id)}
                style={[styles.optionChip, petId === p.id && styles.optionChipOn]}
              >
                <Text style={[styles.optionChipText, petId === p.id && { color: '#fff' }]}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label="Provider">
          <View style={styles.optionWrap}>
            {providers.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => setProviderId(p.id)}
                style={[styles.optionChip, providerId === p.id && styles.optionChipOn]}
              >
                <Text style={[styles.optionChipText, providerId === p.id && { color: '#fff' }]}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label="Date">
          <TextField value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
        </Field>
        <Field label="Time">
          <TextField value={time} onChangeText={setTime} placeholder="HH:MM" />
        </Field>
      </ScrollView>
      <View style={{ padding: 16 }}>
        <PrimaryButton
          disabled={!date || !provider}
          onPress={() =>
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
      </View>
    </View>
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

const styles = StyleSheet.create({
  scrollPad: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 88 },
  medPrompt: { backgroundColor: colors.softBg, borderRadius: 14, padding: 14, marginBottom: 14 },
  medPromptText: { marginBottom: 10, fontSize: 13, color: '#374151', lineHeight: 18 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    padding: 8,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  outlineBtnText: { fontWeight: '600' },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: 'hidden', marginBottom: 14 },
  petHero: { height: 160, backgroundColor: '#ddd6fe', alignItems: 'center', justifyContent: 'center' },
  petHeroImg: { width: '100%', height: '100%' },
  heroEmoji: { fontSize: 40 },
  insureBar: {
    backgroundColor: '#2563eb',
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  insureText: { color: '#fff', fontWeight: '600' },
  pad14: { padding: 14 },
  petName: { fontSize: 20, fontWeight: '700', marginBottom: 10 },
  petMeta: { flexDirection: 'row', flexWrap: 'wrap' },
  metaCell: { width: '50%', fontSize: 13, color: '#374151', marginBottom: 8 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 90,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25,
    elevation: 4,
  },
  fabText: { color: '#fff', fontSize: 28, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheetPanel: { backgroundColor: '#f9fafb', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 12, paddingBottom: 24 },
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 8,
  },
  sheetItemText: { fontWeight: '600', fontSize: 15 },
  todosHeader: { backgroundColor: colors.header, paddingTop: 52, paddingHorizontal: 16, paddingBottom: 18 },
  todosHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitleWhite: { color: '#fff', fontSize: 17, fontWeight: '700' },
  todosBlurb: { fontSize: 13, opacity: 0.85, lineHeight: 18, marginVertical: 12, color: '#fff' },
  createTodoBtn: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
  },
  createTodoBtnText: { color: '#fff', fontWeight: '700' },
  modeRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  modeTab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  modeLabel: { fontWeight: '700', color: colors.muted, textTransform: 'capitalize' },
  modeLabelOn: { color: colors.primary },
  modeUnderline: { marginTop: 8, height: 3, width: '100%', backgroundColor: 'transparent' },
  modeUnderlineOn: { backgroundColor: colors.primary },
  sectionMuted: { fontSize: 12, color: colors.muted, fontWeight: '600', marginBottom: 8 },
  todoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
    backgroundColor: '#fff',
  },
  avatar40: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#ede9fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  todoName: { fontWeight: '700', fontSize: 14 },
  todoMeta: { marginTop: 2, fontSize: 12, color: colors.muted },
  check: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary },
  checkMark: { color: '#fff', fontSize: 12, fontWeight: '800' },
  providerName: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  link: { color: colors.link, fontSize: 13 },
  callHours: { marginVertical: 8, color: colors.primary, fontWeight: '600', fontSize: 13 },
  callRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  callRowText: { fontWeight: '600' },
  danger: { color: colors.danger, fontWeight: '600', paddingVertical: 10, textAlign: 'center' },
  addProvidersTitle: { marginTop: 8, marginBottom: 12, fontSize: 18, fontWeight: '700' },
  catRow: { flexDirection: 'row', justifyContent: 'space-between' },
  catItem: { alignItems: 'center', width: '30%' },
  catCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  catLabel: { fontSize: 12, fontWeight: '600' },
  mapsHint: { marginTop: 16, fontSize: 11, color: colors.muted },
  mapFallback: {
    height: 140,
    backgroundColor: '#4c1d95',
    padding: 16,
    justifyContent: 'center',
  },
  mapTitle: { color: '#fff', fontWeight: '700' },
  mapAddr: { marginTop: 4, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  apptCard: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, marginBottom: 10 },
  youHeader: {
    backgroundColor: colors.header,
    paddingTop: 52,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  greeting: { fontSize: 26, fontWeight: '800', color: '#111827' },
  helpLine: { marginTop: 6, marginBottom: 16, color: '#4b5563', fontSize: 15 },
  quickBtn: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, minWidth: 128 },
  quickBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  sectionTitle: { marginHorizontal: 16, marginBottom: 12, marginTop: 18, fontSize: 20, fontWeight: '800', color: '#111827' },
  healthCard: {
    width: 260,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  healthImg: { width: '100%', height: '100%' },
  healthBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(17,24,39,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  healthBadgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  healthBody: { fontSize: 13, color: '#4b5563', lineHeight: 18, minHeight: 38, marginBottom: 12 },
  healthCta: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  chip: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#f3f4f6' },
  chipOn: { backgroundColor: '#e5e7eb' },
  chipText: { fontWeight: '600', fontSize: 12, color: '#111827' },
  articleImg: { height: 110, borderRadius: 12, marginBottom: 8, backgroundColor: '#e5e7eb' },
  articleTitle: { fontSize: 13, fontWeight: '700', color: '#111827', lineHeight: 18 },
  pageTitle: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  petPick: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: 'transparent',
    overflow: 'hidden',
    backgroundColor: '#ede9fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  petPickOn: { borderColor: colors.primary },
  petPickLabel: { marginTop: 4, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  addPetCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectLike: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  providerChip: {
    marginBottom: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  providerChipLabel: { fontSize: 12, color: colors.primary, fontWeight: '700' },
  changeBtn: { backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
  colorDot: { width: 36, height: 36, borderRadius: 18, borderWidth: 3 },
  sheetRow: {
    width: '100%',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: '#fff',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  bottomSheet: {
    width: '100%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 10,
    paddingBottom: 20,
    maxHeight: '70%',
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#d1d5db', alignSelf: 'center', marginBottom: 12 },
  sheetTitle: { textAlign: 'center', color: colors.muted, fontSize: 13, marginHorizontal: 16, marginBottom: 8, lineHeight: 18 },
  historyTitle: { color: colors.primary, fontWeight: '700', fontSize: 14, marginBottom: 8 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 10,
  },
  resultCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  photoLink: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  photoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ede9fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPetHero: {
    height: 160,
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraFab: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#4b5563',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  optionChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionChipText: { fontSize: 13, fontWeight: '600', color: '#111' },
  profileHero: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: '#fff',
  },
  profileAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ede9fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: '#fff',
  },
  prefRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  editAvatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#ede9fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportCard: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    backgroundColor: '#fff',
  },
})
