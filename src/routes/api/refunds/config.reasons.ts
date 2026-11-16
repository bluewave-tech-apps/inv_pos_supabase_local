import { createFileRoute } from '@tanstack/react-router'
import { UpsertRefundReasonSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

async function handleUpsert(request: Request) {
  const rawBody = await parseJsonBody(request)
  const input = UpsertRefundReasonSchema.parse(rawBody)
  const { requireAuthorizedRefundContext } = await import(
    '@/modules/refunds/utils/refund-request-guard.server'
  )
  const { refundPolicyService } = await import('@/modules/refunds/services/refund-policy.service')
  const ctx = await requireAuthorizedRefundContext({
    requiredPermission: 'refunds.config.manage_reasons',
  })
  const reason = await refundPolicyService.upsertReason(ctx.actor.companyId, input)
  return jsonOk({ reason }, { status: 201 })
}

export const Route = createFileRoute('/api/refunds/config/reasons')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundPolicyService } = await import(
            '@/modules/refunds/services/refund-policy.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.view',
          })
          const reasons = await refundPolicyService.listReasons(ctx.actor.companyId)
          return jsonOk({ reasons })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          return await handleUpsert(request)
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ request }) => {
        try {
          return await handleUpsert(request)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
