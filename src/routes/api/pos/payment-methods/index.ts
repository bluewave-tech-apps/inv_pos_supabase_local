import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'
import { ConfigureTerminalPaymentMethodSchema } from '@/modules/pos/schemas/pos-terminals.schema'

export const Route = createFileRoute('/api/pos/payment-methods/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const terminalId = url.searchParams.get('terminalId')
          if (!terminalId) {
            throw new Error('Query parameter terminalId is required.')
          }
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSettingsService } = await import('@/modules/pos/services/pos-settings.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.payment_method.view',
            terminalId,
            requireAssignedToTerminal: false,
          })

          const paymentMethods = await posSettingsService.listTerminalPaymentMethods({
            companyId: ctx.companyId,
            terminalId,
          })
          return jsonOk({ paymentMethods })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const parsed = ConfigureTerminalPaymentMethodSchema.parse(body)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSettingsService } = await import('@/modules/pos/services/pos-settings.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.payment_method.manage',
            terminalId: parsed.posTerminalId,
            requireAssignedToTerminal: false,
          })

          const paymentMethod = await posSettingsService.configureTerminalPaymentMethod({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: parsed,
          })
          return jsonOk({ paymentMethod })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

