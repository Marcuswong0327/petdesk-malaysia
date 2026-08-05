import AsyncStorage from '@react-native-async-storage/async-storage'

const USER_KEY = 'petdesk_user_id'

export const API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '')

let cachedUserId: string | null | undefined

export async function getUserId(): Promise<string | null> {
  if (cachedUserId !== undefined) return cachedUserId
  cachedUserId = await AsyncStorage.getItem(USER_KEY)
  return cachedUserId
}

export async function setUserId(id: string) {
  cachedUserId = id
  await AsyncStorage.setItem(USER_KEY, id)
}

export async function clearUserId() {
  cachedUserId = null
  await AsyncStorage.removeItem(USER_KEY)
}

export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('file:')) return path
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
}

/** Append a local image URI for multipart upload (React Native FormData). */
export function appendImage(form: FormData, field: string, uri: string | null | undefined) {
  if (!uri) return
  const name = uri.split('/').pop()?.split('?')[0] || 'photo.jpg'
  const type = name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
  form.append(field, { uri, name, type } as unknown as Blob)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  const uid = await getUserId()
  if (uid) headers.set('x-user-id', uid)
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { error?: string }).error || `Request failed (${res.status})`)
  }
  return res.json() as Promise<T>
}

export type User = {
  id: string
  phone: string
  name: string
  email: string | null
  cellPhone: string | null
  avatarUrl: string | null
  pushEnabled: boolean
  emailEnabled: boolean
  smsEnabled: boolean
  onboardingDone: boolean
  pushPrompted: boolean
  medPromptDismissed: boolean
}

export type Pet = {
  id: number
  name: string
  nickname: string | null
  species: string
  breed: string | null
  sex: string | null
  birthdate: string | null
  weight: string | null
  insuranceProvider: string | null
  policyNumber: string | null
  food: string | null
  microchip: string | null
  rabiesTag: string | null
  notes: string | null
  img: string | null
  color: string
  active: boolean
}

export type Todo = {
  id: number
  petId: number | null
  reminderType: string
  name: string
  color: string
  dueDate: string | null
  dueTime: string | null
  remindMe: string | null
  repeating: boolean
  notes: string | null
  photoPath: string | null
  syncCalendar: boolean
  done: boolean
}

export type Provider = {
  id: number
  name: string
  type: string
  address: string | null
  phone: string | null
  lat: number | null
  lng: number | null
  imageUrl: string | null
}

export type Appointment = {
  id: number
  petId: number | null
  providerId: number | null
  title: string
  startsAt: string
  status: string
  notes: string | null
}

export type Message = {
  id: number
  providerId: number | null
  subject: string
  body: string
  read: boolean
  createdAt: string
}

export type Bootstrap = {
  user: User
  pets: Pet[]
  todos: Todo[]
  myProviders: Provider[]
  allProviders: Provider[]
  appointments: Appointment[]
  messages: Message[]
}

export const api = {
  authPhone: (phone: string) =>
    request<User>('/api/auth/phone', { method: 'POST', body: JSON.stringify({ phone }) }),
  bootstrap: () => request<Bootstrap>('/api/bootstrap'),
  patchMe: (body: Record<string, unknown>) =>
    request<User>('/api/me', { method: 'PATCH', body: JSON.stringify(body) }),
  createPet: (form: FormData) => request<Pet>('/api/pets', { method: 'POST', body: form }),
  createTodo: (form: FormData) => request<Todo>('/api/todos', { method: 'POST', body: form }),
  patchTodo: (id: number, body: Partial<Todo>) =>
    request<Todo>(`/api/todos/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  linkProvider: (id: number) => request<Provider>(`/api/providers/${id}/link`, { method: 'POST', body: '{}' }),
  unlinkProvider: (id: number) => request<{ ok: boolean }>(`/api/providers/${id}/link`, { method: 'DELETE' }),
  createAppointment: (body: { petId?: number; providerId?: number; title: string; startsAt: string; notes?: string }) =>
    request<Appointment>('/api/appointments', { method: 'POST', body: JSON.stringify(body) }),
}
