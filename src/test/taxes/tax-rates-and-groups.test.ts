/**
 * Phase 3 (US1) Tests: Effective-Dated Non-Overlapping Tax Rates,
 * Historical Date Lookups, and Tax Group CRUD.
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { TaxValidationError } from '@/modules/taxes/types/tax.errors'

describe('US1: Effective-Dated Tax Rates & Tax Groups', () => {
  let companyAId: bigint
  let taxTypeId: number
  let taxCategoryId: number
  let employeeId: bigint
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`

  beforeAll(async () => {
    const company = await prisma.company.findFirst({ orderBy: { id: 'asc' }, select: { id: true } })
    const tt = await prisma.taxType.findFirst({ select: { id: true } })
    const tc = await prisma.taxCategory.findFirst({ select: { id: true } })
    const emp = await prisma.employee.findFirst({ select: { id: true } })
    companyAId = company!.id
    taxTypeId = tt!.id
    taxCategoryId = tc!.id
    employeeId = emp!.id
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('rejects overlapping active rates, supports historical date lookup, and allows deactivating & replacing', async () => {
    const tax = await TaxManagementService.createTax(
      companyAId,
      {
        code: `RATE_HIST_${suffix}`.slice(0, 40),
        name: 'Rate History VAT',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
      },
      employeeId,
    )

    try {
      const r1 = await TaxManagementService.createTaxRate(
        companyAId,
        {
          taxId: tax.id,
          rate: '13.000000',
          effectiveFrom: '2025-01-01',
          effectiveTo: '2026-01-01',
          notes: '2025 statutory rate',
        },
        employeeId,
      )

      const r2 = await TaxManagementService.createTaxRate(
        companyAId,
        {
          taxId: tax.id,
          rate: '14.000000',
          effectiveFrom: '2026-01-01',
          effectiveTo: null,
          notes: '2026 statutory rate',
        },
        employeeId,
      )

      // Overlapping rate must be rejected
      await expect(
        TaxManagementService.createTaxRate(
          companyAId,
          {
            taxId: tax.id,
            rate: '15.000000',
            effectiveFrom: '2026-06-01',
            effectiveTo: '2026-12-31',
          },
          employeeId,
        ),
      ).rejects.toThrow(TaxValidationError)

      // Historical lookup in 2025 returns 13%; in 2026 returns 14%
      const rate2025 = await TaxManagementService.getEffectiveRateOnDate(
        companyAId,
        tax.id,
        '2025-06-15',
      )
      expect(rate2025?.rate).toBe('13.000000')

      const rate2026 = await TaxManagementService.getEffectiveRateOnDate(
        companyAId,
        tax.id,
        '2026-06-15',
      )
      expect(rate2026?.rate).toBe('14.000000')

      // Deactivate r2 and insert replacement 15% starting 2026-07-01
      await TaxManagementService.updateTaxRate(
        companyAId,
        r2.id,
        { effectiveTo: '2026-07-01' },
        employeeId,
      )
      const r3 = await TaxManagementService.createTaxRate(
        companyAId,
        {
          taxId: tax.id,
          rate: '15.000000',
          effectiveFrom: '2026-07-01',
          effectiveTo: null,
        },
        employeeId,
      )
      expect(r3.rate).toBe('15.000000')
      expect(r1.id).not.toBe(r3.id)
    } finally {
      await prisma.taxRate.deleteMany({ where: { taxId: BigInt(tax.id) } })
      await prisma.tax.delete({ where: { id: BigInt(tax.id) } })
    }
  })

  it('creates and updates ordered multi-tax Tax Groups', async () => {
    const t1 = await TaxManagementService.createTax(
      companyAId,
      {
        code: `G1_${suffix}`.slice(0, 40),
        name: 'Base VAT',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
      },
      employeeId,
    )
    const t2 = await TaxManagementService.createTax(
      companyAId,
      {
        code: `G2_${suffix}`.slice(0, 40),
        name: 'Table Tax',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: true,
        calculationSequence: 200,
      },
      employeeId,
    )

    let groupId: string | null = null
    try {
      const group = await TaxManagementService.createTaxGroup(
        companyAId,
        {
          code: `STD_BUNDLE_${suffix}`.slice(0, 40),
          name: 'Standard VAT + Table Tax',
          items: [
            { taxId: t1.id, sequence: 100, isActive: true },
            { taxId: t2.id, sequence: 200, isActive: true },
          ],
        },
        employeeId,
      )
      groupId = group.id
      expect(group.items).toHaveLength(2)
      expect(group.items[0].taxId).toBe(t1.id)
      expect(group.items[1].taxId).toBe(t2.id)

      const updated = await TaxManagementService.updateTaxGroup(
        companyAId,
        group.id,
        {
          code: group.code,
          name: 'Updated VAT Only Group',
          isActive: true,
          items: [{ taxId: t1.id, sequence: 50, isActive: true }],
        },
        employeeId,
      )
      expect(updated.name).toBe('Updated VAT Only Group')
      expect(updated.items).toHaveLength(1)
      expect(updated.items[0].sequence).toBe(50)
    } finally {
      if (groupId) {
        await prisma.taxGroupItem.deleteMany({ where: { taxGroupId: groupId } })
        await prisma.taxGroup.delete({ where: { id: groupId } })
      }
      await prisma.tax.deleteMany({ where: { id: { in: [BigInt(t1.id), BigInt(t2.id)] } } })
    }
  })
})
