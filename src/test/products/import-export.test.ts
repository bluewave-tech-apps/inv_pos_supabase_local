import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { ImportExportService } from '@/modules/products/services/import-export.service'

describe('Bulk Catalog Import & Export (User Story 7)', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let testCategoryCode: string
  let testUomId: bigint
  let testUomCode: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    testCategoryCode = `CAT-IMP-${Date.now()}`
    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: testCategoryCode,
        name: 'Import Test Category',
      },
    })
    testCategoryId = cat.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id
    testUomCode = uom.code
  })

  afterAll(async () => {
    await prisma.productSkuHistory.deleteMany({
      where: { product: { productCode: { startsWith: 'IMP-TST-' } } },
    })
    await prisma.product.deleteMany({
      where: { companyId: testCompanyId, productCode: { startsWith: 'IMP-TST-' } },
    })
    await prisma.productCategory.deleteMany({
      where: { id: testCategoryId },
    })
  })

  it('should run non-destructive dry-run validation on valid CSV file', async () => {
    const csvContent = `productCode,name,categoryCode,primarySku,baseUomCode
IMP-TST-01,Valid Test Product 1,${testCategoryCode},SKU-IMP-01-${Date.now()},${testUomCode}
IMP-TST-02,Valid Test Product 2,${testCategoryCode},SKU-IMP-02-${Date.now()},${testUomCode}`

    const dryRun = await ImportExportService.validateImport(testCompanyId, csvContent)

    expect(dryRun.totalRows).toBe(2)
    expect(dryRun.validRowsCount).toBe(2)
    expect(dryRun.invalidRowsCount).toBe(0)
    expect(dryRun.isValid).toBe(true)

    // Verify nothing was committed
    const count = await prisma.product.count({
      where: { productCode: { in: ['IMP-TST-01', 'IMP-TST-02'] } },
    })
    expect(count).toBe(0)
  })

  it('should catch validation errors during dry-run (missing fields, invalid category, duplicate SKU)', async () => {
    const duplicateSku = `SKU-DUP-${Date.now()}`
    const csvContent = `productCode,name,categoryCode,primarySku,baseUomCode
,Missing Code Item,${testCategoryCode},${duplicateSku},${testUomCode}
IMP-TST-03,Invalid Cat Item,NON_EXISTENT_CAT,SKU-IMP-03-${Date.now()},${testUomCode}
IMP-TST-04,Duplicate SKU Item,${testCategoryCode},${duplicateSku},${testUomCode}`

    const dryRun = await ImportExportService.validateImport(testCompanyId, csvContent)

    expect(dryRun.isValid).toBe(false)
    expect(dryRun.invalidRowsCount).toBe(3)

    const row1 = dryRun.previewRows.find((r) => r.rowNumber === 2)
    expect(row1?.errors.some((e) => e.includes('code is missing'))).toBe(true)

    const row2 = dryRun.previewRows.find((r) => r.rowNumber === 3)
    expect(row2?.errors.some((e) => e.includes('Category \'NON_EXISTENT_CAT\' not found'))).toBe(true)

    const row3 = dryRun.previewRows.find((r) => r.rowNumber === 4)
    expect(row3?.errors.some((e) => e.includes('Duplicate primary SKU'))).toBe(true)
  })

  it('should execute atomic batch import and create SKU history ledgers', async () => {
    const sku1 = `SKU-IMP-10-${Date.now()}`
    const sku2 = `SKU-IMP-11-${Date.now()}`

    const summary = await ImportExportService.executeImport(testCompanyId, null, {
      rows: [
        {
          productCode: 'IMP-TST-10',
          name: 'Batch Imported Item 10',
          categoryCode: testCategoryCode,
          primarySku: sku1,
          baseUomCode: testUomCode,
          productType: 'STOCKABLE',
        },
        {
          productCode: 'IMP-TST-11',
          name: 'Batch Imported Item 11',
          categoryCode: testCategoryCode,
          primarySku: sku2,
          baseUomCode: testUomCode,
          productType: 'STOCKABLE',
        },
      ],
      autoActivate: true,
    })

    expect(summary.success).toBe(true)
    expect(summary.createdCount).toBe(2)

    // Verify products exist and are active
    const p1 = await prisma.product.findFirst({
      where: { companyId: testCompanyId, productCode: 'IMP-TST-10' },
    })
    expect(p1).not.toBeNull()
    expect(p1?.status).toBe('ACTIVE')

    // Verify SKU history was created
    const h1 = await prisma.productSkuHistory.findFirst({
      where: { companyId: testCompanyId, sku: sku1 },
    })
    expect(h1).not.toBeNull()
    expect(h1?.isCurrent).toBe(true)
  })

  it('should export product catalog to structured CSV', async () => {
    const exported = await ImportExportService.exportCatalog(testCompanyId, {
      format: 'csv',
      categoryId: testCategoryId.toString(),
    })

    expect(exported.rowCount).toBeGreaterThanOrEqual(2)
    expect(exported.csvContent).toContain('productCode,name,nameAr,categoryCode')
    expect(exported.csvContent).toContain('IMP-TST-10')
    expect(exported.csvContent).toContain('IMP-TST-11')
  })
})
