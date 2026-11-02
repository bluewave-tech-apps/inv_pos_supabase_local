import { describe, it, expect } from 'vitest'
import {
  createRoleAssignmentSchema,
  revokeRoleAssignmentSchema,
} from '@/modules/rbac/schemas/assignment.schema'

describe('Scoping & Role Assignment Rules', () => {
  it('accepts COMPANY scope without explicit branch or warehouse targets', () => {
    const valid = {
      employeeId: '10',
      roleId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      scopeType: 'COMPANY' as const,
      assignmentReason: 'Corporate director company-wide assignment',
    }
    const res = createRoleAssignmentSchema.safeParse(valid)
    expect(res.success).toBe(true)
  })

  it('requires targetBranchIds when scopeType is BRANCH', () => {
    const invalid = {
      employeeId: '10',
      roleId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      scopeType: 'BRANCH' as const,
      targetBranchIds: [],
    }
    const res = createRoleAssignmentSchema.safeParse(invalid)
    expect(res.success).toBe(false)
  })

  it('accepts BRANCH scope with valid branch targets', () => {
    const valid = {
      employeeId: '10',
      roleId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      scopeType: 'BRANCH' as const,
      targetBranchIds: ['1', '2'],
    }
    const res = createRoleAssignmentSchema.safeParse(valid)
    expect(res.success).toBe(true)
  })

  it('requires mandatory revocation justification', () => {
    const invalid = {
      assignmentId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      revocationReason: '',
    }
    const res = revokeRoleAssignmentSchema.safeParse(invalid)
    expect(res.success).toBe(false)

    const valid = {
      assignmentId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      revocationReason: 'Staff reassigned to North Regional Facility',
    }
    const validRes = revokeRoleAssignmentSchema.safeParse(valid)
    expect(validRes.success).toBe(true)
  })
})

