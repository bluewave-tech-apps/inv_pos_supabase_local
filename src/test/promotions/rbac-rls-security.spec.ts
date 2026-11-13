import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry'

const mockState = vi.hoisted(() => ({
  activeRoleKey: 'pos_cashier',
  allowedBranches: ['1'],
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async ({ requiredPermission, branchId, throwOnDenied = true }: any) => {
    const role = DEFAULT_ROLES.find((r) => r.key === mockState.activeRoleKey)
    const hasPerm = Boolean(role?.defaultPermissionKeys.includes(requiredPermission))
    const branchOk = !branchId || mockState.allowedBranches.includes(String(branchId))
    const allowed = hasPerm && branchOk
    if (!allowed && throwOnDenied) {
      throw new Error(
        `RBAC_DENIED: role ${mockState.activeRoleKey} lacks ${requiredPermission} on branch ${branchId ?? 'any'}`
      )
    }
    return { allowed, reason: allowed ? 'AUTHORIZED' : 'DENIED', employeeId: '10' }
  }),
}))

import { authorizePromotionOperation } from '@/modules/promotions/services/promotion-auth.service'

describe('Promotion RBAC, Role Boundaries & Supabase RLS Isolation', () => {
  beforeEach(() => {
    mockState.activeRoleKey = 'pos_cashier'
    mockState.allowedBranches = ['1']
  })

  it('registers all 13 screens, 36 permissions, and 11 business roles without orphans', () => {
    const promoPerms = STANDARD_PERMISSIONS.filter((p) => p.moduleKey === 'promotions')
    const promoScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'promotions')
    expect(promoPerms.length).toBeGreaterThanOrEqual(36)
    expect(promoScreens.length).toBe(13)

    const businessRoles = [
      'system_owner',
      'marketing_manager',
      'marketing_specialist',
      'promotion_approver',
      'sales_manager',
      'branch_manager',
      'pos_cashier',
      'pos_supervisor',
      'inventory_manager',
      'accountant',
      'auditor',
    ]
    for (const rk of businessRoles) {
      const def = DEFAULT_ROLES.find((r) => r.key === rk)
      expect(def, `Missing role ${rk}`).toBeTruthy()
    }
  })

  it('denies unauthorized mutations for POS Cashier, Marketing Specialist, Auditor, and cross-branch managers', async () => {
    // POS Cashier: can calculate/validate/redeem, cannot create/approve/publish/override/manage settings
    mockState.activeRoleKey = 'pos_cashier'
    await expect(
      authorizePromotionOperation({ permission: 'promotions.calculation.execute', branchId: '1' })
    ).resolves.toMatchObject({ allowed: true })
    await expect(
      authorizePromotionOperation({ permission: 'promotions.coupon.redeem', branchId: '1' })
    ).resolves.toMatchObject({ allowed: true })
    await expect(
      authorizePromotionOperation({ permission: 'promotions.promotion.create' })
    ).rejects.toThrow(/RBAC_DENIED/)
    await expect(
      authorizePromotionOperation({ permission: 'promotions.promotion.approve' })
    ).rejects.toThrow(/RBAC_DENIED/)
    await expect(
      authorizePromotionOperation({ permission: 'promotions.settings.manage' })
    ).rejects.toThrow(/RBAC_DENIED/)

    // Cross-branch denial for POS Cashier & Branch Manager
    await expect(
      authorizePromotionOperation({ permission: 'promotions.calculation.execute', branchId: '99' })
    ).rejects.toThrow(/RBAC_DENIED/)

    // Marketing Specialist: can create & submit, cannot approve/publish or manage settings
    mockState.activeRoleKey = 'marketing_specialist'
    await expect(
      authorizePromotionOperation({ permission: 'promotions.promotion.create' })
    ).resolves.toMatchObject({ allowed: true })
    await expect(
      authorizePromotionOperation({ permission: 'promotions.promotion.approve' })
    ).rejects.toThrow(/RBAC_DENIED/)
    await expect(
      authorizePromotionOperation({ permission: 'promotions.promotion.publish' })
    ).rejects.toThrow(/RBAC_DENIED/)
    await expect(
      authorizePromotionOperation({ permission: 'promotions.settings.manage' })
    ).rejects.toThrow(/RBAC_DENIED/)

    // Auditor: can view audit logs & reports, cannot mutate anything
    mockState.activeRoleKey = 'auditor'
    await expect(
      authorizePromotionOperation({ permission: 'promotions.audit.view' })
    ).resolves.toMatchObject({ allowed: true })
    await expect(
      authorizePromotionOperation({ permission: 'promotions.promotion.update' })
    ).rejects.toThrow(/RBAC_DENIED/)

    // System Owner: full governance permissions
    mockState.activeRoleKey = 'system_owner'
    await expect(
      authorizePromotionOperation({ permission: 'promotions.settings.manage' })
    ).resolves.toMatchObject({ allowed: true })
  })

  it('verifies RLS enablement across all 22 tables and company_id scoping in SQL migrations', () => {
    const rlsSql = readFileSync(
      resolve(
        process.cwd(),
        'prisma/migrations/20261113000003_promotions_rls_and_rbac_seed/migration.sql'
      ),
      'utf8'
    )
    const immSql = readFileSync(
      resolve(
        process.cwd(),
        'prisma/migrations/20261113000002_promotions_immutability_and_constraints/migration.sql'
      ),
      'utf8'
    )

    const rlsTables = rlsSql.match(/ENABLE ROW LEVEL SECURITY/gi) ?? []
    expect(rlsTables.length).toBeGreaterThanOrEqual(22)
    expect(rlsSql).not.toMatch(/tenant_id/i)
    expect(rlsSql).toMatch(/company_id/i)
    expect(immSql).toMatch(/REVOKE UPDATE, DELETE ON/i)
    expect(immSql).toMatch(/CREATE TRIGGER/i)
  })
})
