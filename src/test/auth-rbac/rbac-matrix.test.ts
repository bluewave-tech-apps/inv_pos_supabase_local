import { describe, it, expect } from 'vitest'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'

describe('RBAC Roles & Matrix Consistency Tests', () => {
  it('defines exactly 17 standard roles (12 business + 5 system)', () => {
    expect(DEFAULT_ROLES.length).toBe(17)

    const systemRoles = DEFAULT_ROLES.filter((r) => r.roleType === 'SYSTEM')
    const businessRoles = DEFAULT_ROLES.filter((r) => r.roleType === 'BUSINESS')

    expect(systemRoles.length).toBe(5)
    expect(businessRoles.length).toBe(12)
  })

  it('guarantees Super Admin role is system protected', () => {
    const superAdmin = DEFAULT_ROLES.find((r) => r.key === 'super_admin')
    expect(superAdmin).toBeDefined()
    expect(superAdmin?.isSystemProtected).toBe(true)
    expect(superAdmin?.defaultPermissionKeys.length).toBeGreaterThan(50)
  })

  it('ensures all role keys are unique', () => {
    const keys = DEFAULT_ROLES.map((r) => r.key)
    const uniqueKeys = new Set(keys)
    expect(uniqueKeys.size).toBe(DEFAULT_ROLES.length)
  })

  it('ensures Cashier has restricted permissions (no admin/delete access)', () => {
    const cashier = DEFAULT_ROLES.find((r) => r.key === 'cashier')
    expect(cashier).toBeDefined()

    const perms = cashier?.defaultPermissionKeys || []
    expect(perms).toContain('pos.terminal.view')
    expect(perms).toContain('pos.sale.create')
    expect(perms).not.toContain('products.product.delete')
    expect(perms).not.toContain('security.roles.manage')
  })
})

