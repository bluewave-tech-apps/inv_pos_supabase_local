import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/sales-channels/utils/api-response'
import {
  updateCompanyDefaultChannelSchema,
  updateEmployeeSalesChannelsSchema,
  updateRoleSalesChannelsSchema,
} from '@/modules/pricing/schemas/advanced-pricing.schema'

export const Route = createFileRoute('/api/sales-channels/effective')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { salesChannelResolutionService } = await import(
            '@/modules/sales-channels/services/sales-channel-resolution.service'
          )

          const ctx = await getTenantContext()
          const targetEmpId = url.searchParams.get('employeeId') ?? ctx.employeeId?.toString()
          if (!targetEmpId) {
            return jsonError(new Error('Active employee context required'), 401)
          }

          const result = await salesChannelResolutionService.resolveEffectiveChannel({
            companyId: ctx.companyId,
            employeeId: targetEmpId,
            posTerminalId: url.searchParams.get('posTerminalId'),
            branchId: url.searchParams.get('branchId'),
          })

          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
      PUT: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelResolutionService } = await import(
            '@/modules/sales-channels/services/sales-channel-resolution.service'
          )

          if (body.targetType === 'COMPANY') {
            const ctx = await requireAuthorizedSalesChannelContext({
              requiredPermission: 'sales.settings.default_channel.manage',
            })
            const parsed = updateCompanyDefaultChannelSchema.parse(body)
            const updated = await salesChannelResolutionService.setCompanyDefaultChannel(
              ctx.companyId,
              parsed.salesChannelId
            )
            return jsonOk({
              companyId: updated.id.toString(),
              defaultSalesChannelId: updated.defaultSalesChannelId,
            })
          }

          if (body.targetType === 'ROLE') {
            const ctx = await requireAuthorizedSalesChannelContext({
              requiredPermission: 'roles.sales_channel.manage',
            })
            const parsed = updateRoleSalesChannelsSchema.parse(body)
            const updated = await salesChannelResolutionService.assignRoleChannels({
              companyId: ctx.companyId,
              ...parsed,
              actorEmployeeId: ctx.employeeId,
            })
            return jsonOk(updated)
          }

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'users.sales_channel.manage',
          })
          const parsed = updateEmployeeSalesChannelsSchema.parse(body)
          const updated = await salesChannelResolutionService.assignEmployeeChannels({
            companyId: ctx.companyId,
            ...parsed,
            actorEmployeeId: ctx.employeeId,
          })
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
