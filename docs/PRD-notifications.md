# PetDesk — Notifications, PWA Push & Manual Broadcasts (PRD)

> **Version:** 2.1 (Retention & Re-engagement Expansion)  
> **Status:** Approved for Implementation  
> **Target Audience:** Pet Parents (Malaysia & SEA) & PetDesk Admin Team  
> **Platforms:** Mobile-first PWA (Android Chrome, iOS 16.4+ Safari Home Screen PWA, Desktop Web)

---

## 1. Problem Statement & Product Goals

PetDesk is currently a web application rather than an App Store / Play Store binary. Once a pet parent finishes onboarding or posts a question, there is no pull-back loop to bring them back to the app when:
- Another pet parent comments on or replies to their community post.
- Someone starts following them.
- One of their scheduled pet care reminders becomes due.
- The PetDesk team has **manual news, promotions, partner deals, or free gift giveaways** to announce.

### Goals
1. **Phone Home Screen Presence (Without Native App Stores):** Turn `@petdesk/web` into an installable **Progressive Web App (PWA)** with a branded home-screen icon, standalone full-screen experience, and unread badge count.
2. **Lock-Screen Push Notifications:** Deliver real OS-level push notifications on Android Chrome, Desktop browsers, and iOS 16.4+ Home Screen PWAs using **Firebase Cloud Messaging (FCM)** — reusing PetDesk's existing Firebase stack.
3. **100% Reach via In-App Notification Center:** Guarantee every user sees all alerts inside a dedicated **Notification Bell & Drawer**, even if they decline browser push or browse from mobile Safari without installing the PWA yet.
4. **High-Conversion Onboarding Prompt:** Immediately after sign-up/onboarding, create a warm **Welcome notification** and display a non-intrusive soft-prompt sheet tailored to the user's device (including a visual 2-step **Add to Home Screen** guide for iPhone users).
5. **Founder/Admin Manual Broadcast Studio:** Provide a secure admin UI + API endpoint to compose, preview, self-test, and manually blast **Promotions, Gifts, Deals, and News** to opted-in users (both in-app and via lock-screen push), with delivery stats and campaign history.

### Non-Goals (Explicitly Deferred)
- Native iOS WidgetKit / Android Glance live home-screen widgets (requires a native App Store / Play Store wrapper such as Capacitor in a later phase).
- Transactional email blasts (Resend/Brevo) and WhatsApp Cloud API templates (documented as Phase 3B fallback extensions).
- Granular per-post mute controls or rich segmented cohorts (e.g., Dog-only vs. Cat-only targeting — future Phase 3 enhancement).

---

## 2. User Journeys & Functional Requirements

### 2.1 Post-Onboarding Welcome & Push Activation
1. When a brand-new user completes Google Sign-In (`POST /api/auth/sync` creates their `User` row), PetDesk automatically inserts a `WELCOME` notification introducing Community, Care Reminders, and exclusive Deals.
2. On the user's feed, if push permission has not yet been granted and the soft-prompt has not been recently dismissed, a warm mobile-first **Enable Phone Alerts** bottom sheet slides up:
   - **Android Chrome / Desktop / Installed iOS PWA:** Explains the benefits (*post replies, care reminders, pet deals & gifts*) and provides a primary **"Turn On Phone Alerts"** CTA that requests browser permission and registers their device token.
   - **iOS Safari (not yet added to Home Screen):** Automatically detects iOS browser mode and displays a 2-step guide: *Tap Share → Tap "Add to Home Screen" → Reopen PetDesk from your Home Screen to enable lock-screen alerts*.
3. Users can also enable or manage phone alerts anytime from the **Notification Drawer** or **Profile → Notification Settings**.

### 2.2 Automated Event Notifications

| Event | Trigger | Recipient | Notification Copy Example | Deep Link |
|---|---|---|---|---|
| **Welcome** | First-time user signup | New user | *"Welcome to PetDesk Malaysia! 🐾"* | `/feed` |
| **Post Comment** | User comments on a post | Post author (if not self) | *"Sarah commented on your post"* + snippet | `/posts/:postId` |
| **Comment Reply** | User replies to a comment | Replied-to user & post author (deduped, never self) | *"Alex replied to your comment"* + snippet | `/posts/:postId` |
| **New Follower** | User follows another pet parent | Target user | *"Maya started following you"* | `/users/:actorId` |
| **Care Reminder Due** | Scheduled check finds unnotified due `Reminder` | Reminder owner | *"Reminder: Milo's Heartworm Chew"* | `/calendar` |

### 2.3 In-App Notification Center (Bell & Drawer)
- Accessible from the top bar on mobile (`/feed`) and left navigation sidebar on desktop (`>=768px`), displaying an unread pill badge (`1..99+`).
- Opens a smooth slide-up sheet on mobile / drawer on desktop listing cursor-paginated notifications with:
  - Category icon & warm brand accent (Community reply, Follower, Care Reminder, Promo/Gift/Deal/News).
  - Unread indicator dot, relative timestamp, title, body preview, and optional promo thumbnail.
  - Tapping a notification marks it read and navigates directly to `targetUrl`.
  - **"Mark all read"** button and quick access to **Notification Preferences**.
- Syncs unread count to the PWA Home Screen icon badge via `navigator.setAppBadge(unreadCount)` where supported.

### 2.4 User Notification Preferences
Users can toggle four independent preferences in **Profile → Notification Settings** (all enabled by default on signup):
- **Comments & Replies** (`notifyReplies`)
- **New Followers** (`notifyFollows`)
- **Care Reminders** (`notifyReminders`)
- **Promotions, Gifts & Deals** (`notifyPromotions`) — users who toggle this off are automatically excluded from manual promotional broadcasts.

### 2.5 Manual Admin Broadcast Studio (Promotions, Gifts, Deals & News)
Authorized PetDesk admins (configured via `ADMIN_EMAILS` or `ADMIN_API_KEY`) gain access to `/admin/broadcasts`:
- **Compose Form:**
  - Category selector: `PROMO` (Promotion), `GIFT` (Free Gift / Giveaway), `DEAL` (Partner Deal), `NEWS` (Announcement).
  - Title (max 80 chars) & Message Body (max 240 chars).
  - Target URL (internal route like `/feed`, `/calendar`, `/posts/:id`, or safe `https://` deal link).
  - Optional banner/thumbnail image URL.
  - Audience mode:
    - **`TEST_SELF`** — sends only to the admin's own account & devices to verify lock-screen appearance before blasting.
    - **`ALL_OPTED_IN`** — sends to all users with `notifyPromotions = true`.
- **Live Phone Lock-Screen Preview:** Shows how the notification banner will appear on a mobile screen while typing.
- **Delivery Summary & Campaign History:** Displays past manual broadcasts with timestamps, category badge, recipient count, and push sent/failed counts.

---

## 3. Success Metrics

- **PWA Install & Push Opt-In Rate:** % of onboarded users who register at least one active `PushDevice` token.
- **Reply Return Rate:** % of `POST_COMMENT` / `COMMENT_REPLY` notifications clicked within 24 hours.
- **Broadcast Open Rate:** % of `BroadcastCampaign` notifications read (`readAt IS NOT NULL`) within 48 hours of sending.

---

## 4. Phased Implementation Plan

1. **Phase A (Data & Core API):** Prisma schema (`Notification`, `PushDevice`, `BroadcastCampaign`, user preferences, reminder `notifiedAt`), notification dispatch service, FCM Admin integration, event hooks (signup, comments, replies, follows), admin broadcast & reminder dispatch endpoints.
2. **Phase B (PWA & Web Push):** Web App Manifest, branded icons, standalone Service Worker (`/petdesk-sw.js`) for background push + click deep-linking + app badging, and FCM Web SDK foreground/token helper.
3. **Phase C (Frontend UX & Admin Studio):** Notification Bell & Drawer, Onboarding Push & iOS Add-to-Home-Screen sheet, Profile Notification Preferences, and Admin Broadcast Studio (`/admin/broadcasts`).
4. **Phase D (Verification):** Unit tests, real-Postgres integration tests, lint, typecheck, and production build checks.
