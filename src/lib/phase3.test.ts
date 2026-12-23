import { describe, expect, it } from 'vitest'
import { parseRuntimeConfig } from './runtime-config'
import {
  allowedBookingAudiences,
  validateBookingConsent,
  validateSignupConsent,
} from './consent'
import { canAccessRoute, isDemoRoute, isPublicPath } from './route-guards'

describe('runtime config / topology', () => {
  it('production without API base is honestly unconfigured, demo off', () => {
    const config = parseRuntimeConfig({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'anon',
      PROD: true,
    })
    expect(config.supabaseConfigured).toBe(true)
    expect(config.apiBaseUrl).toBeNull()
    expect(config.demoMode).toBe(false)
    expect(config.sentryDsn).toBeNull()
  })

  it('dev defaults to the Vite /api proxy; explicit base wins', () => {
    expect(parseRuntimeConfig({ DEV: true }).apiBaseUrl).toBe('/api')
    expect(
      parseRuntimeConfig({
        DEV: true,
        VITE_API_BASE_URL: 'https://api.example.et/',
      }).apiBaseUrl
    ).toBe('https://api.example.et')
  })

  it('demo mode and Sentry are explicit opt-ins only', () => {
    expect(parseRuntimeConfig({ VITE_DEMO_MODE: 'true' }).demoMode).toBe(true)
    expect(parseRuntimeConfig({ VITE_DEMO_MODE: '1' }).demoMode).toBe(false)
    expect(
      parseRuntimeConfig({ VITE_SENTRY_DSN: 'https://k@o.ingest/1' }).sentryDsn
    ).toBe('https://k@o.ingest/1')
    expect(parseRuntimeConfig({}).supabaseConfigured).toBe(false)
  })
})

describe('consent + age gate', () => {
  it('requires age declaration, blocks minors, requires terms', () => {
    expect(
      validateSignupConsent({ ageDeclaration: '', acceptedTerms: true })
    ).toBe('age_required')
    expect(
      validateSignupConsent({ ageDeclaration: 'minor', acceptedTerms: true })
    ).toBe('minor')
    expect(
      validateSignupConsent({ ageDeclaration: 'adult', acceptedTerms: false })
    ).toBe('terms_required')
    expect(
      validateSignupConsent({ ageDeclaration: 'adult', acceptedTerms: true })
    ).toBeNull()
  })

  it('adult learners book for self; parents for child or self', () => {
    expect(allowedBookingAudiences('learner')).toEqual(['self'])
    expect(allowedBookingAudiences('parent')).toEqual(['child', 'self'])
    expect(allowedBookingAudiences('teacher')).toEqual([])
    expect(allowedBookingAudiences(null)).toEqual([])
  })

  it('child bookings require recorded parental consent', () => {
    expect(
      validateBookingConsent({ audience: 'child', parentalConsent: false })
    ).toBe('parental_consent_required')
    expect(
      validateBookingConsent({ audience: 'child', parentalConsent: true })
    ).toBeNull()
    expect(
      validateBookingConsent({ audience: 'self', parentalConsent: false })
    ).toBeNull()
  })
})

describe('route guards', () => {
  it('public discovery and legal pages need no account', () => {
    for (const path of ['/', '/discover', '/terms', '/privacy', '/t/abc']) {
      expect(isPublicPath(path)).toBe(true)
      expect(canAccessRoute(null, path, false)).toBe(true)
    }
  })

  it('sensitive routes mirror the permission matrix', () => {
    expect(canAccessRoute('learner', '/earnings', false)).toBe(false)
    expect(canAccessRoute('teacher', '/earnings', false)).toBe(true)
    expect(canAccessRoute('learner', '/children', false)).toBe(false)
    expect(canAccessRoute('parent', '/children', false)).toBe(true)
    expect(canAccessRoute('parent', '/requests', false)).toBe(false)
    expect(canAccessRoute('teacher', '/requests', false)).toBe(true)
    expect(canAccessRoute('teacher', '/admin', false)).toBe(false)
    expect(canAccessRoute('admin', '/users', false)).toBe(true)
    expect(canAccessRoute('owner', '/earnings', false)).toBe(true)
    expect(canAccessRoute('learner', '/bookings', false)).toBe(true)
    expect(canAccessRoute(null, '/bookings', false)).toBe(false)
  })

  it('template demo routes are blocked outside demo mode', () => {
    for (const path of ['/tasks', '/apps', '/chats']) {
      expect(isDemoRoute(path)).toBe(true)
      expect(canAccessRoute('admin', path, false)).toBe(false)
      expect(canAccessRoute('admin', path, true)).toBe(true)
      expect(canAccessRoute('owner', path, false)).toBe(true)
    }
  })
})
