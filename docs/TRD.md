# PetDesk — Technical Requirements Document (TRD)

> **Version:** 2.0 (B2C Consumer Architecture)  
> **Status:** Approved  
> **Workload Target:** 80% Read / 20% Write (Community Feed, Post Detail, Threaded Replies, Likes, Collections, Follows)

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Client["petdesk/web (React 19 + Vite + Tailwind + TanStack Query)"]
    Firebase["Firebase Auth (Google One-Click)"]
    CF_CDN["Cloudflare CDN + R2 Bucket (Post Photos)"]
    API["petdesk/api (Express + TypeScript + Prisma ORM)"]
    Redis["Upstash Redis (Cache-Aside + Rate Limit)"]
    NeonDirect["Neon Serverless Postgres (Non-Pooler Direct URL)"]

    Client -->|"1. Google Sign-In"| Firebase
    Client -->|"2. Bearer Firebase ID Token"| API
    Client -->|"3. Direct Presigned PUT (Photos)"| CF_CDN
    Client -->|"4. Immutable Image GET"| CF_CDN
    API -->|"Verify ID Token (firebase-admin)"| Firebase
    API -->|"Generate R2 Presigned PUT"| CF_CDN
    API -->|"Cache-Aside Read / Invalidate"| Redis
    API -->|"Cache Miss, Atomic Writes & Migrations"| NeonDirect
```

### Technology Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Package Manager** | **pnpm** (`pnpm-workspace.yaml`) | Fast, strict workspace dependency resolution across `petdesk/web` and `petdesk/api` (no `npm`) |
| **Deployment / Hosting** | **Railway** | Persistent Node/Express runtime for `petdesk/api` (uses Prisma's built-in pool over Neon's non-pooler URL) + static/Vite service for `petdesk/web` |
| **Frontend (`petdesk/web`)** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, **TanStack Query**, Firebase Web SDK | Fast mobile-first & desktop-responsive SPA with zero `useEffect` data fetching and optimistic UI updates |
| **Backend (`petdesk/api`)** | Node.js 22+, Express, TypeScript, **Prisma ORM**, Zod, `firebase-admin` | Strict end-to-end type safety, ACID transactions, clean modular routes/services |
| **Authentication** | Firebase Auth (Google OAuth Provider) | One-click Google Sign-In with backend ID token verification |
| **Primary Database** | **Neon Serverless PostgreSQL (Non-Pooler Direct URL)** | Single `DATABASE_URL` (direct endpoint) used by both Prisma runtime and `prisma migrate deploy` |
| **Cache Layer** | **Upstash Redis** (with local in-memory LRU fallback) | Absorbs hot community reads so Neon compute stays low |
| **Object Storage & CDN** | **Cloudflare R2** + Public Custom Domain / CDN | Zero egress fees for photos; direct client-to-R2 presigned uploads |

---

## 2. Database Compute Optimization (80% Read / 20% Write)

### Why Upstash Redis Beats Neon Read Replicas Right Now

| Factor | **Upstash Redis Cache-Aside (Phase 1)** | **Neon Read Replicas (Deferred to Phase 3)** |
|---|---|---|
| **Neon Compute Cost** | **Reduces CU-hours dramatically.** Hot feed/post reads hit Redis instead of waking/pegging Neon compute. | **Increases CU-hours.** Each read replica is a separate billed compute endpoint. |
| **Read Latency** | ~2–10 ms in-memory JSON retrieval. | ~20–60 ms SQL execution + network round-trip. |
| **Write Pressure (20%)** | Ready for future write-behind counter batching (`HINCRBY`) and rate limiting. | Cannot absorb writes; adds replication lag. |

### Four-Layer Compute Shield Strategy
1. **Upstash Redis Cache-Aside (with Local In-Memory Fallback):**
   - `feed:all:v{ver}:p1` (TTL 45s) — Global `All` feed first page.
   - `post:{id}:core` (TTL 90s) — Post body, author, photos, denormalized counters.
   - `post:{id}:comments:p1` (TTL 30s) — First page of top-level comments + 2-reply previews.
   - Per-user viewer flags (`isLiked`, `isStarred`, `isFollowingAuthor`) hydrated with one tiny indexed `IN (...)` batch query — keeping shared caches intact across all users.
   - Invalidation happens **after** Prisma `$transaction` commits (never inside a DB transaction).
2. **Denormalized Counter Columns:** `Post.likeCount`, `Post.starCount`, `Post.commentCount`, `Comment.likeCount`, `Comment.replyCount`, `User.postsCount`, `User.followersCount`, `User.followingCount` maintained atomically via Prisma `$transaction` — zero `COUNT(*)` joins on read paths.
3. **Keyset (Cursor) Pagination + Composite Indexes:** `(createdAt DESC, id DESC)` on `posts`, `(postId, parentId, createdAt ASC)` on `comments` — O(1) index seeks.
4. **Cloudflare R2 + CDN:** Direct presigned `PUT` from `petdesk/web` to R2; immutable CDN `GET` delivery.

### Scaling Trigger Matrix
- **> 200 likes/sec on a single viral post:** Buffer counter increments in Redis (`HINCRBY`) and flush every 5–10s.
- **> 10k DAU or Neon primary CPU > 70% with Redis hit ratio > 85%:** Add a Neon Read Replica for `Following` feed & search queries.

---

## 3. REST API Contract (`petdesk/api`)

All protected routes require `Authorization: Bearer <firebase-id-token>` (with `DEV_AUTH_BYPASS=true` supporting `x-dev-firebase-uid` strictly in `development`/`test`).

- `GET /api/health` — Service, DB, and cache status
- `POST /api/auth/sync` — Verify Firebase token & upsert user in Neon
- `GET /api/users/me`, `PATCH /api/users/me` — Current profile & updates
- `GET /api/users/me/posts`, `GET /api/users/me/stars` — Cursor-paginated own posts & collected posts
- `POST /api/users/:userId/follow`, `DELETE /api/users/:userId/follow` — Atomic idempotent follow toggle
- `POST /api/uploads/presign` — Validate photo MIME/size (<=10MB) & return Cloudflare R2 presigned `PUT` URL
- `GET /api/posts?tab=all|following&q=&cursor=&limit=20` — Cursor-paginated community feed
- `POST /api/posts` — Create post (text + photos)
- `GET /api/posts/:postId`, `DELETE /api/posts/:postId` — Post detail & soft-delete own post
- `POST / DELETE /api/posts/:postId/like` & `/star` — Atomic idempotent toggles
- `GET /api/posts/:postId/comments`, `GET /api/comments/:commentId/replies` — Threaded comments & expandable replies
- `POST /api/posts/:postId/comments`, `POST / DELETE /api/comments/:commentId/like`, `DELETE /api/comments/:commentId`

---

## 4. CI/CD & Quality Guardrails

- **`.github/workflows/ci.yml`:** Runs on `push`/`pull_request` to `[main, dev]` using `pnpm` and `.nvmrc`:
  - `ci` job: `pnpm install --frozen-lockfile` → `pnpm build` → `pnpm lint` → `pnpm typecheck` → `pnpm test`
  - `integration` job: `postgres:16` service container → `pnpm --filter @petdesk/api exec prisma migrate deploy` → `pnpm --filter @petdesk/api test:integration`
- **`AGENTS.md`:** Enforces unit vs. Postgres integration test placement, Neon direct-connection ACID transaction discipline, Prisma query/index discipline, and React `useEffect` guardrails (TanStack Query only for data fetching).
