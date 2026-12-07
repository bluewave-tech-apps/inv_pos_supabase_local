/**
 * Foundation RBAC, Idempotent Seed, RLS & DB Immutability Tests (T012)
 * Feature: 022-sales-pricing-channels
 */

import 'dotenv/config'
import { describe, it, expect, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import { seedSalesPricingChannels } from '../../../prisma/seeds/sales-pricing-channels.seed'

const FEATURE_022_PERMISSIONS = [
  'sales.settings.update',
  'sales.settings.general.manage',
  'sales.settings.channels.view',
  'sales.settings.channels.manage',
  'sales.settings.default_channel.manage',
  'sales.settings.pricing.manage',
  'sales.settings.override_limits.manage',
  'sales.settings.minimum_price.manage',
  'sales.settings.customer_pricing.manage',
  'sales.settings.promotions.manage',
  'sales.settings.approvals.manage',
  'sales.channels.assign_users',
  'sales.channels.assign_roles',
  'sales.pricing.view',
  'sales.pricing.resolve',
  'sales.pricing.customer_specific.view',
  'sales.pricing.customer_specific.create',
  'sales.pricing.customer_specific.update',
  'sales.pricing.customer_specific.delete',
  'sales.pricing.override',
  'sales.pricing.override_request',
  'sales.pricing.override_approve',
  'sales.pricing.override_reject',
  'sales.pricing.minimum_price.view',
  'sales.pricing.minimum_price.manage',
  'sales.pricing.minimum_price.override',
  'sales.pricing.audit.view',
  'sales.pricing.audit.export',
  'sales.promotions.channels.view',
  'sales.promotions.channels.manage',
  'users.sales_channel.manage',
  'roles.sales_channel.manage',
  'users.pricing_policy.manage',
  'roles.pricing_policy.manage',
]

describe('Phase 2 Foundation: RBAC Catalog, Idempotent Seed, RLS & Immutability', () => {
  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('registers all 34 Feature 022 permission keys in STANDARD_PERMISSIONS and database', async () => {
    const catalogKeys = new Set(STANDARD_PERMISSIONS.map((p) => p.key))
    for (const key of FEATURE_022_PERMISSIONS) {
      expect(catalogKeys.has(key)).toBe(true)
    }

    const dbPerms = await prisma.permission.findMany({
      where: { key: { in: FEATURE_022_PERMISSIONS } },
      select: { key: true, isActive: true },
    })
    expect(dbPerms).toHaveLength(FEATURE_022_PERMISSIONS.length)
    expect(dbPerms.every((p) => p.isActive)).toBe(true)
  })

  it('enforces conservative role grants (sales_rep/pos_cashier lack approvals/min-price override/export)', async () => {
    const restrictedKeys = [
      'sales.pricing.override_approve',
      'sales.pricing.minimum_price.override',
      'sales.pricing.audit.export',
      'sales.settings.override_limits.manage',
    ]

    for (const roleKey of ['sales_representative', 'sales_associate', 'pos_cashier', 'cashier']) {
      const def = DEFAULT_ROLES.find((r) => r.key === roleKey)
      expect(def).toBeDefined()
      for (const rk of restrictedKeys) {
        expect(def!.defaultPermissionKeys).not.toContain(rk)
      }
      expect(def!.defaultPermissionKeys).toContain('sales.pricing.override_request')
    }

    const pricingMgr = DEFAULT_ROLES.find((r) => r.key === 'pricing_manager')
    expect(pricingMgr?.defaultPermissionKeys).toEqual(
      expect.arrayContaining([
        'sales.settings.pricing.manage',
        'sales.settings.override_limits.manage',
        'sales.settings.minimum_price.manage',
        'sales.pricing.minimum_price.manage',
        'sales.pricing.audit.export',
      ])
    )
  })

  it('is idempotent when running seedSalesPricingChannels repeatedly', async () => {
    const first = await seedSalesPricingChannels()
    const second = await seedSalesPricingChannels()
    expect(first.upsertedPermissions).toBeGreaterThanOrEqual(FEATURE_022_PERMISSIONS.length)
    expect(second.upsertedPermissions).toBe(first.upsertedPermissions)
    expect(second.grantedRolePermissions).toBe(0)
  })

  it('enables Row-Level Security (RLS) on all 7 new Feature 022 tables', async () => {
    const newTables = [
      'role_sales_channels',
      'employee_sales_channels',
      'price_override_policies',
      'customer_pricing_rules',
      'customer_pricing_rule_versions',
      'minimum_selling_prices',
      'price_change_audit_logs',
    ]

    const rows = await prisma.$queryRaw<Array<{ tablename: string; rowsecurity: boolean }>>`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename = ANY(${newTables}::text[])
    `

    expect(rows).toHaveLength(newTables.length)
    for (const row of rows) {
      expect(row.rowsecurity).toBe(true)
    }
  })

  it('enforces DB-level immutability triggers rejecting UPDATE and DELETE on price_change_audit_logs and customer_pricing_rule_versions', async () => {
    const triggers = await prisma.$queryRaw<Array<{ tgname: string; relname: string }>>`
      SELECT t.tgname, c.relname
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      WHERE NOT t.tgisinternal
        AND c.relname IN ('price_change_audit_logs', 'customer_pricing_rule_versions')
    `

    const triggerNames = triggers.map((t) => `${t.relname}:${t.tgname}`)
    expect(triggerNames).toContain('price_change_audit_logs:trg_prevent_price_audit_mutation')
    expect(triggerNames).toContain(
      'customer_pricing_rule_versions:trg_prevent_customer_pricing_version_mutation'
    )

    // Verify actual trigger rejection using an existing company + employee inside a rolled-back savepoint
    const company = await prisma.company.findFirst({ select: { id: true } })
    const employee = await prisma.employee.findFirst({ select: { id: true } })
    if (company && employee) {
      await expect(
        prisma.$transaction(async (tx) => {
          const inserted = await tx.priceChangeAuditLog.create({
            data: {
              companyId: company.id,
              eventType: 'PRICE_RECALCULATION',
              actorEmployeeId: employee.id,
              actorRoleContext: ['test'],
              correlationId: `immutability-test-${Date.now()}`,
            },
          })

          await tx.$executeRawUnsafe(
            `UPDATE public.price_change_audit_logs SET override_reason = 'tampered' WHERE id = $1`,
            inserted.id
          )
        })
      ).rejects.toThrow(/immutable|prohibited/i)

      await expect(
        prisma.$transaction(async (tx) => {
          const inserted = await tx.priceChangeAuditLog.create({
            data: {
              companyId: company.id,
              eventType: 'PRICE_RECALCULATION',
              actorEmployeeId: employee.id,
              actorRoleContext: ['test'],
              correlationId: `immutability-del-test-${Date.now()}`,
            },
          })

          await tx.$executeRawUnsafe(
            `DELETE FROM public.price_change_audit_logs WHERE id = $1`,
            inserted.id
          )
        })
      ).rejects.toThrow(/immutable|prohibited/i)
    }
  })
})
