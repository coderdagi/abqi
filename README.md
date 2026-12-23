# Abqi

Tutoring and skills-training platform for Ethiopia: **students learn with teachers, adult trainees learn with trainers**. Built with **React 19**, **Vite**, **TanStack Router**, **shadcn/ui**, **Tailwind CSS**, and **Zustand**.

Abqi is currently in **pilot**. Learners and trainees book lessons, parents manage child accounts and payments, teachers/trainers manage availability, and admins/owners run operations. Operator procedures live in [`docs/runbook.md`](docs/runbook.md).

> **What is real vs preview (read before deploying or demoing):**
>
> - **Real (Supabase):** auth, teacher directory, booking requests, children, reviews, live rooms, QR check-in. Teacher profiles show their verification status — only profiles with a **Verified** badge have completed Abqi checks; **Verification pending** means checks are not complete.
> - **Preview / not built yet:** in-app safety reporting (use help@abqi.et), receipt file upload (transaction reference only), teacher verification workflow, and several dashboard/admin surfaces that still use sample data. Landing-page teacher cards and stories are labelled samples/illustrative.
> - **Payments:** account details come from environment variables (see `.env.example`), never from source code. If they are unset, the UI says payments are not configured.
> - **Express API (`server/`): quarantined — do not deploy.** Production is Vercel + Supabase. Production mode refuses to start without an explicit quarantine acknowledgement, a strong `JWT_SECRET`, and auth forced on; CORS is allowlist-only and the worst ownership/upload holes are fixed, but it is still not a production backend (see `docs/runbook.md`).

## Production topology (one story)

- **Canonical domain:** https://abqi.org.et (`www` redirects to the apex; `abqi.vercel.app` is a Vercel alias).
- **Frontend:** this Vite/React SPA on **Vercel**. Public routes: `/` landing, `/discover` public teacher/trainer discovery with level/language/price/category/availability filters (no account needed to browse; booking/contact require sign-in), `/t/$slug` public profile, `/terms`, `/privacy`. Everything else is behind sign-in with per-route role guards.
- **Backend:** **Supabase** — Auth, Postgres with row-level security, private storage buckets. Schema lives in `supabase/migrations/` (see `supabase/README.md` for apply status/order; Phase 2/3 migrations are not applied to production until an operator does so deliberately).
- **Express `server/`:** **not production.** It is not deployed with the Vercel SPA and must not be exposed publicly until hardened/reviewed (quarantine/hardening decision tracked separately). Screens that still read from it only work when `VITE_API_BASE_URL` points at a deployment; otherwise they show an honest unavailable state — production builds never silently substitute sample/seed data. Sample data appears only in explicit demo mode (`VITE_DEMO_MODE=true`, never in production, always bannered) or on surfaces explicitly labeled demo/sample.
- **Accounts:** 18+ self-serve sign-up with recorded Terms/Privacy acceptance; under-18s are booked by a parent/guardian. Adult learners and trainees book for themselves; parents book for a child with recorded parental consent. Sign-up roles are learner/parent/teacher — "trainer" is a directory category (`teachers.category`), not a separate auth role, and trainees use the adult self-booking path.
- **Merge/deploy gates:** stacked PRs merge in order (P0 → Phase 2 → Phase 3 → Phase 4), migrations apply staging-first with a backup, payment env vars only after account ownership is verified, and CI workflow files must be added manually by an operator (see `docs/runbook.md`).
- **Errors:** app-wide error boundary; optional Sentry reporting via `VITE_SENTRY_DSN` (no-op when unset).

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Yes | Supabase project (anon key is RLS-bound, safe in browser). Missing values show a boot banner. |
| `VITE_PAYMENT_TELEBIRR_ACCOUNT` / `_NAME`, `VITE_PAYMENT_CBE_ACCOUNT` / `_NAME` | For payments | Manual payment details shown after booking acceptance. Unset = payments shown as not configured. |
| `VITE_API_BASE_URL` | No | Optional Express API base. Unset in production = those screens unavailable (honest state). |
| `VITE_DEMO_MODE` | No | `true` enables labeled demo/sample data. Never set in production. |
| `VITE_SENTRY_DSN` | No | Client error reporting destination. |

See `.env.example` for placeholders. Never commit real values.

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
- **Seed/demo data** (`src/lib/db.ts`) only behind explicit demo mode or explicit demo/sample labeling — never a silent production fallback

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
│   ├── demo-accounts.ts          # Demo sign-in accounts (5 roles)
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

Until Supabase is added (planned phase 2), all preview data lives in a single source of truth:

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

**Demo sign-in** (mock auth, no backend):

- `learner@abqi.com` / `learner123`
- `teacher@abqi.com` / `teacher123`
- `parent@abqi.com` / `parent123`
- `admin@abqi.com` / `admin123`
- `owner@abqi.com` / `owner123`

---

## Product Roadmap

Per `requirements.md` (planned sequence):

1. Complete Abqi branding, remove demo pages
2. Supabase authentication + role-specific areas
3. Profiles, subjects, teacher applications, exams, admin approval
4. Teacher search, availability, double-booking protection
5. Payment receipt upload + verification
6. Lessons, materials, follow-up, ratings, payouts, ride support
7. PWA support, automated tests, pilot readiness
8. Expo mobile apps (Phase 3)

---

## License

MIT License. Crafted with 🤍 for Ethiopian learners, families, and teachers.
