import { describe, it, expect } from 'vitest'
import {
  createEmployeeSchema,
  inviteEmployeeSchema,
  updateEmployeeSchema,
  acceptInvitationFormSchema,
} from '@/modules/employees/schemas/employee.schema'

describe('Employee Schema & Linking Verification', () => {
  describe('createEmployeeSchema', () => {
    it('validates a valid employee creation input', () => {
      const valid = {
        firstName: 'Marcus',
        lastName: 'Vance',
        email: 'marcus.vance@enterprise.local',
        primaryBranchId: '1',
        jobTitle: 'Inventory Lead',
        status: 'DRAFT',
      }
      const res = createEmployeeSchema.safeParse(valid)
      expect(res.success).toBe(true)
    })

    it('rejects employee with missing primaryBranchId', () => {
      const invalid = {
        firstName: 'Marcus',
        lastName: 'Vance',
        email: 'marcus.vance@enterprise.local',
        primaryBranchId: '',
      }
      const res = createEmployeeSchema.safeParse(invalid)
      expect(res.success).toBe(false)
    })
  })

  describe('inviteEmployeeSchema', () => {
    it('allows valid invite payload with initial roles', () => {
      const valid = {
        firstName: 'Elena',
        lastName: 'Rostova',
        email: 'elena.rostova@enterprise.local',
        primaryBranchId: '1',
        initialRoles: [
          {
            roleId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
            scopeType: 'BRANCH' as const,
            targetBranchIds: ['1', '2'],
          },
        ],
      }
      const res = inviteEmployeeSchema.safeParse(valid)
      expect(res.success).toBe(true)
    })
  })

  describe('updateEmployeeSchema', () => {
    it('validates partial employee updates', () => {
      const update = {
        id: '101',
        jobTitle: 'Senior Warehouse Director',
        status: 'ACTIVE' as const,
      }
      const res = updateEmployeeSchema.safeParse(update)
      expect(res.success).toBe(true)
    })
  })

  describe('acceptInvitationFormSchema', () => {
    it('enforces password equality and length for invitation completion', () => {
      const valid = {
        token: 'supa-invite-token-xyz',
        password: 'SecurePassword123!',
        confirmPassword: 'SecurePassword123!',
      }
      const res = acceptInvitationFormSchema.safeParse(valid)
      expect(res.success).toBe(true)
    })

    it('fails when token is empty', () => {
      const invalid = {
        token: '',
        password: 'SecurePassword123!',
        confirmPassword: 'SecurePassword123!',
      }
      const res = acceptInvitationFormSchema.safeParse(invalid)
      expect(res.success).toBe(false)
    })
  })
})

