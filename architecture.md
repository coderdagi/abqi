# Abqi website architecture

## Scope

Abqi is a tutoring and training platform for learners, families, and teachers in Ethiopia. This first permanent release uses the verified React/Vite dashboard base as the foundation for the product areas that will be added in the planned phases.

## Architecture

**Production topology: Vercel + Supabase.** Canonical domain
https://abqi.org.et (`www` 308-redirects to the apex; `abqi.vercel.app` is
an alias).

- React 19 + Vite SPA hosted on Vercel with SPA fallback routing. Public:
  landing, `/discover` teacher discovery, `/t/$slug` teacher profiles,
  `/terms`, `/privacy`. Authenticated app behind sign-in with per-route
  role guards mirroring `src/lib/permissions.ts`.
- Supabase is the production backend: Auth, Postgres + row-level security
  (the security boundary), realtime, private storage buckets. Migrations
  in `supabase/migrations/`; see `supabase/README.md` for what is/isn't
  applied to production.
- The Express app in `server/` is **quarantined: not production, do not
  deploy** (Phase 4 decision; justification and remaining gaps in
  `docs/runbook.md`). It is not deployed with the SPA. The SPA only calls
  it when `VITE_API_BASE_URL` is explicitly set; otherwise dependent
  screens show an honest unavailable state.
- No silent fake fallback: production builds never render seed/sample rows
  as real data and never claim a failed write succeeded. Sample data is
  confined to explicit demo mode (`VITE_DEMO_MODE=true`, bannered, never
  in production) and surfaces explicitly labeled demo/sample.
- Manual payments: Telebirr/CBE details come from env config, learners
  submit a transaction reference (+ receipt where available), admins match
  against the account statement before confirming.
- Observability: app-wide error boundary, unified `ApiError` handling,
  optional Sentry via `VITE_SENTRY_DSN` (lightweight reporter, no-op when
  unset).
- shadcn/ui, Tailwind CSS, Radix UI, and Lucide provide the accessible
  component system; six locales (en/am/om/fr/es/ar, Arabic RTL).

## Design movement

**Warm civic utility**: a calm, trustworthy education workspace that combines a dependable administrative shell with a welcoming Ethiopian learning context.

### Core principles

1. Trust before novelty: clear hierarchy, honest status, and accessible contrast.
2. Warm utility: functional surfaces are softened with gold highlights and teal success states.
3. Role clarity: learners, teachers, families, and administrators should always know where they are.
4. Progressive comfort: responsive layouts and comfort-size options support extended use.

### Color philosophy

Abqi blue communicates guidance and trust, while gold signals opportunity and progress. Teal is reserved for positive learning and workflow states; the soft near-white background keeps dense dashboard information calm.

### Layout paradigm

A persistent role-aware sidebar frames a spacious working canvas. Content begins with an unmistakable page title, then moves from status summaries into focused workflows rather than competing dashboard tiles.

### Signature elements

- Abqi's angular A mark in the application shell.
- Gold progress accents paired with the signature indigo primary color.
- A quiet, card-based information rhythm that can expand into booking and learning workflows.

### Interaction philosophy

Interactions should be direct, reversible, and status-rich. Primary actions use Abqi blue, success uses teal, and destructive actions remain visually distinct. Disabled or future areas should explain their status rather than appearing broken.

### Animation

Keep motion brief and purposeful: use subtle entrance and state transitions for navigation and panels, never decorative looping motion. Respect reduced-motion preferences.

### Typography system

Inter is the working UI face for legibility; Manrope remains available for expressive headings. Use strong but compact headings, readable body copy, and a minimum mobile input size that avoids browser zoom.

### Brand essence

A trusted bridge between Ethiopian learners and the people who help them progress. Personality: practical, encouraging, dependable.

### Brand voice

Headlines and actions should be warm, specific, and operational.

- "Find the right support for the next step."
- "Keep every lesson moving forward."

### Wordmark & logo

The wordmark is paired with a simple outlined A mark that suggests a learner's upward path. It is used in the application shell and project metadata rather than relying on a default text-only logo.

### Signature brand color

Abqi Indigo `#3142a8`.


## Data model + RLS boundary (Phase 4)

Supabase Postgres with row-level security is the authorization boundary;
the browser only ever holds the anon key. Core tables: `profiles`
(role whitelist enforced by the sign-up trigger), `teachers` (public
directory; `category` is `tutoring`|`training`; `verified`/`rating` are
staff/trigger-controlled), `children`, `bookings` (guard trigger: parent
ownership, child ownership or adult self-booking, server-side
duration-scaled price, actor-scoped status transitions, overlap check;
exclusion constraint `bookings_no_overlap` when `btree_gist` is
available), `teacher_availability` + `teacher_availability_exceptions`
(public read, owner write), `safety_reports`, `teacher_verifications`,
`payment_receipts` (unique transaction reference), `user_blocks`,
`notifications` (trigger-created only; clients read own + mark read),
`reviews`/`review_replies`, `live_rooms`, check-in tables. Private storage
buckets hold payment receipts and verification documents with signed-URL
access for staff. Client code degrades honestly when a migration has not
been applied yet — missing table/column means an explicit unavailable or
email-fallback state, never simulated success.
