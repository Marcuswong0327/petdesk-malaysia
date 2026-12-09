# PetDesk — Notifications, PWA Push & Manual Broadcasts (TRD)

> **Version:** 2.2 (Approved Implementation Spec)  
> **Status:** Approved  
> **Stack:** Express + TypeScript + Prisma (Neon Direct URL) + Firebase Admin Messaging + React 19 PWA + TanStack Query

---

## 1. Architecture Overview

```mermaid
flowchart LR
    Web["petdesk/web (React 19 PWA + TanStack Query)"]
    SW["Service Worker (/petdesk-sw.js)"]
    API["petdesk/api (Express + Prisma)"]
    Neon["Neon Postgres (Direct URL)"]
    FCM["Firebase Cloud Messaging (FCM)"]
    Sched["60s Express Scheduler / Railway Cron / QStash"]

    Web -->|"1. Android Install Prompt / iOS Guide"| Web
    Web -->|"2. Register FCM Token & Prefs"| API
    Web -->|"3. Inbox & Admin Broadcast Studio"| API
    API -->|"ACID Writes (Notifications / Campaigns / Reminder Claim)"| Neon
    API -->|"Post-Commit Multicast Push (<=500/chunk)"| FCM
    Sched -->|"Idempotent Due Reminder Dispatch"| API
    FCM -->|"Web Push Payload"| SW
    SW -->|"showNotification + setAppBadge + Click Deep-Link"| Web
```

### Key Technical Decisions
1. **Reuse Firebase Cloud Messaging (FCM):** `@petdesk/web` already uses `firebase` v11 and `@petdesk/api` already uses `firebase-admin` v13. Multicast pushes use `getMessaging(app).sendEachForMulticast` chunked to 500 tokens per call, with graceful no-op when service account credentials are not yet configured locally.
2. **Zero-Config-Leak Service Worker (`/petdesk-sw.js`):** Handles standard W3C `push` and `notificationclick` events directly without external `importScripts` CDNs or hardcoded Firebase keys in `public/`.
3. **Strict ACID & Non-Blocking Push Dispatch (`AGENTS.md` Section 2.3):**
   - Never perform FCM HTTP requests inside `prisma.$transaction`.
   - Persist `Notification` rows atomically, commit, then dispatch FCM multicast pushes post-commit and prune stale tokens (`messaging/registration-token-not-registered`, `messaging/invalid-registration-token`).
4. **Hybrid Due Reminder Scheduler:**
   - Runs an opt-in 60s interval inside `@petdesk/api` (`ENABLE_REMINDER_SCHEDULER`, default enabled outside `test`) for zero-config single-instance Railway deploys, AND exposes `POST /api/admin/reminders/dispatch` (protected by `requireAdmin`) for Railway Cron / Upstash QStash when horizontally scaled.
   - Uses atomic conditional claiming (`UPDATE ... WHERE notified_at IS NULL`) inside a transaction so concurrent executions never double-notify.
5. **Admin Authorization:**
   - `ADMIN_EMAILS` (comma-separated lowercase emails) grants admin access to verified users (`user.isAdmin = true`).
   - `ADMIN_API_KEY` optionally authenticates machine/cron requests via `x-admin-key`.
   - In non-production `DEV_AUTH_BYPASS=true` mode, `x-dev-admin: true` is also accepted for local/CI tests.

---

## 2. Database Schema (`petdesk/api/prisma/schema.prisma`)

### 2.1 Additions to `User`
- `notifyLikes Boolean @default(true) @map("notify_likes")`
- `notifyReplies Boolean @default(true) @map("notify_replies")`
- `notifyFollows Boolean @default(true) @map("notify_follows")`
- `notifyReminders Boolean @default(true) @map("notify_reminders")`
- `notifyPromotions Boolean @default(true) @map("notify_promotions")`
- `lastActiveAt DateTime? @map("last_active_at")`
- Composite index: `@@index([notifyPromotions, lastActiveAt])` for inactive-user broadcast targeting.

### 2.2 Addition to `Reminder`
- `notifiedAt DateTime? @map("notified_at")`
- Partial SQL index in migration:
  ```sql
  CREATE INDEX "reminders_due_unnotified_idx"
    ON "reminders" ("due_at")
    WHERE "completed_at" IS NULL AND "deleted_at" IS NULL AND "notified_at" IS NULL;
  ```

### 2.3 New Tables
- **`notifications`:** `id`, `user_id`, `actor_id?`, `broadcast_id?`, `type`, `title`, `body`, `target_url`, `image_url?`, `read_at?`, `created_at`.
  - Indexes: `(user_id, created_at DESC, id DESC)`, `(user_id, read_at)`, `(broadcast_id)`.
- **`push_devices`:** `id`, `user_id`, `token (UNIQUE)`, `platform`, `user_agent?`, `last_seen_at`, `created_at`.
  - Index: `(user_id)`.
- **`broadcast_campaigns`:** `id`, `created_by_id`, `category`, `title`, `body`, `target_url`, `image_url?`, `audience`, `recipient_count`, `push_attempted_count`, `push_sent_count`, `push_failed_count`, `created_at`.
  - Index: `(created_at DESC, id DESC)`.

---

## 3. REST API Contract (`petdesk/api`)

### 3.1 User Notification Endpoints (`requireAuth`)
- `GET /api/notifications?cursor=&limit=20` — Cursor-paginated inbox (includes `actor` public profile) + `unreadCount`.
- `GET /api/notifications/unread-count` — Lightweight `{ unreadCount }`.
- `POST /api/notifications/:notificationId/read` — Mark one notification as read (idempotent, user-scoped).
- `POST /api/notifications/read-all` — Mark all unread notifications for the viewer as read.
- `GET /api/notifications/preferences` — Returns 5 preference toggles + `registeredDeviceCount`.
- `PATCH /api/notifications/preferences` — Update `notifyLikes`, `notifyReplies`, `notifyFollows`, `notifyReminders`, `notifyPromotions`.
- `POST /api/notifications/devices` — Upsert FCM token (`{ token, platform, userAgent }`), transferring token ownership if a shared device switches accounts.
- `DELETE /api/notifications/devices` — Delete token on sign-out or opt-out (`{ token }`).

### 3.2 Admin Broadcast & Scheduler Endpoints (`requireAdmin`)
- `GET /api/admin/broadcasts?cursor=&limit=20` — Paginated manual broadcast history.
- `GET /api/admin/broadcasts/audience-preview?audience=TEST_SELF|ALL_OPTED_IN|INACTIVE_3D|INACTIVE_7D` — Live `{ userCount, pushDeviceCount }` preview before sending.
- `POST /api/admin/broadcasts` — Create campaign, batch-insert notifications (chunks of 500), and post-commit send FCM multicast pushes (chunks of 500), updating delivery metrics.
- `POST /api/admin/reminders/dispatch` — Atomically claim and dispatch due unnotified care reminders.

---

## 4. Environment Variables

| Variable | Package | Purpose |
|---|---|---|
| `ADMIN_EMAILS` | `petdesk/api` | Comma-separated emails authorized for `/api/admin/*` and Admin Broadcast Studio |
| `ADMIN_API_KEY` | `petdesk/api` | Optional secret for `x-admin-key` cron/CLI calls |
| `ENABLE_REMINDER_SCHEDULER` | `petdesk/api` | `"true"` / `"false"` toggle for built-in 60s due-reminder poller |
| `REMINDER_POLL_INTERVAL_MS` | `petdesk/api` | Poll cadence in ms (default `60000`) |
| `VITE_FIREBASE_VAPID_KEY` | `petdesk/web` | Firebase Web Push VAPID public key from Firebase Console |
