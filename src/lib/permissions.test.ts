import { describe, expect, it } from 'vitest'
import {
  ADMIN_ROLES,
  PERMISSION_MATRIX,
  can,
  hasAnyRole,
  isAdminRole,
  permissionsForRole,
  visibleForRole,
  type Permission,
} from './permissions'

const ALL_PERMISSIONS = Object.keys(PERMISSION_MATRIX) as Permission[]

describe('permission matrix', () => {
  it('owner passes every permission; visitor/unknown pass none', () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(can('owner', permission)).toBe(true)
      expect(can('visitor', permission)).toBe(false)
      expect(can(null, permission)).toBe(false)
      expect(can(undefined, permission)).toBe(false)
      expect(can('superuser', permission)).toBe(false)
    }
    expect(permissionsForRole('owner')).toEqual(ALL_PERMISSIONS)
  })

  it('keeps money and verification decisions staff-only', () => {
    for (const role of ['learner', 'parent', 'teacher']) {
      expect(can(role, 'verify_payment')).toBe(false)
      expect(can(role, 'approve_teacher')).toBe(false)
      expect(can(role, 'create_payout')).toBe(false)
    }
    expect(can('admin', 'verify_payment')).toBe(true)
    expect(can('admin', 'approve_teacher')).toBe(true)
    // Only the owner manages admins/settings — a plain admin must not.
    expect(can('admin', 'manage_admins_settings')).toBe(false)
    expect(can('owner', 'manage_admins_settings')).toBe(true)
  })

  it('matches booking/payment sides of the marketplace', () => {
    expect(can('parent', 'create_booking')).toBe(true)
    expect(can('parent', 'upload_payment_proof')).toBe(true)
    expect(can('teacher', 'create_booking')).toBe(false)
    expect(can('teacher', 'answer_booking')).toBe(true)
    expect(can('parent', 'answer_booking')).toBe(false)
    expect(can('teacher', 'view_id_documents')).toBe(true)
    expect(can('parent', 'view_id_documents')).toBe(false)
  })

  it('admin roles are exactly admin + owner', () => {
    expect([...ADMIN_ROLES].sort()).toEqual(['admin', 'owner'])
    expect(isAdminRole('admin')).toBe(true)
    expect(isAdminRole('owner')).toBe(true)
    expect(isAdminRole('teacher')).toBe(false)
    expect(isAdminRole(null)).toBe(false)
  })

  it('hasAnyRole/visibleForRole give the owner every surface', () => {
    expect(hasAnyRole('owner', ['teacher'])).toBe(true)
    expect(hasAnyRole('teacher', ['admin'])).toBe(false)
    expect(visibleForRole('owner', ['parent'])).toBe(true)
    expect(visibleForRole('parent', ['teacher'])).toBe(false)
    expect(visibleForRole('parent', undefined)).toBe(true)
    expect(visibleForRole(null, ['teacher'])).toBe(true)
  })
})
