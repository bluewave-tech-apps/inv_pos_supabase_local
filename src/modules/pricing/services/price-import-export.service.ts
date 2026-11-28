/**
 * Price List Bulk Import/Export Service
 * Feature: 012-price-list-engine (US8: T071)
 *
 * Handles dry-run validation, catalog SKU matching, atomic commits,
 * and database-enforced immutability checks on published versions.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { PriceExportGenerator, type PriceExportRow } from '../utils/price-export-generator'
import { PricingAuditService } from './pricing-audit.service'

export interface RowValidationError {
  rowNumber: number
  sku: string
  error: string
}

export interface DryRunValidationResult {
  canCommit: boolean
  totalRows: number
  validRows: number
  invalidRows: number
  errors: RowValidationError[]
  parsedRows: ParsedPriceImportRow[]
}

export interface ParsedPriceImportRow {
  rowNumber: number
  productSku: string
  productId: string
  productVariantId?: string | null
  uomCode: string
  unitOfMeasureId: string
  unitPrice: string
  tierMinQty?: string | null
  tierUnitPrice?: string | null
}

export class PriceImportExportService {
  /**
   * Export price list version items to CSV format
   */
  public static async exportVersionItems(versionId: string): Promise<{
    filename: string
    csvContent: string
    rowCount: number
  }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(versionId)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
      include: {
        priceList: true,
        items: {
          include: {
            product: true,
            variant: true,
            unitOfMeasure: true,
            quantityTiers: true,
          },
        },
      },
    })

    if (!version) {
      throw new Error(`Price list version #${versionId} not found.`)
    }

    const rows: PriceExportRow[] = []

    for (const item of version.items) {
      const pSku =
        item.product?.primarySku ||
        item.product?.sku ||
        item.product?.productCode ||
        `PROD-${item.productId}`
      const pName = item.product?.name || `Product #${item.productId}`
      const vSku = item.variant?.sku || null
      const vName = item.variant?.variantName || null
      const uomCode = item.unitOfMeasure?.code || 'PCS'
      const unitPrice = item.unitPrice.toString()

      if (item.quantityTiers && item.quantityTiers.length > 0) {
        for (const tier of item.quantityTiers) {
          rows.push({
            productSku: pSku,
            productName: pName,
            variantSku: vSku,
            variantName: vName,
            uomCode,
            unitPrice,
            tierMinQty: tier.minQuantity.toString(),
            tierUnitPrice: tier.unitPrice.toString(),
          })
        }
      } else {
        rows.push({
          productSku: pSku,
          productName: pName,
          variantSku: vSku,
          variantName: vName,
          uomCode,
          unitPrice,
        })
      }
    }

    const csvContent = PriceExportGenerator.generateCsv(rows)
    const filename = `${version.priceList.code}_v${version.versionNumber}_export.csv`

    return {
      filename,
      csvContent,
      rowCount: rows.length,
    }
  }

  /**
   * Dry-run validation of uploaded CSV rows before database commit
   */
  public static async validateDryRun(params: {
    versionId: string
    companyId: string
    csvContent: string
  }): Promise<DryRunValidationResult> {
    const p = prisma as any
    const versionIdBigInt = BigInt(params.versionId)
    const companyIdBigInt = BigInt(params.companyId)

    // 1. Immutability Check: Must be in DRAFT status
    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
      include: { priceList: true },
    })

    if (!version) {
      throw new Error(`Price list version #${params.versionId} not found.`)
    }

    if (version.status !== 'DRAFT') {
      throw new Error(
        `Cannot import items into a ${version.status} price list version. Only DRAFT versions can be modified.`
      )
    }

    // 2. Parse CSV
    const rawLines = params.csvContent
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)

    if (rawLines.length <= 1) {
      return {
        canCommit: false,
        totalRows: 0,
        validRows: 0,
        invalidRows: 0,
        errors: [{ rowNumber: 1, sku: 'HEADER', error: 'File contains no data rows.' }],
        parsedRows: [],
      }
    }

    const dataLines = rawLines.slice(1) // Skip header
    const errors: RowValidationError[] = []
    const parsedRows: ParsedPriceImportRow[] = []

    // Cache catalog lookups
    const products = await p.product.findMany({
      where: { companyId: companyIdBigInt },
      include: { variants: true },
    })

    const uoms = await p.unitOfMeasure.findMany({
      where: { isActive: true },
    })

    const productMap = new Map<string, any>()
    const variantMap = new Map<string, any>()
    for (const pr of products) {
      const pSkuVal = pr.primarySku || pr.sku
      if (pSkuVal) productMap.set(pSkuVal.toUpperCase(), pr)
      if (pr.productCode) productMap.set(pr.productCode.toUpperCase(), pr)
      for (const vr of pr.variants || []) {
        if (vr.sku) variantMap.set(vr.sku.toUpperCase(), { variant: vr, product: pr })
      }
    }

    const uomMap = new Map<string, any>()
    for (const u of uoms) {
      if (u.code) uomMap.set(u.code.toUpperCase(), u)
    }

    for (let i = 0; i < dataLines.length; i++) {
      const rowNumber = i + 2
      const line = dataLines[i]
      const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim())

      const pSku = cols[0] || ''
      const vSku = cols[2] || ''
      const uomCode = cols[4] || ''
      const unitPriceStr = cols[5] || ''
      const tierMinQtyStr = cols[6] || ''
      const tierUnitPriceStr = cols[7] || ''

      if (!pSku && !vSku) {
        errors.push({
          rowNumber,
          sku: 'EMPTY',
          error: 'Either product SKU or variant SKU is required.',
        })
        continue
      }

      // Check product catalog
      let resolvedProduct: any = null
      let resolvedVariant: any = null

      if (vSku) {
        const vFound = variantMap.get(vSku.toUpperCase())
        if (!vFound) {
          errors.push({
            rowNumber,
            sku: vSku,
            error: `Variant SKU "${vSku}" does not exist in product catalog.`,
          })
          continue
        }
        resolvedVariant = vFound.variant
        resolvedProduct = vFound.product
      } else {
        const pFound = productMap.get(pSku.toUpperCase())
        if (!pFound) {
          errors.push({
            rowNumber,
            sku: pSku,
            error: `Product SKU "${pSku}" does not exist in product catalog.`,
          })
          continue
        }
        resolvedProduct = pFound
      }

      // Check price format
      const priceNum = Number(unitPriceStr)
      if (isNaN(priceNum) || priceNum < 0) {
        errors.push({
          rowNumber,
          sku: vSku || pSku,
          error: `Unit price "${unitPriceStr}" is invalid. Must be non-negative number.`,
        })
        continue
      }

      // Check UOM
      let resolvedUomId = '1'
      if (uomCode) {
        const uFound = uomMap.get(uomCode.toUpperCase())
        if (!uFound) {
          errors.push({
            rowNumber,
            sku: vSku || pSku,
            error: `UOM Code "${uomCode}" not found.`,
          })
          continue
        }
        resolvedUomId = uFound.id.toString()
      }

      // Check Tier if specified
      if (tierMinQtyStr || tierUnitPriceStr) {
        const minQty = Number(tierMinQtyStr)
        const tierPrice = Number(tierUnitPriceStr)
        if (isNaN(minQty) || minQty <= 0) {
          errors.push({
            rowNumber,
            sku: vSku || pSku,
            error: `Tier minimum quantity "${tierMinQtyStr}" must be positive number.`,
          })
          continue
        }
        if (isNaN(tierPrice) || tierPrice < 0) {
          errors.push({
            rowNumber,
            sku: vSku || pSku,
            error: `Tier unit price "${tierUnitPriceStr}" must be non-negative number.`,
          })
          continue
        }
      }

      parsedRows.push({
        rowNumber,
        productSku: pSku,
        productId: resolvedProduct.id.toString(),
        productVariantId: resolvedVariant ? resolvedVariant.id.toString() : null,
        uomCode: uomCode || 'PCS',
        unitOfMeasureId: resolvedUomId,
        unitPrice: new Decimal(priceNum).toFixed(4),
        tierMinQty: tierMinQtyStr ? new Decimal(tierMinQtyStr).toFixed(4) : null,
        tierUnitPrice: tierUnitPriceStr ? new Decimal(tierUnitPriceStr).toFixed(4) : null,
      })
    }

    return {
      canCommit: errors.length === 0,
      totalRows: dataLines.length,
      validRows: parsedRows.length,
      invalidRows: errors.length,
      errors,
      parsedRows,
    }
  }

  /**
   * Commit verified rows atomically into database
   */
  public static async commitImport(params: {
    versionId: string
    companyId: string
    rows: ParsedPriceImportRow[]
    actorEmployeeId?: string
  }): Promise<{ success: boolean; importedCount: number }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(params.versionId)

    // Double check DRAFT status
    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!version || version.status !== 'DRAFT') {
      throw new Error('Import rejected: version is no longer in DRAFT status.')
    }

    await prisma.$transaction(async (tx) => {
      const ptx = tx as any

      for (const row of params.rows) {
        const productIdBigInt = BigInt(row.productId)
        const variantIdBigInt = row.productVariantId ? BigInt(row.productVariantId) : null
        const uomIdBigInt = BigInt(row.unitOfMeasureId)

        // Find or create PriceListItem
        let item = await ptx.priceListItem.findFirst({
          where: {
            priceListVersionId: versionIdBigInt,
            productId: productIdBigInt,
            productVariantId: variantIdBigInt,
            unitOfMeasureId: uomIdBigInt,
          },
        })

        if (item) {
          item = await ptx.priceListItem.update({
            where: { id: item.id },
            data: {
              unitPrice: new Prisma.Decimal(row.unitPrice),
              isActive: true,
            },
          })
        } else {
          item = await ptx.priceListItem.create({
            data: {
              priceListVersionId: versionIdBigInt,
              productId: productIdBigInt,
              productVariantId: variantIdBigInt,
              unitOfMeasureId: uomIdBigInt,
              unitPrice: new Prisma.Decimal(row.unitPrice),
              isActive: true,
            },
          })
        }

        // Handle Tier if row contains tier
        if (row.tierMinQty && row.tierUnitPrice) {
          const minQtyDec = new Prisma.Decimal(row.tierMinQty)
          const tierPriceDec = new Prisma.Decimal(row.tierUnitPrice)

          const existingTier = await ptx.priceListQuantityTier.findFirst({
            where: {
              priceListItemId: item.id,
              minQuantity: minQtyDec,
            },
          })

          if (existingTier) {
            await ptx.priceListQuantityTier.update({
              where: { id: existingTier.id },
              data: { unitPrice: tierPriceDec },
            })
          } else {
            await ptx.priceListQuantityTier.create({
              data: {
                priceListItemId: item.id,
                minQuantity: minQtyDec,
                unitPrice: tierPriceDec,
              },
            })
          }
        }
      }
    })

    // Log audit
    await PricingAuditService.logAction({
      priceListId: version.priceListId,
      priceListVersionId: version.id,
      action: 'ITEMS_UPDATED',
      actorEmployeeId: params.actorEmployeeId,
      notes: `Bulk imported ${params.rows.length} price items.`,
    })

    return {
      success: true,
      importedCount: params.rows.length,
    }
  }
}
