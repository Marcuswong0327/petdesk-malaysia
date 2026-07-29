# Database

| File | Purpose |
|------|---------|
| `schema.sql` | Local SQLite schema (mirrors Supabase) |
| `seed.sql` | Local demo seed |
| `schema.supabase.sql` | **Supabase / Postgres** production schema |
| `seed.supabase.sql` | Supabase provider seed |
| `petdesk.db` | Runtime SQLite file (gitignored) |

## Design notes (DDIA)

- **Relational model** for pets ↔ todos ↔ providers ↔ appointments (many joins).
- **Schema-on-write** for consistency across mobile + clinic clients.
- **Indexes** on `user_id`, `due_date`, geospatial columns for OLTP read paths.
- Local SQLite for operability; Supabase Postgres for managed durability & scale-out reads.
