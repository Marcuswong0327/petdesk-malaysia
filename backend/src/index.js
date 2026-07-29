import cors from 'cors'
import express from 'express'
import fs from 'node:fs'
import multer from 'multer'
import path from 'node:path'
import { getDb, openDatabase, randomUUID, UPLOADS_DIR } from './db.js'

openDatabase()
const app = express()
const PORT = Number(process.env.PORT) || 3001

app.use(cors())
app.use(express.json({ limit: '2mb' }))
app.use('/uploads', express.static(UPLOADS_DIR))

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^\w.\-()+ ]/g, '_')
    cb(null, `${Date.now()}-${safe}`)
  },
})
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } })

function db() {
  return getDb()
}

function bool(v) {
  return Boolean(v)
}

function mapUser(row) {
  if (!row) return null
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    email: row.email,
    cellPhone: row.cell_phone,
    avatarUrl: row.avatar_url,
    pushEnabled: bool(row.push_enabled),
    emailEnabled: bool(row.email_enabled),
    smsEnabled: bool(row.sms_enabled),
    onboardingDone: bool(row.onboarding_done),
    pushPrompted: bool(row.push_prompted),
    medPromptDismissed: bool(row.med_prompt_dismissed),
  }
}

function mapPet(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    nickname: row.nickname,
    species: row.species,
    breed: row.breed,
    sex: row.sex,
    birthdate: row.birthdate,
    weight: row.weight,
    insuranceProvider: row.insurance_provider,
    policyNumber: row.policy_number,
    food: row.food,
    microchip: row.microchip,
    rabiesTag: row.rabies_tag,
    notes: row.notes,
    img: row.img,
    color: row.color,
    active: bool(row.active),
  }
}

function mapTodo(row) {
  return {
    id: row.id,
    userId: row.user_id,
    petId: row.pet_id,
    reminderType: row.reminder_type,
    name: row.name,
    color: row.color,
    dueDate: row.due_date,
    dueTime: row.due_time,
    remindMe: row.remind_me,
    repeating: bool(row.repeating),
    notes: row.notes,
    photoPath: row.photo_path,
    syncCalendar: bool(row.sync_calendar),
    done: bool(row.done),
  }
}

function mapProvider(row) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    address: row.address,
    phone: row.phone,
    lat: row.lat,
    lng: row.lng,
    imageUrl: row.image_url,
  }
}

function mapAppt(row) {
  return {
    id: row.id,
    userId: row.user_id,
    petId: row.pet_id,
    providerId: row.provider_id,
    title: row.title,
    startsAt: row.starts_at,
    status: row.status,
    notes: row.notes,
  }
}

function mapMessage(row) {
  return {
    id: row.id,
    userId: row.user_id,
    providerId: row.provider_id,
    subject: row.subject,
    body: row.body,
    read: bool(row.read),
    createdAt: row.created_at,
  }
}

function mapInbox(row) {
  return {
    id: row.id,
    pet: row.pet,
    owner: row.owner,
    time: row.time,
    symptoms: row.symptoms,
    urgent: bool(row.urgent),
    breed: row.breed,
    age: row.age,
    full: row.full_report,
    status: row.status,
  }
}

function requireUser(req, res) {
  const userId = req.header('x-user-id') || req.query.userId || req.body?.userId
  if (!userId) {
    res.status(401).json({ error: 'x-user-id required' })
    return null
  }
  const user = db().prepare('SELECT * FROM users WHERE id = ?').get(userId)
  if (!user) {
    res.status(401).json({ error: 'User not found' })
    return null
  }
  return user
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'petdesk-backend',
    database: process.env.DATABASE_URL ? 'supabase-postgres' : 'sqlite-local',
    note: 'Set DATABASE_URL to use Supabase; local SQLite mirrors the same schema.',
  })
})

/** Phone login / register — reliability: idempotent upsert by phone */
app.post('/api/auth/phone', (req, res) => {
  const phone = String(req.body.phone || '').trim()
  if (!phone || phone.length < 8) return res.status(400).json({ error: 'Valid phone required' })

  let user = db().prepare('SELECT * FROM users WHERE phone = ?').get(phone)
  if (!user) {
    const id = randomUUID()
    db()
      .prepare(
        `INSERT INTO users (id, phone, name, cell_phone) VALUES (?, ?, 'Pet Parent', ?)`,
      )
      .run(id, phone, phone)
    user = db().prepare('SELECT * FROM users WHERE id = ?').get(id)
  }
  res.json(mapUser(user))
})

app.get('/api/me', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  res.json(mapUser(user))
})

app.patch('/api/me', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const b = req.body
  db()
    .prepare(
      `UPDATE users SET
        name = COALESCE(?, name),
        email = COALESCE(?, email),
        cell_phone = COALESCE(?, cell_phone),
        avatar_url = COALESCE(?, avatar_url),
        push_enabled = COALESCE(?, push_enabled),
        email_enabled = COALESCE(?, email_enabled),
        sms_enabled = COALESCE(?, sms_enabled),
        onboarding_done = COALESCE(?, onboarding_done),
        push_prompted = COALESCE(?, push_prompted),
        med_prompt_dismissed = COALESCE(?, med_prompt_dismissed)
       WHERE id = ?`,
    )
    .run(
      b.name ?? null,
      b.email ?? null,
      b.cellPhone ?? null,
      b.avatarUrl ?? null,
      typeof b.pushEnabled === 'boolean' ? (b.pushEnabled ? 1 : 0) : null,
      typeof b.emailEnabled === 'boolean' ? (b.emailEnabled ? 1 : 0) : null,
      typeof b.smsEnabled === 'boolean' ? (b.smsEnabled ? 1 : 0) : null,
      typeof b.onboardingDone === 'boolean' ? (b.onboardingDone ? 1 : 0) : null,
      typeof b.pushPrompted === 'boolean' ? (b.pushPrompted ? 1 : 0) : null,
      typeof b.medPromptDismissed === 'boolean' ? (b.medPromptDismissed ? 1 : 0) : null,
      user.id,
    )
  res.json(mapUser(db().prepare('SELECT * FROM users WHERE id = ?').get(user.id)))
})

app.get('/api/bootstrap', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const pets = db().prepare('SELECT * FROM pets WHERE user_id = ? AND active = 1 ORDER BY id').all(user.id).map(mapPet)
  const todos = db().prepare('SELECT * FROM todos WHERE user_id = ? ORDER BY done, due_date').all(user.id).map(mapTodo)
  const myProviders = db()
    .prepare(
      `SELECT p.* FROM providers p
       INNER JOIN user_providers up ON up.provider_id = p.id
       WHERE up.user_id = ?`,
    )
    .all(user.id)
    .map(mapProvider)
  const allProviders = db().prepare('SELECT * FROM providers ORDER BY type, name').all().map(mapProvider)
  const appointments = db()
    .prepare('SELECT * FROM appointments WHERE user_id = ? ORDER BY starts_at')
    .all(user.id)
    .map(mapAppt)
  const messages = db()
    .prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY id DESC')
    .all(user.id)
    .map(mapMessage)
  const inbox = db().prepare('SELECT * FROM inbox_items ORDER BY id').all().map(mapInbox)

  res.json({
    user: mapUser(user),
    pets,
    todos,
    myProviders,
    allProviders,
    appointments,
    messages,
    inbox,
  })
})

app.get('/api/pets', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const active = req.query.active === '0' ? 0 : 1
  res.json(
    db()
      .prepare('SELECT * FROM pets WHERE user_id = ? AND active = ? ORDER BY id')
      .all(user.id, active)
      .map(mapPet),
  )
})

app.post('/api/pets', upload.single('photo'), (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const b = req.body
  if (!b.name?.trim()) return res.status(400).json({ error: 'Name required' })
  const img = req.file ? `/uploads/${req.file.filename}` : b.img || null
  const result = db()
    .prepare(
      `INSERT INTO pets (
        user_id, name, nickname, species, breed, sex, birthdate, weight,
        insurance_provider, policy_number, food, microchip, rabies_tag, notes, img, color
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      user.id,
      b.name.trim(),
      b.nickname || null,
      b.species || 'Dog',
      b.breed || null,
      b.sex || null,
      b.birthdate || null,
      b.weight || null,
      b.insuranceProvider || null,
      b.policyNumber || null,
      b.food || null,
      b.microchip || null,
      b.rabiesTag || null,
      b.notes || null,
      img,
      b.color || '#c4b5fd',
    )
  res.status(201).json(mapPet(db().prepare('SELECT * FROM pets WHERE id = ?').get(result.lastInsertRowid)))
})

app.get('/api/todos', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  res.json(db().prepare('SELECT * FROM todos WHERE user_id = ? ORDER BY done, due_date').all(user.id).map(mapTodo))
})

app.post('/api/todos', upload.single('photo'), (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const b = req.body
  if (!b.name?.trim()) return res.status(400).json({ error: 'Name required' })
  const photo = req.file ? `/uploads/${req.file.filename}` : null
  const result = db()
    .prepare(
      `INSERT INTO todos (
        user_id, pet_id, reminder_type, name, color, due_date, due_time,
        remind_me, repeating, notes, photo_path, sync_calendar
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      user.id,
      b.petId ? Number(b.petId) : null,
      b.reminderType || 'Book Appointment',
      b.name.trim(),
      b.color || '#ec4899',
      b.dueDate || null,
      b.dueTime || null,
      b.remindMe || null,
      b.repeating === 'true' || b.repeating === true ? 1 : 0,
      b.notes || null,
      photo,
      b.syncCalendar === 'true' || b.syncCalendar === true ? 1 : 0,
    )
  res.status(201).json(mapTodo(db().prepare('SELECT * FROM todos WHERE id = ?').get(result.lastInsertRowid)))
})

app.patch('/api/todos/:id', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const id = Number(req.params.id)
  const existing = db().prepare('SELECT * FROM todos WHERE id = ? AND user_id = ?').get(id, user.id)
  if (!existing) return res.status(404).json({ error: 'Not found' })
  const b = req.body
  db()
    .prepare(
      `UPDATE todos SET
        done = COALESCE(?, done),
        due_date = COALESCE(?, due_date),
        due_time = COALESCE(?, due_time),
        remind_me = COALESCE(?, remind_me),
        repeating = COALESCE(?, repeating),
        notes = COALESCE(?, notes),
        sync_calendar = COALESCE(?, sync_calendar),
        name = COALESCE(?, name),
        color = COALESCE(?, color)
       WHERE id = ?`,
    )
    .run(
      typeof b.done === 'boolean' ? (b.done ? 1 : 0) : null,
      b.dueDate ?? null,
      b.dueTime ?? null,
      b.remindMe ?? null,
      typeof b.repeating === 'boolean' ? (b.repeating ? 1 : 0) : null,
      b.notes ?? null,
      typeof b.syncCalendar === 'boolean' ? (b.syncCalendar ? 1 : 0) : null,
      b.name ?? null,
      b.color ?? null,
      id,
    )
  res.json(mapTodo(db().prepare('SELECT * FROM todos WHERE id = ?').get(id)))
})

app.get('/api/providers', (req, res) => {
  const type = req.query.type
  const rows = type
    ? db().prepare('SELECT * FROM providers WHERE type = ? ORDER BY name').all(String(type))
    : db().prepare('SELECT * FROM providers ORDER BY type, name').all()
  res.json(rows.map(mapProvider))
})

app.get('/api/providers/mine', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  res.json(
    db()
      .prepare(
        `SELECT p.* FROM providers p
         INNER JOIN user_providers up ON up.provider_id = p.id WHERE up.user_id = ?`,
      )
      .all(user.id)
      .map(mapProvider),
  )
})

app.post('/api/providers/:id/link', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const id = Number(req.params.id)
  const provider = db().prepare('SELECT * FROM providers WHERE id = ?').get(id)
  if (!provider) return res.status(404).json({ error: 'Provider not found' })
  db().prepare('INSERT OR IGNORE INTO user_providers (user_id, provider_id) VALUES (?, ?)').run(user.id, id)
  res.json(mapProvider(provider))
})

app.delete('/api/providers/:id/link', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  db().prepare('DELETE FROM user_providers WHERE user_id = ? AND provider_id = ?').run(user.id, Number(req.params.id))
  res.json({ ok: true })
})

app.get('/api/appointments', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const status = req.query.status
  const rows = status
    ? db().prepare('SELECT * FROM appointments WHERE user_id = ? AND status = ? ORDER BY starts_at').all(user.id, String(status))
    : db().prepare('SELECT * FROM appointments WHERE user_id = ? ORDER BY starts_at').all(user.id)
  res.json(rows.map(mapAppt))
})

app.post('/api/appointments', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  const { petId, providerId, title, startsAt, notes } = req.body
  if (!title || !startsAt) return res.status(400).json({ error: 'title and startsAt required' })
  const result = db()
    .prepare(
      `INSERT INTO appointments (user_id, pet_id, provider_id, title, starts_at, status, notes)
       VALUES (?, ?, ?, ?, ?, 'upcoming', ?)`,
    )
    .run(user.id, petId || null, providerId || null, title, startsAt, notes || null)
  res.status(201).json(mapAppt(db().prepare('SELECT * FROM appointments WHERE id = ?').get(result.lastInsertRowid)))
})

app.get('/api/messages', (req, res) => {
  const user = requireUser(req, res)
  if (!user) return
  res.json(db().prepare('SELECT * FROM messages WHERE user_id = ? ORDER BY id DESC').all(user.id).map(mapMessage))
})

app.get('/api/inbox', (_req, res) => {
  res.json(db().prepare('SELECT * FROM inbox_items ORDER BY id').all().map(mapInbox))
})

app.patch('/api/inbox/:id', (req, res) => {
  const id = Number(req.params.id)
  if (req.body.status) {
    db().prepare('UPDATE inbox_items SET status = ? WHERE id = ?').run(req.body.status, id)
  }
  const row = db().prepare('SELECT * FROM inbox_items WHERE id = ?').get(id)
  if (!row) return res.status(404).json({ error: 'Not found' })
  res.json(mapInbox(row))
})

app.post('/api/inbox/:id/documents', upload.array('files', 10), (req, res) => {
  const inboxId = Number(req.params.id)
  const created = []
  for (const file of req.files || []) {
    const size =
      file.size < 1024 ? `${file.size} B` : file.size < 1024 * 1024 ? `${(file.size / 1024).toFixed(0)} KB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`
    const result = db()
      .prepare(`INSERT INTO clinic_documents (inbox_id, name, size, status, file_path) VALUES (?, ?, ?, 'queued', ?)`)
      .run(inboxId, file.originalname, size, file.filename)
    created.push(db().prepare('SELECT id, name, size, status, file_path AS filePath FROM clinic_documents WHERE id = ?').get(result.lastInsertRowid))
  }
  res.status(201).json(created)
})

app.get('/api/inbox/:id/documents', (req, res) => {
  res.json(
    db()
      .prepare('SELECT id, name, size, status, file_path AS filePath FROM clinic_documents WHERE inbox_id = ? ORDER BY id DESC')
      .all(Number(req.params.id)),
  )
})

app.post('/api/inbox/:id/documents/send', (req, res) => {
  const inboxId = Number(req.params.id)
  db().prepare(`UPDATE clinic_documents SET status = 'sent' WHERE inbox_id = ?`).run(inboxId)
  res.json(
    db()
      .prepare('SELECT id, name, size, status, file_path AS filePath FROM clinic_documents WHERE inbox_id = ? ORDER BY id DESC')
      .all(inboxId),
  )
})

app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ error: err.message || 'Server error' })
})

app.listen(PORT, () => {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  console.log(`PetDesk API http://localhost:${PORT}`)
})
