import { prisma } from '@/lib/db/prisma'
import type { ImportRow, ExecuteImport, ExportCatalogFilter } from '../schemas/import-export.schema'
import type {
  DryRunValidationResultDto,
  BulkImportPreviewRowDto,
  ImportExecutionSummaryDto,
  ProductType,
} from '../types/products.types'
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
      h.toLowerCase().replace(/[\s_-]+([a-z])/g, (_, c) => c.toUpperCase())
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
      const productType = ((row.producttype || 'STOCKABLE').trim().toUpperCase()) as ProductType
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
   * Export product catalog to CSV format
   */
  static async exportCatalog(
    companyId: bigint,
    filter: ExportCatalogFilter
  ): Promise<{ csvContent: string; rowCount: number }> {
    const products = await prisma.product.findMany({
      where: {
        companyId,
        deletedAt: null,
        categoryId: filter.categoryId ? BigInt(filter.categoryId) : undefined,
        brandId: filter.brandId ? BigInt(filter.brandId) : undefined,
      },
      include: {
        category: { select: { code: true, name: true } },
        brand: { select: { code: true, name: true } },
        baseUom: { select: { code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const headers = [
      'productCode',
      'name',
      'nameAr',
      'categoryCode',
      'categoryName',
      'brandCode',
      'brandName',
      'productType',
      'status',
      'primarySku',
      'baseUomCode',
      'hasVariants',
      'createdAt',
    ]

    const csvLines = [headers.join(',')]

    for (const p of products) {
      const csvCell = (val: unknown) =>
        `"${sanitizeSpreadsheetCell(val).replace(/"/g, '""')}"`
      const row = [
        csvCell(p.productCode),
        csvCell(p.name),
        csvCell(p.nameAr || ''),
        csvCell(p.category.code),
        csvCell(p.category.name),
        csvCell(p.brand?.code || ''),
        csvCell(p.brand?.name || ''),
        csvCell(p.productType),
        csvCell(p.status),
        csvCell(p.primarySku),
        csvCell(p.baseUom.code),
        csvCell(p.hasVariants),
        csvCell(p.createdAt.toISOString()),
      ]
      csvLines.push(row.join(','))
    }

    return {
      csvContent: csvLines.join('\n'),
      rowCount: products.length,
    }
  }
}
