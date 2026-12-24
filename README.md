# Abqi

Tutoring and training platform for learners, families, and teachers in Ethiopia. Built with **React 19**, **Vite**, **TanStack Router**, **shadcn/ui**, **Tailwind CSS**, and **Zustand**.

Abqi is a tutoring marketplace for Ethiopia, currently in **pilot**. Learners book lessons, parents manage child accounts and payments, teachers manage availability, and admins/owners run operations.

> **What is real vs preview (read before deploying or demoing):**
>
> - **Real (Abqi API):** auth — sign-up, email verification code, sign-in, password reset and sign-out run against the Express + MySQL API in `server/` (httpOnly session cookie, codes emailed via Resend). There is no Supabase Auth anymore and no demo/mock login.
> - **Real but legacy (Supabase data):** teacher directory, booking requests, children, reviews, live rooms, QR check-in still read/write Supabase tables until they are moved to `/api/*` endpoints — see [Legacy Supabase data features (TODO)](#legacy-supabase-data-features-todo). Teacher profiles show their verification status — only profiles with a **Verified** badge have completed Abqi checks; **Verification pending** means checks are not complete.
> - **Preview / not built yet:** in-app safety reporting (use help@abqi.et), receipt file upload (transaction reference only), teacher verification workflow, and several dashboard/admin surfaces that still use sample data. Landing-page teacher cards and stories are labelled samples/illustrative.
> - **Payments:** account details come from environment variables (see `.env.example`), never from source code. If they are unset, the UI says payments are not configured.
> - **Express API (`server/`):** this is now the production backend for auth (see [Deployment (Plesk)](#deployment-plesk)). Production mode (`NODE_ENV=production`) fails closed without a strong `JWT_SECRET`. Serve it over HTTPS on the same origin as the SPA so the session cookie stays first-party.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Design System](#design-system)
- [Project Structure](#project-structure)
- [Database Structures](#database-structures)
- [Routes](#routes)
- [Roles & Permissions](#roles--permissions)
- [Run Locally](#run-locally)
- [Deployment (Plesk)](#deployment-plesk)
- [Legacy Supabase data features (TODO)](#legacy-supabase-data-features-todo)
- [Product Roadmap](#product-roadmap)
- [License](#license)

---

## Features

- **Role-aware dashboards**: Learner, Parent, Teacher, and Admin views with shared shell (`AuthenticatedLayout`)
- **Parent workflow**: Manage child accounts (`/children`), view bookings (`/bookings`), payments (`/payments`), and progress (`/progress`)
- **Teacher marketplace**: Browse teachers (`/teachers`) with filters for subject, area, and format (online / in-person in Addis Ababa); each profile shows its verification status
- **Messages** (`/messages`): one private thread per match — learner (or parent) and teacher share price, first slot, class links and notes; admins get a read-only support view. Unread counts in the header, sidebar and mobile tab bar
- **Peer support** (`/support`): two separate circles — **students helping students** (questions, study buddies, tips that worked) and **teachers supporting teachers** (cover requests, mentoring, resources). Answers can be marked helpful and accepted by the author; helpful points build a small reputation. Ops can read both rooms and flag, hide or close anything
- **Review lifecycle**: learners rate a matched teacher after the lesson, the teacher replies publicly from `Reviews` on the needs page, and ops can flag or hide a review from the request board
- **Student needs** (`/needs`): the reverse marketplace — a learner posts what they want to learn (“a vocal teacher”, “grade 11 mechanics”, “guitar for a 10-year-old”), teachers read the board and approach with a price, a first slot and a plan, the learner accepts one, and the lesson is reviewed afterwards
- **Lessons**: Upcoming class links and past lesson notes, homework, attendance, and ratings (`/lessons`)
- **Bookings**: Full booking lifecycle — requested → accepted → payment → verification → confirmed → completed (`/bookings`)
- **Admin operations**: Overview, teachers, subjects & exams, bookings, payments, payouts, rides, reports, audit, users (`/admin/*`)
- **Teacher onboarding**: Six-step teacher application (account, application, documents, exam, admin review, availability) (`/onboarding`)
- **Settings**: Account, appearance, display, and notifications (`/settings/*`)
- **Supporting pages**: Earnings, schedule, requests, materials, chats, tasks, help center, apps
- **Light/dark themes**, RTL support, responsive layout, accessible shadcn/ui components
- **Global search** command palette
- **Mock database layer** (`src/lib/db.ts`) powering preview data for features not yet on the API

---

## Tech Stack

| Layer             | Technology                            |
| ----------------- | ------------------------------------- |
| **Framework**     | React 19 + Vite                       |
| **Routing**       | TanStack Router (file-based)          |
| **UI**            | shadcn/ui (Tailwind CSS + Radix UI)   |
| **Styling**       | Tailwind CSS                          |
| **State**         | Zustand (auth + notifications stores) |
| **Data fetching** | TanStack Query                        |
| **Forms**         | React Hook Form + Zod                 |
| **Icons**         | Lucide React, Tabler Icons (brand)    |
| **Charts**        | Recharts                              |
| **Type safety**   | TypeScript (strict)                   |
| **Lint/Format**   | ESLint + Prettier                     |
| **Tests**         | Vitest                                |
| **Backend / auth** | Express API (`server/`) + MySQL 8; httpOnly session cookie, Resend email codes |

## Design System

The interface follows one shared visual language — **“Paper & Ink”** — and every
screen is designed for both themes at once.

| Token                                | Light                | Dark                 | Used for                        |
| ------------------------------------ | -------------------- | -------------------- | ------------------------------- |
| `--background`                       | `#f4f1ea` warm paper | `#08080b` near-black | App canvas                      |
| `--card`                             | `#fffdf9`            | `#111116`            | Cards, sheets, popovers         |
| `--primary`                          | `#17161d` ink        | `#f2efe8` cream      | Pills, CTAs, active nav         |
| `--brand`                            | `#4a3df0`            | `#8c7bff`            | Links, charts, focus rings      |
| `--tint-*`                           | soft pastels         | deep pastel washes   | Stat tiles, course cards, notes |
| `--shadow-soft/card/float/pill/neon` | warm shadows         | inset + deep shadows | Elevation                       |

Highlights:

- **Display type** — `Bricolage Grotesque` for headings (`font-display`), `Figtree` for body text.
- **Pill geometry** — buttons, inputs, sidebar rows and tabs are fully rounded; cards sit at `1.5rem`.
- **Pastel tiles** — `bg-tint-peach | lilac | mint | butter | sky | blush` with `text-on-tint` and `text-on-tint-muted`, so the same markup is legible in both themes.
- **One-tap theme switch** — `ThemeToggle` in the sidebar footer, auth screen and landing nav; full control in `/settings/appearance`.
- **Generated brand art** — `public/images/brand/*.webp`: logo mark, auth artwork for both themes, hero learner, eight subject covers, three tutor portraits, a parent-and-child safety photo, the four role washes, empty state and PWA icons.
- **Mobile first** — dialogs and sheets become bottom sheets with a grab handle and `safe-area-inset` padding, the header and its buttons hit 44 px touch targets, the floating tab bar hides while the keyboard is open, inputs keep 16 px text (no iOS zoom), tables drop low-value columns and the landing page adds a thumb-reachable sticky CTA plus a bottom-sheet menu.
- **Landing interactions** — scroll-reveal blocks (`Reveal`), a subject ticker, an accordion FAQ and subject cards that deep-link to `/teachers?subject=…`. All animation respects `prefers-reduced-motion`.
- **Role page heroes** — `PageHero` frames **every** inner page with the generated
  wash art of its audience: `wash-learning`, `wash-family`, `wash-teaching`,
  `wash-operations`. Pass `art` to `PageHeader`/`AdminHeader` to opt in; the same
  band opens the dashboards, teachers, bookings, payments, admin, tasks, users and
  settings screens.
- **Ambient wash** — `app-veil` paints the soft brand/tint gradients behind the
  authenticated shell, so inner pages share the landing page's depth.

Shared building blocks live in `src/components/dashboard/` (`PageHero`,
`PageHeader`, `StatTile`, `ProgressRing`, `SubjectCard`, `LessonHero`, `NoteCard`,
`ListRow`) and are reused by every role's pages.

---

## Project Structure

```
src/
├── main.tsx                      # App entry (QueryClient + Router + providers)
├── routeTree.gen.ts              # TanStack Router generated route tree
├── lib/
│   ├── db.ts                     # Shared mock database layer + query helpers
│   ├── api-auth.ts               # Auth client for the Abqi API (/api/auth/*)
│   ├── auth-sync.ts              # Mirrors the API session into the auth store
│   ├── permissions.ts            # Role permission matrix (spec §2)
│   ├── cookies.ts                # Cookie helpers
│   ├── current-user.ts           # Current role helpers
│   └── utils.ts
├── stores/
│   ├── auth-store.ts             # Zustand auth state (cookies-backed)
│   └── notifications-store.ts    # Zustand notifications state
├── context/
│   ├── theme-provider.tsx        # Light/dark theme
│   ├── layout-provider.tsx       # Layout (collapsible/fixed)
│   ├── direction-provider.tsx    # RTL/LTR direction
│   ├── comfort-provider.tsx      # Comfort sizing
│   ├── font-provider.tsx         # Font selection
│   └── search-provider.tsx       # Global search
├── components/
│   ├── layout/                   # AppSidebar, Header, Main, NavGroup, etc.
│   ├── ui/                       # shadcn/ui components (RTL-customized)
│   ├── config-drawer.tsx         # Theme/layout/display settings drawer
│   ├── command-menu.tsx          # Global search
│   └── …
├── features/                     # Feature modules (one per domain)
│   ├── dashboard/                # role-based dashboards (parent, learner, teacher, admin)
│   ├── children/                 # parent-managed child accounts
│   ├── bookings/                 # booking lifecycle cards
│   ├── lessons/                  # upcoming + past lessons
│   ├── payments/                 # payment history
│   ├── progress/                 # subject progress
│   ├── teachers/                 # teacher search + profiles
│   ├── onboarding/               # 6-step teacher application
│   ├── admin/                    # admin operations (overview, subjects, etc.)
│   ├── earnings, schedule, requests, materials, chats, tasks, help-center, users, …
│   └── landing/                  # public landing page
├── routes/
│   ├── index.tsx                 # /  (landing)
│   ├── _authenticated/           # authenticated shell + all app routes
│   └── (auth)/, (errors)/        # auth + error pages
├── assets/                       # logos, brand icons, custom icons
└── styles/                       # index.css, theme.css
```

---

## Student Needs (reverse marketplace)

The directory answers “who teaches this?”. The needs board answers the other
half: “I want to learn X — who will teach _me_?”.

| Step | Who               | What happens                                                                                                                                                                 | Where                 |
| ---- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1    | Learner or parent | Posts a request: subject/skill, level, goal, format, area, budget per lesson, frequency and the times they can learn. `forName` names the child when a parent posts.         | `PostNeedDialog`      |
| 2    | Teacher           | Reads the open board (filtered to their subjects by default) and approaches with a price, their first free slot and a short plan. One live approach per teacher per request. | `ApproachDialog`      |
| 3    | Learner           | Compares the approaches (rating, price, slot, message), accepts one — the request turns `matched` and the other approaches are declined automatically.                       | `OffersDialog`        |
| 4    | Learner           | Marks the lesson completed, then reviews the teacher (1–5 stars + text).                                                                                                     | `ReviewDialog`        |
| 5    | Everyone          | The review joins the teacher's public profile, the teacher's `My approaches` tab tracks wins, and admins moderate the board.                                                 | `/teachers`, `/needs` |

**Roles** — one route, three views: learners and parents see their own requests
and the approaches they received; teachers see the board and their approaches;
admins and owners get the ops view (all requests, approach counts, match rate,
close/flag actions).

**Files** — `src/features/needs/{index,components,lib}.tsx`, state in
`src/stores/needs-store.ts` (cookie-persisted so the preview works offline),
route in `src/routes/_authenticated/needs/index.tsx`.

**API** — `GET/POST /api/needs`, `PATCH /api/needs/:id`,
`POST /api/needs/:id/offers`, `PATCH /api/needs/:id/offers/:offerId`,
`POST /api/needs/:id/reviews` (`server/src/routes/needs.ts`, tables
`learning_needs`, `need_offers`, `need_reviews`); `GET /api/threads/:threadId`
and `POST /api/threads/:needId/messages` (`server/src/routes/threads.ts`, table
`thread_messages`).

**Deep links** — `/needs?subject=Vocal%20%26%20singing` pre-fills the subject,
`/needs?need=need-2` opens that request, `/messages?thread=th-1` opens that
conversation (the landing page links the first two).

---

## Peer Support Circles

Two rooms, deliberately separate — students never share a board with adults.

| Room       | Who posts                  | Kinds                                     | Examples from the seed data                                                |
| ---------- | -------------------------- | ----------------------------------------- | -------------------------------------------------------------------------- |
| `students` | learners and their parents | `question`, `buddy`, `tip`                | “Sine vs cosine — when do I use which?”, grade-8 study buddy, English tip  |
| `teachers` | teacher profiles          | `question`, `cover`, `mentor`, `resource` | cover for a physics lesson in Bole, mentoring for a new teacher, worksheet |

**How it works**

1. **Ask** — a learner or parent opens a question, a study-buddy ask (place + when) or a tip; a teacher opens a question, a cover request (date + area), a mentoring offer/ask, or a resource share. Students may post anonymously.
2. **Answer** — anyone in the same room replies. Quick replies cover the common cases (“I can cover that”, “Free Sunday morning”, “Here is the worksheet”).
3. **Accept & thank** — the author accepts the answer that helped, which resolves the thread and pins the solution, and can release it again if a better answer arrives. Anyone else can tap _Helpful_ — points only ever come from other people, never from marking your own post.
4. **Keep it safe** — no phone numbers or addresses on the board (share them in `/messages` once matched); ops read both rooms, can flag, hide, close or reopen a post or a single reply, and can filter the board down to _flagged_ or _hidden_ posts. Hidden content leaves the room but stays in the record, and ops still see who posted anonymously.

**Files** — `src/features/support/{index,components,lib}.tsx`, state in
`src/stores/support-store.ts` (cookie `abqi_support_v1`, so the preview works
offline), route in `src/routes/_authenticated/support/index.tsx`.

**API** — `GET /api/support?room=teachers`, `POST /api/support`,
`PATCH /api/support/:id` (status, accepted answer, flag, hide),
`POST /api/support/:id/replies` (`server/src/routes/support.ts`, tables
`support_posts`, `support_replies`).

**Deep links** — `/support?room=teachers` opens the teacher lounge,
`/support?post=sp-1` opens that thread. The help center links both rooms, and
the sidebar shows the room that fits the signed-in role.

---

## Database Structures

Preview data for features not yet on the API lives in a single source of truth:

**`src/lib/db.ts`** — shared mock database layer with stable IDs so records cross-reference across features (a booking links a child to a teacher; a lesson links to a booking).

### Entities

| Entity         | Key fields                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `Account`      | id, email, role, name, label                                                                                           |
| `Child`        | id, parentId, name, grade, birthYear, subjects, consent                                                                |
| `Teacher`      | id, name, subjects, grades, rating, reviews, priceEtb, area, online, inPerson, verified, bio, freeTimes, recentReviews |
| `Booking`      | id, childId, teacherId, subject, teacher, date, time, format, area, priceEtb, status, note                             |
| `Lesson`       | id, subject, teacher, when/date, format, link/place, attended, notes, homework, rated, canDispute                      |
| `Payment`      | id, subject, date, amount, status, statusClass, reference                                                              |
| `Notification` | id, title, body, kind, read, createdAt                                                                                 |

### Booking statuses

`requested` → `accepted` → `awaiting_verification` → `confirmed` → `completed` (plus `declined`, `cancelled`, `refunded`).

### Query helpers

`getAccount(id/email)`, `getCredential(email)`, `getChild(id)`, `getChildrenForParent(parentId)`, `getTeacher(id)`, `getBookingsForChild(childId)`, `getBookingsByStatus(status)`, `getUpcomingLessons()`, `getPastLessons()`.

### Seed data included

- 5 demo accounts: `learner@abqi.com`, `teacher@abqi.com`, `parent@abqi.com`, `admin@abqi.com`, `owner@abqi.com` (passwords: `<role>123`)
- 2 children (Hana — Grade 8, Mimi — Grade 5)
- 10 teachers across Addis Ababa areas (Bole, Kazanchis, Sarbet, Piassa, Megenagna, Gerji, Summit, Kality, etc.)
- 7 bookings covering every status
- 5 lessons (upcoming + past)
- 5 payments, 3 progress subjects, 4 notifications

---

## Routes

All routes are file-based via TanStack Router (`src/routes/`).

### Public

| Route | Page    |
| ----- | ------- |
| `/`   | Landing |

### Auth (`/(auth)`)

| Route              | Page             |
| ------------------ | ---------------- |
| `/sign-in`         | Sign in          |
| `/sign-up`         | Sign up          |
| `/forgot-password` | Forgot password  |
| `/otp`             | OTP verification |

### Authenticated (`/_authenticated`)

| Route             | Page                                                            |
| ----------------- | --------------------------------------------------------------- |
| `/dashboard`      | Role-based dashboard                                            |
| `/learn`          | Learner learning hub                                            |
| `/teachers`       | Teacher search                                                  |
| `/needs`          | Student needs board (post, approach, match, review)             |
| `/messages`       | Matched-request conversations (learner ↔ teacher)               |
| `/support`        | Peer support circles (students ↔ students, teachers ↔ teachers) |
| `/bookings`       | Booking lifecycle                                               |
| `/children`       | Parent: child accounts                                          |
| `/payments`       | Payment history                                                 |
| `/progress`       | Subject progress                                                |
| `/lessons`        | Lessons (upcoming + past)                                       |
| `/materials`      | Learning materials                                              |
| `/schedule`       | Schedule                                                        |
| `/requests`       | Teacher requests                                                |
| `/earnings`       | Teacher earnings                                                |
| `/chats`          | Messaging                                                       |
| `/tasks`          | Tasks                                                           |
| `/help-center`    | Help center                                                     |
| `/apps`           | Apps                                                            |
| `/notifications`  | Notifications                                                   |
| `/onboarding`     | Teacher onboarding (6 steps)                                    |
| `/settings`       | Settings (account, appearance, display, notifications)          |
| `/users`          | Admin: users                                                    |
| `/admin`          | Admin overview                                                  |
| `/admin/teachers` | Admin: teachers                                                 |
| `/admin/subjects` | Admin: subjects & exams                                         |
| `/admin/bookings` | Admin: bookings                                                 |
| `/admin/payments` | Admin: payments                                                 |
| `/admin/payouts`  | Admin: payouts                                                  |
| `/admin/rides`    | Admin: rides                                                    |
| `/admin/reports`  | Admin: reports                                                  |
| `/admin/audit`    | Admin: audit                                                    |
| `/errors/$error`  | Error boundary                                                  |

### Errors (`/(errors)`)

`401`, `403`, `404`, `500`, `503`

---

## Roles & Permissions

Roles: `visitor`, `user`, `learner`, `parent`, `teacher`, `admin`, `owner`.

Key permissions (full matrix in `src/lib/permissions.ts`):

| Permission               | Roles                                  |
| ------------------------ | -------------------------------------- |
| `view_teachers`          | learner, parent, teacher, admin, owner |
| `create_booking`         | learner, parent                        |
| `answer_booking`         | teacher                                |
| `upload_payment_proof`   | learner, parent                        |
| `verify_payment`         | admin, owner                           |
| `approve_teacher`        | admin, owner                           |
| `record_lesson`          | teacher                                |
| `rate_lesson`            | learner, parent                        |
| `create_payout`          | admin, owner                           |
| `manage_admins_settings` | owner                                  |

Admin-only pages (`/admin`, `/users`): `admin`, `owner`.

---

## Run Locally

```bash
# Clone
git clone https://github.com/coderdagi/abqi.git
cd abqi

# Install (pnpm 10+)
pnpm install

# Frontend env (see .env.example) — VITE_API_BASE_URL can stay empty locally
cp .env.example .env.local

# API server (separate terminal): MySQL + Resend + JWT env, see
# "Deployment (Plesk)" for the variable list; Vite proxies /api to it.
pnpm --dir server migrate   # create/migrate tables (idempotent, no seed)
pnpm server

# Dev server
pnpm run dev

# Build
pnpm run build

# Type check
pnpm exec tsc --noEmit

# Tests
pnpm run test

# Lint
pnpm run lint
```

**Sign-in is real** — there are no demo accounts. Create an account on
`/sign-up`; the API emails a 6-digit verification code (Resend), and after
verifying on `/otp` you can sign in. Auth endpoints:
`POST /api/auth/signup|verify|resend|login|logout|forgot|reset` and
`GET /api/auth/me` (see `src/lib/api-auth.ts`).

---

## Deployment (Plesk)

Production runs on Plesk with **no Supabase**: the built SPA and the Express
API share one origin (e.g. `https://abqi.org.et`), the API talks to MySQL 8,
and verification/reset codes are emailed through Resend. Same-origin matters
— the session is an httpOnly cookie, and keeping it first-party avoids CORS /
`SameSite` workarounds. HTTPS is required.

### 1. Create the database

In **Plesk → Databases**, create a MySQL 8 database and a user with access to
it. Note the database name, user, password and host (`localhost` on most
Plesk installs).

### 2. Configure the Node.js app (API)

In **Plesk → Node.js** for the domain, set the application root to `server/`
and the startup file to `bootstrap.cjs`, then set these environment
variables in the Node.js app settings (server-only — never put them in the
frontend `.env` or commit them):

| Variable         | Value                                                        |
| ---------------- | ------------------------------------------------------------ |
| `NODE_ENV`       | `production`                                                 |
| `DB_HOST`        | MySQL host from step 1 (usually `localhost`)                 |
| `DB_PORT`        | `3306` unless Plesk says otherwise                           |
| `DB_NAME`        | Database name from step 1                                    |
| `DB_USER`        | Database user from step 1                                    |
| `DB_PASSWORD`    | Database password from step 1                                |
| `JWT_SECRET`     | Long random secret (32+ characters) signing session cookies  |
| `RESEND_API_KEY` | Resend API key; the sending domain must be verified in Resend (SPF/DKIM DNS records) or codes will not arrive |
| `PORT`           | Leave to Plesk if it injects one                             |

### 3. Import / migrate the schema

Run the setup once before first start (creates the tables in MySQL):

```bash
pnpm --dir server migrate   # create/migrate tables (idempotent, no seed)
```

If you have no shell access on the Plesk host, import
`server/src/schema.mysql.sql` instead via **Plesk → Databases → phpMyAdmin →
Import**. Re-run the setup/import after pulling schema changes.

### 4. Build and publish the frontend

`VITE_*` variables are baked in at build time (see `.env.example`):

```bash
# Same origin as the API -> leave empty. Only set VITE_API_BASE_URL if the
# API is on a different origin, e.g. https://api.abqi.org.et (no /api suffix).
VITE_API_BASE_URL=
# Optional, legacy data features only (see TODO section below):
# VITE_SUPABASE_URL= / VITE_SUPABASE_ANON_KEY=
# Manual payment account details shown after a booking is accepted:
# VITE_PAYMENT_TELEBIRR_ACCOUNT= / VITE_PAYMENT_TELEBIRR_NAME=
# VITE_PAYMENT_CBE_ACCOUNT= / VITE_PAYMENT_CBE_NAME=
pnpm install
pnpm build
```

Publish `dist/` as the domain document root, route `/api/*` to the Node.js
app, and add an SPA fallback for every other path (Apache example in the
document root `.htaccess`):

```apache
RewriteEngine On
RewriteCond %{REQUEST_URI} !^/api/
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.html [L]
```

### 5. Verify

1. `GET /api/health` answers and reports the MySQL engine.
2. Sign up on `/sign-up` — a 6-digit code arrives by email; verify on `/otp`.
3. Sign in, reload the page (session persists via the httpOnly cookie), and
   confirm `GET /api/auth/me` returns your user.
4. Sign out and confirm `/api/auth/me` no longer returns a user.
5. Forgot password sends a reset code and the new password signs in.

---

## Legacy Supabase data features (TODO)

Auth is fully on the Abqi API. The features below still read/write Supabase
through `src/lib/supabase.ts` and must move to `/api/*` endpoints; until
then they need `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` at build time
(without them they show no data — sign-in/sign-up are unaffected):

- Teacher directory & public teacher profile (`src/lib/teachers.ts`,
  `src/features/teachers/`, `src/features/public-profile/`,
  `src/stores/teachers-store.ts`)
- Bookings (`src/lib/bookings.ts`), children (`src/lib/children.ts`),
  reviews (`src/lib/reviews.ts`)
- Live rooms / WebRTC signalling (`src/lib/live-rooms.ts`, `src/features/live/`)
- Attendance QR check-in (`src/features/attendance/`, helpers in
  `src/lib/supabase.ts`)
- Own profile & settings persistence (`src/lib/me.ts`,
  `src/hooks/use-own-profile.ts`, `src/features/settings/profile/`)
- The `supabase.auth.getUser()` calls inside those data helpers (they relied
  on a Supabase session; new sign-ins no longer create one, so these must be
  replaced by the API session when each feature moves)

When the last item is migrated, delete `src/lib/supabase.ts`, drop
`@supabase/supabase-js`, and remove the `VITE_SUPABASE_*` variables.

---

## Product Roadmap

Per `requirements.md` (planned sequence):

1. Complete Abqi branding, remove demo pages
2. API authentication (Express + MySQL, done) + role-specific areas; migrate legacy Supabase data features to the API
3. Profiles, subjects, teacher applications, exams, admin approval
4. Teacher search, availability, double-booking protection
5. Payment receipt upload + verification
6. Lessons, materials, follow-up, ratings, payouts, ride support
7. PWA support, automated tests, pilot readiness
8. Expo mobile apps (Phase 3)

---

## License

MIT License. Crafted with 🤍 for Ethiopian learners, families, and teachers.
