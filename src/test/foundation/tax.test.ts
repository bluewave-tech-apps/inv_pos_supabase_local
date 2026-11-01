import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { TaxService, NoTaxRateFoundError } from '@/modules/finance/services/tax.service'

describe('Foundation: Taxes & Jurisdictions (User Story 6)', () => {
  let jurisdictionId: bigint
  let vatTypeId: number
  let standardCategoryId: number
  let taxId: bigint

  beforeAll(async () => {
    const jur = await prisma.taxJurisdiction.findFirstOrThrow({ where: { code: 'EGY-ETA' } })
    const tt = await prisma.taxType.findUniqueOrThrow({ where: { code: 'VAT' } })
    const tc = await prisma.taxCategory.findUniqueOrThrow({ where: { code: 'STANDARD' } })

    jurisdictionId = jur.id
    vatTypeId = tt.id
    standardCategoryId = tc.id

    let tax = await prisma.tax.findFirst({
      where: { jurisdictionId, code: 'VAT_TEST_14' },
    })

    if (!tax) {
      tax = await TaxService.createTax({
        jurisdictionId,
        taxTypeId: vatTypeId,
        taxCategoryId: standardCategoryId,
        code: 'VAT_TEST_14',
        name: 'Standard 14% VAT',
        isCompound: false,
        isActive: true,
      })
    } else {
      await prisma.taxRate.deleteMany({ where: { taxId: tax.id } })
    }
    taxId = tax.id
  })

  it('should list tax jurisdictions linked to country', async () => {
    const jurisdictions = await TaxService.listJurisdictions()
    expect(jurisdictions.length).toBeGreaterThanOrEqual(1)
    expect(jurisdictions.some((j) => j.code === 'EGY-ETA')).toBe(true)
  })

  it('should record date-effective tax rate and retrieve rate for document date', async () => {
    await TaxService.createTaxRate({
      taxId,
      rate: '14.000000',
      effectiveFrom: '2024-01-01',
      effectiveTo: '2026-12-31',
    })

    const result = await TaxService.getEffectiveTaxRate({
      taxCode: 'VAT_TEST_14',
      documentDate: '2025-06-15',
    })

    expect(Number(result.rate)).toBeCloseTo(14.0, 2)
    expect(result.tax.code).toBe('VAT_TEST_14')
    expect(result.jurisdiction.code).toBe('EGY-ETA')
  })

  it('should enforce GiST exclusion constraint rejecting overlapping tax rate periods', async () => {
    // Current period is [2024-01-01, 2026-12-31)
    // Attempt overlapping period [2025-01-01, 2027-01-01)
    await expect(
      TaxService.createTaxRate({
        taxId,
        rate: '15.000000',
        effectiveFrom: '2025-01-01', // Overlaps!
        effectiveTo: '2027-01-01',
      })
    ).rejects.toThrow()
  })

  it('should allow consecutive non-overlapping tax rate period starting at effectiveTo boundary', async () => {
    const nextRate = await TaxService.createTaxRate({
      taxId,
      rate: '16.000000',
      effectiveFrom: '2026-12-31', // Exact exclusive boundary of previous
      effectiveTo: '2028-12-31',
    })

    expect(nextRate.id).toBeDefined()

    // Query on 2027-03-01 returns 16.0
    const result = await TaxService.getEffectiveTaxRate({
      taxCode: 'VAT_TEST_14',
      documentDate: '2027-03-01',
    })

    expect(Number(result.rate)).toBeCloseTo(16.0, 2)
  })

  it('should reject tax rates exceeding 100% or below 0%', async () => {
    await expect(
      TaxService.createTaxRate({
        taxId,
        rate: '105.000000', // Invalid: > 100
        effectiveFrom: '2030-01-01',
      })
    ).rejects.toThrow()
  })

  it('should throw NoTaxRateFoundError when no rate covers the queried document date', async () => {
    await expect(
      TaxService.getEffectiveTaxRate({
        taxCode: 'VAT_TEST_14',
        documentDate: '2020-01-01', // Prior to effectiveFrom
      })
    ).rejects.toThrow(NoTaxRateFoundError)
  })
})
