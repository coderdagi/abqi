import { describe, expect, it } from 'vitest'
import { startParamToPath } from './telegram-miniapp'

describe('startParamToPath (t.me/Abqibot?startapp=...)', () => {
  it('maps known slugs', () => {
    expect(startParamToPath('home')).toBe('/')
    expect(startParamToPath('teachers')).toBe('/teachers')
    expect(startParamToPath('ads')).toBe('/ads')
    expect(startParamToPath('bookings')).toBe('/bookings')
    expect(startParamToPath('lessons')).toBe('/my-lessons')
    expect(startParamToPath('admin_payments')).toBe('/admin/payments')
    expect(startParamToPath('admin_telegram')).toBe('/admin/telegram')
    expect(startParamToPath('in_person')).toBe('/in-person')
  })
  it('decodes detail paths', () => {
    const enc = (p: string) =>
      'p-' + btoa(p).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(startParamToPath(enc('/ad/123e4567-e89b-12d3-a456-426614174000'))).toBe(
      '/ad/123e4567-e89b-12d3-a456-426614174000'
    )
    expect(startParamToPath(enc('/video-class/abc'))).toBe('/video-class/abc')
  })
  it('rejects junk and external targets', () => {
    expect(startParamToPath(null)).toBeNull()
    expect(startParamToPath('https://evil.example')).toBeNull()
    expect(startParamToPath('p-' + btoa('//evil.example'))).toBeNull()
    expect(startParamToPath('unknown_slug')).toBeNull()
  })
})
