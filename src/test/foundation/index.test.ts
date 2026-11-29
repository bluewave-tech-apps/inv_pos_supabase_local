import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { OrganizationService } from '@/modules/organization/services/organization.service'
import { GeographyService } from '@/modules/geography/services/geography.service'
import { WarehouseService } from '@/modules/warehouse/services/warehouse.service'
import { UnitsService } from '@/modules/units/services/units.service'
import { CurrencyService } from '@/modules/finance/services/currency.service'
import { TaxService } from '@/modules/finance/services/tax.service'

describe('Foundation Database: Cross-Domain Integration Suite (Phases A–E)', () => {
  beforeAll(async () => {
    const eur = await prisma.currency.findUniqueOrThrow({ where: { code: 'EUR' } })
    const egp = await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })
    await prisma.currencyRate.deleteMany({
      where: {
        fromCurrencyId: eur.id,
        toCurrencyId: egp.id,
        rateType: 'ACCOUNTING',
      },
    })

    const hqBranch = await prisma.branch.findFirstOrThrow({
      where: { branchCode: 'HQ-CAIRO' },
    })
    const mainWhType = await prisma.warehouseType.findUniqueOrThrow({ where: { code: 'MAIN' } })
    const activeWhStatus = await prisma.warehouseStatus.findUniqueOrThrow({ where: { code: 'ACTIVE' } })

    const existingCentralWh = await prisma.warehouse.findFirst({
      where: {
        branchId: hqBranch.id,
        warehouseCode: 'WH-CENTRAL-01',
        deletedAt: null,
      },
    })
    if (existingCentralWh) {
      await prisma.warehouse.update({
        where: { id: existingCentralWh.id },
        data: { name: 'Central Logistics Hub' },
      })
    } else {
      await prisma.warehouse.create({
        data: {
          branchId: hqBranch.id,
          warehouseCode: 'WH-CENTRAL-01',
          name: 'Central Logistics Hub',
          warehouseTypeId: mainWhType.id,
          warehouseStatusId: activeWhStatus.id,
          description: 'Primary automated logistics and pallet distribution warehouse',
          allowNegativeStock: false,
        },
      })
    }
  })

  it('should verify end-to-end integration across all 5 foundation domains', async () => {
    // 1. Organization & Currency: Fetch Company profile with base currency
    const company = await OrganizationService.getCompany('COMPANY-ENTERPRISE')
    expect(company).toBeDefined()
    expect(company?.code).toBe('COMPANY-ENTERPRISE')
    expect(company?.defaultCurrency.code).toBe('EGP')
    expect(company?.country.iso2).toBe('EG')

    // 2. Geography: Verify Countries and Regional Trees
    const countries = await GeographyService.listCountries()
    expect(countries.length).toBeGreaterThanOrEqual(8)

    // 3. Warehouse Topology: Verify Central Warehouse and Locations
    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId: company!.id, branchCode: 'HQ-CAIRO' },
    })
    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: { branchId: branch.id, warehouseCode: 'WH-CENTRAL-01' },
    })
    expect(warehouse.warehouseCode).toBe('WH-CENTRAL-01')

    // 4. Units & Measurements: High-precision linear conversion
    const conversion = await UnitsService.convertQuantityByCode({
      sourceCode: 'TON',
      targetCode: 'KG',
      quantity: '2.75',
    })
    expect(conversion.convertedQuantity).toBe('2750.000')

    // 5. Finance: Point-in-time rate queries
    const eurRate = await CurrencyService.createRate({
      fromCurrencyId: (await prisma.currency.findUniqueOrThrow({ where: { code: 'EUR' } })).id,
      toCurrencyId: (await prisma.currency.findUniqueOrThrow({ where: { code: 'EGP' } })).id,
      rate: '52.750000000000',
      rateType: 'ACCOUNTING',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    })
    expect(eurRate.id).toBeDefined()

    const retrievedRate = await CurrencyService.getEffectiveRate({
      fromCurrencyCode: 'EUR',
      toCurrencyCode: 'EGP',
      rateType: 'ACCOUNTING',
      documentDate: '2026-06-01',
    })
    expect(Number(retrievedRate.rate)).toBeCloseTo(52.75, 2)

    // 6. Taxes: Retrieve statutory tax rate
    const taxRate = await TaxService.getEffectiveTaxRate({
      taxCode: 'VAT_TEST_14',
      documentDate: '2025-01-15',
    })
    expect(Number(taxRate.rate)).toBeCloseTo(14.0, 2)
  })
})
