# PetDesk — Notifications, PWA Push & Manual Broadcasts (PRD)

> **Version:** 2.2 (Approved Implementation Spec)  
> **Status:** Approved  
> **Target Audience:** Pet Parents (Malaysia & SEA) & PetDesk Admin Team  
> **Platforms:** Mobile-first PWA (Android Chrome, iOS 16.4+ Safari Home Screen PWA, Desktop Web)

---

## 1. Problem Statement & Product Goals

PetDesk is currently a web application rather than an App Store / Play Store binary. Once a pet parent finishes onboarding or interacts with the community, there is no pull-back loop to bring them back when:
- Another pet parent likes, comments on, or replies to their post or comment.
- Someone starts following them.
- One of their scheduled pet care reminders becomes due.
- The PetDesk team has **manual news, promotions, partner deals, or free gift giveaways** to announce.

### Goals (In Scope)
1. **Phone Home Screen Presence (Without Native App Stores):** Turn `@petdesk/web` into an installable **Progressive Web App (PWA)** with branded home-screen icons, standalone full-screen experience, and unread icon badge (`navigator.setAppBadge`).
2. **Actionable Android & iPhone "Add to Home Screen" Guide:**
   - **Android Chrome:** Capture `beforeinstallprompt` to offer a genuine 1-tap **"Add PetDesk to Home Screen"** button, with clear Chrome menu fallback steps if the browser suppresses the native prompt.
   - **iPhone Safari (non-standalone):** Detect iOS browser mode and show clear 3-step visual instructions (*Tap Share → Tap "Add to Home Screen" → Open PetDesk from Home Screen → Enable Phone Alerts*).
3. **Lock-Screen Push Notifications (FCM):** Deliver real OS-level push notifications on Android Chrome, Desktop browsers, and iOS 16.4+ Home Screen PWAs using **Firebase Cloud Messaging (FCM)** — reusing PetDesk's existing Firebase project with zero extra paid services.
4. **100% Reach via In-App Notification Center:** Guarantee every user sees all alerts inside a dedicated **Notification Bell & Drawer**, even before enabling browser push.
5. **Actor-Named Automated Engagement & Care Alerts:** Clearly name **who** liked, commented, replied, or followed (e.g., *"Sarah liked your post"*, *"Alex replied to your comment"*), plus automated due pet care reminders.
6. **Founder/Admin Manual Broadcast Studio (`/admin/broadcasts`):** Compose, live-preview on a mock phone banner, self-test (`TEST_SELF`), and manually send **Promotions, Gifts, Deals, and News** to `ALL_OPTED_IN`, `INACTIVE_3D`, or `INACTIVE_7D` users with live reach counts and campaign delivery history.

### Non-Goals (Deferred)
- Transactional email fallback (Resend/Brevo) and WhatsApp Cloud API templates (Phase 3B extension).
- Native iOS WidgetKit / Android Glance live home-screen widgets (requires native App Store / Play Store wrapper such as Capacitor in a later phase).

---

## 2. User Journeys & Functional Requirements

### 2.1 Post-Onboarding Welcome & Home-Screen / Push Activation
1. When a brand-new user completes Google Sign-In (`POST /api/auth/sync` creates their `User` row), PetDesk automatically inserts one `WELCOME` notification introducing Community, Care Reminders, and exclusive Deals.
2. **Shown once right after sign-up / onboarding** on first Feed visit (stored via dismissal state so it does not repeatedly nag), a smooth slide-up bottom sheet guides the user to:
   - Add PetDesk to their **Android** or **iPhone** Home Screen.
   - Tap **"Turn On Phone Alerts"** to grant browser notification permission and register their FCM token.
3. Users can re-open the Home Screen & Phone Alerts setup guide anytime from the **Notification Drawer** or **Profile → Notification Settings**.

### 2.2 Automated Event Notifications

| Event | Type | Recipient | Example Copy (Names Actor) | Deep Link |
|---|---|---|---|---|
| **Welcome** | `WELCOME` | New user (once) | *"Welcome to PetDesk Malaysia! 🐾"* | `/feed` |
| **Post Like** | `POST_LIKE` | Post author (never self, deduped on rapid toggles) | *"Sarah liked your post"* + snippet | `/posts/:postId` |
| **Comment Like** | `COMMENT_LIKE` | Comment author (never self, deduped on rapid toggles) | *"Sarah liked your comment"* + snippet | `/posts/:postId` |
| **Post Comment** | `POST_COMMENT` | Post author (never self) | *"Alex commented on your post"* + snippet | `/posts/:postId` |
| **Comment Reply** | `COMMENT_REPLY` | Replied-to user & post author (deduped, never self) | *"Alex replied to your comment"* + snippet | `/posts/:postId` |
| **New Follower** | `NEW_FOLLOWER` | Followed user (deduped on rapid toggles) | *"Maya started following you"* | `/users/:actorId` |
| **Care Reminder Due** | `REMINDER_DUE` | Reminder owner (idempotent via `notifiedAt`) | *"Reminder: Milo's Heartworm Chew"* | `/calendar` |

### 2.3 In-App Notification Center (Bell & Drawer)
- Accessible from the Feed header on mobile and left navigation sidebar on desktop (`>=768px`), displaying an unread pill badge (`1..99+`).
- Opens a GPU-composited slide-up sheet on mobile / right drawer on desktop showing cursor-paginated notifications with actor avatar or category badge, unread dot, relative timestamp, title, body, and optional promo thumbnail.
- Tapping an item marks it read and navigates directly to `targetUrl`.
- Supports **"Mark all read"** and syncs unread counts to `navigator.setAppBadge(unreadCount)`.

### 2.4 User Notification Preferences
Users can independently toggle five preferences in **Profile → Notification Settings** (all enabled by default):
- **Comments & Replies** (`notifyReplies`)
- **Likes** (`notifyLikes`)
- **New Followers** (`notifyFollows`)
- **Care Reminders** (`notifyReminders`)
- **Promotions, Gifts & Deals** (`notifyPromotions`)

### 2.5 Manual Admin Broadcast Studio (`/admin/broadcasts`)
Authorized PetDesk admins (`ADMIN_EMAILS` or `ADMIN_API_KEY`) gain access to `/admin/broadcasts`:
- **Categories:** `PROMO` (Promotion), `GIFT` (Free Gift / Giveaway), `DEAL` (Partner Deal), `NEWS` (Announcement).
- **Live Phone Lock-Screen Preview** + In-App Notification preview updating as the admin types.
- **Audience Selector with Live Reach Count:**
  - `TEST_SELF` — sends only to the admin's account & phones first.
  - `ALL_OPTED_IN` — all users with `notifyPromotions = true`.
  - `INACTIVE_3D` — opted-in users inactive for 3+ days.
  - `INACTIVE_7D` — opted-in users inactive for 7+ days.
- **Campaign History:** Displays sent broadcasts with recipient counts and push sent/failed metrics.

---

## 3. Success Metrics

- **Home Screen Install & Push Opt-In Rate:** % of onboarded users who register at least one active `PushDevice` token.
- **Engagement Return Rate:** % of `POST_COMMENT`, `COMMENT_REPLY`, and `POST_LIKE` notifications clicked within 24 hours.
- **Broadcast Re-engagement Rate:** % of `INACTIVE_3D` / `INACTIVE_7D` broadcast recipients who return and read the announcement within 48 hours.
