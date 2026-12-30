import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { ExecuteImport, ExportCatalogFilter } from '../schemas/import-export.schema'
import type {
  DryRunValidationResultDto,
  BulkImportPreviewRowDto,
  ImportExecutionSummaryDto,
  ExportCatalogResultDto,
  ExportCatalogCountDto,
  ProductType,
} from '../types/products.types'
import {
  formatCsvBoolean,
  formatCsvProductStatus,
  formatCsvProductType,
  getCsvHeaderLabels,
  normalizeCsvHeaderKey,
  normalizeCsvProductType,
} from '../utils/csv-headers'
import { SkuGovernanceService } from './sku-governance.service'
import { sanitizeSpreadsheetCell } from '@/modules/dashboard/export/csv-formatter'

export class ImportExportService {
  /**
   * Helper: Parse a single CSV line respecting quotes and empty fields
   */
  static parseCsvLine(line: string): string[] {
    const result: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (c === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (c === ',' && !inQuotes) {
        result.push(cur.trim())
        cur = ''
      } else {
        cur += c
      }
    }
    result.push(cur.trim())
    return result
  }

  /**
   * Helper: Parse standard CSV text into objects
   */
  static parseCsv(csvText: string): Array<Record<string, string>> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    if (lines.length < 2) return []

    const headerLine = lines[0].replace(/^\uFEFF/, '')
    const headers = this.parseCsvLine(headerLine).map((h) =>
      normalizeCsvHeaderKey(h),
    )

    const rows: Array<Record<string, string>> = []

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]
      if (!line) continue

      const values = this.parseCsvLine(line)
      const rowObj: Record<string, string> = {}
      headers.forEach((header, idx) => {
        rowObj[header] = values[idx] || ''
      })
      rows.push(rowObj)
    }

    return rows
  }

  /**
   * Non-destructive dry-run validation of catalog import rows
   */
  static async validateImport(
    companyId: bigint,
    csvContent: string
  ): Promise<DryRunValidationResultDto> {
    const rawRows = this.parseCsv(csvContent)
    const previewRows: BulkImportPreviewRowDto[] = []

    // Cache existing categories, brands, and UOMs for fast matching
    const categories = await prisma.productCategory.findMany({
      where: { companyId, isActive: true },
      select: { id: true, code: true, name: true },
    })
    const categoryCodeMap = new Map(categories.map((c) => [c.code.toUpperCase(), c]))

    const brands = await prisma.brand.findMany({
      where: { companyId, isActive: true },
      select: { id: true, code: true, name: true },
    })
    const brandCodeMap = new Map(brands.map((b) => [b.code.toUpperCase(), b]))

    const uoms = await prisma.unitOfMeasure.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true },
    })
    const uomCodeMap = new Map(uoms.map((u) => [u.code.toUpperCase(), u]))

    // Track batch-internal duplicates
    const seenCodes = new Set<string>()
    const seenSkus = new Set<string>()

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i]
      const rowNum = i + 2 // 1-indexed, skipping header
      const errors: string[] = []

      const productCode = (row.productcode || row.code || '').trim().toUpperCase()
      const name = (row.name || row.productname || '').trim()
      const nameAr = (row.namear || '').trim() || null
      const categoryCode = (row.categorycode || row.category || '').trim().toUpperCase()
      const brandCode = (row.brandcode || row.brand || '').trim().toUpperCase() || null
      const productType = normalizeCsvProductType(row.producttype || 'STOCKABLE')
      const primarySku = (row.primarysku || row.sku || '').trim().toUpperCase()
      const baseUomCode = (row.baseuomcode || row.uom || '').trim().toUpperCase()

      // Mandatory field validations
      if (!productCode) errors.push('Product code is missing')
      if (!name) errors.push('Product name is missing')
      if (!categoryCode) errors.push('Category code is missing')
      if (!primarySku) errors.push('Primary SKU is missing')
      if (!baseUomCode) errors.push('Base UOM code is missing')

      // Category lookup
      if (categoryCode && !categoryCodeMap.has(categoryCode)) {
        errors.push(`Category '${categoryCode}' not found in active categories`)
      }

      // Brand lookup (if provided)
      if (brandCode && !brandCodeMap.has(brandCode)) {
        errors.push(`Brand '${brandCode}' not found in active brands`)
      }

      // UOM lookup
      if (baseUomCode && !uomCodeMap.has(baseUomCode)) {
        errors.push(`UOM '${baseUomCode}' not found in system units`)
      }

      // Batch-internal duplicates
      if (productCode) {
        if (seenCodes.has(productCode)) {
          errors.push(`Duplicate product code '${productCode}' within this file`)
        } else {
          seenCodes.add(productCode)
        }
      }

      if (primarySku) {
        if (seenSkus.has(primarySku)) {
          errors.push(`Duplicate primary SKU '${primarySku}' within this file`)
        } else {
          seenSkus.add(primarySku)
        }
      }

      // Database duplicate checks
      if (productCode && errors.length === 0) {
        const existingProd = await prisma.product.findFirst({
          where: {
            companyId,
            productCode,
            deletedAt: null,
          },
        })
        if (existingProd) {
          errors.push(`Product code '${productCode}' already exists in your company catalog`)
        }
      }

      if (primarySku && errors.length === 0) {
        try {
          await SkuGovernanceService.assertSkuAvailable(companyId, primarySku)
        } catch (skuErr: any) {
          errors.push(skuErr.message || `SKU '${primarySku}' is unavailable`)
        }
      }

      previewRows.push({
        rowNumber: rowNum,
        productCode,
        name,
        nameAr,
        categoryCode,
        brandCode,
        productType,
        primarySku,
        baseUomCode,
        isValid: errors.length === 0,
        errors,
      })
    }

    const validRowsCount = previewRows.filter((r) => r.isValid).length
    const invalidRowsCount = previewRows.length - validRowsCount

    return {
      totalRows: previewRows.length,
      validRowsCount,
      invalidRowsCount,
      isValid: invalidRowsCount === 0 && previewRows.length > 0,
      previewRows,
    }
  }

  /**
   * Commit verified rows atomically into database
   */
  static async executeImport(
    companyId: bigint,
    employeeId: bigint | null,
    input: ExecuteImport
  ): Promise<ImportExecutionSummaryDto> {
    const startTime = Date.now()

    // Cache metadata
    const categories = await prisma.productCategory.findMany({
      where: { companyId },
      select: { id: true, code: true },
    })
    const categoryMap = new Map(categories.map((c) => [c.code.toUpperCase(), c.id]))

    const brands = await prisma.brand.findMany({
      where: { companyId },
      select: { id: true, code: true },
    })
    const brandMap = new Map(brands.map((b) => [b.code.toUpperCase(), b.id]))

    const uoms = await prisma.unitOfMeasure.findMany({
      select: { id: true, code: true },
    })
    const uomMap = new Map(uoms.map((u) => [u.code.toUpperCase(), u.id]))

    const status = input.autoActivate ? 'ACTIVE' : 'DRAFT'

    await prisma.$transaction(async (tx) => {
      for (const row of input.rows) {
        const categoryId = categoryMap.get(row.categoryCode.toUpperCase())
        const brandId = row.brandCode ? brandMap.get(row.brandCode.toUpperCase()) : null
        const baseUomId = uomMap.get(row.baseUomCode.toUpperCase())

        if (!categoryId || !baseUomId) {
          throw new Error(
            `Unable to resolve category '${row.categoryCode}' or UOM '${row.baseUomCode}' for product '${row.productCode}'`
          )
        }

        const product = await tx.product.create({
          data: {
            companyId,
            productCode: row.productCode.toUpperCase(),
            name: row.name,
            nameAr: row.nameAr || null,
            categoryId,
            brandId: brandId || null,
            productType: row.productType,
            status,
            hasVariants: false,
            baseUomId,
            primarySku: row.primarySku.toUpperCase(),
            createdByEmployeeId: employeeId,
          },
        })

        // Record initial SKU in immutable history ledger
        await tx.productSkuHistory.create({
          data: {
            companyId,
            productId: product.id,
            variantId: null,
            sku: row.primarySku.toUpperCase(),
            normalizedSku: SkuGovernanceService.normalizeSku(row.primarySku),
            isCurrent: true,
            changeReason: 'Initial creation via Bulk Catalog Import',
            changedByEmployeeId: employeeId,
          },
        })

        // If auto-activated, record approval history
        if (input.autoActivate && employeeId) {
          await tx.productApprovalHistory.create({
            data: {
              companyId,
              productId: product.id,
              action: 'ACTIVATE',
              fromStatus: 'DRAFT',
              toStatus: 'ACTIVE',
              performedByEmployeeId: employeeId,
              comments: 'Auto-activated during bulk catalog import',
            },
          })
        }
      }
    })

    return {
      success: true,
      createdCount: input.rows.length,
      failedCount: 0,
      durationMs: Date.now() - startTime,
    }
  }

  /**
   * Resolve a list of category IDs to include all active descendant subcategories (cycle-safe BFS).
   */
  static async resolveDescendantCategoryIds(
    companyId: bigint,
    seedIds: bigint[],
  ): Promise<bigint[]> {
    if (seedIds.length === 0) return []

    const categories = await prisma.productCategory.findMany({
      where: { companyId, deletedAt: null, isActive: true },
      select: { id: true, parentCategoryId: true },
    })

    const childrenByParent = new Map<string, bigint[]>()
    for (const cat of categories) {
      if (cat.parentCategoryId !== null) {
        const parentKey = cat.parentCategoryId.toString()
        const list = childrenByParent.get(parentKey)
        if (list) {
          list.push(cat.id)
        } else {
          childrenByParent.set(parentKey, [cat.id])
        }
      }
    }

    const visited = new Set<string>()
    const queue: bigint[] = []

    for (const id of seedIds) {
      const key = id.toString()
      if (!visited.has(key)) {
        visited.add(key)
        queue.push(id)
      }
    }

    while (queue.length > 0) {
      const current = queue.shift()
      if (current === undefined) break
      const children = childrenByParent.get(current.toString())
      if (!children) continue
      for (const childId of children) {
        const key = childId.toString()
        if (!visited.has(key)) {
          visited.add(key)
          queue.push(childId)
        }
      }
    }

    return Array.from(visited, (id) => BigInt(id))
  }

  /**
   * Normalize merged legacy + multi-select export filter IDs.
   */
  static normalizeExportFilterIds(filter: ExportCatalogFilter): {
    categoryIds: string[]
    brandIds: string[]
    includeSubcategories: boolean
    includeUnbranded: boolean
    includeExtendedFields: boolean
    isAllMode: boolean
  } {
    const categoryIdSet = new Set<string>()
    if (filter.categoryId) categoryIdSet.add(filter.categoryId)
    if (filter.categoryIds) {
      for (const id of filter.categoryIds) categoryIdSet.add(id)
    }

    const brandIdSet = new Set<string>()
    if (filter.brandId) brandIdSet.add(filter.brandId)
    if (filter.brandIds) {
      for (const id of filter.brandIds) brandIdSet.add(id)
    }

    const isAllMode = filter.mode === 'ALL'

    return {
      categoryIds: isAllMode ? [] : Array.from(categoryIdSet),
      brandIds: isAllMode ? [] : Array.from(brandIdSet),
      includeSubcategories: filter.includeSubcategories ?? true,
      includeUnbranded: isAllMode ? false : Boolean(filter.includeUnbranded),
      includeExtendedFields: Boolean(filter.includeExtendedFields),
      isAllMode,
    }
  }

  /**
   * Build a shared Prisma `where` clause used by both product count preview and export.
   */
  static async buildExportWhere(
    companyId: bigint,
    filter: ExportCatalogFilter,
  ): Promise<{ where: Prisma.ProductWhereInput; resolvedCategoryCount: number }> {
    const normalized = this.normalizeExportFilterIds(filter)

    if (normalized.isAllMode) {
      return {
        where: { companyId, deletedAt: null },
        resolvedCategoryCount: 0,
      }
    }

    const andConditions: Prisma.ProductWhereInput[] = []
    let resolvedCategoryCount = 0

    if (normalized.categoryIds.length > 0) {
      const seedIds = normalized.categoryIds.map((id) => BigInt(id))
      const effectiveCategoryIds = normalized.includeSubcategories
        ? await this.resolveDescendantCategoryIds(companyId, seedIds)
        : seedIds
      resolvedCategoryCount = effectiveCategoryIds.length
      andConditions.push({
        categoryId: { in: effectiveCategoryIds },
      })
    }

    if (normalized.brandIds.length > 0 && normalized.includeUnbranded) {
      andConditions.push({
        OR: [
          { brandId: { in: normalized.brandIds.map((id) => BigInt(id)) } },
          { brandId: null },
        ],
      })
    } else if (normalized.brandIds.length > 0) {
      andConditions.push({
        brandId: { in: normalized.brandIds.map((id) => BigInt(id)) },
      })
    } else if (normalized.includeUnbranded) {
      andConditions.push({
        brandId: null,
      })
    }

    const where: Prisma.ProductWhereInput =
      andConditions.length > 0
        ? { companyId, deletedAt: null, AND: andConditions }
        : { companyId, deletedAt: null }

    return { where, resolvedCategoryCount }
  }

  /**
   * Build a safe, descriptive CSV filename for the export scope.
   */
  static async buildExportFileName(
    companyId: bigint,
    filter: ExportCatalogFilter,
  ): Promise<string> {
    const dateStr = new Date().toISOString().split('T')[0]
    const normalized = this.normalizeExportFilterIds(filter)
    const slugify = (val: string) =>
      val
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'selection'

    const hasCategory = normalized.categoryIds.length > 0
    const hasBrand = normalized.brandIds.length > 0
    const hasUnbranded = normalized.includeUnbranded
    const langSuffix = filter.headerLanguage ? `_${filter.headerLanguage}` : ''

    if (normalized.isAllMode || (!hasCategory && !hasBrand && !hasUnbranded)) {
      return `products_export_all${langSuffix}_${dateStr}.csv`
    }

    if (hasCategory && normalized.categoryIds.length === 1 && !hasBrand && !hasUnbranded) {
      const cat = await prisma.productCategory.findFirst({
        where: { companyId, id: BigInt(normalized.categoryIds[0]) },
        select: { code: true },
      })
      const slug = slugify(cat?.code ?? normalized.categoryIds[0])
      return `products_export_cat-${slug}${langSuffix}_${dateStr}.csv`
    }

    if (hasBrand && normalized.brandIds.length === 1 && !hasCategory && !hasUnbranded) {
      const brand = await prisma.brand.findFirst({
        where: { companyId, id: BigInt(normalized.brandIds[0]) },
        select: { code: true },
      })
      const slug = slugify(brand?.code ?? normalized.brandIds[0])
      return `products_export_brand-${slug}${langSuffix}_${dateStr}.csv`
    }

    if (hasUnbranded && !hasCategory && !hasBrand) {
      return `products_export_unbranded${langSuffix}_${dateStr}.csv`
    }

    return `products_export_filtered${langSuffix}_${dateStr}.csv`
  }

  /**
   * Count matching products for export preview using the exact same where-clause logic.
   */
  static async countExportProducts(
    companyId: bigint,
    filter: ExportCatalogFilter,
  ): Promise<ExportCatalogCountDto> {
    const { where, resolvedCategoryCount } = await this.buildExportWhere(companyId, filter)
    const rowCount = await prisma.product.count({ where })
    return { rowCount, resolvedCategoryCount }
  }

  /**
   * Export product catalog to UTF-8 BOM CSV format with formula neutralization.
   */
  static async exportCatalog(
    companyId: bigint,
    filter: ExportCatalogFilter,
  ): Promise<ExportCatalogResultDto> {
    const { where } = await this.buildExportWhere(companyId, filter)
    const includeExtended = Boolean(filter.includeExtendedFields)
    const now = new Date()

    const products = await prisma.product.findMany({
      where,
      include: {
        category: { select: { code: true, name: true } },
        brand: { select: { code: true, name: true } },
        baseUom: { select: { code: true, name: true } },
        ...(includeExtended
          ? {
              barcodes: {
                where: { isActive: true, variantId: null },
                select: { barcode: true, isPrimary: true },
                orderBy: [{ isPrimary: 'desc' as const }, { id: 'asc' as const }],
              },
              defaultTax: {
                select: {
                  code: true,
                  name: true,
                  taxRates: {
                    where: { isActive: true, effectiveFrom: { lte: now } },
                    orderBy: { effectiveFrom: 'desc' as const },
                    take: 1,
                    select: { rate: true },
                  },
                },
              },
              storageCondition: { select: { name: true } },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    })

    const headerLanguage = filter.headerLanguage
    const headers = getCsvHeaderLabels(includeExtended, headerLanguage)

    const csvCell = (val: unknown) =>
      `"${sanitizeSpreadsheetCell(val).replace(/"/g, '""')}"`

    const csvLines = [
      headerLanguage
        ? headers.map((h) => csvCell(h)).join(',')
        : headers.join(','),
    ]

    for (const p of products) {
      const row = [
        csvCell(p.productCode),
        csvCell(p.name),
        csvCell(p.nameAr || ''),
        csvCell(p.category.code),
        csvCell(p.category.name),
        csvCell(p.brand?.code || ''),
        csvCell(p.brand?.name || ''),
        csvCell(formatCsvProductType(p.productType, headerLanguage)),
        csvCell(formatCsvProductStatus(p.status, headerLanguage)),
        csvCell(p.primarySku),
        csvCell(p.baseUom.code),
        csvCell(formatCsvBoolean(p.hasVariants, headerLanguage)),
        csvCell(p.createdAt.toISOString()),
      ]

      if (includeExtended) {
        const ext = p as typeof p & {
          barcodes?: Array<{ barcode: string; isPrimary: boolean }>
          defaultTax?: {
            code: string
            name: string
            taxRates: Array<{ rate: Prisma.Decimal }>
          } | null
          storageCondition?: { name: string } | null
        }
        const barcodes = ext.barcodes ?? []
        const primaryBarcode =
          barcodes.find((b) => b.isPrimary)?.barcode ?? barcodes[0]?.barcode ?? ''
        const allBarcodes = barcodes.map((b) => b.barcode).join('|')
        const taxRate = ext.defaultTax?.taxRates?.[0]?.rate?.toString() ?? ''

        row.push(
          csvCell(p.description || ''),
          csvCell(primaryBarcode),
          csvCell(allBarcodes),
          csvCell(ext.defaultTax?.code || ''),
          csvCell(ext.defaultTax?.name || ''),
          csvCell(taxRate),
          csvCell(ext.storageCondition?.name || ''),
          csvCell(formatCsvBoolean(p.isFragile, headerLanguage)),
          csvCell(formatCsvBoolean(p.requiresRefrigeration, headerLanguage)),
          csvCell(p.minStorageTemp?.toString() ?? ''),
          csvCell(p.maxStorageTemp?.toString() ?? ''),
          csvCell(formatCsvBoolean(p.trackExpiration, headerLanguage)),
          csvCell(formatCsvBoolean(p.trackBatchLot, headerLanguage)),
          csvCell(formatCsvBoolean(p.trackSerialNumber, headerLanguage)),
          csvCell(p.imageUrl || ''),
        )
      }

      csvLines.push(row.join(','))
    }

    const fileName = await this.buildExportFileName(companyId, filter)

    return {
      csvContent: `\uFEFF${csvLines.join('\n')}`,
      rowCount: products.length,
      fileName,
    }
  }
}
