/**
 * TanStack Start Server Functions: Channel Price List Assignments (T037 / US3)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  AssignChannelPriceListContractSchema,
  UpdateChannelPriceListContractSchema,
} from '../schemas/sales-channels-listings.schema'

const ChannelIdSchema = z.object({ channelId: z.string().uuid() })
const RemovePriceListSchema = z.object({
  channelId: z.string().uuid(),
  assignmentId: z.string().min(1),
})

export const listChannelPriceListsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPricingService } = await import(
      '../services/sales-channel-pricing.service'
    )
    const { prisma } = await import('@/lib/db/prisma')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.pricing.view',
      salesChannelId: data.channelId,
    })

    const [assignments, availablePriceLists, channel] = await Promise.all([
      salesChannelPricingService.listChannelPriceLists(ctx.companyId, data.channelId),
      salesChannelPricingService.listAvailablePriceLists(ctx.companyId, data.channelId),
      prisma.salesChannel.findFirst({
        where: { id: data.channelId, companyId: ctx.companyId },
        select: {
          defaultCurrency: { select: { id: true, code: true } },
        },
      }),
    ])

    return {
      assignments,
      availablePriceLists,
      channelCurrencyCode: channel?.defaultCurrency?.code ?? null,
    }
  })

export const assignChannelPriceListServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AssignChannelPriceListContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPricingService } = await import(
      '../services/sales-channel-pricing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.pricing.assign',
      salesChannelId: data.channelId,
    })

    return salesChannelPricingService.assignPriceList({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const updateChannelPriceListServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateChannelPriceListContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPricingService } = await import(
      '../services/sales-channel-pricing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.pricing.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelPricingService.updateAssignment({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const removeChannelPriceListServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RemovePriceListSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelPricingService } = await import(
      '../services/sales-channel-pricing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.pricing.remove',
      salesChannelId: data.channelId,
    })

    return salesChannelPricingService.removeAssignment({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      channelId: data.channelId,
      assignmentId: data.assignmentId,
    })
  })

