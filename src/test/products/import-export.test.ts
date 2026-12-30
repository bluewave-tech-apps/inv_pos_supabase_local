import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { ImportExportService } from '@/modules/products/services/import-export.service'
import { flattenCategoryTree } from '@/modules/products/utils/category-tree'
import {
  buildCatalogImportTemplateCsv,
  normalizeCsvHeaderKey,
  normalizeCsvProductType,
} from '@/modules/products/utils/csv-headers'
import type { ProductCategoryDto } from '@/modules/products/types/products.types'

describe('Bulk Catalog Import & Export (User Story 7)', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let testCategoryCode: string
  let testChildCategoryId: bigint
  let testGrandchildCategoryId: bigint
  let testSiblingCategoryId: bigint
  let testBrandAId: bigint
  let testBrandACode: string
  let testBrandBId: bigint
  let testUomId: bigint
  let testUomCode: string
  let testPrefix: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({
      where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } },
    })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId
    const stamp = Date.now()
    testPrefix = `IMP-TST-${stamp}`

    testCategoryCode = `CAT-IMP-${stamp}`
    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: testCategoryCode,
        name: 'Import Test Category',
      },
    })
    testCategoryId = cat.id

    const childCat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        parentCategoryId: testCategoryId,
        code: `CAT-IMP-CHD-${stamp}`,
        name: 'Import Child Category',
      },
    })
    testChildCategoryId = childCat.id

    const grandchildCat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        parentCategoryId: testChildCategoryId,
        code: `CAT-IMP-GRD-${stamp}`,
        name: 'Import Grandchild Category',
      },
    })
    testGrandchildCategoryId = grandchildCat.id

    const siblingCat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: `CAT-IMP-SIB-${stamp}`,
        name: 'Import Sibling Category',
      },
    })
    testSiblingCategoryId = siblingCat.id

    testBrandACode = `BRD-IMP-A-${stamp}`
    const brandA = await prisma.brand.create({
      data: {
        companyId: testCompanyId,
        code: testBrandACode,
        name: 'Import Brand A',
      },
    })
    testBrandAId = brandA.id

    const brandB = await prisma.brand.create({
      data: {
        companyId: testCompanyId,
        code: `BRD-IMP-B-${stamp}`,
        name: 'Import Brand B',
      },
    })
    testBrandBId = brandB.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id
    testUomCode = uom.code
  })

  afterAll(async () => {
    await prisma.productBarcode.deleteMany({
      where: { companyId: testCompanyId, product: { productCode: { startsWith: testPrefix } } },
    })
    await prisma.productSkuHistory.deleteMany({
      where: { companyId: testCompanyId, product: { productCode: { startsWith: testPrefix } } },
    })
    await prisma.product.deleteMany({
      where: { companyId: testCompanyId, productCode: { startsWith: testPrefix } },
    })
    await prisma.productCategory.deleteMany({
      where: {
        id: {
          in: [
            testGrandchildCategoryId,
            testChildCategoryId,
            testSiblingCategoryId,
            testCategoryId,
          ].filter(Boolean),
        },
      },
    })
    await prisma.brand.deleteMany({
      where: { id: { in: [testBrandAId, testBrandBId].filter(Boolean) } },
    })
  })

  it('should run non-destructive dry-run validation on valid CSV file', async () => {
    const csvContent = `productCode,name,categoryCode,primarySku,baseUomCode
${testPrefix}-01,Valid Test Product 1,${testCategoryCode},SKU-${testPrefix}-01,${testUomCode}
${testPrefix}-02,Valid Test Product 2,${testCategoryCode},SKU-${testPrefix}-02,${testUomCode}`

    const dryRun = await ImportExportService.validateImport(testCompanyId, csvContent)

    expect(dryRun.totalRows).toBe(2)
    expect(dryRun.validRowsCount).toBe(2)
    expect(dryRun.invalidRowsCount).toBe(0)
    expect(dryRun.isValid).toBe(true)

    const count = await prisma.product.count({
      where: { productCode: { in: [`${testPrefix}-01`, `${testPrefix}-02`] } },
    })
    expect(count).toBe(0)
  })

  it('should catch validation errors during dry-run (missing fields, invalid category, duplicate SKU)', async () => {
    const duplicateSku = `SKU-DUP-${Date.now()}`
    const csvContent = `productCode,name,categoryCode,primarySku,baseUomCode
,Missing Code Item,${testCategoryCode},${duplicateSku},${testUomCode}
${testPrefix}-03,Invalid Cat Item,NON_EXISTENT_CAT,SKU-${testPrefix}-03,${testUomCode}
${testPrefix}-04,Duplicate SKU Item,${testCategoryCode},${duplicateSku},${testUomCode}`

    const dryRun = await ImportExportService.validateImport(testCompanyId, csvContent)

    expect(dryRun.isValid).toBe(false)
    expect(dryRun.invalidRowsCount).toBe(3)

    const row1 = dryRun.previewRows.find((r) => r.rowNumber === 2)
    expect(row1?.errors.some((e) => e.includes('code is missing'))).toBe(true)

    const row2 = dryRun.previewRows.find((r) => r.rowNumber === 3)
    expect(row2?.errors.some((e) => e.includes("Category 'NON_EXISTENT_CAT' not found"))).toBe(true)

    const row3 = dryRun.previewRows.find((r) => r.rowNumber === 4)
    expect(row3?.errors.some((e) => e.includes('Duplicate primary SKU'))).toBe(true)
  })

  it('should execute atomic batch import and create SKU history ledgers', async () => {
    const sku1 = `SKU-${testPrefix}-10`
    const sku2 = `SKU-${testPrefix}-11`

    const summary = await ImportExportService.executeImport(testCompanyId, null, {
      rows: [
        {
          productCode: `${testPrefix}-10`,
          name: 'Batch Imported Item 10',
          categoryCode: testCategoryCode,
          primarySku: sku1,
          baseUomCode: testUomCode,
          productType: 'STOCKABLE',
        },
        {
          productCode: `${testPrefix}-11`,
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

    const p1 = await prisma.product.findFirst({
      where: { companyId: testCompanyId, productCode: `${testPrefix}-10` },
    })
    expect(p1).not.toBeNull()
    expect(p1?.status).toBe('ACTIVE')

    const h1 = await prisma.productSkuHistory.findFirst({
      where: { companyId: testCompanyId, sku: sku1 },
    })
    expect(h1).not.toBeNull()
    expect(h1?.isCurrent).toBe(true)
  })

  it('should export product catalog to structured UTF-8 BOM CSV (legacy single categoryId)', async () => {
    const exported = await ImportExportService.exportCatalog(testCompanyId, {
      format: 'csv',
      categoryId: testCategoryId.toString(),
      includeSubcategories: false,
      includeUnbranded: false,
      includeExtendedFields: false,
    })

    expect(exported.csvContent.startsWith('\uFEFF')).toBe(true)
    expect(exported.rowCount).toBe(2)
    expect(exported.fileName).toMatch(/^products_export_cat-.*\.csv$/)
    expect(exported.csvContent).toContain('productCode,name,nameAr,categoryCode')
    expect(exported.csvContent).toContain(`${testPrefix}-10`)
    expect(exported.csvContent).toContain(`${testPrefix}-11`)
  })

  describe('Extended Catalog Export Filtering & Counts', () => {
    const stamp = Date.now()
    let parentBrandAProductCode: string
    let childBrandBProductCode: string
    let grandchildUnbrandedProductCode: string
    let siblingBrandAProductCode: string

    beforeAll(async () => {
      parentBrandAProductCode = `${testPrefix}-EXP-PA`
      childBrandBProductCode = `${testPrefix}-EXP-CB`
      grandchildUnbrandedProductCode = `${testPrefix}-EXP-GU`
      siblingBrandAProductCode = `${testPrefix}-EXP-SA`

      const p1 = await prisma.product.create({
        data: {
          companyId: testCompanyId,
          productCode: parentBrandAProductCode,
          name: 'Parent Brand A Item',
          nameAr: 'منتج تصنيف أب',
          description: 'Parent product extended description',
          categoryId: testCategoryId,
          brandId: testBrandAId,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: testUomId,
          primarySku: `SKU-${parentBrandAProductCode}`,
          isFragile: true,
          imageUrl: 'https://example.com/parent.png',
        },
      })

      await prisma.productBarcode.createMany({
        data: [
          {
            companyId: testCompanyId,
            productId: p1.id,
            barcode: `629${stamp.toString().slice(-9)}1`,
            barcodeType: 'EAN13',
            isPrimary: true,
          },
          {
            companyId: testCompanyId,
            productId: p1.id,
            barcode: `629${stamp.toString().slice(-9)}2`,
            barcodeType: 'CODE128',
            isPrimary: false,
          },
        ],
      })

      await prisma.product.create({
        data: {
          companyId: testCompanyId,
          productCode: childBrandBProductCode,
          name: 'Child Brand B Item',
          categoryId: testChildCategoryId,
          brandId: testBrandBId,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: testUomId,
          primarySku: `SKU-${childBrandBProductCode}`,
        },
      })

      await prisma.product.create({
        data: {
          companyId: testCompanyId,
          productCode: grandchildUnbrandedProductCode,
          name: 'Grandchild Unbranded Item',
          categoryId: testGrandchildCategoryId,
          brandId: null,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: testUomId,
          primarySku: `SKU-${grandchildUnbrandedProductCode}`,
        },
      })

      await prisma.product.create({
        data: {
          companyId: testCompanyId,
          productCode: siblingBrandAProductCode,
          name: 'Sibling Brand A Item',
          categoryId: testSiblingCategoryId,
          brandId: testBrandAId,
          productType: 'STOCKABLE',
          status: 'ACTIVE',
          baseUomId: testUomId,
          primarySku: `SKU-${siblingBrandAProductCode}`,
        },
      })
    })

    it('exports ALL products with BOM and products_export_all_ filename', async () => {
      const filter = {
        format: 'csv' as const,
        mode: 'ALL' as const,
        includeSubcategories: true,
        includeUnbranded: false,
        includeExtendedFields: false,
      }
      const [countRes, exportRes] = await Promise.all([
        ImportExportService.countExportProducts(testCompanyId, filter),
        ImportExportService.exportCatalog(testCompanyId, filter),
      ])

      expect(countRes.rowCount).toBe(exportRes.rowCount)
      expect(exportRes.rowCount).toBeGreaterThanOrEqual(6)
      expect(exportRes.fileName).toMatch(/^products_export_all_\d{4}-\d{2}-\d{2}\.csv$/)
      expect(exportRes.csvContent.startsWith('\uFEFF')).toBe(true)
    })

    it('includes nested descendant subcategories when includeSubcategories is true', async () => {
      const withDescendants = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testCategoryId.toString()],
        includeSubcategories: true,
        includeUnbranded: false,
        includeExtendedFields: false,
      })
      const countWith = await ImportExportService.countExportProducts(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testCategoryId.toString()],
        includeSubcategories: true,
        includeUnbranded: false,
        includeExtendedFields: false,
      })

      expect(countWith.resolvedCategoryCount).toBe(3)
      expect(countWith.rowCount).toBe(withDescendants.rowCount)
      expect(withDescendants.rowCount).toBe(5) // 2 imported + parent + child + grandchild
      expect(withDescendants.csvContent).toContain(parentBrandAProductCode)
      expect(withDescendants.csvContent).toContain(childBrandBProductCode)
      expect(withDescendants.csvContent).toContain(grandchildUnbrandedProductCode)
      expect(withDescendants.csvContent).not.toContain(siblingBrandAProductCode)

      const directOnly = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testCategoryId.toString()],
        includeSubcategories: false,
        includeUnbranded: false,
        includeExtendedFields: false,
      })

      expect(directOnly.rowCount).toBe(3) // 2 imported + parent only
      expect(directOnly.csvContent).toContain(parentBrandAProductCode)
      expect(directOnly.csvContent).not.toContain(childBrandBProductCode)
      expect(directOnly.csvContent).not.toContain(grandchildUnbrandedProductCode)
    })

    it('supports multiple categoryIds and AND combination with brandIds', async () => {
      const filter = {
        format: 'csv' as const,
        mode: 'FILTERED' as const,
        categoryIds: [testCategoryId.toString(), testSiblingCategoryId.toString()],
        brandIds: [testBrandAId.toString()],
        includeSubcategories: true,
        includeUnbranded: false,
        includeExtendedFields: false,
      }
      const [countRes, exportRes] = await Promise.all([
        ImportExportService.countExportProducts(testCompanyId, filter),
        ImportExportService.exportCatalog(testCompanyId, filter),
      ])

      expect(countRes.rowCount).toBe(2)
      expect(exportRes.rowCount).toBe(2)
      expect(exportRes.fileName).toMatch(/^products_export_filtered_\d{4}-\d{2}-\d{2}\.csv$/)
      expect(exportRes.csvContent).toContain(parentBrandAProductCode)
      expect(exportRes.csvContent).toContain(siblingBrandAProductCode)
      expect(exportRes.csvContent).not.toContain(childBrandBProductCode)
      expect(exportRes.csvContent).not.toContain(grandchildUnbrandedProductCode)
    })

    it('filters by brandIds and unbranded option', async () => {
      const brandOnly = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        brandIds: [testBrandAId.toString()],
        includeSubcategories: true,
        includeUnbranded: false,
        includeExtendedFields: false,
      })
      expect(brandOnly.rowCount).toBe(2)
      expect(brandOnly.fileName).toContain(testBrandACode.toLowerCase())

      const brandPlusUnbranded = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testCategoryId.toString()],
        brandIds: [testBrandBId.toString()],
        includeSubcategories: true,
        includeUnbranded: true,
        includeExtendedFields: false,
      })
      expect(brandPlusUnbranded.rowCount).toBe(4) // 2 imported (unbranded) + child (brandB) + grandchild (unbranded)
      expect(brandPlusUnbranded.csvContent).toContain(childBrandBProductCode)
      expect(brandPlusUnbranded.csvContent).toContain(grandchildUnbrandedProductCode)
      expect(brandPlusUnbranded.csvContent).not.toContain(parentBrandAProductCode)

      const unbrandedOnly = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testGrandchildCategoryId.toString()],
        includeSubcategories: false,
        includeUnbranded: true,
        includeExtendedFields: false,
      })
      expect(unbrandedOnly.rowCount).toBe(1)
      expect(unbrandedOnly.csvContent).toContain(grandchildUnbrandedProductCode)
    })

    it('appends extended fields when includeExtendedFields is true and keeps 13 core columns when false', async () => {
      const baseExport = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testCategoryId.toString()],
        brandIds: [testBrandAId.toString()],
        includeSubcategories: false,
        includeUnbranded: false,
        includeExtendedFields: false,
      })
      const baseHeaderLine = baseExport.csvContent.replace(/^\uFEFF/, '').split('\n')[0]
      expect(baseHeaderLine.split(',')).toHaveLength(13)

      const extExport = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        categoryIds: [testCategoryId.toString()],
        brandIds: [testBrandAId.toString()],
        includeSubcategories: false,
        includeUnbranded: false,
        includeExtendedFields: true,
      })
      const extHeaderLine = extExport.csvContent.replace(/^\uFEFF/, '').split('\n')[0]
      expect(extHeaderLine.split(',')).toHaveLength(28)
      expect(extHeaderLine).toContain('description,primaryBarcode,allBarcodes,defaultTaxCode')
      expect(extHeaderLine).toContain('storageCondition,isFragile,requiresRefrigeration')
      expect(extHeaderLine).toContain('trackExpiration,trackBatchLot,trackSerialNumber,imageUrl')
      expect(extExport.csvContent).toContain('Parent product extended description')
      expect(extExport.csvContent).toContain('https://example.com/parent.png')
      expect(extExport.csvContent).toContain(`629${stamp.toString().slice(-9)}1`)
      expect(extExport.csvContent).toContain(`629${stamp.toString().slice(-9)}2`)
    })

    it('exports friendly English headers, translated enum/boolean values, and _en_ filename', async () => {
      const enExport = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        headerLanguage: 'en',
        categoryIds: [testCategoryId.toString()],
        brandIds: [testBrandAId.toString()],
        includeSubcategories: false,
        includeUnbranded: false,
        includeExtendedFields: true,
      })

      const lines = enExport.csvContent.replace(/^\uFEFF/, '').split('\n')
      expect(enExport.fileName).toMatch(/^products_export_filtered_en_\d{4}-\d{2}-\d{2}\.csv$/)
      expect(lines[0]).toContain('"Product Code","Product Name (EN)","Product Name (AR)","Category Code"')
      expect(lines[0]).toContain('"Primary SKU","Base UOM Code","Has Variants","Created At"')
      expect(lines[0]).toContain('"Is Fragile","Requires Refrigeration"')
      expect(lines[1]).toContain('"Stockable"')
      expect(lines[1]).toContain('"Active"')
      expect(lines[1]).toContain('"Yes"')
      expect(lines[1]).toContain('"No"')
    })

    it('exports Arabic headers, translated enum/boolean values, and _ar_ filename', async () => {
      const arExport = await ImportExportService.exportCatalog(testCompanyId, {
        format: 'csv',
        mode: 'FILTERED',
        headerLanguage: 'ar',
        categoryIds: [testCategoryId.toString()],
        brandIds: [testBrandAId.toString()],
        includeSubcategories: false,
        includeUnbranded: false,
        includeExtendedFields: true,
      })

      const lines = arExport.csvContent.replace(/^\uFEFF/, '').split('\n')
      expect(arExport.fileName).toMatch(/^products_export_filtered_ar_\d{4}-\d{2}-\d{2}\.csv$/)
      expect(lines[0]).toContain('"كود المنتج","اسم المنتج (إنجليزي)","اسم المنتج (عربي)","كود التصنيف"')
      expect(lines[0]).toContain('"رمز SKU الأساسي","كود وحدة القياس الأساسية","يحتوي على متغيرات","تاريخ الإنشاء"')
      expect(lines[0]).toContain('"قابل للكسر","يتطلب تبريد"')
      expect(lines[1]).toContain('"قابل للتخزين"')
      expect(lines[1]).toContain('"نشط"')
      expect(lines[1]).toContain('"نعم"')
      expect(lines[1]).toContain('"لا"')
    })

    it('parses Arabic and friendly English templates cleanly during dry-run import validation', async () => {
      const arCsv = buildCatalogImportTemplateCsv('ar')
        .replaceAll('PRD-SAMPLE-01', `${testPrefix}-AR-01`)
        .replaceAll('PRD-SAMPLE-02', `${testPrefix}-AR-02`)
        .replaceAll('SKU-COF-01', `SKU-${testPrefix}-AR-01`)
        .replaceAll('SKU-CHO-02', `SKU-${testPrefix}-AR-02`)
        .replaceAll('BEVERAGES', testCategoryCode)
        .replaceAll('SNACKS', testCategoryCode)
        .replaceAll('ACME', testBrandACode)
        .replaceAll('PCS', testUomCode)

      const arResult = await ImportExportService.validateImport(testCompanyId, arCsv)
      expect(arResult.totalRows).toBe(2)
      expect(arResult.validRowsCount).toBe(2)
      expect(arResult.invalidRowsCount).toBe(0)
      expect(arResult.previewRows[0].productType).toBe('STOCKABLE')
      expect(arResult.previewRows[0].brandCode).toBe(testBrandACode)

      const enCsv = buildCatalogImportTemplateCsv('en')
        .replaceAll('PRD-SAMPLE-01', `${testPrefix}-EN-01`)
        .replaceAll('PRD-SAMPLE-02', `${testPrefix}-EN-02`)
        .replaceAll('SKU-COF-01', `SKU-${testPrefix}-EN-01`)
        .replaceAll('SKU-CHO-02', `SKU-${testPrefix}-EN-02`)
        .replaceAll('BEVERAGES', testCategoryCode)
        .replaceAll('SNACKS', testCategoryCode)
        .replaceAll('ACME', testBrandACode)
        .replaceAll('PCS', testUomCode)

      const enResult = await ImportExportService.validateImport(testCompanyId, enCsv)
      expect(enResult.totalRows).toBe(2)
      expect(enResult.validRowsCount).toBe(2)
      expect(enResult.invalidRowsCount).toBe(0)
      expect(enResult.previewRows[0].productType).toBe('STOCKABLE')
    })
  })

  describe('csv-headers utility helpers', () => {
    it('normalizes Arabic, friendly English, and legacy header labels to canonical keys', () => {
      expect(normalizeCsvHeaderKey('كود المنتج')).toBe('productcode')
      expect(normalizeCsvHeaderKey('رمز SKU الأساسي')).toBe('primarysku')
      expect(normalizeCsvHeaderKey('كود وحدة القياس الأساسية')).toBe('baseuomcode')
      expect(normalizeCsvHeaderKey('Product Code')).toBe('productcode')
      expect(normalizeCsvHeaderKey('Product Name (AR)')).toBe('namear')
      expect(normalizeCsvHeaderKey('Primary SKU')).toBe('primarysku')
      expect(normalizeCsvHeaderKey('productCode')).toBe('productcode')
      expect(normalizeCsvHeaderKey('\uFEFFproduct_code')).toBe('productcode')
    })

    it('normalizes Arabic, friendly English, and enum product types', () => {
      expect(normalizeCsvProductType('قابل للتخزين')).toBe('STOCKABLE')
      expect(normalizeCsvProductType('خدمة')).toBe('SERVICE')
      expect(normalizeCsvProductType('Stockable')).toBe('STOCKABLE')
      expect(normalizeCsvProductType('Digital')).toBe('DIGITAL')
      expect(normalizeCsvProductType('BUNDLE')).toBe('BUNDLE')
      expect(normalizeCsvProductType('')).toBe('STOCKABLE')
    })
  })

  describe('flattenCategoryTree utility', () => {
    it('flattens nested trees with path labels and cumulative product counts', () => {
      const now = new Date().toISOString()
      const tree: ProductCategoryDto[] = [
        {
          id: '1',
          companyId: '1',
          code: 'BEV',
          name: 'Beverages',
          nameAr: 'مشروبات',
          sortOrder: 0,
          isActive: true,
          productCount: 2,
          createdAt: now,
          updatedAt: now,
          children: [
            {
              id: '2',
              companyId: '1',
              parentCategoryId: '1',
              code: 'HOT',
              name: 'Hot Drinks',
              nameAr: 'مشروبات ساخنة',
              sortOrder: 0,
              isActive: true,
              productCount: 3,
              createdAt: now,
              updatedAt: now,
              children: [
                {
                  id: '3',
                  companyId: '1',
                  parentCategoryId: '2',
                  code: 'ESP',
                  name: 'Espresso',
                  sortOrder: 0,
                  isActive: true,
                  productCount: 5,
                  createdAt: now,
                  updatedAt: now,
                  children: [],
                },
              ],
            },
          ],
        },
      ]

      const flat = flattenCategoryTree(tree)
      expect(flat).toHaveLength(3)
      expect(flat[0]).toMatchObject({
        id: '1',
        pathLabel: 'Beverages',
        depth: 0,
        directCount: 2,
        totalCountWithChildren: 10,
        hasChildren: true,
      })
      expect(flat[1]).toMatchObject({
        id: '2',
        pathLabel: 'Beverages › Hot Drinks',
        depth: 1,
        directCount: 3,
        totalCountWithChildren: 8,
        hasChildren: true,
      })
      expect(flat[2]).toMatchObject({
        id: '3',
        pathLabel: 'Beverages › Hot Drinks › Espresso',
        depth: 2,
        directCount: 5,
        totalCountWithChildren: 5,
        hasChildren: false,
      })
      expect(flattenCategoryTree([])).toEqual([])
    })
  })
})
