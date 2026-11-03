import { prisma } from '@/lib/db/prisma'
import type { ChangeSkuInput } from '../schemas/sku-barcode.schema'
import type { SkuHistoryItemDto } from '../types/products.types'

export class SkuCollisionError extends Error {
  constructor(public readonly sku: string, reason: string) {
    super(`SKU '${sku}' is not available: ${reason}`)
    this.name = 'SkuCollisionError'
  }
}

export class SkuGovernanceService {
  /**
   * Helper: Normalize SKU (trim, uppercase, remove redundant whitespace)
   */
  static normalizeSku(sku: string): string {
    return sku.trim().toUpperCase().replace(/\s+/g, '')
  }

  /**
   * Verify that a SKU has never been used or retired anywhere in this company
   */
  static async assertSkuAvailable(
    companyId: bigint,
    sku: string,
    options: { excludeProductId?: bigint; excludeVariantId?: bigint } = {}
  ): Promise<void> {
    const normalized = this.normalizeSku(sku)

    // 1. Check in-use product primary SKUs
    const existingProduct = await prisma.product.findFirst({
      where: {
        companyId,
        primarySku: { equals: sku, mode: 'insensitive' },
        deletedAt: null,
        ...(options.excludeProductId ? { id: { not: options.excludeProductId } } : {}),
      },
      select: { id: true, productCode: true },
    })

    if (existingProduct) {
      throw new SkuCollisionError(sku, `already in active use by product ${existingProduct.productCode}`)
    }

    // 2. Check in-use variant SKUs
    const existingVariant = await prisma.productVariant.findFirst({
      where: {
        companyId,
        sku: { equals: sku, mode: 'insensitive' },
        deletedAt: null,
        ...(options.excludeVariantId ? { id: { not: options.excludeVariantId } } : {}),
      },
      select: { id: true, variantCode: true },
    })

    if (existingVariant) {
      throw new SkuCollisionError(sku, `already assigned to variant ${existingVariant.variantCode}`)
    }

    // 3. Check historical SKU ledger (Zero SKU Reuse across company lifecycle)
    const historyRecord = await prisma.productSkuHistory.findFirst({
      where: {
        companyId,
        normalizedSku: normalized,
        // Exclude current record if updating
        ...(options.excludeVariantId
          ? { NOT: { variantId: options.excludeVariantId, isCurrent: true } }
          : options.excludeProductId
          ? { NOT: { productId: options.excludeProductId, variantId: null, isCurrent: true } }
          : {}),
      },
      select: { id: true, sku: true, isCurrent: true, createdAt: true },
    })

    if (historyRecord) {
      throw new SkuCollisionError(
        sku,
        `has been historically assigned and retired. Company policy prohibits reissuing retired SKUs.`
      )
    }
  }

  /**
   * Change product or variant SKU with required reason and write immutable audit trail
   */
  static async changeSku(
    companyId: bigint,
    employeeId: bigint | null,
    input: ChangeSkuInput
  ): Promise<{ success: boolean; newSku: string; historyRecordId: string }> {
    const productId = BigInt(input.productId)
    const variantId = input.variantId ? BigInt(input.variantId) : null
    const normalized = this.normalizeSku(input.newSku)

    // Assert availability
    await this.assertSkuAvailable(companyId, normalized, {
      excludeProductId: variantId ? undefined : productId,
      excludeVariantId: variantId || undefined,
    })

    return prisma.$transaction(async (tx) => {
      if (variantId) {
        // Change variant SKU
        const variant = await tx.productVariant.findUnique({
          where: { id: variantId },
        })
        if (!variant || variant.companyId !== companyId || variant.deletedAt !== null) {
          throw new Error(`Variant ID ${input.variantId} not found`)
        }

        // Close current history
        await tx.productSkuHistory.updateMany({
          where: {
            companyId,
            productId,
            variantId,
            isCurrent: true,
          },
          data: {
            isCurrent: false,
            effectiveTo: new Date(),
          },
        })

        // Insert new history
        const history = await tx.productSkuHistory.create({
          data: {
            companyId,
            productId,
            variantId,
            sku: normalized,
            normalizedSku: normalized,
            isCurrent: true,
            effectiveFrom: new Date(),
            changeReason: input.changeReason.trim(),
            changedByEmployeeId: employeeId,
          },
        })

        // Update variant
        await tx.productVariant.update({
          where: { id: variantId },
          data: { sku: normalized },
        })

        return {
          success: true,
          newSku: normalized,
          historyRecordId: history.id.toString(),
        }
      } else {
        // Change Master Product primary SKU
        const product = await tx.product.findUnique({
          where: { id: productId },
        })
        if (!product || product.companyId !== companyId || product.deletedAt !== null) {
          throw new Error(`Product ID ${input.productId} not found`)
        }

        // Close current history
        await tx.productSkuHistory.updateMany({
          where: {
            companyId,
            productId,
            variantId: null,
            isCurrent: true,
          },
          data: {
            isCurrent: false,
            effectiveTo: new Date(),
          },
        })

        // Insert new history
        const history = await tx.productSkuHistory.create({
          data: {
            companyId,
            productId,
            variantId: null,
            sku: normalized,
            normalizedSku: normalized,
            isCurrent: true,
            effectiveFrom: new Date(),
            changeReason: input.changeReason.trim(),
            changedByEmployeeId: employeeId,
          },
        })

        // Update product
        await tx.product.update({
          where: { id: productId },
          data: { primarySku: normalized },
        })

        return {
          success: true,
          newSku: normalized,
          historyRecordId: history.id.toString(),
        }
      }
    })
  }

  /**
   * Retrieve immutable SKU audit history for a product or variant
   */
  static async getSkuHistory(
    companyId: bigint,
    productId: string,
    variantId?: string | null
  ): Promise<SkuHistoryItemDto[]> {
    const records = await prisma.productSkuHistory.findMany({
      where: {
        companyId,
        productId: BigInt(productId),
        variantId: variantId ? BigInt(variantId) : null,
      },
      include: {
        changedByEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return records.map((r) => ({
      id: r.id.toString(),
      productId: r.productId.toString(),
      variantId: r.variantId ? r.variantId.toString() : null,
      sku: r.sku,
      normalizedSku: r.normalizedSku,
      isCurrent: r.isCurrent,
      effectiveFrom: r.effectiveFrom.toISOString(),
      effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
      changeReason: r.changeReason,
      changedByEmployeeId: r.changedByEmployeeId ? r.changedByEmployeeId.toString() : null,
      changedByEmployeeName: r.changedByEmployee
        ? `${r.changedByEmployee.firstName} ${r.changedByEmployee.lastName}`
        : null,
      createdAt: r.createdAt.toISOString(),
    }))
  }
}

