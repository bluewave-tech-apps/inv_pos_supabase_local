/**
 * TanStack Start Server Functions: Sales Channel Listings & Bulk Operations (T029 / US2)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  BulkListingActionContractSchema,
  CreateChannelListingContractSchema,
  ListChannelListingsQueryContractSchema,
  ListingStateTransitionContractSchema,
  UpdateChannelListingContractSchema,
} from '../schemas/sales-channels-listings.schema'

const CatalogPickerQuerySchema = z.object({
  channelId: z.string().uuid(),
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(20),
})

const ChannelOnlySchema = z.object({
  channelId: z.string().uuid(),
})

export const listChannelListingsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListChannelListingsQueryContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.view',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.listListings(ctx.companyId, data)
  })

export const listCatalogFilterLookupsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ChannelOnlySchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { prisma } = await import('@/lib/db/prisma')

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.view',
      salesChannelId: data.channelId,
    })

    const [categories, brands] = await Promise.all([
      prisma.productCategory.findMany({
        where: { companyId: ctx.companyId, isActive: true, deletedAt: null },
        select: { id: true, code: true, name: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.brand.findMany({
        where: { companyId: ctx.companyId, isActive: true, deletedAt: null },
        select: { id: true, code: true, name: true },
        orderBy: [{ name: 'asc' }],
      }),
    ])

    return {
      categories: categories.map((c) => ({
        id: c.id.toString(),
        code: c.code,
        name: c.name,
      })),
      brands: brands.map((b) => ({
        id: b.id.toString(),
        code: b.code,
        name: b.name,
      })),
    }
  })

export const listActiveCatalogPickerServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => CatalogPickerQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.view',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.listActiveCatalogPicker({
      companyId: ctx.companyId,
      channelId: data.channelId,
      search: data.search,
      categoryId: data.categoryId,
      brandId: data.brandId,
      page: data.page,
      pageSize: data.pageSize,
    })
  })

export const createChannelListingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateChannelListingContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission:
        data.listingStatus === 'PUBLISHED'
          ? 'sales_channels.listings.publish'
          : 'sales_channels.listings.create',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.createListing({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const updateChannelListingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateChannelListingContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.update',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.updateListing({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const publishChannelListingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ListingStateTransitionContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.publish',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.publishListing({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const unpublishChannelListingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ListingStateTransitionContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.unpublish',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.unpublishListing({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const suspendChannelListingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ListingStateTransitionContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.unpublish',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.suspendListing({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

export const bulkTransitionChannelListingsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => BulkListingActionContractSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelListingService } = await import(
      '../services/sales-channel-listing.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.listings.bulk_publish',
      salesChannelId: data.channelId,
    })

    return salesChannelListingService.bulkTransitionListings({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId,
      enforceRbac: false,
      data,
    })
  })

