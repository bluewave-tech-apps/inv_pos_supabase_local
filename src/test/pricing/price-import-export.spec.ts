/**
 * Vitest: Price List Bulk Import/Export Tests (User Story 8)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { PriceImportExportService } from '@/modules/pricing/services/price-import-export.service'
import { PriceExportGenerator } from '@/modules/pricing/utils/price-export-generator'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'

describe('User Story 8: Bulk Import/Export & Dry-Run Validation', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('T070-1: should block bulk import into a PUBLISHED or RETIRED price list version', async () => {
    const p = prisma as any
    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(10),
      versionNumber: 1,
      status: 'PUBLISHED',
      priceList: { code: 'RETAIL' },
    })

    await expect(
      PriceImportExportService.validateDryRun({
        versionId: '10',
        companyId: '1',
        csvContent: 'product_sku,variant_sku,uom_code,unit_price\nSKU-1,,,100.0000',
      })
    ).rejects.toThrow('Cannot import items into a PUBLISHED price list version')
  })

  it('T070-2: should flag invalid SKUs and negative prices in dry-run validation', async () => {
    const p = prisma as any
    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(20),
      versionNumber: 2,
      status: 'DRAFT',
      priceList: { code: 'WHOLESALE' },
    })

    // Mock catalog containing only SKU-VALID
    vi.spyOn(p.product, 'findMany').mockResolvedValue([
      {
        id: BigInt(100),
        sku: 'SKU-VALID',
        variants: [],
      },
    ])

    vi.spyOn(p.unitOfMeasure, 'findMany').mockResolvedValue([
      { id: BigInt(1), code: 'PCS' },
    ])

    const csvContent = [
      'product_sku,product_name,variant_sku,variant_name,uom_code,unit_price',
      'SKU-VALID,Valid Item,,,PCS,50.0000',
      'SKU-INVALID,Invalid Item,,,PCS,60.0000', // Invalid SKU error
      'SKU-VALID,Valid Item,,,PCS,-10.0000', // Negative price error
    ].join('\n')

    const result = await PriceImportExportService.validateDryRun({
      versionId: '20',
      companyId: '1',
      csvContent,
    })

    expect(result.canCommit).toBe(false)
    expect(result.totalRows).toBe(3)
    expect(result.validRows).toBe(1)
    expect(result.invalidRows).toBe(2)

    expect(result.errors.some((e) => e.sku === 'SKU-INVALID')).toBe(true)
    expect(result.errors.some((e) => e.error.includes('invalid') || e.error.includes('non-negative'))).toBe(true)
  })

  it('T070-3: should validate clean CSV and commit items atomically', async () => {
    const p = prisma as any
    vi.spyOn(p.priceListVersion, 'findUnique').mockResolvedValue({
      id: BigInt(30),
      versionNumber: 3,
      status: 'DRAFT',
      priceListId: BigInt(1),
      priceList: { code: 'SPECIAL' },
    })

    vi.spyOn(p.product, 'findMany').mockResolvedValue([
      { id: BigInt(201), sku: 'SKU-PROD-A', variants: [] },
      { id: BigInt(202), sku: 'SKU-PROD-B', variants: [] },
    ])

    vi.spyOn(p.unitOfMeasure, 'findMany').mockResolvedValue([
      { id: BigInt(1), code: 'PCS' },
    ])

    const csvContent = [
      'product_sku,product_name,variant_sku,variant_name,uom_code,unit_price',
      'SKU-PROD-A,Prod A,,,PCS,120.0000',
      'SKU-PROD-B,Prod B,,,PCS,250.0000',
    ].join('\n')

    const dryRun = await PriceImportExportService.validateDryRun({
      versionId: '30',
      companyId: '1',
      csvContent,
    })

    expect(dryRun.canCommit).toBe(true)
    expect(dryRun.errors.length).toBe(0)
    expect(dryRun.validRows).toBe(2)

    // Commit import
    vi.spyOn(prisma, '$transaction').mockImplementation(async (callback: any) => {
      const mockTx = {
        priceListItem: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: BigInt(99) }),
        },
        priceListQuantityTier: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({}),
        },
      }
      return callback(mockTx)
    })

    const auditSpy = vi.spyOn(PricingAuditService, 'logAction').mockResolvedValue({} as any)

    const commitResult = await PriceImportExportService.commitImport({
      versionId: '30',
      companyId: '1',
      rows: dryRun.parsedRows,
      actorEmployeeId: '1',
    })

    expect(commitResult.success).toBe(true)
    expect(commitResult.importedCount).toBe(2)
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ITEMS_UPDATED',
      })
    )
  })

  it('T070-4: should generate correctly formatted CSV export', () => {
    const rows = [
      {
        productSku: 'SKU-100',
        productName: 'Sample Product',
        uomCode: 'PCS',
        unitPrice: '100.0000',
        tierMinQty: '10.0000',
        tierUnitPrice: '90.0000',
      },
    ]

    const csv = PriceExportGenerator.generateCsv(rows)
    expect(csv).toContain('product_sku,product_name,variant_sku')
    expect(csv).toContain('SKU-100,Sample Product,,,PCS,100.0000,10.0000,90.0000')
  })
})
