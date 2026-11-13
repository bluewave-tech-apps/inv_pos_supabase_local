import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/inventory-allocations'
)({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.allocations.view',
            salesChannelId: params.channelId,
          })

          const items = await salesChannelInventoryService.listAllocations(
            ctx.companyId,
            params.channelId,
            ctx.scope.isCompanyWide ? null : ctx.scope.allowedWarehouseIds
          )
          return jsonOk({ items })
        } catch (err) {
          return jsonError(err)
        }
      },
      PUT: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.allocations.manage',
            salesChannelId: params.channelId,
            warehouseId:
              typeof body.warehouseId === 'string' ? body.warehouseId : null,
          })

          const res = await salesChannelInventoryService.upsertAllocation({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk(res, res.status === 'PENDING_APPROVAL' ? 202 : 200)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.allocations.manage',
            salesChannelId: params.channelId,
            warehouseId:
              typeof body.warehouseId === 'string' ? body.warehouseId : null,
          })

          const res = await salesChannelInventoryService.upsertAllocation({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk(res, res.status === 'PENDING_APPROVAL' ? 202 : 200)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

