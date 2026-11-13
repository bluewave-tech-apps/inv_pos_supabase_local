import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/pin/status')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posPinService } = await import('@/modules/pos/services/pos-pin.service')
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.pin.verify',
          })
          const employeeId = url.searchParams.get('employeeId') ?? ctx.employeeId.toString()
          const summary = await posPinService.getPinStatusSummary(ctx.companyId, employeeId)
          return jsonOk(summary)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

