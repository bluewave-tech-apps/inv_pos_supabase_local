import { describe, it, expect } from 'vitest'
import {
  createPermissionOverrideSchema,
  revokePermissionOverrideSchema,
  evaluateEffectivePermission,
} from '@/modules/rbac/schemas/override.schema'

describe('User Permission Overrides & Strict DENY Precedence (User Story 7)', () => {
  describe('Zod Validation Rules', () => {
    it('validates a valid GRANT override with reason', () => {
      const valid = {
        employeeId: '10',
        permissionId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        effect: 'GRANT' as const,
        scopeType: 'COMPANY' as const,
        reason: 'Temporary audit access for quarterly financial compliance',
      }
      const res = createPermissionOverrideSchema.safeParse(valid)
      expect(res.success).toBe(true)
    })

    it('rejects short or empty reason', () => {
      const invalid = {
        employeeId: '10',
        permissionId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        effect: 'DENY' as const,
        reason: 'No',
      }
      const res = createPermissionOverrideSchema.safeParse(invalid)
      expect(res.success).toBe(false)
    })

    it('enforces branchId when scopeType is BRANCH', () => {
      const invalid = {
        employeeId: '10',
        permissionId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        effect: 'DENY' as const,
        scopeType: 'BRANCH' as const,
        reason: 'Restricted from branch 1 operations',
      }
      const res = createPermissionOverrideSchema.safeParse(invalid)
      expect(res.success).toBe(false)

      const valid = {
        ...invalid,
        branchId: '1',
      }
      const validRes = createPermissionOverrideSchema.safeParse(valid)
      expect(validRes.success).toBe(true)
    })

    it('enforces revocation reason validation', () => {
      const invalid = {
        overrideId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        revocationReason: '',
      }
      expect(revokePermissionOverrideSchema.safeParse(invalid).success).toBe(false)

      const valid = {
        overrideId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        revocationReason: 'Audit review completed, standard permissions restored',
      }
      expect(revokePermissionOverrideSchema.safeParse(valid).success).toBe(true)
    })
  })

  describe('Strict DENY Precedence Evaluation', () => {
    const rolePermissions = ['inventory.products.view', 'inventory.products.update']

    it('allows access when role grants permission and no overrides exist', () => {
      const res = evaluateEffectivePermission({
        targetPermission: 'inventory.products.update',
        roleGrantedPermissions: rolePermissions,
        overrides: [],
      })
      expect(res.allowed).toBe(true)
      expect(res.decisionTrace).toContain('via assigned role grant')
    })

    it('STRICT PRECEDENCE: Explicit DENY override blocks access even when role grants permission', () => {
      const res = evaluateEffectivePermission({
        targetPermission: 'inventory.products.update',
        roleGrantedPermissions: rolePermissions,
        overrides: [
          {
            permissionKey: 'inventory.products.update',
            effect: 'DENY',
            status: 'ACTIVE',
            effectiveFrom: new Date(Date.now() - 60000),
          },
        ],
      })
      expect(res.allowed).toBe(false)
      expect(res.decisionTrace).toContain('Explicit DENY override')
      expect(res.matchedOverride?.effect).toBe('DENY')
    })

    it('GRANT override grants access to a permission not held by role', () => {
      const res = evaluateEffectivePermission({
        targetPermission: 'finance.reports.view',
        roleGrantedPermissions: rolePermissions, // does not have finance.reports.view
        overrides: [
          {
            permissionKey: 'finance.reports.view',
            effect: 'GRANT',
            status: 'ACTIVE',
            effectiveFrom: new Date(Date.now() - 60000),
          },
        ],
      })
      expect(res.allowed).toBe(true)
      expect(res.decisionTrace).toContain('Explicit GRANT override')
      expect(res.matchedOverride?.effect).toBe('GRANT')
    })

    it('ignores expired DENY override and honors valid role grant', () => {
      const res = evaluateEffectivePermission({
        targetPermission: 'inventory.products.update',
        roleGrantedPermissions: rolePermissions,
        overrides: [
          {
            permissionKey: 'inventory.products.update',
            effect: 'DENY',
            status: 'ACTIVE',
            effectiveFrom: new Date(Date.now() - 86400000), // 1 day ago
            effectiveTo: new Date(Date.now() - 3600000), // expired 1 hour ago
          },
        ],
      })
      expect(res.allowed).toBe(true)
      expect(res.decisionTrace).toContain('via assigned role grant')
    })

    it('ignores REVOKED overrides', () => {
      const res = evaluateEffectivePermission({
        targetPermission: 'inventory.products.update',
        roleGrantedPermissions: rolePermissions,
        overrides: [
          {
            permissionKey: 'inventory.products.update',
            effect: 'DENY',
            status: 'REVOKED',
            effectiveFrom: new Date(Date.now() - 86400000),
          },
        ],
      })
      expect(res.allowed).toBe(true)
    })

    it('respects scope boundary: DENY for Branch 1 does not deny access in Branch 2', () => {
      const overrides = [
        {
          permissionKey: 'inventory.products.update',
          effect: 'DENY' as const,
          status: 'ACTIVE' as const,
          scopeType: 'BRANCH' as const,
          branchId: '1',
          effectiveFrom: new Date(Date.now() - 60000),
        },
      ]

      // In Branch 1: denied
      const resBranch1 = evaluateEffectivePermission({
        targetPermission: 'inventory.products.update',
        roleGrantedPermissions: rolePermissions,
        overrides,
        context: { branchId: '1' },
      })
      expect(resBranch1.allowed).toBe(false)

      // In Branch 2: allowed by role
      const resBranch2 = evaluateEffectivePermission({
        targetPermission: 'inventory.products.update',
        roleGrantedPermissions: rolePermissions,
        overrides,
        context: { branchId: '2' },
      })
      expect(resBranch2.allowed).toBe(true)
    })
  })
})

