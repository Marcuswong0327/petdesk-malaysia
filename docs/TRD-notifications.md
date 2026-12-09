# PetDesk — Notifications, PWA Push & Manual Broadcasts (TRD)

> **Version:** 2.1  
> **Status:** Approved for Implementation  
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
    Cron["Scheduler (Railway Cron / Upstash QStash)"]

    Web -->|"1. Register FCM Token"| API
    Web -->|"2. Poll/Fetch Inbox & Prefs"| API
    Web -->|"3. Admin Compose Broadcast"| API
    API -->|"Write Notification & Campaign Rows (ACID)"| Neon
    API -->|"Post-Commit Multicast Push (<=500/batch)"| FCM
    Cron -->|"POST /api/admin/reminders/dispatch"| API
    FCM -->|"Background Push Payload"| SW
    SW -->|"showNotification + setAppBadge + Click Deep-Link"| Web
```

### Key Architectural Decisions
1. **Reuse Firebase Cloud Messaging (FCM):** `@petdesk/web` already bundles `firebase` v11 and `@petdesk/api` already bundles `firebase-admin` v13. Using FCM avoids extra vendor lock-in and future-proofs the backend when wrapping PetDesk into a native iOS/Android app later.
2. **Zero-Config-Leak Service Worker (`/petdesk-sw.js`):** Instead of importing legacy Firebase compat scripts from external CDNs or hardcoding API keys inside `public/`, the Service Worker handles standard W3C `push` and `notificationclick` events directly. FCM delivers standard Web Push JSON payloads to the registered service worker obtained via `getToken(messaging, { vapidKey, serviceWorkerRegistration })`.
3. **Strict ACID & Non-Blocking Push Dispatch (`AGENTS.md` Section 2.3):**
   - Never invoke `firebase-admin` Messaging HTTP calls inside `prisma.$transaction`.
   - Persist `Notification` rows atomically (inside or alongside the domain write), commit the DB transaction, and dispatch FCM multicast pushes **after** commit.
   - Automatically prune stale/revoked device tokens whenever FCM returns `messaging/registration-token-not-registered` or `messaging/invalid-registration-token`.
4. **Admin Authorization Without Bloat:**
   - Environment variables `ADMIN_EMAILS` (comma-separated lowercase emails) and optional `ADMIN_API_KEY` (for cron/CLI automation).
   - `requireAdmin` middleware allows either (a) a valid `x-admin-key` header matching `ADMIN_API_KEY`, or (b) an authenticated user whose verified email is listed in `ADMIN_EMAILS` (or `DEV_AUTH_BYPASS=true` with `x-dev-admin: true` strictly outside production).

---

## 2. Database Schema Changes (`petdesk/api/prisma/schema.prisma`)

### 2.1 Additions to `User`
- `notifyReplies Boolean @default(true) @map("notify_replies")`
- `notifyFollows Boolean @default(true) @map("notify_follows")`
- `notifyReminders Boolean @default(true) @map("notify_reminders")`
- `notifyPromotions Boolean @default(true) @map("notify_promotions")`
- `lastActiveAt DateTime? @map("last_active_at")`

### 2.2 Addition to `Reminder`
- `notifiedAt DateTime? @map("notified_at")` — guarantees idempotent reminder push dispatch.
- Partial SQL index in migration:
  ```sql
  CREATE INDEX "reminders_due_unnotified_idx"
    ON "reminders" ("due_at")
    WHERE "completed_at" IS NULL AND "deleted_at" IS NULL AND "notified_at" IS NULL;
  ```

### 2.3 New Table: `notifications`
| Column | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | Primary key |
| `user_id` | `String` | FK → `users.id` (`ON DELETE CASCADE`) |
| `actor_id` | `String?` | Optional FK → `users.id` (`ON DELETE SET NULL`) |
| `broadcast_id` | `String?` | Optional FK → `broadcast_campaigns.id` (`ON DELETE SET NULL`) |
| `type` | `String` | `WELCOME`, `POST_COMMENT`, `COMMENT_REPLY`, `NEW_FOLLOWER`, `REMINDER_DUE`, `PROMO`, `GIFT`, `DEAL`, `NEWS` |
| `title` | `String` | Short notification heading |
| `body` | `String` | Preview body text |
| `target_url` | `String @default("/feed")` | Deep link opened on tap |
| `image_url` | `String?` | Optional promotional thumbnail |
| `read_at` | `DateTime?` | `NULL` = unread |
| `created_at` | `DateTime @default(now())` | Creation timestamp |

**Indexes:**
- `@@index([userId, createdAt(sort: Desc), id(sort: Desc)])` — cursor-paginated inbox.
- `@@index([userId, readAt])` — fast unread badge count & mark-all-read updates.
- `@@index([broadcastId])` — campaign lookup / read analytics.

### 2.4 New Table: `push_devices`
| Column | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | Primary key |
| `user_id` | `String` | FK → `users.id` (`ON DELETE CASCADE`) |
| `token` | `String @unique` | FCM registration token |
| `platform` | `String @default("web")` | `web-ios`, `web-android`, `web-desktop`, `web` |
| `user_agent` | `String?` | Truncated browser info for debugging |
| `last_seen_at` | `DateTime @default(now())` | Updated on upsert |
| `created_at` | `DateTime @default(now())` | Initial registration |

**Indexes:** `@@index([userId])`, `@unique` on `token`.

### 2.5 New Table: `broadcast_campaigns`
| Column | Type | Notes |
|---|---|---|
| `id` | `String @id @default(cuid())` | Primary key |
| `created_by_id` | `String` | FK → `users.id` (`ON DELETE CASCADE`) |
| `category` | `String @default("NEWS")` | `PROMO`, `GIFT`, `DEAL`, `NEWS` |
| `title` | `String` | Campaign push title |
| `body` | `String` | Campaign message body |
| `target_url` | `String @default("/feed")` | Safe internal path or `https://` URL |
| `image_url` | `String?` | Optional promo image |
| `audience` | `String @default("ALL_OPTED_IN")` | `ALL_OPTED_IN` or `TEST_SELF` |
| `recipient_count` | `Int @default(0)` | In-app notifications created |
| `push_attempted_count` | `Int @default(0)` | Registered tokens targeted |
| `push_sent_count` | `Int @default(0)` | Confirmed FCM deliveries |
| `push_failed_count` | `Int @default(0)` | Failed/stale FCM deliveries |
| `created_at` | `DateTime @default(now())` | Sent timestamp |

**Indexes:** `@@index([createdAt(sort: Desc), id(sort: Desc)])`.

---

## 3. REST API Contract (`petdesk/api`)

### 3.1 User Notification & Push Endpoints (Protected via `requireAuth`)
- `GET /api/notifications?cursor=&limit=20` — Cursor-paginated inbox + `unreadCount`.
- `GET /api/notifications/unread-count` — Lightweight `{ unreadCount }` endpoint for badge polling.
- `POST /api/notifications/:notificationId/read` — Mark a single notification as read (idempotent, scoped to `req.user.id`).
- `POST /api/notifications/read-all` — Mark all unread notifications for `req.user.id` as read.
- `GET /api/notifications/preferences` — Current user's notification toggles + registered push device count.
- `PATCH /api/notifications/preferences` — Update `notifyReplies`, `notifyFollows`, `notifyReminders`, `notifyPromotions`.
- `POST /api/notifications/devices` — Upsert FCM token (`{ token, platform, userAgent }`), reassigning token ownership if a shared device switches accounts.
- `DELETE /api/notifications/devices` — Remove FCM token on sign-out or opt-out (`{ token }`).

### 3.2 Admin Broadcast & Scheduler Endpoints (Protected via `requireAdmin`)
- `GET /api/admin/broadcasts?cursor=&limit=20` — List past manual broadcast campaigns with delivery stats.
- `POST /api/admin/broadcasts` — Create and dispatch a manual announcement (`category`, `title`, `body`, `targetUrl`, `imageUrl?`, `audience: 'ALL_OPTED_IN' | 'TEST_SELF'`).
  1. Validates `targetUrl` (must start with `/` or `https://` — rejects `javascript:` / `data:` URLs).
  2. Creates `BroadcastCampaign` and batch-inserts `Notification` rows (`createMany` in chunks of 500) inside a transaction for all targeted users (`notifyPromotions = true` for `ALL_OPTED_IN`, or `[req.user.id]` for `TEST_SELF`).
  3. **Post-commit:** Loads `PushDevice` tokens for those user IDs in batches of 500, sends FCM multicast pushes, deletes invalid tokens, and updates `pushAttemptedCount` / `pushSentCount` / `pushFailedCount` on the campaign.
- `POST /api/admin/reminders/dispatch` — Idempotent cron endpoint (also callable with `x-admin-key` from Railway Cron / Upstash QStash). Finds up to 200 due unnotified reminders (`dueAt <= now`, `completedAt IS NULL`, `deletedAt IS NULL`, `notifiedAt IS NULL`), marks `notifiedAt = now` and inserts `REMINDER_DUE` notifications atomically, then sends FCM pushes post-commit.

---

## 4. Environment Variables

### Backend (`petdesk/api/.env`)
- `ADMIN_EMAILS` — Comma-separated admin emails allowed to access `/api/admin/*` and see the Admin Broadcast Studio (e.g., `founder@petdesk.my`).
- `ADMIN_API_KEY` — Optional secret token for `x-admin-key` automated cron/CLI triggers (e.g., reminder dispatch).
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` — Existing service account used by `firebase-admin/messaging` (`getMessaging(app).sendEachForMulticast(...)`).

### Frontend (`petdesk/web/.env`)
- `VITE_FIREBASE_VAPID_KEY` — Firebase Console → Project Settings → Cloud Messaging → Web Push certificates key pair.

---

## 5. Frontend Architecture (`petdesk/web`)

1. **PWA Manifest & Icons:**
   - `public/manifest.webmanifest` + PNG icons (`192x192`, `512x512`, `180x180` Apple touch icon).
   - Linked in `petdesk/web/index.html` with `theme-color: #F5842B` and Apple Web App meta tags.
2. **Service Worker (`public/petdesk-sw.js`):**
   - `push` event parses JSON payload, calls `self.registration.showNotification(...)` with PetDesk icon, badge, tag, and `data.url`, and updates app badge count if provided.
   - `notificationclick` closes the notification, focuses an existing PetDesk tab and navigates it, or opens a new window to `targetUrl`.
3. **Client Push Helper (`src/lib/pushNotifications.ts`):**
   - Detects browser capabilities (`isPushSupported`, `isIOSDevice`, `isStandalonePwa`, current `Notification.permission`).
   - Registers `/petdesk-sw.js`, requests permission, retrieves FCM token via `firebase/messaging`, registers it with `POST /api/notifications/devices`, and listens for foreground `onMessage` events.
4. **UI Components (adhering to `AGENTS.md` Sections 4 & 5 and `mobile-motion-ux`):**
   - `NotificationBellButton` + `NotificationDrawer` (GPU-composited `.motion-sheet-enter`/`.motion-sheet-exit`, `.motion-press`).
   - `PushOnboardingSheet` — post-onboarding soft prompt with Android/Desktop 1-tap enable and iOS 2-step "Add to Home Screen" guide.
   - `NotificationSettingsCard` inside `ProfilePage` (device status + 4 preference toggles).
   - `AdminBroadcastPage` (`/admin/broadcasts`) — visible only when `user.isAdmin === true`, featuring composer, live phone banner preview, `TEST_SELF` / `ALL_OPTED_IN` send modes, and campaign history.

---

## 6. Testing & Verification Plan

- **Unit tests (`pnpm test`):**
  - `notificationRules.spec.ts`: target URL sanitization, admin email parsing, comment/reply recipient deduplication, broadcast payload validation, FCM batch chunking & stale-token detection.
  - `pushPlatform.spec.ts` (web): iOS Safari vs. Standalone PWA vs. Android Chrome detection logic.
- **Integration tests (`petdesk/api/test/notifications.integration.spec.ts`):**
  - Real Postgres 16 container tests verifying:
    - First-time `/api/auth/sync` creates `WELCOME` notification exactly once.
    - Commenting & replying creates notifications for post author & replied-to user (never self, respects `notifyReplies = false`).
    - Following creates `NEW_FOLLOWER` notification (respects `notifyFollows = false`).
    - Mark-read, mark-all-read, cursor pagination, and `unreadCount`.
    - Push device token upsert, account transfer, and removal.
    - Admin broadcast (`TEST_SELF` vs `ALL_OPTED_IN` honoring `notifyPromotions = false`), campaign audit stats, and non-admin `403` guard.
    - Due reminder dispatch idempotency (`notifiedAt` prevents duplicate alerts).
