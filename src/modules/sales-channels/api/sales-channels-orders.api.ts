import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'

const ListChannelOrdersInputSchema = z.object({
  channelId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(50),
})

export const listChannelOrdersServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ListChannelOrdersInputSchema.parse(d))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['sales.order.view', 'sales.orders.confirm'],
    })
    const orders = await prisma.salesOrder.findMany({
      where: {
        salesChannelId: data.channelId,
        companyId: ctx.companyId,
      },
      include: {
        customer: { select: { id: true, customerCode: true, name: true, email: true } },
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: {
                    product: { select: { name: true } },
                  },
                },
              },
            },
            warehouse: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: data.limit,
    })

    const channelSettings = await prisma.salesChannelOrderSettings.findUnique({
      where: { salesChannelId: data.channelId },
      select: { shipmentTriggerStage: true, reservationExpiryMinutes: true },
    })

    return {
      orders: orders.map((o) => ({
        id: o.id.toString(),
        orderNumber: o.orderNumber,
        orderDate: o.orderDate.toISOString(),
        status: o.status,
        grandTotal: o.grandTotal.toString(),
        currencyId: o.currencyId,
        customerName: o.customer?.name ?? 'Guest',
        customerCode: o.customer?.customerCode ?? null,
        linesCount: o.lines.length,
        shipmentTriggerStage: channelSettings?.shipmentTriggerStage ?? 'ON_ORDER_CONFIRMED',
        reservationExpiryMinutes: channelSettings?.reservationExpiryMinutes ?? 1440,
        createdAt: o.createdAt.toISOString(),
      })),
      total: orders.length,
    }
  })
