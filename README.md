# PetDesk Malaysia

Enterprise-style prototype (reliability / scalability / maintainability):

| Layer | Role |
|-------|------|
| `frontend/` | Purple PetDesk mobile UI + clinic inbox |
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

- UI http://localhost:5173  
- API http://localhost:3001  

Seed phone: `+60123456789` (or any new number to register).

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

## Google Maps

Set `VITE_GOOGLE_MAPS_API_KEY` in `frontend/.env` for Maps Embed on Providers. Without it, the UI uses an Open-in-Maps fallback (fault isolation — maps outage does not block the rest of the app).

## Reset local DB

```bash
npm run db:reset
```
hi
