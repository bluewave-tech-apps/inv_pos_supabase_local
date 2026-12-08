/**
 * Phase 3 (US1) Tests: Company Tax CRUD, Deactivation, Historical Deletion Guard,
 * Tax Settings, and RBAC/Company Isolation.
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { CrossCompanyTaxError, TaxInUseError, TaxValidationError } from '@/modules/taxes/types/tax.errors'

describe('US1: Tax Master CRUD, Deactivation, Deletion Guard & Tax Settings', () => {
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
    companyAId = companies[0].id
    companyBId = companies.length >= 2 ? companies[1].id : companies[0].id

    const tt = await prisma.taxType.findFirst({ select: { id: true } })
    const tc = await prisma.taxCategory.findFirst({ select: { id: true } })
    const emp = await prisma.employee.findFirst({ select: { id: true } })
    taxTypeId = tt!.id
    taxCategoryId = tc!.id
    employeeId = emp!.id
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('creates percentage and fixed taxes with initial rate, logs audit, and isolates by company', async () => {
    const vat = await TaxManagementService.createTax(
      companyAId,
      {
        code: `VAT_A_${suffix}`.slice(0, 40),
        name: 'Company A VAT 14%',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
        initialRate: {
          rate: '14',
          effectiveFrom: '2026-01-01',
        },
      },
      employeeId,
    )

    const excise = await TaxManagementService.createTax(
      companyAId,
      {
        code: `EXC_A_${suffix}`.slice(0, 40),
        name: 'Fixed Eco Levy',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'FIXED',
        isCompound: true,
        calculationSequence: 200,
        initialRate: {
          rate: '0',
          fixedAmount: '5.5000',
          effectiveFrom: '2026-01-01',
        },
      },
      employeeId,
    )

    try {
      expect(vat.code).toContain('VAT_A_')
      expect(vat.calculationMethod).toBe('PERCENTAGE')
      expect(excise.calculationMethod).toBe('FIXED')
      expect(excise.isCompound).toBe(true)

      const listA = await TaxManagementService.listTaxes(companyAId)
      expect(listA.some((t) => t.id === vat.id)).toBe(true)
      expect(listA.some((t) => t.id === excise.id)).toBe(true)

      if (companyBId !== companyAId) {
        await expect(TaxManagementService.getTax(companyBId, vat.id)).rejects.toThrow(
          CrossCompanyTaxError,
        )
      }

      const updated = await TaxManagementService.updateTax(
        companyAId,
        vat.id,
        { name: 'Company A VAT Updated', calculationSequence: 110 },
        employeeId,
      )
      expect(updated.name).toBe('Company A VAT Updated')
      expect(updated.calculationSequence).toBe(110)

      const deactivated = await TaxManagementService.deactivateTax(
        companyAId,
        vat.id,
        'Superseded by new tax code',
        employeeId,
      )
      expect(deactivated.isActive).toBe(false)

      const audits = await prisma.taxAuditLog.findMany({
        where: { companyId: companyAId, entityId: vat.id },
      })
      expect(audits.map((a) => a.action)).toEqual(
        expect.arrayContaining(['CREATE', 'UPDATE', 'DEACTIVATE']),
      )
    } finally {
      await prisma.taxAuditLog.deleteMany({
        where: { companyId: companyAId, entityId: { in: [vat.id, excise.id] } },
      }).catch(() => undefined)
      await prisma.taxRate.deleteMany({ where: { taxId: { in: [BigInt(vat.id), BigInt(excise.id)] } } })
      await prisma.tax.deleteMany({ where: { id: { in: [BigInt(vat.id), BigInt(excise.id)] } } })
    }
  })

  it('blocks deletion when a tax is historically referenced by a group or product', async () => {
    const tax = await TaxManagementService.createTax(
      companyAId,
      {
        code: `DEL_BLK_${suffix}`.slice(0, 40),
        name: 'Referenced Tax',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
      },
      employeeId,
    )
    const group = await TaxManagementService.createTaxGroup(
      companyAId,
      {
        code: `GRP_BLK_${suffix}`.slice(0, 40),
        name: 'Blocking Group',
        items: [{ taxId: tax.id, sequence: 100, isActive: true }],
      },
      employeeId,
    )

    try {
      await expect(TaxManagementService.deleteTax(companyAId, tax.id, employeeId)).rejects.toThrow(
        TaxInUseError,
      )
    } finally {
      await prisma.taxGroupItem.deleteMany({ where: { taxGroupId: group.id } })
      await prisma.taxGroup.delete({ where: { id: group.id } })
      await prisma.tax.delete({ where: { id: BigInt(tax.id) } })
    }
  })

  it('reads and updates company Tax Settings and rejects invalid precision', async () => {
    const initial = await TaxManagementService.getTaxSettings(companyAId)
    expect(initial.companyId).toBe(companyAId.toString())

    const updated = await TaxManagementService.updateTaxSettings(
      companyAId,
      {
        defaultPricingMode: 'INCLUSIVE',
        roundingMethod: 'HALF_EVEN',
        roundingPrecision: 3,
        roundingLevel: 'DOCUMENT_TAX_SUMMARY',
        zeroValueFixedTaxPolicy: 'WAIVE',
        ruleConflictPolicy: 'USE_HIGHEST_PRIORITY',
        allowManualTaxOverride: true,
        requireOverrideApproval: true,
        requireExemptionApproval: true,
        allowSelfApprovalExemption: false,
        allowSelfApprovalOverride: false,
        defaultTaxGroupId: null,
      },
      employeeId,
    )
    expect(updated.defaultPricingMode).toBe('INCLUSIVE')
    expect(updated.roundingMethod).toBe('HALF_EVEN')
    expect(updated.roundingPrecision).toBe(3)
    expect(updated.roundingLevel).toBe('DOCUMENT_TAX_SUMMARY')

    await expect(
      TaxManagementService.updateTaxSettings(
        companyAId,
        {
          ...updated,
          roundingPrecision: 6,
        },
        employeeId,
      ),
    ).rejects.toThrow(TaxValidationError)

    // Restore sensible default for downstream tests
    await TaxManagementService.updateTaxSettings(
      companyAId,
      {
        defaultPricingMode: initial.defaultPricingMode,
        roundingMethod: initial.roundingMethod,
        roundingPrecision: initial.roundingPrecision,
        roundingLevel: initial.roundingLevel,
        zeroValueFixedTaxPolicy: initial.zeroValueFixedTaxPolicy,
        ruleConflictPolicy: initial.ruleConflictPolicy,
        allowManualTaxOverride: initial.allowManualTaxOverride,
        requireOverrideApproval: initial.requireOverrideApproval,
        requireExemptionApproval: initial.requireExemptionApproval,
        allowSelfApprovalExemption: initial.allowSelfApprovalExemption,
        allowSelfApprovalOverride: initial.allowSelfApprovalOverride,
        defaultTaxGroupId: initial.defaultTaxGroupId,
      },
      employeeId,
    )
  })
})
