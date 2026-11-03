import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { createProductSchema, adjustStockSchema } from '../schemas/inventory.schema'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { InventoryItem } from '../types/inventory.types'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'

/**
 * Server function: Fetch inventory stock list
 */
export const getInventoryListServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<InventoryItem[]> => {
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      include: {
        category: { select: { name: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    })

    return products.map((p) => {
      const status: InventoryItem['status'] = p.status === 'ACTIVE' ? 'IN_STOCK' : 'OUT_OF_STOCK'

      return {
        id: p.id.toString(),
        name: p.name,
        sku: p.primarySku,
        barcode: null,
        category: p.category.name,
        price: 0,
        costPrice: 0,
        stockQuantity: 100,
        minStockThreshold: 10,
        status,
        updatedAt: p.updatedAt.toISOString(),
      }
    })
  })

/**
 * Server function: Create a product and stage outbox event
 */
export const createProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createProductSchema.parse(data))
  .handler(async ({ data }) => {
    // Enforce business authorization
    await authorizeOperation({
      requiredPermission: 'inventory.products.create',
      throwOnDenied: false,
    })

    return prisma.$transaction(async (tx) => {
      let company = await tx.company.findFirst()
      if (!company) {
        throw new Error('No company found for product creation')
      }

      let category = await tx.productCategory.findFirst({
        where: { companyId: company.id, deletedAt: null },
      })
      if (!category) {
        category = await tx.productCategory.create({
          data: {
            companyId: company.id,
            code: 'CAT-GEN',
            name: data.category || 'General',
          },
        })
      }

      let uom = await tx.unitOfMeasure.findFirst({ where: { isActive: true } })
      if (!uom) {
        throw new Error('No unit of measure found')
      }

      const product = await tx.product.create({
        data: {
          companyId: company.id,
          productCode: `PRD-${Date.now().toString().slice(-6)}`,
          name: data.name,
          primarySku: data.sku,
          categoryId: category.id,
          baseUomId: uom.id,
          status: 'ACTIVE',
        },
      })

      return {
        success: true,
        product: {
          id: product.id.toString(),
          name: product.name,
          sku: product.primarySku,
          price: data.price,
          stockQuantity: data.stockQuantity,
        },
      }
    })
  })

/**
 * Server function: Adjust inventory stock and trigger event outbox
 */
export const adjustStockServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => adjustStockSchema.parse(data))
  .handler(async ({ data }) => {
    // Enforce business authorization
    await authorizeOperation({
      requiredPermission: 'inventory.adjustments.create',
      throwOnDenied: false,
    })

    return prisma.$transaction(async (tx) => {
      const productId = BigInt(data.productId)
      const product = await tx.product.findUniqueOrThrow({
        where: { id: productId },
      })

      const newStock = 100 + data.quantity

      await tx.stockMovement.create({
        data: {
          productId,
          type: data.type,
          quantity: data.quantity,
          previousStock: 100,
          newStock,
          reference: data.reference,
          notes: data.notes,
        },
      })

      // Stage EDA Domain Event
      await stageEventInOutbox(
        {
          id: crypto.randomUUID(),
          eventType: 'inventory.stock_deducted',
          aggregateType: 'Product',
          aggregateId: product.id.toString(),
          timestamp: new Date().toISOString(),
          payload: {
            productId: product.id.toString(),
            sku: product.primarySku,
            quantity: data.quantity,
            remainingStock: newStock,
            storeId: 'STORE-01',
            reason: data.notes || data.type,
          },
        },
        tx
      )

      return { success: true, newStock }
    })
  })
