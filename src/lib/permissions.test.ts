import { describe, expect, it } from 'vitest'
import {
  can,
  hasAnyRole,
  isAdminRole,
  permissionsForRole,
  visibleForRole,
} from './permissions'

describe('permissions (single role, unchanged)', () => {
  it('can() follows the matrix', () => {
    expect(can('teacher', 'answer_booking')).toBe(true)
    expect(can('learner', 'answer_booking')).toBe(false)
    expect(can('learner', 'create_booking')).toBe(true)
    expect(can(null, 'view_teachers')).toBe(false)
    expect(can(undefined, 'view_teachers')).toBe(false)
  })

  it('owner passes everything', () => {
    expect(can('owner', 'manage_admins_settings')).toBe(true)
    expect(hasAnyRole('owner', ['teacher'])).toBe(true)
    expect(visibleForRole('owner', ['teacher'])).toBe(true)
    expect(isAdminRole('owner')).toBe(true)
  })

  it('visibleForRole with no restriction is visible', () => {
    expect(visibleForRole('learner')).toBe(true)
    expect(visibleForRole('learner', [])).toBe(true)
    expect(visibleForRole(null, ['teacher'])).toBe(true)
  })
})

describe('permissions (multi-role union)', () => {
  const teacherStudent = ['teacher', 'learner']

  it('can() is true when ANY held role may', () => {
    expect(can(teacherStudent, 'answer_booking')).toBe(true)
    expect(can(teacherStudent, 'create_booking')).toBe(true)
    expect(can(teacherStudent, 'verify_payment')).toBe(false)
    expect(can([], 'view_teachers')).toBe(false)
  })

  it('hasAnyRole / visibleForRole match any held role', () => {
    expect(hasAnyRole(teacherStudent, ['parent', 'teacher'])).toBe(true)
    expect(hasAnyRole(teacherStudent, ['parent'])).toBe(false)
    expect(visibleForRole(teacherStudent, ['teacher'])).toBe(true)
    expect(visibleForRole(teacherStudent, ['learner'])).toBe(true)
    expect(visibleForRole(teacherStudent, ['admin'])).toBe(false)
  })

  it('admin held as an additional role counts', () => {
    expect(isAdminRole(['learner', 'admin'])).toBe(true)
    expect(isAdminRole(['learner', 'teacher'])).toBe(false)
    expect(can(['parent', 'admin'], 'verify_payment')).toBe(true)
  })

  it('owner anywhere in the set has all powers', () => {
    expect(can(['learner', 'owner'], 'manage_admins_settings')).toBe(true)
    expect(visibleForRole(['learner', 'owner'], ['admin'])).toBe(true)
    expect(permissionsForRole(['learner', 'owner'])).toContain(
      'manage_admins_settings'
    )
  })

  it('permissionsForRole unions held roles', () => {
    const perms = permissionsForRole(teacherStudent)
    expect(perms).toContain('answer_booking')
    expect(perms).toContain('create_booking')
    expect(perms).not.toContain('verify_payment')
  })

  it("legacy 'user' normalises to learner", () => {
    expect(can(['user'], 'create_booking')).toBe(true)
    expect(visibleForRole(['user'], ['learner'])).toBe(true)
  })
})
