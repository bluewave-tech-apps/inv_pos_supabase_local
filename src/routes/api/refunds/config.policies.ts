import { createFileRoute } from '@tanstack/react-router'
import { UpsertRefundPolicySchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

async function handleUpsert(request: Request) {
  const rawBody = await parseJsonBody(request)
  const input = UpsertRefundPolicySchema.parse(rawBody)
  const { requireAuthorizedRefundContext } = await import(
    '@/modules/refunds/utils/refund-request-guard.server'
  )
  const { refundPolicyService } = await import('@/modules/refunds/services/refund-policy.service')
  const ctx = await requireAuthorizedRefundContext({
    requiredPermission: 'refunds.config.manage_policies',
  })
  const policy = await refundPolicyService.upsertPolicy(
    ctx.actor.companyId,
    ctx.actor.employeeId,
    input,
  )
  return jsonOk({ policy }, { status: 201 })
}

export const Route = createFileRoute('/api/refunds/config/policies')({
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
            requiredPermission: 'refunds.config.manage_policies',
          })
          const policies = await refundPolicyService.listPolicies(ctx.actor.companyId)
          return jsonOk({ policies })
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
