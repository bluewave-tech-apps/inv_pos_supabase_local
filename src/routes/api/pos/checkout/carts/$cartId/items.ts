import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Prisma } from '@/generated/prisma/client'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

const UpdateSuspendedCartItemsSchema = z.object({
  mode: z.enum(['REPLACE', 'APPEND']).default('APPEND'),
  lines: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        warehouseId: z.string().min(1),
        unitOfMeasureId: z.string().min(1),
        quantity: z.string().refine((v) => Number(v) > 0, 'Quantity must be positive'),
        manualUnitPrice: z.string().optional().nullable(),
        manualDiscountAmount: z.string().default('0.0000'),
        notes: z.string().optional().nullable(),
      })
    )
    .min(1),
})

export const Route = createFileRoute('/api/pos/checkout/carts/$cartId/items')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = UpdateSuspendedCartItemsSchema.parse(await parseJsonBody(request))
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { prisma } = await import('@/lib/db/prisma')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.cart.suspend',
            requireAssignedToTerminal: false,
          })

          const updated = await prisma.$transaction(async (tx) => {
            const existing = await tx.posSuspendedCart.findFirst({
              where: { id: params.cartId, companyId: ctx.companyId },
            })
            if (!existing) {
              throw new Error(`Suspended cart #${params.cartId} not found.`)
            }
            if (!['SUSPENDED', 'RESUMED'].includes(existing.status)) {
              throw new Error(`Cart #${existing.cartReference} is ${existing.status}.`)
            }
            if (body.mode === 'REPLACE') {
              await tx.posSuspendedCartLine.deleteMany({
                where: { suspendedCartId: existing.id },
              })
            }
            await tx.posSuspendedCartLine.createMany({
              data: body.lines.map((l) => ({
                suspendedCartId: existing.id,
                inventoryItemId: BigInt(l.inventoryItemId),
                warehouseId: BigInt(l.warehouseId),
                unitOfMeasureId: BigInt(l.unitOfMeasureId),
                quantity: new Prisma.Decimal(l.quantity),
                manualUnitPrice: l.manualUnitPrice ? new Prisma.Decimal(l.manualUnitPrice) : null,
                manualDiscountAmount: new Prisma.Decimal(l.manualDiscountAmount),
                notes: l.notes ?? null,
              })),
            })
            return await tx.posSuspendedCart.findUniqueOrThrow({
              where: { id: existing.id },
              include: { lines: true },
            })
          })

          return jsonOk({
            cart: {
              id: updated.id,
              cartReference: updated.cartReference,
              status: updated.status,
              lineCount: updated.lines.length,
            },
          })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

