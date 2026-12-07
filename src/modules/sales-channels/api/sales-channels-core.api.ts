/**
 * TanStack Start Server Functions: Sales Channels Core, Types, Settings & Approvals (T023)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ChannelLifecycleActionContractSchema,
  CreateSalesChannelContractSchema,
  CreateSalesChannelTypeContractSchema,
  DecideChannelApprovalContractSchema,
  ListChannelApprovalRequestsQueryContractSchema,
  ListSalesChannelsQueryContractSchema,
  UpdateSalesChannelContractSchema,
  UpdateSalesChannelTypeContractSchema,
  UpsertSalesChannelOrderSettingsContractSchema,
  UpsertSalesChannelSettingsContractSchema,
} from '../schemas/sales-channels-core.schema'

export const listSalesChannelLookupsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')
    const { salesChannelPricingService } = await import(
      '../services/sales-channel-pricing.service'
    )
    const { prisma } = await import('@/lib/db/prisma')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
    })

    const [channelTypes, currencies, activePriceLists] = await Promise.all([
      salesChannelService.listChannelTypes(ctx.companyId, true),
      prisma.currency.findMany({
        where: { isActive: true },
        orderBy: [{ code: 'asc' }],
        select: { id: true, code: true, name: true, symbol: true, decimalPlaces: true },
      }),
      salesChannelPricingService.listCompanyActivePriceLists(ctx.companyId),
    ])

    return { channelTypes, currencies, activePriceLists }
  }
)

export const listSalesChannelTypesServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
    })
    return salesChannelService.listChannelTypes(ctx.companyId, true)
  }
)

export const createSalesChannelTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSalesChannelTypeContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
    })
    return salesChannelService.createChannelType({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const updateSalesChannelTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSalesChannelTypeContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
    })
    return salesChannelService.updateChannelType({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const listSalesChannelsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListSalesChannelsQueryContractSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
    })
    return salesChannelService.listChannels(ctx.companyId, data)
  })

export const getSalesChannelDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ channelId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
      salesChannelId: data.channelId,
    })
    return salesChannelService.getChannelDetail(ctx.companyId, data.channelId)
  })

export const createSalesChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSalesChannelContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission:
        data.status === 'ACTIVE' ? 'sales_channels.activate' : 'sales_channels.create',
    })
    if (data.defaultPriceListId) {
      const { salesChannelAuthService } = await import(
        '../services/sales-channel-auth.service'
      )
      await salesChannelAuthService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId,
        requiredPermission: 'sales_channels.pricing.assign',
      })
    }
    return salesChannelService.createChannel({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const updateSalesChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSalesChannelContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.update',
      salesChannelId: data.channelId,
    })
    return salesChannelService.updateChannel({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const activateSalesChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ChannelLifecycleActionContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.activate',
      salesChannelId: data.channelId,
    })
    return salesChannelService.activateChannel({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const deactivateSalesChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    ChannelLifecycleActionContractSchema.extend({
      targetStatus: z.enum(['INACTIVE', 'SUSPENDED']).default('INACTIVE'),
    }).parse(data)
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.deactivate',
      salesChannelId: data.channelId,
    })
    return salesChannelService.deactivateChannel({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      targetStatus: data.targetStatus,
      enforceRbac: false,
      data: { channelId: data.channelId, reason: data.reason },
    })
  })

export const deleteSalesChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        channelId: z.string().uuid(),
        reason: z.string().trim().max(500).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelService } = await import('../services/sales-channel.service')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.delete',
      salesChannelId: data.channelId,
    })
    return salesChannelService.deleteChannel({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      channelId: data.channelId,
      reason: data.reason,
    })
  })

export const getSalesChannelSettingsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ channelId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelSettingsService } = await import(
      '../services/sales-channel-settings.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.view',
      salesChannelId: data.channelId,
    })
    return salesChannelSettingsService.getSettings(ctx.companyId, data.channelId)
  })

export const upsertSalesChannelSettingsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpsertSalesChannelSettingsContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelSettingsService } = await import(
      '../services/sales-channel-settings.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })
    return salesChannelSettingsService.upsertSettings({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const upsertSalesChannelOrderSettingsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    UpsertSalesChannelOrderSettingsContractSchema.parse(data)
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelSettingsService } = await import(
      '../services/sales-channel-settings.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.settings.update',
      salesChannelId: data.channelId,
    })
    return salesChannelSettingsService.upsertOrderSettings({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const listSalesChannelApprovalsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    ListChannelApprovalRequestsQueryContractSchema.parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelApprovalService } = await import(
      '../services/sales-channel-approval.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
      salesChannelId: data.channelId ?? null,
    })
    return salesChannelApprovalService.listApprovalRequests(ctx.companyId, data)
  })

export const decideSalesChannelApprovalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DecideChannelApprovalContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelApprovalService } = await import(
      '../services/sales-channel-approval.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.activate',
    })
    return salesChannelApprovalService.decideApprovalRequest({
      companyId: ctx.companyId,
      approverEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: true,
      data,
    })
  })
