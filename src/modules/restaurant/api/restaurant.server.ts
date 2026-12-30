import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import {
  createOrderSchema,
  updateOrderStatusSchema,
  updateTableStatusSchema,
} from '../schemas/restaurant.schema'
import { RestaurantTableEntity, POSOrderEntity } from '../types/restaurant.types'

/**
 * Server function: Fetch dining tables
 */
export const getTablesServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<RestaurantTableEntity[]> => {
    await requireAuthenticatedContext({
      requiredPermission: ['restaurant.table.view', 'restaurant.tables', 'restaurant.pos'],
    })
    const tables = await prisma.restaurantTable.findMany({
      orderBy: { tableNumber: 'asc' },
    })

    return tables.map((t) => ({
      id: t.id,
      tableNumber: t.tableNumber,
      capacity: t.capacity,
      status: t.status as RestaurantTableEntity['status'],
      locationZone: t.locationZone,
    }))
  })

/**
 * Server function: Fetch active orders for POS & Kitchen Display
 */
export const getActiveOrdersServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<POSOrderEntity[]> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['restaurant.order.view', 'restaurant.pos'],
    })
    const orders = await prisma.order.findMany({
      where: {
        status: { in: ['PENDING', 'PREPARING', 'READY', 'SERVED'] },
        store: { branch: { companyId: ctx.companyId } },
      },
      include: {
        items: {
          include: { product: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })

    return orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      tableId: o.tableId,
      status: o.status as POSOrderEntity['status'],
      paymentStatus: o.paymentStatus as POSOrderEntity['paymentStatus'],
      totalAmount: Number(o.totalAmount),
      createdAt: o.createdAt.toISOString(),
      items: o.items.map((i) => ({
        productId: i.productId.toString(),
        name: i.product.name,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        subtotal: Number(i.subtotal),
      })),
    }))
  })

/**
 * Server function: Place new order and stage EDA Outbox event
 */
export const placeOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createOrderSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['restaurant.order.create', 'restaurant.pos'],
    })
    return prisma.$transaction(async (tx) => {
      let store = await tx.store.findFirst({
        where: { branch: { companyId: ctx.companyId } },
      })
      if (!store) {
        const branch = await tx.branch.findFirstOrThrow({
          where: { companyId: ctx.companyId },
        })
        const currency = await tx.currency.findFirstOrThrow()
        store = await tx.store.create({
          data: {
            name: 'Main Diner',
            storeCode: `STORE-${ctx.companyId.toString()}`,
            branchId: branch.id,
            currencyId: currency.id,
          },
        })
      }

      const orderNumber = `ORD-${Date.now().toString().slice(-6)}`

      const order = await tx.order.create({
        data: {
          storeId: store.id,
          tableId: data.tableId,
          orderNumber,
          totalAmount: data.totalAmount,
          status: 'PENDING',
          paymentStatus: 'PAID',
          items: {
            create: data.items.map((item) => ({
              productId: BigInt(item.productId),
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              subtotal: item.unitPrice * item.quantity,
              notes: item.notes,
            })),
          },
        },
      })

      // Stage Transactional Outbox Event for EDA
      await stageEventInOutbox(
        {
          id: crypto.randomUUID(),
          eventType: 'order.placed',
          aggregateType: 'Order',
          aggregateId: order.id,
          timestamp: new Date().toISOString(),
          payload: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            storeId: store.id,
            tableId: order.tableId,
            totalAmount: Number(order.totalAmount),
            itemCount: data.items.length,
          },
        },
        tx,
      )

      return {
        success: true,
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          totalAmount: Number(order.totalAmount),
          status: order.status,
        },
      }
    })
  })

/**
 * Server function: Update table status
 */
export const updateTableStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateTableStatusSchema.parse(data))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: ['restaurant.table.manage', 'restaurant.tables', 'restaurant.pos'],
    })
    const updated = await prisma.restaurantTable.update({
      where: { id: data.tableId },
      data: { status: data.status },
    })

    return { success: true, table: updated }
  })
