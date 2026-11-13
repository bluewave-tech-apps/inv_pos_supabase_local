import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { POSCheckoutRequestSchema } from '@/modules/pos/schemas/pos.schema'

export const Route = createFileRoute('/api/pos/checkout/carts/$cartId/complete')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<Record<string, unknown>>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')

          if (body?.action === 'resume') {
            const ctx = await requireAuthorizedPosContext({
              requiredPermission: 'pos.cart.resume',
              requireAssignedToTerminal: false,
            })
            const resumed = await posSalesService.resumeSuspendedCart(
              ctx.companyId.toString(),
              params.cartId,
              ctx.employeeId.toString(),
              { enforceRbac: true, authUserId: ctx.userId ?? undefined }
            )
            return jsonOk(resumed)
          }

          const parsed = POSCheckoutRequestSchema.parse({
            ...body,
            resumedFromSuspendedCartId: params.cartId,
          })

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.sale.create',
            terminalId: parsed.posTerminalId,
            posSessionId: parsed.posSessionId,
            registerSessionId: parsed.registerSessionId ?? undefined,
            requireActiveTerminal: true,
          })

          const result = await posSalesService.executeCheckout(
            {
              ...parsed,
              companyId: ctx.companyId.toString(),
              resumedFromSuspendedCartId: params.cartId,
            },
            ctx.employeeId.toString(),
            { enforceRbac: true, authUserId: ctx.userId ?? undefined }
          )
          return jsonOk({ result }, result.isIdempotentReplay ? 200 : 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

