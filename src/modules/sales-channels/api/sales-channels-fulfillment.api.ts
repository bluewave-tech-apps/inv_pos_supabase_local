/**
 * TanStack Start Server Functions: Channel Fulfillment Locations (T037 / US3)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  AssignFulfillmentLocationContractSchema,
  UpdateFulfillmentLocationContractSchema,
} from '../schemas/sales-channels-fulfillment.schema'

const ChannelIdSchema = z.object({ channelId: z.string().uuid() })
const RemoveLocationSchema = z.object({
  channelId: z.string().uuid(),
  locationId: z.string().uuid(),
})

export const listChannelFulfillmentLocationsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelFulfillmentService } = await import(
      '../services/sales-channel-fulfillment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.fulfillment.view',
      salesChannelId: data.channelId,
    })

    const [locations, lookups] = await Promise.all([
      salesChannelFulfillmentService.listLocations(ctx.companyId, data.channelId),
      salesChannelFulfillmentService.listLookups(ctx.companyId),
    ])

    return {
      locations,
      branches: lookups.branches,
      warehouses: lookups.warehouses,
    }
  })

export const assignChannelFulfillmentLocationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AssignFulfillmentLocationContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelFulfillmentService } = await import(
      '../services/sales-channel-fulfillment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.fulfillment.assign_warehouse',
      salesChannelId: data.channelId,
      branchId: data.branchId,
    })

    return salesChannelFulfillmentService.assignLocation({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: true,
      data,
    })
  })

export const updateChannelFulfillmentLocationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateFulfillmentLocationContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelFulfillmentService } = await import(
      '../services/sales-channel-fulfillment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.fulfillment.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelFulfillmentService.updateLocation({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: true,
      data,
    })
  })

export const removeChannelFulfillmentLocationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RemoveLocationSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelFulfillmentService } = await import(
      '../services/sales-channel-fulfillment.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.fulfillment.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelFulfillmentService.removeLocation({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: true,
      channelId: data.channelId,
      locationId: data.locationId,
    })
  })

