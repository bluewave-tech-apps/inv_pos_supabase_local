/**
 * TanStack Start Server Functions: Channel Inventory Policy, Allocations & Availability (T037 / US3)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ChannelAvailabilityQueryContractSchema,
  UpdateChannelInventoryPolicyContractSchema,
  UpsertChannelAllocationContractSchema,
} from '../schemas/sales-channels-fulfillment.schema'

const ChannelIdSchema = z.object({ channelId: z.string().uuid() })

export const getChannelInventoryWorkspaceServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelInventoryService } = await import(
      '../services/sales-channel-inventory.service'
    )
    const { prisma } = await import('@/lib/db/prisma')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.inventory.view',
      salesChannelId: data.channelId,
    })

    const [policy, allocations, locations, variants] = await Promise.all([
      salesChannelInventoryService.getPolicy(ctx.companyId, data.channelId),
      salesChannelInventoryService.listAllocations(
        ctx.companyId,
        data.channelId,
        ctx.scope.isCompanyWide ? null : ctx.scope.allowedWarehouseIds
      ),
      prisma.salesChannelFulfillmentLocation.findMany({
        where: { companyId: ctx.companyId, salesChannelId: data.channelId, isActive: true },
        include: { warehouse: { select: { id: true, warehouseCode: true, name: true } } },
        orderBy: { priority: 'asc' },
      }),
      prisma.productVariant.findMany({
        where: { companyId: ctx.companyId, isActive: true, deletedAt: null },
        select: { id: true, sku: true, variantName: true },
        orderBy: { sku: 'asc' },
        take: 100,
      }),
    ])

    return {
      policy,
      allocations,
      warehouses: locations.map((l) => ({
        warehouseId: l.warehouseId.toString(),
        warehouseCode: l.warehouse.warehouseCode,
        warehouseName: l.warehouse.name,
      })),
      variants: variants.map((v) => ({
        id: v.id.toString(),
        sku: v.sku,
        variantName: v.variantName,
      })),
    }
  })

export const updateChannelInventoryPolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateChannelInventoryPolicyContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelInventoryService } = await import(
      '../services/sales-channel-inventory.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.inventory.manage',
      salesChannelId: data.channelId,
    })

    return salesChannelInventoryService.updatePolicy({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const upsertChannelAllocationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpsertChannelAllocationContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelInventoryService } = await import(
      '../services/sales-channel-inventory.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.inventory.allocations.manage',
      salesChannelId: data.channelId,
      warehouseId: data.warehouseId,
    })

    return salesChannelInventoryService.upsertAllocation({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const queryChannelAvailabilityServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ChannelAvailabilityQueryContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelInventoryService } = await import(
      '../services/sales-channel-inventory.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.inventory.view',
      salesChannelId: data.channelId,
      warehouseId: data.warehouseId ?? null,
    })

    return salesChannelInventoryService.computeAvailability(ctx.companyId, data)
  })

