import { describe, it, expect } from 'vitest'
import { evaluateEffectivePermission } from '@/modules/rbac/schemas/override.schema'

describe('Super Admin Root Guarantee & Overrides Inviolability', () => {
  it('guarantees access to any permission when isSuperAdmin is true, even with an active DENY override', () => {
    const result = evaluateEffectivePermission({
      targetPermission: 'finance.payroll.confidential',
      roleGrantedPermissions: [],
      isSuperAdmin: true,
      overrides: [
        {
          permissionKey: 'finance.payroll.confidential',
          effect: 'DENY',
          status: 'ACTIVE',
          effectiveFrom: new Date(Date.now() - 10000),
          effectiveTo: null,
        },
      ],
    })

    expect(result.allowed).toBe(true)
    expect(result.decisionTrace).toContain('Super Admin root guarantee granted')
  })

  it('guarantees access when wildcard * is present in role-granted permissions', () => {
    const result = evaluateEffectivePermission({
      targetPermission: 'arbitrary.custom.action',
      roleGrantedPermissions: ['*'],
      overrides: [
        {
          permissionKey: 'arbitrary.custom.action',
          effect: 'DENY',
          status: 'ACTIVE',
          effectiveFrom: new Date(Date.now() - 10000),
        },
      ],
    })

    expect(result.allowed).toBe(true)
    expect(result.decisionTrace).toContain('Super Admin root guarantee granted')
  })

  it('guarantees access when system.super_admin is in role-granted permissions', () => {
    const result = evaluateEffectivePermission({
      targetPermission: 'security.screens.view',
      roleGrantedPermissions: ['system.super_admin'],
      overrides: [],
    })

    expect(result.allowed).toBe(true)
    expect(result.decisionTrace).toContain('Super Admin root guarantee granted')
  })

  it('enforces normal DENY precedence for standard non-super-admin users', () => {
    const result = evaluateEffectivePermission({
      targetPermission: 'inventory.stock.view',
      roleGrantedPermissions: ['inventory.stock.view'],
      isSuperAdmin: false,
      overrides: [
        {
          permissionKey: 'inventory.stock.view',
          effect: 'DENY',
          status: 'ACTIVE',
          effectiveFrom: new Date(Date.now() - 10000),
        },
      ],
    })

    expect(result.allowed).toBe(false)
    expect(result.decisionTrace).toContain('Explicit DENY override')
  })
})

