# Abqi easy-use plan

Goal: any student, parent, teacher, or trainee can use Abqi on a phone,
in plain words, without help — and can always see the next step.
Live site: abqi.org.et. Help phone: **0995270894** (tap to call wherever
it is shown). Help email: help@abqi.et.

Rules that do not change: sign-in is Telegram, Google, or the
username/password an admin gave you (no email code, no 2-step); payment is approved manually
by admin/owner only (never auto-approved); there is one fixed owner
account; no demo or sample data anywhere — real data or an honest
"not connected / nothing here yet" message.

## Principles

1. **One main action per screen.** The biggest button is the next step:
   "Find a teacher", "Send request", "I paid — send reference".
   Secondary actions are smaller and quieter.
2. **Plain words first.** Say "To pay", "Admin is checking your payment",
   "Confirmed" — not "awaiting verification", "transaction", "submit".
   Where a technical word is unavoidable (payment reference), explain it
   in one short line: "the code in your Telebirr / CBE confirmation".
3. **Amharic and English, simple labels.** Use the existing i18n system
   (`src/lib/i18n.tsx`, `src/locales/*.ts`). Every new label is added to
   all six dictionaries (en, am, om, fr, es, ar) in the same change, so
   no screen is half-English. Short labels only — if it does not fit a
   phone button, shorten the words, not the font.
4. **Mobile first, large tap targets.** Design for a small phone first.
   Every tappable thing is at least 44px tall (`min-h-11`), main buttons
   full-width on phones. Bottom navigation keeps a text label under
   every icon — icons alone are never the only clue.
5. **Never a dead end.** Every empty state says what is empty and gives
   the next action as a button (e.g. "No bookings here yet" →
   "Find a teacher"). Every error says what to do next ("Try again",
   or call 0995270894).
6. **Help is always visible.** The phone number 0995270894 appears as a
   tap-to-call link on the landing footer, sign-in, bookings, and
   payments — the screens where people get stuck — not hidden behind a
   toast or a menu.
7. **Fewer steps, shown as steps.** Booking is 5 plain steps, always
   shown the same way: 1 Request → 2 Teacher accepts → 3 Pay →
   4 Admin checks payment → 5 Confirmed. Payment is 3 steps:
   1 Pay the account shown, 2 Paste the reference, 3 Wait for admin
   checking. A user should never wonder "did it work? what now?".
8. **Accessibility basics.** Real `<label>` on every input (not only a
   placeholder), `aria-current` on the active nav item, visible focus
   rings, text at least 11px in navigation and 14px for body copy,
   colour is never the only signal (status always has words).

## What already helps (keep it)

- Telegram one-tap sign-in; username/password for admin-created accounts.
- Google sign-in (2027-01-01, code live, button hidden until the owner
  enables the Google provider in Supabase + VITE_GOOGLE_ENABLED=true —
  docs/google-auth.md): web, Mini App (device browser) and Expo app
  (abqi://auth-callback). New Google users must choose
  Teacher/Student/Parent (multi-select, no silent default); same
  verified email links automatically; existing Telegram/manual/owner
  accounts link Google in Settings → Account (same account, no
  duplicate owner).
- Login return paths (2027-01-01): Expo app opens
  /sign-in?app_return=abqi://auth-callback and web hands the session
  back to the app after Telegram/Google/username sign-in (exact
  whitelist only, survives role choice); Mini App auto-login retries
  without link on telegram_already_linked instead of dead-ending;
  Telegram popup has waiting state + blocked/closed fallback (backup
  button / @Abqibot), Google is a full-page redirect with a blocked-
  window fallback link in the Mini App. Motion layer: page/tab
  page-in, login pop-in, button/card micro-feedback, skeleton
  shimmer — all collapsed by prefers-reduced-motion.
- PWA updates (2027-01-01): new deploys show "A new Abqi is ready —
  Update now / Later" (waiting service worker + /version.json build
  check, throttled); version shown in Settings + landing footer
  (Abqi 2.3.0); SW caches only hashed assets/images, navigations
  network-first, version.json/sw.js never cached.
- Mobile bottom bar with labels, translated through `nav-keys`.
- Six interface languages with a key-parity test.
- Booking tabs in plain status groups (Waiting / To pay / Checking /
  Confirmed / Past / Cancelled) with a progress timeline on each card.
- Honest empty/not-connected states instead of demo data.

## Quick wins done in this change

- `plan.md` (this file) at the repo root.
- Bookings: 5-step plain summary in the header; empty tab now says
  "No bookings here yet", explains the next step, and offers
  "Find a teacher" plus tap-to-call help; payment box rewritten as
  numbered steps 1–3 with a large full-width-on-phone button
  "I paid — send reference for checking"; status words simplified
  ("Admin checking payment"); payments-not-configured message now
  shows the help phone.
- Payments: status words simplified ("To pay", "Admin checking",
  "Paid & confirmed"); empty history gives next actions
  ("Go to my bookings", "Find a teacher"); help is a visible
  tap-to-call / email row instead of a toast-only button.
- Sign-in: real labels above username/password (and new-password),
  larger inputs and button, divider says "or use the username the
  admin gave you", visible "Need help? Call 0995270894" link.
  Auth behaviour is unchanged.
- Mobile bottom bar: larger tap targets (`min-h-12`), label text
  10px → 11px, visible focus ring, `aria-label` on the More button.
- Landing footer: visible tap-to-call help phone; footer links get
  44px tap height.
- New i18n keys (`easy.*`) added to all six locales for the help,
  empty-state, and next-action labels above, so Amharic (and the other
  languages) show the same guidance, not English leftovers.

## Phased roadmap

### Phase 1 — words and next actions everywhere (next)

- Audit every screen for dead ends: each empty, loading, and error
  state gets one next-action button. Start with dashboard, messages,
  needs/requests, children, lessons, notifications.
- Replace remaining hard-coded English strings on user screens with
  i18n keys (en + am first, then om/fr/es/ar in the same change).
- One shared `EmptyState` component (title, one-line explanation,
  primary button, optional help link) so every screen behaves the same.
- One shared `HelpContact` component for the phone/email row.

### Phase 2 — shorter booking and payment

- Teacher card: one clear "Request this teacher" button; subject, time,
  format, and price on one short form with sensible defaults pre-filled.
- Remember the last subject/area/format so repeat booking is 2 taps.
- Payment: copy-account-number button, amount shown big, reference
  field with an example format, and a clear "Admin is checking — we
  will tell you here" state with expected waiting time once known.
- Notify the user (in-app, then Telegram if available) at each status
  change so they do not have to keep checking.

### Phase 3 — first-time guidance

- After first sign-in, a 3-card welcome: Find a teacher → Send request
  → Pay only after the teacher accepts. Skippable, shown once.
- Role-based home: student/parent see "Find a teacher" first; teacher
  sees "Requests waiting for you" first; admin sees payments to check.
- Short help answers in Amharic and English for the top 10 questions,
  linked from the screens they belong to.

### Phase 4 — measure and fix

- Count where users stop: sign-in started vs finished, request sent,
  payment reference sent, confirmed. Fix the biggest drop first.
- Test with real users on low-end Android phones and slow connections;
  keep pages light, images small, and skeletons honest.
- Accessibility pass: keyboard order, screen-reader labels, contrast,
  200% zoom, Arabic RTL check after every navigation change.

## Checklist for every future screen

- [ ] One main button, plain verb label, at least 44px tall
- [ ] Labels in i18n (all six locales), short enough for a phone
- [ ] Empty state with a next-action button — no dead ends
- [ ] Error state says what to do next; help phone where users get stuck
- [ ] Status shown in words, not colour alone
- [ ] Works one-handed on a small phone; bottom nav labels visible
- [ ] No demo data, no auto-approval, no new sign-in steps

## Status update — phases 1–3 done (2026-12-28)

- [x] Phase 1: shared `EmptyState`/`LoadingState` + `HelpContact`; dead ends
  fixed on dashboard, messages, needs, children, lessons, notifications,
  requests, reviews, attendance, courses, documents, materials, tasks,
  apps, chats, support, onboarding, earnings, schedule, progress, learning;
  hard-coded strings moved to i18n in all six locales.
- [x] Phase 2: one "Request this teacher" button, booking defaults +
  remembered subject/area/format; payment amount big, copy-account button
  (only when configured), reference example, "Admin is checking — we will
  tell you here"; real in-app notifications table + triggers on booking /
  payment status changes, bell + notifications page read real rows.
- [x] Phase 3: first-time 3-card welcome (skippable, once per user),
  role-based first action on home, top-10 help answers in English +
  Amharic (other locales: translated labels, English Q&A fallback).
- [x] Phase 4 (2026-12-28): privacy-safe funnel counters (daily totals
  only — sign-in started/finished, request sent, payment reference sent,
  confirmed; no user/IP/device data; admin/owner-only panel in `/admin`
  with 7/30-day view); accessibility pass (working skip links, global
  focus ring, reduced-motion, AA contrast fixes, aria-pressed/labels,
  Arabic RTL first-paint fix); Amharic/Oromo untranslated strings fixed
  (Arabic help text still needs translation); page weight measured
  (~404 KB brotli initial — next wins: lazy-load locales, trim fonts).
- Remaining: real-user testing on low-end phones; native review of
  Amharic/Oromo/Arabic strings; Telegram push (in-app only — bot token
  invalid, owner must store a fresh token as Supabase secret, see
  `docs/telegram-push.md`); payments configured 2026-12-29: Telebirr 0995270894
  (haregewoin G/medhin) and CBE 1000721004396 (Dagmawi Amare) are set in
  Vercel env; booking page shows accounts with copy buttons; approval
  stays manual by admin/owner, never auto-approved.
- [x] Basics (2026-12-29): public About / Contact / FAQ / Student guide /
  Teacher guide (checklist) / Refunds & cancelling pages, linked from the
  footer with phone, email, Telegram @Abqibot, and Share Abqi; help rows
  everywhere gained the Telegram link; sitemap + robots + per-page SEO for
  the new pages; PWA offline fallback page (`/offline.html`) in the
  service worker. Already present and verified: PWA manifest/icons/install
  prompt, teacher search/filter/sort, error pages (401/403/404/500/503),
  loading skeletons, Terms/Privacy footer links.
- Owner decisions still open: confirm help@abqi.et is monitored; whether
  @Abqibot is a support inbox or sign-in only; refund time limits/amounts
  beyond manual agreement; documents remain not connected until built.
- [x] Teacher verification documents (2026-12-30): teachers complete
  profile info (subjects, grades, bio, area, format, price + price type),
  upload ID front/back, selfie holding ID and CV (certificates optional)
  on `/teacher-verification`, then submit. Documents are private
  (staff-only signed links, never public). Admin reviews in
  `/admin/teachers`, verifies or rejects with a reason; only verified
  teachers/ads are public. Changing documents or main profile details
  after verification returns the teacher to pending re-review.
- [x] Custom address input (2026-12-30): every area dropdown (booking,
  teacher profile + welcome, course ad post/edit, learner/parent profile,
  learning-need post) keeps the preset areas and adds "Other / custom
  address" with city, sub-city, kebele and landmark fields. Public
  listings and filters show sub-city + city only; the exact address is
  private (booking parties + staff, and for teacher/ad addresses only
  after a confirmed booking). Area filters also list custom areas that
  teachers/ads actually use.
- [x] Bot group gate + teacher verification in the bot (2026-12-30):
  /start and every bot command first check @abqiet membership
  (getChatMember); non-members get Join group + "I joined — Recheck",
  and Mini App buttons appear only after membership verifies
  (owner/admin bypass). Teachers can /verify inside @Abqibot: profile
  questions (including custom address), then ID front/back, selfie
  holding ID and CV uploaded privately in the bot; /status shows
  missing/pending/verified/rejected. Admin still approves in
  Admin → Teachers — the bot never auto-verifies.
- [x] Messaging (2027-01-01): one private conversation per booking at
  `/messages` + `/messages/:id` (web and Telegram Mini App) between the
  teacher and the learner/parent who booked. Message button on bookings,
  My Lessons and teacher requests; unread badges in sidebar, mobile More
  and header; realtime thread with read receipts; block/unblock and
  report into the staff safety queue; admin/owner read-only oversight,
  never send as a party. New messages notify in-app + Telegram DM
  ("New message from …", no message body, Mini App button to the
  thread), deduped per conversation. Cancelled/declined bookings are
  closed for messaging.

- [x] Courses, payouts and travel/rides (2027-01-01): verified teachers
  create courses at `/courses` (draft/open/paused, price for the whole
  course, free allowed); students enrol for themselves, parents enrol a
  child; payment reuses manual approval — Telebirr/CBE reference stays
  pending until admin/owner approves in Admin → Payments (course queue),
  rejection needs a reason, self-approval blocked, audit-logged.
  Teacher Earnings (`/earnings`) counts only admin-approved lesson +
  course payments (no commission taken in the app); teacher requests a
  payout to Telebirr/CBE up to the available balance, admin sends the
  money then marks paid with the transfer reference in Admin → Payouts
  (or rejects with a reason; nobody decides their own payout). Travel
  support for a confirmed in-person lesson is requested on `/in-person`
  by teacher or student/parent (student/parent requests need the
  teacher to accept first), admin approves a fare up to the estimate
  and marks it paid in Admin → Rides; one open request per lesson,
  fares paid separately from payout earnings. All steps notify in-app
  + Telegram DM. Same pages work in the Telegram Mini App.
