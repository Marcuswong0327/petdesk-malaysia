# PetDesk — Product Requirements Document (PRD)

> **Version:** 2.0 (B2C Consumer Pivot)  
> **Status:** Approved  
> **Target Audience:** Pet Parents (Malaysia & SEA, English-only)  
> **Platforms:** Mobile-first Responsive Web App (optimized for both mobile browsers and desktop web)

---

## 1. Executive Summary & Pivot Rationale

PetDesk is pivoting from a clinic/B2B-oriented appointment & provider prototype into a **consumer-first (B2C) Pet Parents Community & Personal Pet Care Hub**.

In **Phase 1 (MVP Rebuild)**, we strip away legacy B2B modules (Providers directory, Clinic Appointments, legacy phone auth, and clinic messages) and rebuild around:
1. **Frictionless Onboarding:** One-click Google Sign-In via Firebase Auth.
2. **Community-First Home Experience:** Immediate entry into a pet-parent community feed topped with a compact personal dashboard card.
3. **Rich Community Interaction:** Posting text + photos, threaded Q&A comments (with 1-level nested replies), likes, collections (stars), and author follows.
4. **Future Care Hub Foundation:** A 5-slot navigation architecture showcasing a frontend-first **Quick Log / Schedule Reminder** action sheet (19 pet-care categories) plus placeholder tabs for **Calendar** and **Monthly Growth Gallery** so the UX scales seamlessly into Phase 2+.

---

## 2. Goals & Non-Goals

### Phase 1 Goals (In Scope)
- **One-Click Auth:** Google Sign-In / Sign-Up via Firebase Auth; automatic profile provisioning (display name + avatar from Google).
- **Compact Personal Dashboard Card:** Top-of-feed personal card showing greeting, user stats (My Posts, Saved/Collected, Following), and quick entry into community/care features.
- **Community Feed (Interface 1):** Browse all posts or posts from followed users, search posts by keyword, create new posts (text + photos only), view like and comment counts.
- **Post Detail & Threaded Q&A (Interface 2):** View full post & photo gallery, follow/unfollow the author, post top-level comments and nested replies, like posts & comments, star/collect posts, and view live counts.
- **Frontend-First Quick Reminder Sheet (`+` Center Tab):** Interactive bottom sheet / modal allowing users to preview scheduling a **One-off** or **Repeating** reminder across 19 pet-care log categories.
- **Profile & Collections:** View own posts, saved/collected posts, following/follower counts, basic profile editing (display name, bio), and Sign Out.
- **Responsive Mobile + Desktop Web UI:** Mobile-first bottom tab bar (`<768px`) that cleanly adapts to a left navigation sidebar + centered feed layout on desktop (`>=768px`).

### Phase 1 Non-Goals (Explicitly Deferred)
- Video uploads or audio messages (Phase 1 media is **photos only**).
- Legacy B2B features: Vet/Groomer/Boarder provider directory, Google Maps clinic embeds, clinic appointment booking, clinic inbox.
- Backend persistence for Calendar, Monthly Photo Growth Gallery, Weight Tracking charts, and Reminder push notifications (documented in Phase 2+ Roadmap).
- Multi-language localization (English-only in Phase 1; UI strings structured cleanly for future localization).

---

## 3. Visual Theme & Design System (Warm Pet Brand Palette)

- **Color Palette (`petdesk/web/src/styles/tokens.css`):**

| Token | Hex / Value | Usage |
|---|---|---|
| `--color-primary` | `#F5842B` | Primary Tangerine Orange — CTAs, Follow pill, active nav highlight, center `+` FAB, highlighted user greeting name |
| `--color-cream` / `--color-cream-soft` | `#F1D5B6` / `#F9EDE0` | Warm Peach Cream — Paw emblem tint, stat wells, warm surface highlights, comment prompt bar |
| `--color-secondary` | `#66C5BD` | Playful Mint Teal — Active filter pills (`All Posts` / `Following`, `My Posts` / `Saved`), care accents, secondary buttons |
| `--color-accent` / `--color-accent-dark` | `#F6CE5B` / `#C99214` | Sunny Marigold Yellow — Star / Collection filled icon, Saved stats, Growth Gallery badges |
| `--color-bg` | `#FDF8F2` | Whisper-warm cream canvas harmonizing with `#F1D5B6` |
| `--color-surface` | `#FFFFFF` | Post cards, Dashboard card, modals, bottom nav bar |
| `--color-text` | `#3B2F2F` | Warm espresso charcoal primary headings & body copy |
| `--color-text-muted` / `--color-text-soft` | `#8A796E` / `#63544B` | Timestamps, secondary labels, inactive tabs |
| `--color-border` / `--color-divider` | `#E7CEB3` / `#F2E5D7` | Warm peach-sand outlines & card dividers |
| `--color-like` | `#E85D75` | Active Heart Like icon & count |

- **Typography & Shape Language:**
  - **Font 1 (Headings):** `Ginora Sans` (with geometric rounded `Fredoka` + `Poppins` Google Fonts fallback), including the two-tone dashboard greeting (*"Hey, `<Name>`"* with `<Name>` in `#F5842B`).
  - **Font 2 (Body & UI):** `Poppins` (Regular 400 / Medium 500 / SemiBold 600 / Bold 700).
  - **Radii:** `16px` for cards, `24px` pill radius for buttons, inputs, and filter chips, plus an elevated circular center `+` button in the mobile bottom bar.

---

## 4. User Journey & Functional Requirements

### 4.1 Authentication (Google One-Click)
1. Landing on `/login` shows a clean PetDesk screen with a prominent **"Continue with Google"** button.
2. Firebase Auth executes Google OAuth; the frontend sends the Firebase ID token to `POST /api/auth/sync` to upsert the user in Neon Postgres and routes directly to `/feed`.
3. Returning authenticated users skip `/login` automatically.

### 4.2 Navigation Architecture (5-Slot Bar)

| Slot | Label | Phase 1 Behavior |
|---|---|---|
| **1** | **Community** | **Full MVP** — Default landing screen with Dashboard Card + Community Feed |
| **2** | **Calendar** | **Phase 2 Preview** — Vaccine & Care Calendar roadmap preview |
| **3 (Center)** | **`+` Action** | **Frontend-First Modal** — Opens *Schedule a Reminder* sheet (One-off / Repeating + 19 care-log icons) |
| **4** | **Gallery** | **Phase 2 Preview** — Monthly Pet Growth Gallery preview ("Watch them grow, month by month") |
| **5** | **Profile** | **Full MVP** — Profile header, *My Posts* & *Saved (Starred)* tabs, Following/Followers, Settings & Sign Out |

### 4.3 Interface 1 — Community Feed (`/feed`)
- Top bar with Search toggle/input, Brand Title, and Create Post button.
- Compact Personal Dashboard Card at top (greeting, Posts / Saved / Following counts, quick CTAs).
- `All` | `Following` filter tabs + cursor-paginated feed cards (avatar, username, timestamp, text, photo grid — photos only, heart like count, comment count).
- Clicking a post navigates to Interface 2 (`/posts/:postId`).

### 4.4 Interface 2 — Post Detail & Threaded Q&A (`/posts/:postId`)
- Sticky top header: Back (`<`), author avatar, username, timestamp, `Follow` / `Following` button (if not current user), `...` menu.
- Full post content + tap-to-zoom photo gallery.
- `Replies <commentCount>` section with inline prompt bar, top-level comments, comment likes, and expandable 1-level nested replies ("View N more replies").
- Sticky bottom action bar: comment/reply input + Heart Like + Star Collect + Comment count.

### 4.5 Center `+` Quick Action — Schedule a Reminder Sheet (Frontend-First)
- Segmented toggle: **`One-off`** | **`Repeating`**.
- 19 care-log category icons: **Deworming, Medication, Bath, Flea, Food, Appointment, Feces, Treatment, Tick, Vomit, Urine, Surgery, Grooming, Walk, Behaviour, Nails, Sleep, Scar, New Type**.
- Tapping a category opens a clean schedule preview form (date/time, repeat interval, note).

---

## 5. Future Roadmap (Phase 2+)

| Phase | Feature | Description |
|---|---|---|
| **Phase 2A** | **My Pets & Weight Tracker** | Pet profiles and periodic weight logs with trend charts to spot early health issues. |
| **Phase 2B** | **Care Logs & Reminders Backend** | Persist all 19+ care categories with one-off/repeating schedules & notifications. |
| **Phase 2C** | **Monthly Pet Photo Gallery** | Multi-photo monthly timeline per pet to watch them grow, stored on Cloudflare R2. |
| **Phase 2D** | **Vaccine Calendar** | Interactive calendar overlaying vaccines, deworming cycles, and repeating reminders. |
| **Phase 3** | **Community Trust & Scale** | Moderation queue, push notifications, Redis write-behind counter batching. |
