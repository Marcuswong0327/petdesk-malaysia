# Database

| File | Purpose |
|------|---------|
| `schema.sql` | Local SQLite schema (mirrors Neon) |
| `seed.sql` | Local demo seed |
| `schema.postgres.sql` | **Neon / Postgres** production schema |
| `seed.postgres.sql` | Neon provider seed |
| `petdesk.db` | Runtime SQLite file (gitignored) |

## Design notes (DDIA)

- **Relational model** for pets ↔ todos ↔ providers ↔ appointments (many joins).
- **Schema-on-write** for consistency across mobile + clinic clients.
- **Indexes** on `user_id`, `due_date`, geospatial columns for OLTP read paths.
- Local SQLite for operability; Neon Postgres for managed durability & scale-out reads.
