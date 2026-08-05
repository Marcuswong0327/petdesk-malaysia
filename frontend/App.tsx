import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import {
  api,
  clearUserId,
  getUserId,
  setUserId,
  type Appointment,
  type Bootstrap,
  type Pet,
  type Provider,
  type Todo,
  type User,
} from './src/api/client'
import { Toast } from './src/components/Toast'
import { PhoneScreen, PushScreen, WelcomeScreen } from './src/screens/Onboarding'
import {
  AddPetScreen,
  AppointmentsTab,
  CreateTodoFlow,
  EditProfileScreen,
  HistoryScreen,
  MessagesScreen,
  NotificationsSettings,
  PetsTab,
  ProfileScreen,
  ProvidersTab,
  RequestAppointmentScreen,
  SupportScreen,
  TodoDetailsScreen,
  TodosTab,
  YouTab,
} from './src/screens/PetDeskApp'
import type { TabId } from './src/components/ui'
import { colors } from './src/theme'

type Phase = 'phone' | 'welcome' | 'push' | 'app'
type Stack =
  | { name: 'tabs' }
  | { name: 'add-pet' }
  | { name: 'create-todo'; petId?: number }
  | {
      name: 'todo-details'
      draft?: {
        petId: number
        reminderType: string
        name: string
        color: string
        providerId?: number
        providerName?: string
      }
      todo?: Todo
    }
  | { name: 'request-appt'; petId?: number }
  | { name: 'profile' }
  | { name: 'notifications' }
  | { name: 'edit-profile' }
  | { name: 'history' }
  | { name: 'support' }
  | { name: 'messages' }

export default function App() {
  const [phase, setPhase] = useState<Phase>('phone')
  const [tab, setTab] = useState<TabId>('you')
  const [stack, setStack] = useState<Stack>({ name: 'tabs' })
  const [user, setUser] = useState<User | null>(null)
  const [pets, setPets] = useState<Pet[]>([])
  const [todos, setTodos] = useState<Todo[]>([])
  const [myProviders, setMyProviders] = useState<Provider[]>([])
  const [allProviders, setAllProviders] = useState<Provider[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [messages, setMessages] = useState<Bootstrap['messages']>([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => setToast(msg), [])

  const applyBootstrap = (data: Bootstrap) => {
    setUser(data.user)
    setPets(data.pets)
    setTodos(data.todos)
    setMyProviders(data.myProviders)
    setAllProviders(data.allProviders)
    setAppointments(data.appointments)
    setMessages(data.messages)
    if (!data.user.onboardingDone) {
      setPhase(data.user.pushPrompted ? 'app' : 'welcome')
    } else {
      setPhase('app')
    }
  }

  const load = useCallback(async () => {
    const uid = await getUserId()
    if (!uid) {
      setLoading(false)
      setPhase('phone')
      return
    }
    try {
      const data = await api.bootstrap()
      applyBootstrap(data)
    } catch {
      await clearUserId()
      setPhase('phone')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const nav = {
    tab,
    setTab: (t: TabId) => {
      setTab(t)
      setStack({ name: 'tabs' })
    },
    openMessages: () => setStack({ name: 'messages' }),
    openAddPet: () => setStack({ name: 'add-pet' }),
    openCreateTodo: (petId?: number) => setStack({ name: 'create-todo', petId }),
    openTodoDetails: (todo: Todo) => setStack({ name: 'todo-details', todo }),
    openRequestAppt: (petId?: number) => setStack({ name: 'request-appt', petId }),
    openProfile: () => setStack({ name: 'profile' }),
  }

  const render = () => {
    if (loading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color="#fff" size="large" />
          <Text style={styles.loadingText}>Loading PetDesk…</Text>
        </View>
      )
    }

    if (phase === 'phone' || !user) {
      return (
        <PhoneScreen
          onContinue={async (phone) => {
            try {
              const u = await api.authPhone(phone)
              await setUserId(u.id)
              setUser(u)
              const data = await api.bootstrap()
              applyBootstrap(data)
              setPhase('welcome')
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Login failed')
            }
          }}
        />
      )
    }

    if (phase === 'welcome') {
      return <WelcomeScreen name={user.name} onContinue={() => setPhase('push')} />
    }

    if (phase === 'push') {
      return (
        <PushScreen
          onEnable={async () => {
            const u = await api.patchMe({ pushEnabled: true, pushPrompted: true, onboardingDone: true })
            setUser(u)
            setPhase('app')
            showToast('Push notifications enabled')
          }}
          onSkip={async () => {
            const u = await api.patchMe({ pushPrompted: true, onboardingDone: true })
            setUser(u)
            setPhase('app')
          }}
        />
      )
    }

    if (stack.name === 'add-pet') {
      return (
        <AddPetScreen
          onBack={() => setStack({ name: 'tabs' })}
          onSave={async (form) => {
            try {
              const pet = await api.createPet(form)
              setPets((p) => [...p, pet])
              setStack({ name: 'tabs' })
              setTab('pets')
              showToast(`${pet.name} added`)
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Could not save pet')
            }
          }}
        />
      )
    }

    if (stack.name === 'create-todo') {
      return (
        <CreateTodoFlow
          pets={pets}
          providers={allProviders}
          initialPetId={stack.petId}
          onBack={() => setStack({ name: 'tabs' })}
          onAddPet={() => setStack({ name: 'add-pet' })}
          onSaveStep1={(draft) => setStack({ name: 'todo-details', draft })}
        />
      )
    }

    if (stack.name === 'todo-details') {
      return (
        <TodoDetailsScreen
          draft={stack.draft}
          existing={stack.todo}
          onBack={() =>
            setStack(stack.draft ? { name: 'create-todo', petId: stack.draft.petId } : { name: 'tabs' })
          }
          onPatch={async (patch) => {
            if (!stack.todo) return
            try {
              const updated = await api.patchTodo(stack.todo.id, patch)
              setTodos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
              setStack({ name: 'tabs' })
              setTab('todos')
              showToast('To-do saved')
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Save failed')
            }
          }}
          onSave={async (form) => {
            try {
              const created = await api.createTodo(form)
              setTodos((prev) => [...prev, created])
              setStack({ name: 'tabs' })
              setTab('todos')
              showToast('To-do saved')
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Save failed')
            }
          }}
        />
      )
    }

    if (stack.name === 'request-appt') {
      return (
        <RequestAppointmentScreen
          pets={pets}
          providers={myProviders.length ? myProviders : allProviders}
          initialPetId={stack.petId}
          onBack={() => setStack({ name: 'tabs' })}
          onSave={async (payload) => {
            try {
              const a = await api.createAppointment(payload)
              setAppointments((prev) => [...prev, a])
              setStack({ name: 'tabs' })
              setTab('appointments')
              showToast('Appointment requested')
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Request failed')
            }
          }}
        />
      )
    }

    if (stack.name === 'profile' && user) {
      return (
        <ProfileScreen
          user={user}
          onBack={() => setStack({ name: 'tabs' })}
          onOpen={(s) => {
            if (s === 'inactive') {
              showToast('Inactive pets — coming soon filter')
              return
            }
            if (s === 'edit') setStack({ name: 'edit-profile' })
            else if (s === 'notifications') setStack({ name: 'notifications' })
            else if (s === 'history') setStack({ name: 'history' })
            else setStack({ name: 'support' })
          }}
        />
      )
    }

    if (stack.name === 'notifications' && user) {
      return (
        <NotificationsSettings
          user={user}
          onBack={() => setStack({ name: 'profile' })}
          onSave={async (patch) => {
            const u = await api.patchMe(patch)
            setUser(u)
            showToast('Preferences saved')
            setStack({ name: 'profile' })
          }}
        />
      )
    }

    if (stack.name === 'edit-profile' && user) {
      return (
        <EditProfileScreen
          user={user}
          onBack={() => setStack({ name: 'profile' })}
          onSave={async (patch) => {
            const u = await api.patchMe(patch)
            setUser(u)
            showToast('Profile updated')
            setStack({ name: 'profile' })
          }}
          onLogout={async () => {
            await clearUserId()
            setUser(null)
            setPhase('phone')
            setStack({ name: 'tabs' })
          }}
        />
      )
    }

    if (stack.name === 'history') {
      return (
        <HistoryScreen
          appointments={appointments}
          onBack={() => setStack({ name: 'profile' })}
          goProviders={() => {
            setTab('providers')
            setStack({ name: 'tabs' })
          }}
        />
      )
    }

    if (stack.name === 'support') {
      return (
        <SupportScreen
          onBack={() => setStack({ name: 'profile' })}
          onMessages={() => setStack({ name: 'messages' })}
        />
      )
    }

    if (stack.name === 'messages') {
      return <MessagesScreen messages={messages} onBack={() => setStack({ name: 'tabs' })} />
    }

    if (!user) return <PhoneScreen onContinue={() => undefined} />

    if (tab === 'you') return <YouTab user={user} pets={pets} nav={nav} onToast={showToast} />
    if (tab === 'providers') {
      return (
        <ProvidersTab
          myProviders={myProviders}
          allProviders={allProviders}
          nav={nav}
          onLink={async (id) => {
            const p = await api.linkProvider(id)
            setMyProviders((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]))
            showToast(`Added ${p.name}`)
          }}
          onUnlink={async (id) => {
            await api.unlinkProvider(id)
            setMyProviders((prev) => prev.filter((p) => p.id !== id))
            showToast('Provider removed')
          }}
        />
      )
    }
    if (tab === 'todos') {
      return (
        <TodosTab
          pets={pets}
          todos={todos}
          nav={nav}
          onToggle={async (t) => {
            const updated = await api.patchTodo(t.id, { done: !t.done })
            setTodos((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
          }}
        />
      )
    }
    if (tab === 'appointments') return <AppointmentsTab appointments={appointments} nav={nav} />
    return (
      <PetsTab
        pets={pets}
        nav={nav}
        showMedPrompt={!user.medPromptDismissed}
        onDismissMedPrompt={async () => {
          try {
            const u = await api.patchMe({ medPromptDismissed: true })
            setUser(u)
          } catch {
            setUser((prev) => (prev ? { ...prev, medPromptDismissed: true } : prev))
          }
        }}
        onMedPromptYes={() => showToast('Create a medication to-do')}
      />
    )
  }

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style="light" />
        {render()}
        {toast ? <Toast message={toast} onClose={() => setToast(null)} /> : null}
      </View>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  centered: {
    flex: 1,
    backgroundColor: colors.header,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: { color: '#fff', fontWeight: '600' },
})
