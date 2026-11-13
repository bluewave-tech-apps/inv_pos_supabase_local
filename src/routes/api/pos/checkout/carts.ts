import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { SuspendCartSchema } from '@/modules/pos/schemas/pos.schema'

export const Route = createFileRoute('/api/pos/checkout/carts')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const status = (url.searchParams.get('status') ?? undefined) as
            | 'SUSPENDED'
            | 'RESUMED'
            | 'COMPLETED'
            | 'CANCELLED'
            | 'EXPIRED'
            | undefined

          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.cart.resume',
            terminalId,
            requireAssignedToTerminal: false,
          })

          const carts = await posSalesService.listSuspendedCarts(ctx.companyId.toString(), {
            terminalId,
            status,
          })
          return jsonOk({ carts })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const parsed = SuspendCartSchema.parse(body)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.cart.suspend',
            terminalId: parsed.posTerminalId,
          })

          const cart = await posSalesService.suspendCart(
            parsed,
            ctx.employeeId.toString(),
            ctx.companyId.toString(),
            { enforceRbac: true, authUserId: ctx.userId ?? undefined }
          )
          return jsonOk({ cart }, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

