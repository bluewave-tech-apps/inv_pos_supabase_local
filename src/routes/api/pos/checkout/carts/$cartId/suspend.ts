import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

const HoldActionSchema = z
  .object({
    notes: z.string().max(500).optional().nullable(),
    expiresAt: z.string().datetime().optional().nullable(),
    cancel: z.boolean().optional(),
    cancelReason: z.string().max(300).optional(),
  })
  .optional()

export const Route = createFileRoute('/api/pos/checkout/carts/$cartId/suspend')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = HoldActionSchema.parse(await parseJsonBody(request))
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')
          const { prisma } = await import('@/lib/db/prisma')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.cart.suspend',
            requireAssignedToTerminal: false,
          })

          if (body?.cancel) {
            const cancelled = await posSalesService.cancelSuspendedCart(
              ctx.companyId.toString(),
              params.cartId,
              ctx.employeeId.toString(),
              body.cancelReason
            )
            return jsonOk({ cart: cancelled })
          }

          const existing = await prisma.posSuspendedCart.findFirst({
            where: { id: params.cartId, companyId: ctx.companyId },
          })
          if (!existing) {
            throw new Error(`Suspended cart #${params.cartId} not found.`)
          }

          const updated = await prisma.posSuspendedCart.update({
            where: { id: existing.id },
            data: {
              status: 'SUSPENDED',
              ...(body?.notes !== undefined ? { notes: body.notes } : {}),
              ...(body?.expiresAt !== undefined
                ? { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null }
                : {}),
            },
          })

          return jsonOk({
            cart: {
              id: updated.id,
              cartReference: updated.cartReference,
              status: updated.status,
            },
          })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

