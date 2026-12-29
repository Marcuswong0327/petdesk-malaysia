# Project Rules

These rules apply across this repository. Follow each section whenever working on files matching its listed scope.

---

## 1. API Test Placement & Guardrails

**Applies to:** `petdesk/api/src/**/*.spec.ts`, `petdesk/api/test/**/*.ts`

Decide whether an API test belongs in the mocked unit suite (`pnpm test`) or the real-Postgres integration suite (`test:integration`), and enforce rules for writing each.

Express API tests are split into two Vitest suites by **file path and suffix** — Vitest does not inspect whether a test uses a database.

| Suite | File pattern | Command | Database |
|---|---|---|---|
| **Unit** | `petdesk/api/src/**/*.spec.ts` | `pnpm test` | Mocked Prisma/Redis/R2 only (no DB) |
| **Integration** | `petdesk/api/test/*.integration.spec.ts` | `pnpm --filter @petdesk/api test:integration` | Real Postgres (`INTEGRATION_DATABASE_URL`) |

### 1.1 When to put a test in `pnpm test` (`petdesk/api/src/**/*.spec.ts`)

Default to a unit test when mocked dependencies can prove the behavior:

- Service branching, counter math, and error codes (e.g., self-follow 400 guard, ownership 403/404 guards, 409 conflicts).
- Zod schema validation, response mapping, cursor encoding/decoding, and serialization.
- Pure helpers (`feedCache.ts` key/version invalidation, R2 MIME/size presign guards, in-memory LRU cache TTL behavior).
- Middleware wiring (Firebase token verification & `DEV_AUTH_BYPASS` guards).
- Verifying arguments passed to Prisma, Upstash Redis, or Cloudflare R2 clients.

**Rule:** Never open a real database connection in `petdesk/api/src/**/*.spec.ts`. `pnpm test` must stay fast and runnable without `DATABASE_URL`.

### 1.2 When to put a test in integration (`petdesk/api/test/*.integration.spec.ts`)

Add an integration test **only** when a mocked Prisma client cannot catch the bug — i.e., the assertion depends on what Postgres actually stores, filters, constrains, or executes:

- **Atomic multi-write counter cascades & reversals** (e.g., post like/unlike updating `post_likes` + `posts.like_count`, post star/unstar updating `post_stars` + `posts.star_count`, follow/unfollow updating `follows` + `users.followers_count`/`following_count`, comment/reply create updating `posts.comment_count` + parent `comments.reply_count`).
- **Soft-delete visibility & filtering** (soft-deleted posts/comments excluded from feed, detail, and reply listings while preserving DB referential integrity).
- **Database constraints & idempotency** (composite primary keys on `post_likes`, `post_stars`, `comment_likes`, `follows`; foreign-key cascades; unique `firebase_uid`).
- **Cursor pagination & composite index ordering** (`(created_at DESC, id DESC)` stability across pages without duplicates or skipped rows).
- **Migrations from scratch** (ensuring `prisma/migrations` applies cleanly on an empty Postgres 16 database).

Because integration files share one Postgres instance and run serially (`fileParallelism: false`), keep this suite focused on high-value DB invariants rather than duplicating unit-test branch coverage.

### 1.3 Rules for `*.integration.spec.ts` files

1. **Never touch Neon dev or prod URLs:** `petdesk/api/test/setup-env.ts` requires `INTEGRATION_DATABASE_URL` and maps it to `DATABASE_URL`. Never point tests at a live Neon database.
2. **Use the shared test helpers:**
   - Boot the real Express app (no Prisma override) via `createTestApp()` and authenticate test users via `DEV_AUTH_BYPASS` headers (`x-dev-firebase-uid`) from `petdesk/api/test/app.ts`.
3. **Assume an empty migrated database:** Do not depend on pre-seeded rows from `prisma/seed.ts`. Seed minimal fixtures using only required columns.
4. **Isolate and clean up:** Tag every fixture with a file-unique marker string and `.example.invalid` email. Clean up all created rows in both `beforeAll` (before seeding) and `afterAll` (after disconnecting Prisma).
5. **Use `prisma` directly for setup/assertions** when you need to inspect or hard-delete soft-deleted `Post` or `Comment` rows.

### 1.4 Running locally

After adding or modifying `petdesk/api/test/*.integration.spec.ts` (or changing migrations, counter transactions, soft-delete filters, or cursor queries), run the integration suite against a throwaway local Postgres 16 Docker container and remove the container when done.

- **Never** run `prisma migrate dev` against production or point `INTEGRATION_DATABASE_URL` at Neon. Always use `pnpm --filter @petdesk/api exec prisma migrate deploy` against the throwaway container.
- If Docker is unavailable, report that local integration tests were skipped and will run in GitHub Actions CI.

```bash
# 1. Start throwaway Postgres 16 container (macOS / Linux)
docker rm -f petdesk-integration-pg 2>/dev/null || true
docker run -d --name petdesk-integration-pg \
  -e POSTGRES_USER=petdesk \
  -e POSTGRES_PASSWORD=petdesk \
  -e POSTGRES_DB=petdesk_test \
  -p 54329:5432 \
  postgres:16

# 2. Wait until Postgres is ready, migrate, test, and always remove the container
cleanup() { docker rm -f petdesk-integration-pg >/dev/null 2>&1 || true; }
trap cleanup EXIT

until docker exec petdesk-integration-pg pg_isready -U petdesk -d petdesk_test >/dev/null 2>&1; do
  sleep 1
done

export INTEGRATION_DATABASE_URL="postgresql://petdesk:petdesk@localhost:54329/petdesk_test"
export DATABASE_URL="$INTEGRATION_DATABASE_URL"
export DEV_AUTH_BYPASS="true"
export NODE_ENV="test"

pnpm --filter @petdesk/api exec prisma generate
pnpm --filter @petdesk/api exec prisma migrate deploy
pnpm --filter @petdesk/api test:integration
```

---

## 2. Production ACID & Concurrency Rules (Neon Non-Pooler + Prisma + TypeScript)

**Applies to:** `petdesk/api/src/**/*.ts`, `petdesk/api/prisma/**`, `petdesk/api/scripts/**/*.ts`

Whenever writing, modifying, or reviewing database operations, enforce strict ACID compliance and Postgres concurrency best practices. Never write naive "happy-path" CRUD code that risks race conditions or partial writes.

### 2.1 Atomicity: Interactive Transactions

- **Multi-Step Writes:** Any operation performing two or more writes (across the same or different tables — e.g., creating a `PostLike` and incrementing `Post.likeCount`, or creating a `Follow` and updating both users' counts) MUST be wrapped in an interactive transaction: `await prisma.$transaction(async (tx) => { ... })`.
- **Use the Transaction Client:** Inside a `$transaction` callback, ALWAYS execute queries using the `tx` parameter (`tx.post.update(...)`), NEVER the outer `prisma` client. Calling the outer client inside a transaction bypasses atomicity and can exhaust Prisma's connection pool (causing self-deadlocks under load).
- **No Loops with Standalone Writes:** Never run `prisma.<model>.create()` or `.update()` inside a `for` or `Promise.all` loop outside of a transaction. Batch them inside `prisma.$transaction` or use `createMany`.

### 2.2 Consistency & Isolation: Prevent Race Conditions

- **Atomic Operators First:** Never use read-modify-write patterns in TypeScript (e.g., fetching `likeCount`, computing `likeCount + 1`, and updating). Always use Prisma's atomic field operations (`increment`, `decrement`) combined with `where` guards (e.g., `where: { id: postId, likeCount: { gt: 0 } }` on decrements) and unique-key insert/delete checks inside the transaction.
- **Pessimistic Locking for High Contention:** Where complex multi-field checks are needed before writing, lock the target row inside the transaction using raw SQL:
  ```ts
  const [record] = await tx.$queryRaw<Post[]>`
    SELECT * FROM "posts" WHERE id = ${id} FOR UPDATE
  `
  ```
- **Optimistic Concurrency Control (OCC):** When models include a `version` integer field, enforce version checking on updates (`where: { id, version: currentVersion }`, `data: { version: { increment: 1 } }`) and map `P2025` to a `409 Conflict`.
- **Serializable Isolation for Critical Paths:** For operations vulnerable to write skew, explicitly set isolation level:
  ```ts
  await prisma.$transaction(async (tx) => { ... }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 5000,
    timeout: 10000,
  })
  ```

### 2.3 Durability & Direct Neon Connection Constraints

- **Keep Transactions Short (No External I/O):** This repo connects to Neon via a **non-pooler (direct) connection string** (`DATABASE_URL`), where Prisma manages its own pool against Neon's direct `max_connections` limit on Railway. NEVER put external network calls (Firebase Admin token verification, Cloudflare R2 uploads/presigning, Upstash Redis `GET`/`SET`/`DEL`, webhooks) inside a `$transaction` block — holding open transactions ties up scarce direct Postgres connections and row locks. Perform cache invalidations *after* the transaction commits.
- **Idempotency on Mutations:** Toggle mutations (`POST/DELETE .../like`, `.../star`, `.../follow`) MUST handle duplicate/missing rows idempotently inside the transaction without double-incrementing or decrementing counters below zero.
- **Explicit Error Handling:** Do not swallow errors inside a `$transaction` block with `try/catch` unless you handle a specifically expected condition or rethrow; swallowing unexpected errors prevents Prisma from issuing a `ROLLBACK`.

---

## 3. Prisma & Postgres Query Performance and Indexing Rules

**Applies to:** `petdesk/api/src/**/*.ts`, `petdesk/api/prisma/**`, `petdesk/api/scripts/**/*.ts`

Optimize database code for query performance and low write overhead (targeting an 80% read / 20% write community workload).

### 3.1 Query Shape & Fetch Discipline

- **Prevent Over-Fetching:** Never write `SELECT *` in raw SQL or Prisma queries without an explicit `select` (or tightly scoped `include` whose nested relations also use `select`). Fetch only the columns needed for the current view or logic.
- **Limit Nesting Depth:** Keep Prisma `include` / nested `select` depth to **at most 2 levels**. When deeper data is needed, split into separate targeted queries or use raw SQL with CTEs (`WITH ...`).
- **Eliminate N+1 Queries:** Never run Prisma or raw SQL queries inside `for`, `map`, `forEach`, or `Promise.all` loops over rows. Batch viewer state lookups (`postLikes`, `postStars`, `commentLikes`, `follows`) using `where: { postId: { in: postIds } }`.
- **Enforce Pagination:** Every list query (`findMany`) MUST bound result size with cursor pagination (`take` + cursor) or explicit ID-bounded batch lookups (`where: { id: { in: ids } }` with a capped array).

### 3.2 Relation Loading Strategy

- Prisma's default separate-query strategy already avoids giant Cartesian product `JOIN`s on 1-to-many relations.
- Only pass `relationLoadStrategy` if `"relationJoins"` preview feature is explicitly enabled in `petdesk/api/prisma/schema.prisma`; otherwise split large nested reads into separate targeted queries.

### 3.3 Index-Aware Filtering & Read/Write Trade-off

- **Check Indexes Before Querying:** Whenever adding or changing a `WHERE`, `ORDER BY`, or `JOIN` clause, check `petdesk/api/prisma/schema.prisma`. If filtered or sorted columns on growing tables are not covered by an index, flag it and propose one.
- **Prefer Composite Indexes Over Many Single-Column Indexes:** Every index slows down `INSERT`, `UPDATE`, and `DELETE`. Combine frequently co-queried columns into one composite index (`@@index([colA, colB, colC])`) ordered to match equality filters first, then range/sort columns (e.g., `@@index([postId, parentId, createdAt(sort: Asc)])`).
- **Avoid Low-Value Indexes:** Do not add standalone indexes on low-cardinality columns (booleans, tiny enums) or high-churn counter columns.
- **Verify with `EXPLAIN ANALYZE`:** Before adding a new index migration, verify with `EXPLAIN (ANALYZE, BUFFERS)` on representative SQL to confirm a sequential scan before paying the write penalty.

---

## 4. React & TypeScript `useEffect` Guardrails

**Applies to:** `petdesk/web/src/**/*.tsx`

1. **Avoid `useEffect` by default:** Never use `useEffect` to derive state, transform data, or respond to user events.
2. **Derive state during render:** Compute values directly in the component body using typed `const` variables (or `useMemo` only for genuinely expensive calculations). Never mirror props into `useState`.
3. **Use Event Handlers:** Execute side effects triggered by user interactions inside properly typed event handlers (`React.MouseEvent<HTMLButtonElement>`, `React.FormEvent<HTMLFormElement>`), never inside an effect.
4. **Reset state with `key`:** To reset component state when a prop ID changes, pass a `key={id}` prop to the component instead of syncing state inside `useEffect`.
5. **Data Fetching:** Do not fetch data inside `useEffect`. Use **TanStack Query (`@tanstack/react-query`)** (`useQuery`, `useInfiniteQuery`, `useMutation`) for all API reads and writes.
6. **External Sync Only:** Only use `useEffect` when synchronizing with external, non-React systems (e.g., Firebase `onAuthStateChanged` subscription, `IntersectionObserver`, keyboard `Escape` listeners). Always return a cleanup function and maintain strict TypeScript types without `any`.

---

## 5. Mobile-First UI Motion & Micro-Interaction Rules

**Applies to:** `petdesk/web/src/**/*.tsx`, `petdesk/web/src/**/*.css`

Every screen transition, bottom sheet, modal, dropdown, and tap interaction must include smooth, GPU-composited motion so the app feels native and responsive on phones. See also the workspace skill `.agents/skills/mobile-motion-ux/SKILL.md`.

1. **No Abrupt Pop-In for Sheets & Modals:** Never mount drawers, bottom sheets, or dialogs instantaneously on the spot. Always animate entry (e.g., pull-up `translateY(100%) -> 0` with cushioned deceleration `cubic-bezier(0.32, 0.72, 0, 1)`) and animate exit before unmounting.
2. **Smooth Page & Step Transitions:** Route changes (`AppShell` content keyed by `location.pathname`) and multi-step flows inside drawers MUST use `.motion-page-enter`, `.motion-step-forward`, or `.motion-step-back` from `petdesk/web/src/styles/motion.css`.
3. **Tactile Tap Feedback Everywhere:** All interactive buttons, category tiles, calendar day pills, nav items, and clickable cards MUST include `.motion-press` (or `active:scale-[0.97]` transition) so touch taps feel immediate on mobile.
4. **Delightful State Micro-Pops:** Toggling binary social/care states (Heart Like, Star Collection, Reminder Done ✓) SHOULD trigger `.motion-pop` on activation.
5. **GPU-Only & Accessible:** Animate only `transform` and `opacity` (never layout properties like `height`/`top`/`width`), keep durations snappy (`120–360ms`), and always honor `@media (prefers-reduced-motion: reduce)`.

---

## 6. Appearance & Theme Rules (Light / Dark / System)

**Applies to:** `petdesk/web/src/**/*.tsx`, `petdesk/web/src/**/*.css`

Every UI screen, card, modal, sheet, banner, badge, and interactive control MUST fully support all three appearance modes (**Light**, **Dark**, and **System**) controlled by the `html.dark` class and Tailwind `@custom-variant dark (&:where(.dark, .dark *));` in `petdesk/web/src/index.css` and `petdesk/web/src/styles/tokens.css`.

1. **Prefer Semantic Theme Tokens Over Hardcoded Light Colors:** Use CSS variables (`bg-[var(--color-surface)]`, `bg-[var(--color-bg)]`, `bg-[var(--color-cream-soft)]`, `text-[var(--color-text)]`, `text-[var(--color-text-soft)]`, `text-[var(--color-text-muted)]`, `border-[var(--color-border)]`, `border-[var(--color-divider)]`, `.petdesk-card`) for base surfaces, text, and borders so Light, Dark, and System modes stay consistent automatically.
2. **Always Pair Tinted Tailwind Colors & Gradients With `dark:` Variants:** Never write light-only tinted classes (`bg-emerald-50/50`, `bg-emerald-100`, `bg-amber-50`, `bg-orange-50/40`, `bg-red-100`, `bg-teal-50`, `bg-sky-50`, `bg-purple-50`, `bg-pink-50`, `from-[#FFF...]`, `text-emerald-950`, `text-amber-900`, `border-orange-200`) without matching `dark:` background, border, and text classes (e.g., `dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300`). Do NOT rely on `index.css` global overrides for opacity-suffixed utilities like `bg-white/80` or `bg-emerald-50/50` — they bypass exact class overrides and wash out in Dark mode.
3. **Avoid Un-Overridden `bg-white/*` Surfaces:** For nested tiles/cards inside `.petdesk-card` or `bg-[var(--color-cream-soft)]`, use `bg-[var(--color-surface)]` (or `bg-[var(--color-surface-elevated)]`) rather than `bg-white/80`, which renders as a harsh white box in Dark mode.
4. **Protect Intentional Pure-White Elements on Brand Gradients & Product Photos:** Remember that `html.dark .bg-white` remaps `.bg-white` to dark espresso (`--color-surface`). Whenever an element MUST stay pure white in Dark mode (e.g., progress bar fill or CTA pill on a vibrant orange gradient, or a studio white frame behind white-background product photos), use explicit `bg-[#ffffff]` instead of `bg-white`.
5. **Audit Dark-Mode Contrast Before Finishing:** Before completing any frontend change, audit every new or modified component for unreadable light-on-light or dark-on-dark combinations (especially banners, completed/selected rows, status pills, modals, and admin badges) across Light and Dark modes.

---

## 7. Human-First UI Copy & Anti-AI-Slop Rules

**Applies to:** `petdesk/web/src/**/*.tsx`, `petdesk/web/src/i18n/**/*.ts`

Keep the interface calm, scannable, and written like a real product — never bloated with explanatory captions or telltale AI-generated formatting.

1. **No Middle Dots (`·`, `•`) or AI Punctuation Separators:** Never stitch labels, stats, or metadata together with middle dots (`·`, `•`), pipes (`|`), or em-dashes (`—`) (e.g., avoid `3 pets · Gallery`, `HitPay Malaysia · MYR`, `Refresh failed — try again`). Use spacing, separate lines, typographic contrast, or plain punctuation (periods/commas) instead.
2. **No Redundant Captions, Subtitles, or Helper Text:** Do not put a caption, tagline, eyebrow, or helper sentence under every heading, card, button, or setting. If a label is self-explanatory (`Appearance`, `Language`, `Continue with Google`), stop there — skip fluff like `"Cozy dark theme active"`, `"English is active across PetDesk"`, or `"One-click Google sign-in powered by Firebase Auth."`. Only add helper text when a user truly needs a constraint, format, or consequence explained (e.g., max upload size or an irreversible action).
3. **Short, Plain, Natural Wording (EN / 中文 / BM):** Prefer 1–3 word labels and concise, everyday phrasing across `en.ts`, `zh.ts`, and `ms.ts`. Ban marketing fluff and AI clichés (`Unlock`, `Elevate`, `Seamlessly`, `Effortlessly`, `Delightful`, `Care Hub`, `in one click`, `furry companions`, `Ready to join?`, `Tap below to...`). Keep empty states and errors brief and direct (e.g., `"No saved posts"` / `"Refresh failed. Try again."`).
4. **No Decorative Label Clutter:** Do not stack uppercase tracked eyebrow labels (`uppercase tracking-widest`), filler pills/badges, or decorative emojis on every card or section header. Let layout, spacing, and typography carry hierarchy instead of extra words.
5. **Apply to New & Touched UI:** Enforce these rules for all new components and i18n keys. When editing an existing component, clean up overworded captions and middle-dot separators in the section you touch.


