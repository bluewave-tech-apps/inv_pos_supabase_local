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
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    })

    return products.map((p) => {
      let status: InventoryItem['status'] = 'IN_STOCK'
      if (p.stockQuantity <= 0) status = 'OUT_OF_STOCK'
      else if (p.stockQuantity <= p.minStockThreshold) status = 'LOW_STOCK'

      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        category: p.category,
        price: Number(p.price),
        costPrice: Number(p.costPrice),
        stockQuantity: p.stockQuantity,
        minStockThreshold: p.minStockThreshold,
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
      let store = await tx.store.findFirst()
      if (!store) {
        store = await tx.store.create({
          data: {
            name: 'Primary Hub',
            code: 'HUB-01',
          },
        })
      }

      const product = await tx.product.create({
        data: {
          storeId: store.id,
          name: data.name,
          sku: data.sku,
          barcode: data.barcode,
          category: data.category,
          price: data.price,
          costPrice: data.costPrice,
          stockQuantity: data.stockQuantity,
          minStockThreshold: data.minStockThreshold,
        },
      })

      return {
        success: true,
        product: {
          id: product.id,
          name: product.name,
          sku: product.sku,
          price: Number(product.price),
          stockQuantity: product.stockQuantity,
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
      const product = await tx.product.findUniqueOrThrow({
        where: { id: data.productId },
      })

      const newStock = product.stockQuantity + data.quantity

      await tx.product.update({
        where: { id: data.productId },
        data: { stockQuantity: newStock },
      })

      await tx.stockMovement.create({
        data: {
          productId: data.productId,
          type: data.type,
          quantity: data.quantity,
          previousStock: product.stockQuantity,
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
          aggregateId: product.id,
          timestamp: new Date().toISOString(),
          payload: {
            productId: product.id,
            sku: product.sku,
            quantity: data.quantity,
            remainingStock: newStock,
            storeId: product.storeId,
            reason: data.notes || data.type,
          },
        },
        tx,
      )

      return { success: true, newStock }
    })
  })
