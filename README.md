# PetDesk Malaysia

Enterprise-style prototype (reliability / scalability / maintainability):

| Layer | Role |
|-------|------|
| `frontend/` | Purple PetDesk mobile UI + clinic inbox |
| `backend/` | Express OLTP API, uploads, `x-user-id` auth header |
| `database/` | SQLite local mirror + **Neon Postgres** schema |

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

## Neon

1. Create a Neon project and copy `DATABASE_URL`  
2. Apply SQL:

```bash
psql "$DATABASE_URL" -f database/schema.postgres.sql
psql "$DATABASE_URL" -f database/seed.postgres.sql
```

3. Local API currently uses **SQLite** that mirrors the same relational model (fast local OLTP). Wire `DATABASE_URL` when you want the Node driver pointed at Neon (schema is ready; swap `pg` Pool in `backend/src/db.js`).

## Google Maps

Set `VITE_GOOGLE_MAPS_API_KEY` in `frontend/.env` for Maps Embed on Providers. Without it, the UI uses an Open-in-Maps fallback (fault isolation — maps outage does not block the rest of the app).

## Reset local DB

```bash
npm run db:reset
```
