import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { POSCheckoutRequestSchema } from '@/modules/pos/schemas/pos.schema'

export const Route = createFileRoute('/api/pos/checkout/')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<Record<string, unknown>>(request)
          const parsed = POSCheckoutRequestSchema.parse(body)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posCheckoutService } = await import('@/modules/pos/services/pos-checkout.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.sale.create',
            terminalId: parsed.posTerminalId,
            posSessionId: parsed.posSessionId,
            registerSessionId: parsed.registerSessionId ?? undefined,
            requireActiveTerminal: true,
          })

          const result = await posCheckoutService.checkout(
            {
              ...parsed,
              companyId: ctx.companyId.toString(),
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

