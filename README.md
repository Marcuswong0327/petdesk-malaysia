# PetDesk Malaysia

Enterprise-style prototype (reliability / scalability / maintainability):

| Layer | Role |
|-------|------|
| `frontend/` | **Expo / React Native** pet-parent mobile app |
| `backend/` | Express OLTP API, uploads, `x-user-id` auth header |
| `database/` | SQLite local mirror + **Supabase Postgres** schema |

## App flow (pet parent)

1. Enter phone → Welcome → Enable push → Dashboard  
2. Tabs: **You · Pets · Providers · To Do's · Appointments**  
3. Pets FAB: Request Appointment · Create To Do · Add Pet  
4. Profile: notifications, edit profile, history, support, messages  

## Quick start

```bash
npm run install:all
npm run dev
```

- Expo Metro (scan QR with Expo Go, or press `w` / `a` / `i`)  
- API http://localhost:3001  

To open in a **browser** (like the old Vite preview):

```bash
npm run dev:web
```

Then open the URL Expo prints (usually http://localhost:8081). Or run `npm run dev` and press `w` in the Expo terminal.

Seed phone: `+60123456789` (or any new number to register).

### API URL for devices

Create `frontend/.env`:

```bash
EXPO_PUBLIC_API_URL=http://localhost:3001
```

- iOS Simulator: `localhost` is fine  
- Android emulator: use `http://10.0.2.2:3001`  
- Physical phone: use your computer's LAN IP, e.g. `http://192.168.1.10:3001`

## Supabase

1. Create a project at [supabase.com](https://supabase.com) (region close to Malaysia, e.g. Singapore if available).
2. Open **SQL Editor** and run, in order:
   - `database/schema.supabase.sql`
   - `database/seed.supabase.sql`
3. Copy the connection string from **Project Settings → Database**:
   - Prefer the **URI** (direct) or **Session pooler** for Node.
4. Put it in `.env` / `backend/.env`:

```bash
DATABASE_URL=postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres
```

5. Local API currently uses **SQLite** that mirrors the same relational model. Point the backend at Supabase with `DATABASE_URL` when you wire the `pg` Pool in `backend/src/db.js`.

## Maps

Provider maps open via the system Maps / browser (`Linking`). No Google Maps SDK key required for the prototype.

## Reset local DB

```bash
npm run db:reset
```
