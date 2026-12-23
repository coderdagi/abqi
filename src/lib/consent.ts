/**
 * Versioned consent + age gate (Phase 3, P1-8).
 *
 * Self-serve sign-up is 18+ only. Anyone under 18 must be booked by a
 * parent/guardian who holds the account — the sign-up form routes them to
 * that explanation instead of creating an account. Acceptances are recorded
 * with the version below (auth metadata now; `profiles.terms_version` /
 * `terms_accepted_at` / `age_declared_18_plus` once the Phase 3 migration is
 * applied — see supabase/migrations/20261223130000_*).
 *
 * Bump the version whenever the published /terms or /privacy text changes
 * materially, so recorded acceptances stay meaningful.
 */

export const TERMS_VERSION = '2026-12-23-pilot-1'
export const PRIVACY_VERSION = '2026-12-23-pilot-1'
export const LEGAL_EFFECTIVE_DATE = '23 December 2026'

export type AgeDeclaration = 'adult' | 'minor' | ''

export interface SignupConsent {
  ageDeclaration: AgeDeclaration
  acceptedTerms: boolean
}

export type SignupConsentError = 'age_required' | 'minor' | 'terms_required'

export function validateSignupConsent(
  consent: SignupConsent
): SignupConsentError | null {
  if (!consent.ageDeclaration) return 'age_required'
  if (consent.ageDeclaration === 'minor') return 'minor'
  if (!consent.acceptedTerms) return 'terms_required'
  return null
}

/** Metadata recorded on the auth user at sign-up (no PII beyond the account). */
export function consentMetadata(consent: SignupConsent) {
  return {
    terms_version: TERMS_VERSION,
    privacy_version: PRIVACY_VERSION,
    terms_accepted_at: new Date().toISOString(),
    age_declared_18_plus: consent.ageDeclaration === 'adult',
  }
}

export type BookingAudience = 'self' | 'child'

/**
 * Who may book for whom. Adult learners/trainees book for themselves;
 * parents book for a child (and may also book for themselves). Teachers do
 * not create bookings. Owner passes everything (see permissions.ts).
 */
export function allowedBookingAudiences(
  role: string | null | undefined
): BookingAudience[] {
  switch (role) {
    case 'learner':
      return ['self']
    case 'parent':
      return ['child', 'self']
    case 'owner':
      return ['self', 'child']
    default:
      return []
  }
}

export interface BookingConsentInput {
  audience: BookingAudience
  /** Parental-consent checkbox state (required for child bookings). */
  parentalConsent: boolean
}

export type BookingConsentError = 'parental_consent_required'

export function validateBookingConsent(
  input: BookingConsentInput
): BookingConsentError | null {
  if (input.audience === 'child' && !input.parentalConsent) {
    return 'parental_consent_required'
  }
  return null
}

/** Note line recorded on the booking until dedicated columns are applied. */
export function consentNoteLine(audience: BookingAudience): string {
  return audience === 'child'
    ? `Parental consent confirmed by account holder (terms ${TERMS_VERSION}).`
    : `Adult self-booking confirmed by account holder (terms ${TERMS_VERSION}).`
}
