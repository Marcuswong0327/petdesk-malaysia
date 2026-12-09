# PetDesk — Pet Parents Community & Care Hub

Consumer-first (B2C) pet parents community and future pet care hub built as a `pnpm` monorepo deployed on **Railway**, backed by **Neon PostgreSQL (Prisma ORM)**, **Firebase Auth (Google One-Click)**, **Upstash Redis**, and **Cloudflare R2**.

- [Product Requirements Document (PRD)](./docs/PRD.md)
- [Technical Requirements Document (TRD)](./docs/TRD.md)
- [Notifications, PWA Push & Broadcasts PRD](./docs/PRD-notifications.md)
- [Notifications, PWA Push & Broadcasts TRD](./docs/TRD-notifications.md)
- [Engineering Rules & Guardrails](./AGENTS.md)

## Monorepo Layout

| Package | Path | Role |
|---|---|---|
| `@petdesk/web` | `petdesk/web/` | React 19 + Vite + Tailwind CSS v4 + TanStack Query + Firebase Google Auth |
| `@petdesk/api` | `petdesk/api/` | Express + TypeScript + Prisma ORM (Neon) + Upstash Redis + Cloudflare R2 |

## Quick Start (`pnpm` only)

```bash
pnpm install
cp .env.example petdesk/api/.env
cp .env.example petdesk/web/.env

# Apply Prisma schema to your Neon non-pooler DATABASE_URL
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# Start API (http://localhost:3001) and Web (http://localhost:5173)
pnpm dev
```

## Quality Checks & CI Parity

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

For real-Postgres integration tests (`pnpm test:integration`), see Section 1.4 of [AGENTS.md](./AGENTS.md).
