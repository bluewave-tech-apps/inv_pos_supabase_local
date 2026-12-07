/**
 * TanStack Start Server Functions: Default Sales Channel Resolution & Assignments
 * Feature: 022-sales-pricing-channels (US1: T017)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  updateCompanyDefaultChannelSchema,
  updateEmployeeSalesChannelsSchema,
  updateRoleSalesChannelsSchema,
} from '@/modules/pricing/schemas/advanced-pricing.schema'

export const resolveEffectiveSalesChannelServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        employeeId: z.string().optional(),
        posTerminalId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
    const { salesChannelResolutionService } = await import(
      '../services/sales-channel-resolution.service'
    )

    const ctx = await getTenantContext()
    const targetEmployeeId = data?.employeeId ?? ctx.employeeId?.toString()
    if (!targetEmployeeId) {
      throw new Error('Active employee context is required to resolve effective sales channel.')
    }

    return salesChannelResolutionService.resolveEffectiveChannel({
      companyId: ctx.companyId,
      employeeId: targetEmployeeId,
      posTerminalId: data?.posTerminalId ?? null,
      branchId: data?.branchId ?? null,
    })
  })

export const getUserEffectiveChannelPreviewServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ employeeId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelResolutionService } = await import(
      '../services/sales-channel-resolution.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
    })
    return salesChannelResolutionService.getUserEffectiveChannelPreview(
      ctx.companyId,
      data.employeeId
    )
  })

export const getRoleSalesChannelsConfigServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ roleId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { prisma } = await import('@/lib/db/prisma')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
    })

    const [role, roleChannels, channels] = await Promise.all([
      prisma.role.findUniqueOrThrow({
        where: { id: data.roleId },
        select: {
          id: true,
          key: true,
          name: true,
          defaultSalesChannelId: true,
          channelPriority: true,
        },
      }),
      prisma.roleSalesChannel.findMany({
        where: { companyId: ctx.companyId, roleId: data.roleId, isActive: true },
        select: { salesChannelId: true, isDefault: true },
      }),
      prisma.salesChannel.findMany({
        where: { companyId: ctx.companyId, status: 'ACTIVE', deactivatedAt: null },
        include: { channelType: { select: { code: true } } },
        orderBy: [{ name: 'asc' }],
      }),
    ])

    return {
      role,
      allowedChannelIds: roleChannels.map((rc) => rc.salesChannelId),
      defaultChannelId:
        roleChannels.find((rc) => rc.isDefault)?.salesChannelId ?? role.defaultSalesChannelId,
      availableChannels: channels.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        channelTypeCode: c.channelType.code,
      })),
    }
  })

export const updateRoleSalesChannelsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateRoleSalesChannelsSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelResolutionService } = await import(
      '../services/sales-channel-resolution.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'roles.sales_channel.manage',
    })
    return salesChannelResolutionService.assignRoleChannels({
      companyId: ctx.companyId,
      roleId: data.roleId,
      defaultSalesChannelId: data.defaultSalesChannelId,
      channelPriority: data.channelPriority,
      allowedChannelIds: data.allowedChannelIds,
      actorEmployeeId: ctx.employeeId,
    })
  })

export const updateEmployeeSalesChannelsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateEmployeeSalesChannelsSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelResolutionService } = await import(
      '../services/sales-channel-resolution.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'users.sales_channel.manage',
    })
    return salesChannelResolutionService.assignEmployeeChannels({
      companyId: ctx.companyId,
      employeeId: data.employeeId,
      defaultSalesChannelId: data.defaultSalesChannelId,
      allowedChannelIds: data.allowedChannelIds,
      validFrom: data.validFrom,
      validTo: data.validTo,
      actorEmployeeId: ctx.employeeId,
    })
  })

export const updateCompanyDefaultChannelServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateCompanyDefaultChannelSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelResolutionService } = await import(
      '../services/sales-channel-resolution.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales.settings.default_channel.manage',
    })
    const updated = await salesChannelResolutionService.setCompanyDefaultChannel(
      ctx.companyId,
      data.salesChannelId
    )
    return {
      companyId: updated.id.toString(),
      defaultSalesChannelId: updated.defaultSalesChannelId,
    }
  })
