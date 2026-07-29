const USER_KEY = 'petdesk_user_id'

export function getUserId(): string | null {
  return localStorage.getItem(USER_KEY)
}

export function setUserId(id: string) {
  localStorage.setItem(USER_KEY, id)
}

export function clearUserId() {
  localStorage.removeItem(USER_KEY)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  const uid = getUserId()
  if (uid) headers.set('x-user-id', uid)
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(path, { ...init, headers })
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

export type InboxItem = {
  id: number
  pet: string
  owner: string
  time: string
  symptoms: string
  urgent: boolean
  breed: string
  age: string
  full: string
  status: 'pending' | 'confirmed' | 'declined'
}

export type Bootstrap = {
  user: User
  pets: Pet[]
  todos: Todo[]
  myProviders: Provider[]
  allProviders: Provider[]
  appointments: Appointment[]
  messages: Message[]
  inbox: InboxItem[]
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
  updateInbox: (id: number, status: string) =>
    request<InboxItem>(`/api/inbox/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  fetchClinicDocs: (inboxId: number) =>
    request<{ id: number; name: string; size: string; status: string }[]>(`/api/inbox/${inboxId}/documents`),
  uploadClinicDocs: (inboxId: number, files: FileList | File[]) => {
    const form = new FormData()
    Array.from(files).forEach((f) => form.append('files', f))
    return request<{ id: number; name: string; size: string; status: string }[]>(`/api/inbox/${inboxId}/documents`, {
      method: 'POST',
      body: form,
    })
  },
  sendClinicDocs: (inboxId: number) =>
    request<{ id: number; name: string; size: string; status: string }[]>(`/api/inbox/${inboxId}/documents/send`, {
      method: 'POST',
      body: '{}',
    }),
}
