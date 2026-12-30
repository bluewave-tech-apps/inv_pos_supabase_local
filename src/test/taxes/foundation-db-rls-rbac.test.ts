/**
 * Phase 2 Foundation Verification:
 * - DB Constraints (check constraints, GiST active-filtered rate overlap exclusion)
 * - Cross-Company FK Consistency Triggers
 * - Historical Referenced Tax Deletion Guard Trigger
 * - Immutable Audit Logs & Locked Snapshot Triggers
 * - Multi-Company PostgreSQL RLS Isolation
 * - 26-Permission RBAC Catalog & Idempotent Seed
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry'
import {
  seedTaxManagement,
  TAX_MANAGEMENT_PERMISSION_KEYS,
} from '../../../prisma/seeds/tax-management.seed'

describe('Phase 2 Foundation: Tax Schema, Constraints, Triggers, RLS & RBAC', () => {
  let companyAId: bigint
  let companyBId: bigint
  let taxTypeId: number
  let taxCategoryId: number
  let employeeId: bigint
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`

  beforeAll(async () => {
    const companies = await prisma.company.findMany({
      orderBy: { id: 'asc' },
      take: 2,
      select: { id: true, countryId: true, defaultCurrencyId: true },
    })
    expect(companies.length).toBeGreaterThanOrEqual(1)
    companyAId = companies[0].id

    if (companies.length >= 2) {
      companyBId = companies[1].id
    } else {
      const createdB = await prisma.company.create({
        data: {
          code: `TAX_TEST_B_${suffix}`.slice(0, 30),
          legalName: 'Tax Test Company B',
          countryId: companies[0].countryId,
          defaultCurrencyId: companies[0].defaultCurrencyId,
        },
        select: { id: true },
      })
      companyBId = createdB.id
    }

    let tt = await prisma.taxType.findFirst({ select: { id: true } })
    if (!tt) {
      tt = await prisma.taxType.create({
        data: { code: `TT_${suffix}`.slice(0, 30), name: 'Test VAT Type' },
        select: { id: true },
      })
    }
    taxTypeId = tt.id

    let tc = await prisma.taxCategory.findFirst({ select: { id: true } })
    if (!tc) {
      tc = await prisma.taxCategory.create({
        data: { code: `TC_${suffix}`.slice(0, 30), name: 'Standard Category' },
        select: { id: true },
      })
    }
    taxCategoryId = tc.id

    const emp = await prisma.employee.findFirst({ select: { id: true } })
    expect(emp).not.toBeNull()
    employeeId = emp!.id
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('registers taxes module navigation, 10 screens, and all 26 permissions in registry & DB', async () => {
    const taxModule = STANDARD_MODULES.find((m) => m.key === 'taxes')
    expect(taxModule).toBeDefined()
    expect(taxModule?.isNavVisible).toBe(true)
    expect(taxModule?.routePrefix).toBe('/taxes')

    const taxScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'taxes')
    expect(taxScreens).toHaveLength(10)

    const catalogKeys = new Set(STANDARD_PERMISSIONS.map((p) => p.key))
    for (const key of TAX_MANAGEMENT_PERMISSION_KEYS) {
      expect(catalogKeys.has(key)).toBe(true)
    }

    const dbPerms = await prisma.permission.findMany({
      where: { key: { in: [...TAX_MANAGEMENT_PERMISSION_KEYS] } },
      select: { key: true, isActive: true },
    })
    expect(dbPerms).toHaveLength(26)
    expect(dbPerms.every((p) => p.isActive)).toBe(true)
  })

  it('enforces conservative role grants and idempotent seedTaxManagement()', async () => {
    const cashier = DEFAULT_ROLES.find((r) => r.key === 'pos_cashier')
    expect(cashier).toBeDefined()
    expect(cashier!.defaultPermissionKeys).toContain('taxes.calculate')
    expect(cashier!.defaultPermissionKeys).toContain('tax_override.request')
    expect(cashier!.defaultPermissionKeys).not.toContain('tax_override.approve')
    expect(cashier!.defaultPermissionKeys).not.toContain('tax_rules.approve')
    expect(cashier!.defaultPermissionKeys).not.toContain('tax_settings.update')

    const first = await seedTaxManagement()
    const second = await seedTaxManagement()
    expect(first.upsertedPermissions).toBe(26)
    expect(second.upsertedPermissions).toBe(26)
    expect(second.grantedRolePermissions).toBe(0)
    expect(second.ensuredTaxSettings).toBe(0)
  })

  it('enables PostgreSQL Row-Level Security on all 11 company-owned tax tables', async () => {
    const taxTables = [
      'taxes',
      'tax_rates',
      'tax_groups',
      'tax_group_items',
      'tax_settings',
      'tax_rules',
      'tax_exemptions',
      'product_taxes',
      'variant_taxes',
      'transaction_line_taxes',
      'tax_audit_logs',
    ]

    const rows = await prisma.$queryRaw<Array<{ tablename: string; rowsecurity: boolean }>>`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename = ANY(${taxTables}::text[])
    `
    expect(rows).toHaveLength(taxTables.length)
    for (const r of rows) {
      expect(r.rowsecurity, `RLS must be enabled on ${r.tablename}`).toBe(true)
    }
  })

  it('rejects overlapping active tax rates via GiST exclusion while allowing inactive historical rates', async () => {
    const tax = await prisma.tax.create({
      data: {
        companyId: companyAId,
        taxTypeId,
        taxCategoryId,
        code: `GIST_${suffix}`.slice(0, 40),
        name: 'GiST Overlap Tax',
        calculationMethod: 'PERCENTAGE',
        calculationSequence: 100,
      },
    })

    try {
      await prisma.taxRate.create({
        data: {
          companyId: companyAId,
          taxId: tax.id,
          rate: '14.000000',
          effectiveFrom: new Date('2026-01-01'),
          effectiveTo: new Date('2026-07-01'),
          isActive: true,
        },
      })

      // Overlapping active rate MUST fail at DB GiST level
      await expect(
        prisma.taxRate.create({
          data: {
            companyId: companyAId,
            taxId: tax.id,
            rate: '15.000000',
            effectiveFrom: new Date('2026-06-01'),
            effectiveTo: new Date('2026-12-31'),
            isActive: true,
          },
        }),
      ).rejects.toThrow()

      // Inactive rate for the same window MUST succeed (partial GiST WHERE is_active = true)
      const inactiveRate = await prisma.taxRate.create({
        data: {
          companyId: companyAId,
          taxId: tax.id,
          rate: '12.000000',
          effectiveFrom: new Date('2026-01-01'),
          effectiveTo: new Date('2026-07-01'),
          isActive: false,
        },
      })
      expect(inactiveRate.isActive).toBe(false)
    } finally {
      await prisma.taxRate.deleteMany({ where: { taxId: tax.id } })
      await prisma.tax.delete({ where: { id: tax.id } })
    }
  })

  it('blocks cross-company relationships via database trigger', async () => {
    const taxA = await prisma.tax.create({
      data: {
        companyId: companyAId,
        taxTypeId,
        taxCategoryId,
        code: `XA_${suffix}`.slice(0, 40),
        name: 'Company A Tax',
      },
    })
    const groupB = await prisma.taxGroup.create({
      data: {
        companyId: companyBId,
        code: `XGB_${suffix}`.slice(0, 40),
        name: 'Company B Tax Group',
      },
    })

    try {
      // Attempt inserting tax from Company A into Company B tax group
      await expect(
        prisma.taxGroupItem.create({
          data: {
            companyId: companyBId,
            taxGroupId: groupB.id,
            taxId: taxA.id,
            sequence: 100,
          },
        }),
      ).rejects.toThrow(/Cross-company/i)
    } finally {
      await prisma.taxGroup.delete({ where: { id: groupB.id } })
      await prisma.tax.delete({ where: { id: taxA.id } })
    }
  })

  it('prevents UPDATE/DELETE on tax_audit_logs and blocks deletion of historically referenced tax', async () => {
    const audit = await prisma.taxAuditLog.create({
      data: {
        companyId: companyAId,
        actorEmployeeId: employeeId,
        action: 'CREATE',
        entityType: 'TAX',
        entityId: `test-${suffix}`,
        afterState: { code: 'TEST' },
      },
    })

    await expect(
      prisma.$executeRaw`UPDATE public.tax_audit_logs SET reason = 'tampered' WHERE id = ${audit.id}::uuid`,
    ).rejects.toThrow(/append-only and immutable/i)

    await expect(
      prisma.$executeRaw`DELETE FROM public.tax_audit_logs WHERE id = ${audit.id}::uuid`,
    ).rejects.toThrow(/append-only and immutable/i)

    // Referenced tax deletion block
    const tax = await prisma.tax.create({
      data: {
        companyId: companyAId,
        taxTypeId,
        taxCategoryId,
        code: `REF_${suffix}`.slice(0, 40),
        name: 'Referenced Tax',
      },
    })
    const group = await prisma.taxGroup.create({
      data: {
        companyId: companyAId,
        code: `REFG_${suffix}`.slice(0, 40),
        name: 'Ref Group',
      },
    })
    await prisma.taxGroupItem.create({
      data: {
        companyId: companyAId,
        taxGroupId: group.id,
        taxId: tax.id,
        sequence: 100,
      },
    })

    try {
      await expect(prisma.tax.delete({ where: { id: tax.id } })).rejects.toThrow(
        /historically referenced/i,
      )
    } finally {
      await prisma.taxGroupItem.deleteMany({ where: { taxGroupId: group.id } })
      await prisma.taxGroup.delete({ where: { id: group.id } })
      await prisma.tax.delete({ where: { id: tax.id } })
    }
  })

  it('enforces multi-company RLS isolation under authenticated role', async () => {
    const taxA = await prisma.tax.create({
      data: {
        companyId: companyAId,
        taxTypeId,
        taxCategoryId,
        code: `RLSA_${suffix}`.slice(0, 40),
        name: 'RLS Tax A',
      },
    })
    const taxB = await prisma.tax.create({
      data: {
        companyId: companyBId,
        taxTypeId,
        taxCategoryId,
        code: `RLSB_${suffix}`.slice(0, 40),
        name: 'RLS Tax B',
      },
    })

    const empCompanyA = await prisma.employee.findFirst({
      where: {
        primaryBranch: { companyId: companyAId },
        authUserId: { not: null },
        status: 'ACTIVE',
      },
      select: { authUserId: true },
    })

    try {
      if (empCompanyA?.authUserId) {
        const visibleRows = await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('request.jwt.claim.sub', ${empCompanyA.authUserId}, true)`
          await tx.$executeRaw`SELECT set_config('request.jwt.claims', ${JSON.stringify({ sub: empCompanyA.authUserId, role: 'authenticated' })}, true)`
          await tx.$executeRaw`SET LOCAL ROLE authenticated`
          return tx.$queryRaw<Array<{ id: bigint; company_id: bigint }>>`
            SELECT id, company_id FROM public.taxes WHERE id IN (${taxA.id}, ${taxB.id})
          `
        })
        expect(visibleRows.every((r) => r.company_id === companyAId)).toBe(true)
        expect(visibleRows.some((r) => r.id === taxB.id)).toBe(false)
      } else {
        // Verify RLS policies exist on public.taxes if no active authUserId fixture exists in DB
        const policies = await prisma.$queryRaw<Array<{ policyname: string }>>`
          SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'taxes'
        `
        expect(policies.map((p) => p.policyname)).toEqual(
          expect.arrayContaining(['taxes_select', 'taxes_insert', 'taxes_update', 'taxes_delete']),
        )
      }
    } finally {
      await prisma.tax.delete({ where: { id: taxA.id } })
      await prisma.tax.delete({ where: { id: taxB.id } })
    }
  })
})
