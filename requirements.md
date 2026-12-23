# Abqi requirements

> **Superseded (2026-12-23, Phase 4).** This document describes the
> Phase 1 mock/preview release and is kept for history. Current product
> reality: production topology is Vercel + Supabase (canonical
> https://abqi.org.et); students book teachers and adult trainees book
> trainers (directory category, adult self-booking); public discovery at
> `/discover`; trust loop (verification, safety reports, payment receipts)
> and availability/notifications are implemented behind migrations that
> an operator must apply. See `README.md`, `architecture.md` and
> `docs/runbook.md` for the current requirements and gates. The original
> text follows unchanged.

## Current release

- The application is branded as Abqi.
- The public root route presents the Abqi landing experience with the tested-teacher, online/in-person, and progress value propositions from the supplied UI screens.
- The dashboard and learning routes provide responsive learner UI previews using clearly labeled mock data for the Phase 1 student toolkit: schedule, materials, homework, lesson notes, progress, ratings/feedback, online class joining, and in-person lesson details.
- Learner lesson screens surface the Phase 1 safety expectations: parent-managed child access, adult nearby, verified teacher identity for in-person lessons, and no recording without consent.
- Phase 2 ideas such as homework uploads, reminders, device checks, saved offline worksheets, quizzes, and check-in codes remain out of the current launch UI unless separately implemented.
- The application runs as a responsive React/Vite website with light and dark themes.
- The first release preserves the starter dashboard shell while replacing starter identity, colors, metadata, logo, and workspace labels.
- The project must be deployable as a static website from a clean checkout.
- The published site must support client-side route fallback so TanStack Router routes can load directly.

## Planned product sequence

1. Remove remaining demo pages and complete Abqi branding.
2. Add Supabase authentication and role-specific areas.
3. Add profiles, subjects, teacher applications, exams, and admin approval.
4. Add teacher search, availability, and double-booking protection.
5. Add payment receipt upload and verification.
6. Add lessons, materials, follow-up, ratings, payouts, and ride support.
7. Add PWA support, automated tests, and pilot readiness.
8. Add the Expo mobile apps in Phase 3.

## Student tools roadmap

- Phase 1 supports both online and in-person lesson journeys: upcoming schedule, downloadable materials, homework list, lesson notes, attendance/progress history, ratings and feedback, a payment-confirmed join-class action, agreed in-person place/time, and verified teacher identity.
- Online lessons use Zoom or Meet links rather than built-in video, chat, or AI tutoring. Screen sharing and a plan/device-dependent whiteboard remain with the external meeting tool.
- In-person lessons are limited to the agreed Addis Ababa area and show teacher identity, attendance, and printable worksheets.
- Weak-internet guidance is to turn off the camera, send worksheets before class, and agree a reschedule time.
- Child accounts remain parent-managed; an adult should be nearby for online and in-person lessons, lessons are not recorded without consent, and teacher contact should remain known to the parent.
- Phase 2 includes homework uploads, reminders, device checks, offline saved worksheets, practice quizzes, and lesson check-in codes. Phase 3 includes native offline apps and future meeting/payment automation.

## Scope boundary

The current permanent publication is a foundation release. The dashboard, learning, and admin screens are UI previews with sample data; they do not claim that authentication, Supabase data, booking, payment confirmation, teacher approval, external meeting links, attendance writes, ratings, or mobile features are implemented. Those require their own requirements reconciliation, database/security design, and tests before being presented as live product behavior.
