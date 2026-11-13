/**
 * Sales Channel Product & Variant Listings Service (T028 / US2)
 * Feature: 015-sales-channels-management
 */

import {
  Prisma,
  type SalesChannelListingStatus as PrismaListingStatus,
} from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  BulkListingActionContractSchema,
  CreateChannelListingContractSchema,
  ListChannelListingsQueryContractSchema,
  ListingStateTransitionContractSchema,
  UpdateChannelListingContractSchema,
  type BulkListingActionInput,
  type ListChannelListingsQueryInput,
} from '../schemas/sales-channels-listings.schema'
import type {
  BulkListingResultDto,
  BulkListingResultItemDto,
  PaginatedResult,
  SalesChannelListingDto,
  SalesChannelListingStatus,
} from '../types/sales-channels.types'
import { salesChannelApprovalService } from './sales-channel-approval.service'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

const BULK_CHUNK_SIZE = 50

export class SalesChannelListingError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelListingError'
  }
}

export interface CatalogPickerItemDto {
  productId: string
  productCode: string
  productName: string
  productStatus: string
  hasVariants: boolean
  categoryName: string | null
  brandName: string | null
  alreadyListedProductLevel: boolean
  variants: Array<{
    variantId: string
    sku: string
    variantName: string
    isActive: boolean
    alreadyListed: boolean
  }>
}

type ListingRowWithRelations = {
  id: string
  companyId: bigint
  salesChannelId: string
  productId: bigint
  productVariantId: bigint | null
  externalProductId: string | null
  externalSku: string | null
  displayName: string | null
  descriptionOverride: string | null
  listingStatus: PrismaListingStatus
  publishedAt: Date | null
  unpublishedAt: Date | null
  createdAt: Date
  updatedAt: Date
  product: {
    productCode: string
    name: string
    status: string
  }
  productVariant: {
    sku: string
    variantName: string
  } | null
}

const LISTING_INCLUDE = {
  product: {
    select: {
      productCode: true,
      name: true,
      status: true,
    },
  },
  productVariant: {
    select: {
      sku: true,
      variantName: true,
    },
  },
} satisfies Prisma.SalesChannelListingInclude

export class SalesChannelListingService {
  /**
   * Lists paginated channel listings without loading the full company catalog into memory.
   */
  async listListings(
    companyId: string | bigint,
    rawQuery: Partial<ListChannelListingsQueryInput> & { channelId: string }
  ): Promise<PaginatedResult<SalesChannelListingDto>> {
    const cid = BigInt(String(companyId))
    const query = ListChannelListingsQueryContractSchema.parse(rawQuery)
    const skip = (query.page - 1) * query.pageSize

    const productFilter: Prisma.ProductWhereInput = {
      ...(query.categoryId ? { categoryId: BigInt(query.categoryId) } : {}),
      ...(query.brandId ? { brandId: BigInt(query.brandId) } : {}),
    }

    const where: Prisma.SalesChannelListingWhereInput = {
      companyId: cid,
      salesChannelId: query.channelId,
      ...(query.listingStatus ? { listingStatus: query.listingStatus } : {}),
      ...(Object.keys(productFilter).length > 0 ? { product: productFilter } : {}),
      ...(query.search
        ? {
            OR: [
              { displayName: { contains: query.search, mode: 'insensitive' } },
              { externalSku: { contains: query.search, mode: 'insensitive' } },
              { externalProductId: { contains: query.search, mode: 'insensitive' } },
              {
                product: {
                  OR: [
                    { productCode: { contains: query.search, mode: 'insensitive' } },
                    { name: { contains: query.search, mode: 'insensitive' } },
                    { primarySku: { contains: query.search, mode: 'insensitive' } },
                  ],
                },
              },
              {
                productVariant: {
                  OR: [
                    { sku: { contains: query.search, mode: 'insensitive' } },
                    { variantName: { contains: query.search, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          }
        : {}),
    }

    const [rows, total] = await Promise.all([
      prisma.salesChannelListing.findMany({
        where,
        include: LISTING_INCLUDE,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      prisma.salesChannelListing.count({ where }),
    ])

    return {
      items: rows.map((row) => this.mapDto(row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    }
  }

  /**
   * Queries paginated ACTIVE central catalog products/variants for channel publishing modals.
   */
  async listActiveCatalogPicker(params: {
    companyId: string | bigint
    channelId: string
    search?: string
    categoryId?: string
    brandId?: string
    page?: number
    pageSize?: number
  }): Promise<PaginatedResult<CatalogPickerItemDto>> {
    const cid = BigInt(String(params.companyId))
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20))
    const skip = (page - 1) * pageSize

    const where: Prisma.ProductWhereInput = {
      companyId: cid,
      status: 'ACTIVE',
      deletedAt: null,
      ...(params.categoryId ? { categoryId: BigInt(params.categoryId) } : {}),
      ...(params.brandId ? { brandId: BigInt(params.brandId) } : {}),
      ...(params.search
        ? {
            OR: [
              { productCode: { contains: params.search, mode: 'insensitive' } },
              { name: { contains: params.search, mode: 'insensitive' } },
              { primarySku: { contains: params.search, mode: 'insensitive' } },
              {
                variants: {
                  some: {
                    isActive: true,
                    deletedAt: null,
                    OR: [
                      { sku: { contains: params.search, mode: 'insensitive' } },
                      { variantName: { contains: params.search, mode: 'insensitive' } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        select: {
          id: true,
          productCode: true,
          name: true,
          status: true,
          hasVariants: true,
          category: { select: { name: true } },
          brand: { select: { name: true } },
          variants: {
            where: { isActive: true, deletedAt: null },
            select: { id: true, sku: true, variantName: true, isActive: true },
            orderBy: { sku: 'asc' },
          },
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ])

    const productIds = products.map((p) => p.id)
    const existingListings = productIds.length
      ? await prisma.salesChannelListing.findMany({
          where: {
            companyId: cid,
            salesChannelId: params.channelId,
            productId: { in: productIds },
          },
          select: { productId: true, productVariantId: true },
        })
      : []

    const productListedSet = new Set<string>()
    const variantListedSet = new Set<string>()
    for (const l of existingListings) {
      if (l.productVariantId === null) {
        productListedSet.add(l.productId.toString())
      } else {
        variantListedSet.add(`${l.productId.toString()}:${l.productVariantId.toString()}`)
      }
    }

    return {
      items: products.map((p) => ({
        productId: p.id.toString(),
        productCode: p.productCode,
        productName: p.name,
        productStatus: p.status,
        hasVariants: p.hasVariants,
        categoryName: p.category?.name ?? null,
        brandName: p.brand?.name ?? null,
        alreadyListedProductLevel: productListedSet.has(p.id.toString()),
        variants: p.variants.map((v) => ({
          variantId: v.id.toString(),
          sku: v.sku,
          variantName: v.variantName,
          isActive: v.isActive,
          alreadyListed: variantListedSet.has(`${p.id.toString()}:${v.id.toString()}`),
        })),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    }
  }

  /**
   * Fetches a single listing scoped to company and channel.
   */
  async getListing(
    companyId: string | bigint,
    channelId: string,
    listingId: string
  ): Promise<SalesChannelListingDto> {
    const cid = BigInt(String(companyId))
    const row = await prisma.salesChannelListing.findFirst({
      where: { id: listingId, companyId: cid, salesChannelId: channelId },
      include: LISTING_INCLUDE,
    })
    if (!row) {
      throw new SalesChannelListingError(`Listing ${listingId} not found.`, 'NOT_FOUND')
    }
    return this.mapDto(row)
  }

  /**
   * Creates a product-level or variant-level listing with uniqueness and active-status gating.
   */
  async createListing(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelListingDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = CreateChannelListingContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission:
          validated.listingStatus === 'PUBLISHED'
            ? 'sales_channels.listings.publish'
            : 'sales_channels.listings.create',
        salesChannelId: validated.channelId,
      })
    }

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      select: { id: true, code: true },
    })
    if (!channel) {
      throw new SalesChannelListingError(
        `Sales channel ${validated.channelId} not found.`,
        'NOT_FOUND'
      )
    }

    const productId = BigInt(validated.productId)
    const variantId = validated.productVariantId ? BigInt(validated.productVariantId) : null

    const product = await prisma.product.findFirst({
      where: { id: productId, companyId },
      select: { id: true, productCode: true, name: true, status: true, deletedAt: true },
    })
    if (!product || product.deletedAt) {
      throw new SalesChannelListingError(`Product ${validated.productId} not found.`, 'NOT_FOUND')
    }

    let variant: {
      id: bigint
      productId: bigint
      sku: string
      variantName: string
      isActive: boolean
      deletedAt: Date | null
    } | null = null

    if (variantId !== null) {
      variant = await prisma.productVariant.findFirst({
        where: { id: variantId, companyId },
        select: {
          id: true,
          productId: true,
          sku: true,
          variantName: true,
          isActive: true,
          deletedAt: true,
        },
      })
      if (!variant || variant.deletedAt) {
        throw new SalesChannelListingError(
          `Product variant ${validated.productVariantId} not found.`,
          'NOT_FOUND'
        )
      }
      if (variant.productId !== product.id) {
        throw new SalesChannelListingError(
          `VARIANT_PRODUCT_MISMATCH: Variant ${variant.sku} does not belong to product ${product.productCode}.`,
          'VARIANT_PRODUCT_MISMATCH'
        )
      }
    }

    if (validated.listingStatus === 'PUBLISHED') {
      this.assertPublishableCatalogEntity({ product, variant })
    }

    const existing = await prisma.salesChannelListing.findFirst({
      where: {
        salesChannelId: channel.id,
        productId: product.id,
        productVariantId: variantId,
      },
      select: { id: true },
    })
    if (existing) {
      throw new SalesChannelListingError(
        `DUPLICATE_LISTING: Listing already exists for product ${product.productCode} on channel ${channel.code}.`,
        'DUPLICATE_LISTING'
      )
    }

    const now = new Date()
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.salesChannelListing.create({
        data: {
          companyId,
          salesChannelId: channel.id,
          productId: product.id,
          productVariantId: variantId,
          externalProductId: validated.externalProductId ?? null,
          externalSku: validated.externalSku ?? null,
          displayName: validated.displayName ?? null,
          descriptionOverride: validated.descriptionOverride ?? null,
          listingStatus: validated.listingStatus,
          publishedAt: validated.listingStatus === 'PUBLISHED' ? now : null,
          unpublishedAt:
            validated.listingStatus === 'UNPUBLISHED' ||
            validated.listingStatus === 'SUSPENDED'
              ? now
              : null,
          createdByEmployeeId: actorEmployeeId,
          updatedByEmployeeId: actorEmployeeId,
        },
        include: LISTING_INCLUDE,
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_LISTING',
        entityId: row.id,
        action: row.listingStatus === 'PUBLISHED' ? 'PUBLISHED' : 'CREATED',
        newValues: {
          productId: product.id.toString(),
          productVariantId: variantId?.toString() ?? null,
          listingStatus: row.listingStatus,
          externalProductId: row.externalProductId,
          externalSku: row.externalSku,
          displayName: row.displayName,
        },
        ...(row.listingStatus === 'PUBLISHED'
          ? {
              domainEvent: {
                eventType: 'sales_channel.listing.published',
                aggregateType: 'SalesChannelListing',
                aggregateId: row.id,
                payload: {
                  companyId: companyId.toString(),
                  salesChannelId: channel.id,
                  listingId: row.id,
                  productId: product.id.toString(),
                  productVariantId: variantId?.toString() ?? null,
                  listingStatus: 'PUBLISHED',
                  actorEmployeeId: actorEmployeeId.toString(),
                },
              },
            }
          : {}),
      })

      return row
    })

    return this.mapDto(created)
  }

  /**
   * Updates display/override metadata and external references without clearing unspecified external IDs.
   */
  async updateListing(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelListingDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpdateChannelListingContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.listings.update',
        salesChannelId: validated.channelId,
      })
    }

    const existing = await prisma.salesChannelListing.findFirst({
      where: {
        id: validated.listingId,
        companyId,
        salesChannelId: validated.channelId,
      },
      include: LISTING_INCLUDE,
    })
    if (!existing) {
      throw new SalesChannelListingError(
        `Listing ${validated.listingId} not found.`,
        'NOT_FOUND'
      )
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.salesChannelListing.update({
        where: { id: existing.id },
        data: {
          ...(validated.externalProductId !== undefined
            ? { externalProductId: validated.externalProductId }
            : {}),
          ...(validated.externalSku !== undefined
            ? { externalSku: validated.externalSku }
            : {}),
          ...(validated.displayName !== undefined
            ? { displayName: validated.displayName }
            : {}),
          ...(validated.descriptionOverride !== undefined
            ? { descriptionOverride: validated.descriptionOverride }
            : {}),
          updatedByEmployeeId: actorEmployeeId,
        },
        include: LISTING_INCLUDE,
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: validated.channelId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_LISTING',
        entityId: row.id,
        action: 'UPDATED',
        previousValues: {
          externalProductId: existing.externalProductId,
          externalSku: existing.externalSku,
          displayName: existing.displayName,
          descriptionOverride: existing.descriptionOverride,
        },
        newValues: {
          externalProductId: row.externalProductId,
          externalSku: row.externalSku,
          displayName: row.displayName,
          descriptionOverride: row.descriptionOverride,
        },
      })

      return row
    })

    return this.mapDto(updated)
  }

  /**
   * Transitions a listing to PUBLISHED while enforcing central catalog ACTIVE gating and preserving external refs.
   */
  async publishListing(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelListingDto> {
    return this.transitionListing(params, 'PUBLISHED')
  }

  /**
   * Transitions a listing to UNPUBLISHED while preserving externalProductId and externalSku.
   */
  async unpublishListing(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelListingDto> {
    return this.transitionListing(params, 'UNPUBLISHED')
  }

  /**
   * Suspends a channel listing while preserving externalProductId and externalSku.
   */
  async suspendListing(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelListingDto> {
    return this.transitionListing(params, 'SUSPENDED')
  }

  /**
   * Bulk publishes/unpublishes/suspends up to 500 listings in chunks of 50 with ApprovalPolicy hold support.
   */
  async bulkTransitionListings(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    bypassApprovalPolicy?: boolean
    data: unknown
  }): Promise<BulkListingResultDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = BulkListingActionContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.listings.bulk_publish',
        salesChannelId: validated.channelId,
      })
    }

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      select: { id: true, code: true },
    })
    if (!channel) {
      throw new SalesChannelListingError(
        `Sales channel ${validated.channelId} not found.`,
        'NOT_FOUND'
      )
    }

    if (!params.bypassApprovalPolicy && validated.targetStatus === 'PUBLISHED') {
      const policy = await salesChannelApprovalService.findMatchingPolicy({
        operationType: 'BULK_PUBLISH_LISTINGS',
        quantity: validated.items.length,
      })

      if (policy) {
        const approvalRequest =
          await salesChannelApprovalService.createPendingApprovalRequest({
            companyId,
            requestedByEmployeeId: actorEmployeeId,
            authUserId: params.authUserId,
            approvalPolicyId: policy.id,
            enforceRbac: false,
            data: {
              channelId: channel.id,
              operationType: 'BULK_PUBLISH_LISTINGS',
              referenceEntityType: 'SALES_CHANNEL_LISTING_BATCH',
              referenceEntityId: channel.id,
              requestedPayload: {
                targetStatus: validated.targetStatus,
                items: validated.items,
                reason: validated.reason ?? null,
              },
              reason:
                validated.reason ??
                `Bulk publish ${validated.items.length} listings on channel ${channel.code}`,
            },
          })

        return {
          totalRequested: validated.items.length,
          succeededCount: 0,
          failedCount: 0,
          pendingApprovalRequestId: approvalRequest.id,
          results: [],
        }
      }
    }

    return this.applyBulkListingsInChunks({
      companyId,
      actorEmployeeId,
      authUserId: params.authUserId,
      validated,
    })
  }

  /**
   * Executes validated bulk listing mutations in chunked transactions (safe inside both HTTP & Approval executors).
   */
  async applyBulkListingsInChunks(params: {
    companyId: bigint
    actorEmployeeId: bigint
    authUserId?: string | null
    validated: BulkListingActionInput
    existingTx?: Prisma.TransactionClient
  }): Promise<BulkListingResultDto> {
    const { companyId, actorEmployeeId, validated } = params
    const results: BulkListingResultItemDto[] = []
    const seenKeys = new Set<string>()
    const now = new Date()

    const runChunk = async (
      db: Prisma.TransactionClient,
      chunk: BulkListingActionInput['items']
    ) => {
      const productIds = Array.from(new Set(chunk.map((item) => BigInt(item.productId))))
      const variantIds = Array.from(
        new Set(
          chunk
            .map((item) => (item.productVariantId ? BigInt(item.productVariantId) : null))
            .filter((v): v is bigint => v !== null)
        )
      )

      const [products, variants, existingListings] = await Promise.all([
        db.product.findMany({
          where: { id: { in: productIds }, companyId },
          select: { id: true, productCode: true, status: true, deletedAt: true },
        }),
        variantIds.length > 0
          ? db.productVariant.findMany({
              where: { id: { in: variantIds }, companyId },
              select: {
                id: true,
                productId: true,
                sku: true,
                isActive: true,
                deletedAt: true,
              },
            })
          : Promise.resolve([]),
        db.salesChannelListing.findMany({
          where: {
            companyId,
            salesChannelId: validated.channelId,
            productId: { in: productIds },
          },
          select: {
            id: true,
            productId: true,
            productVariantId: true,
            listingStatus: true,
            publishedAt: true,
          },
        }),
      ])

      const productMap = new Map(products.map((p) => [p.id.toString(), p]))
      const variantMap = new Map(variants.map((v) => [v.id.toString(), v]))
      const existingMap = new Map(
        existingListings.map((l) => [
          `${l.productId.toString()}:${l.productVariantId?.toString() ?? 'NULL'}`,
          l,
        ])
      )

      for (const item of chunk) {
        const key = `${item.productId}:${item.productVariantId ?? 'NULL'}`
        if (seenKeys.has(key)) {
          results.push({
            productId: item.productId,
            productVariantId: item.productVariantId ?? null,
            listingId: null,
            success: false,
            errorCode: 'DUPLICATE_IN_BATCH',
            message: 'Duplicate product/variant pair in batch payload.',
          })
          continue
        }
        seenKeys.add(key)

        const product = productMap.get(item.productId)
        if (!product || product.deletedAt) {
          results.push({
            productId: item.productId,
            productVariantId: item.productVariantId ?? null,
            listingId: null,
            success: false,
            errorCode: 'PRODUCT_NOT_FOUND',
            message: `Product ${item.productId} not found or deleted.`,
          })
          continue
        }

        const variant = item.productVariantId
          ? variantMap.get(item.productVariantId) ?? null
          : null

        if (item.productVariantId) {
          if (!variant || variant.deletedAt) {
            results.push({
              productId: item.productId,
              productVariantId: item.productVariantId,
              listingId: null,
              success: false,
              errorCode: 'VARIANT_NOT_FOUND',
              message: `Variant ${item.productVariantId} not found or deleted.`,
            })
            continue
          }
          if (variant.productId !== product.id) {
            results.push({
              productId: item.productId,
              productVariantId: item.productVariantId,
              listingId: null,
              success: false,
              errorCode: 'VARIANT_PRODUCT_MISMATCH',
              message: `Variant ${variant.sku} does not belong to product ${product.productCode}.`,
            })
            continue
          }
        }

        if (validated.targetStatus === 'PUBLISHED') {
          if (product.status !== 'ACTIVE') {
            results.push({
              productId: item.productId,
              productVariantId: item.productVariantId ?? null,
              listingId: existingMap.get(key)?.id ?? null,
              success: false,
              errorCode: 'CANNOT_PUBLISH_INACTIVE_PRODUCT',
              message: `Product ${product.productCode} status is ${product.status}; must be ACTIVE to publish.`,
            })
            continue
          }
          if (variant && !variant.isActive) {
            results.push({
              productId: item.productId,
              productVariantId: item.productVariantId ?? null,
              listingId: existingMap.get(key)?.id ?? null,
              success: false,
              errorCode: 'CANNOT_PUBLISH_INACTIVE_VARIANT',
              message: `Variant ${variant.sku} is inactive and cannot be published.`,
            })
            continue
          }
        }

        const existing = existingMap.get(key)
        if (existing) {
          await db.salesChannelListing.update({
            where: { id: existing.id },
            data: {
              listingStatus: validated.targetStatus,
              ...(validated.targetStatus === 'PUBLISHED'
                ? { publishedAt: existing.publishedAt ?? now }
                : { unpublishedAt: now }),
              updatedByEmployeeId: actorEmployeeId,
            },
          })
          results.push({
            productId: item.productId,
            productVariantId: item.productVariantId ?? null,
            listingId: existing.id,
            success: true,
            errorCode: null,
            message: null,
          })
        } else {
          const created = await db.salesChannelListing.create({
            data: {
              companyId,
              salesChannelId: validated.channelId,
              productId: product.id,
              productVariantId: variant ? variant.id : null,
              listingStatus: validated.targetStatus,
              publishedAt: validated.targetStatus === 'PUBLISHED' ? now : null,
              unpublishedAt: validated.targetStatus === 'PUBLISHED' ? null : now,
              createdByEmployeeId: actorEmployeeId,
              updatedByEmployeeId: actorEmployeeId,
            },
            select: { id: true },
          })
          results.push({
            productId: item.productId,
            productVariantId: item.productVariantId ?? null,
            listingId: created.id,
            success: true,
            errorCode: null,
            message: null,
          })
        }
      }
    }

    for (let i = 0; i < validated.items.length; i += BULK_CHUNK_SIZE) {
      const chunk = validated.items.slice(i, i + BULK_CHUNK_SIZE)
      if (params.existingTx) {
        await runChunk(params.existingTx, chunk)
      } else {
        await prisma.$transaction(async (tx) => {
          await runChunk(tx, chunk)
        })
      }
    }

    const succeededCount = results.filter((r) => r.success).length
    const failedCount = results.length - succeededCount

    const recordSummary = async (tx: Prisma.TransactionClient) => {
      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: validated.channelId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_LISTING',
        entityId: validated.channelId,
        action: `BULK_${validated.targetStatus}`,
        newValues: {
          targetStatus: validated.targetStatus,
          totalRequested: validated.items.length,
          succeededCount,
          failedCount,
          reason: validated.reason ?? null,
        },
        domainEvent: {
          eventType: 'sales_channel.listing.bulk_published',
          aggregateType: 'SalesChannel',
          aggregateId: validated.channelId,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: validated.channelId,
            targetStatus: validated.targetStatus,
            requestedCount: validated.items.length,
            succeededCount,
            failedCount,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })
    }

    if (params.existingTx) {
      await recordSummary(params.existingTx)
    } else {
      await prisma.$transaction(recordSummary)
    }

    return {
      totalRequested: validated.items.length,
      succeededCount,
      failedCount,
      pendingApprovalRequestId: null,
      results,
    }
  }

  private async transitionListing(
    params: {
      companyId: string | bigint
      actorEmployeeId: string | bigint
      authUserId?: string | null
      enforceRbac?: boolean
      data: unknown
    },
    targetStatus: 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED'
  ): Promise<SalesChannelListingDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = ListingStateTransitionContractSchema.parse(params.data)

    const permMap: Record<typeof targetStatus, string> = {
      PUBLISHED: 'sales_channels.listings.publish',
      UNPUBLISHED: 'sales_channels.listings.unpublish',
      SUSPENDED: 'sales_channels.listings.unpublish',
    }

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: permMap[targetStatus],
        salesChannelId: validated.channelId,
      })
    }

    const existing = await prisma.salesChannelListing.findFirst({
      where: {
        id: validated.listingId,
        companyId,
        salesChannelId: validated.channelId,
      },
      include: {
        product: {
          select: {
            id: true,
            productCode: true,
            name: true,
            status: true,
            deletedAt: true,
          },
        },
        productVariant: {
          select: {
            id: true,
            productId: true,
            sku: true,
            variantName: true,
            isActive: true,
            deletedAt: true,
          },
        },
      },
    })

    if (!existing) {
      throw new SalesChannelListingError(
        `Listing ${validated.listingId} not found.`,
        'NOT_FOUND'
      )
    }

    if (targetStatus === 'PUBLISHED') {
      this.assertPublishableCatalogEntity({
        product: existing.product,
        variant: existing.productVariant,
      })
    }

    const now = new Date()
    const eventType =
      targetStatus === 'PUBLISHED'
        ? 'sales_channel.listing.published'
        : 'sales_channel.listing.unpublished'

    const updated = await prisma.$transaction(async (tx) => {
      // Preserve externalProductId & externalSku intentionally across unpublish/suspend/republish cycles
      const row = await tx.salesChannelListing.update({
        where: { id: existing.id },
        data: {
          listingStatus: targetStatus,
          ...(targetStatus === 'PUBLISHED'
            ? { publishedAt: existing.publishedAt ?? now }
            : { unpublishedAt: now }),
          updatedByEmployeeId: actorEmployeeId,
        },
        include: LISTING_INCLUDE,
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: validated.channelId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_LISTING',
        entityId: row.id,
        action: targetStatus,
        previousValues: {
          listingStatus: existing.listingStatus,
          externalProductId: existing.externalProductId,
          externalSku: existing.externalSku,
        },
        newValues: {
          listingStatus: row.listingStatus,
          externalProductId: row.externalProductId,
          externalSku: row.externalSku,
          reason: validated.reason ?? null,
        },
        domainEvent: {
          eventType,
          aggregateType: 'SalesChannelListing',
          aggregateId: row.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: validated.channelId,
            listingId: row.id,
            productId: row.productId.toString(),
            productVariantId: row.productVariantId?.toString() ?? null,
            listingStatus: targetStatus,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })

      return row
    })

    return this.mapDto(updated)
  }

  private assertPublishableCatalogEntity(params: {
    product: { productCode: string; status: string; deletedAt: Date | null }
    variant: { sku: string; isActive: boolean; deletedAt: Date | null } | null
  }): void {
    if (params.product.deletedAt) {
      throw new SalesChannelListingError(
        `CANNOT_PUBLISH_DELETED_PRODUCT: Product ${params.product.productCode} is deleted.`,
        'CANNOT_PUBLISH_INACTIVE_PRODUCT'
      )
    }
    if (params.product.status !== 'ACTIVE') {
      throw new SalesChannelListingError(
        `CANNOT_PUBLISH_INACTIVE_PRODUCT: Product ${params.product.productCode} has status '${params.product.status}' and cannot be published until ACTIVE.`,
        'CANNOT_PUBLISH_INACTIVE_PRODUCT'
      )
    }
    if (params.variant) {
      if (params.variant.deletedAt || !params.variant.isActive) {
        throw new SalesChannelListingError(
          `CANNOT_PUBLISH_INACTIVE_VARIANT: Variant ${params.variant.sku} is inactive or deleted and cannot be published.`,
          'CANNOT_PUBLISH_INACTIVE_VARIANT'
        )
      }
    }
  }

  private mapDto(row: ListingRowWithRelations): SalesChannelListingDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      salesChannelId: row.salesChannelId,
      productId: row.productId.toString(),
      productVariantId: row.productVariantId?.toString() ?? null,
      productCode: row.product.productCode,
      productName: row.product.name,
      productStatus: row.product.status,
      variantSku: row.productVariant?.sku ?? null,
      variantName: row.productVariant?.variantName ?? null,
      externalProductId: row.externalProductId,
      externalSku: row.externalSku,
      displayName: row.displayName,
      descriptionOverride: row.descriptionOverride,
      listingStatus: row.listingStatus as SalesChannelListingStatus,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      unpublishedAt: row.unpublishedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelListingService = new SalesChannelListingService()

// Register dual-control approval executor for BULK_PUBLISH_LISTINGS
salesChannelApprovalService.registerExecutor('BULK_PUBLISH_LISTINGS', async (tx, req) => {
  const payload = req.requestedPayload as {
    targetStatus?: 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED'
    items?: Array<{ productId: string; productVariantId?: string | null }>
    reason?: string | null
  }
  const validated = BulkListingActionContractSchema.parse({
    channelId: req.salesChannelId,
    targetStatus: payload.targetStatus ?? 'PUBLISHED',
    items: payload.items ?? [],
    reason: payload.reason ?? undefined,
  })
  await salesChannelListingService.applyBulkListingsInChunks({
    companyId: req.companyId,
    actorEmployeeId: req.approverEmployeeId,
    validated,
    existingTx: tx,
  })
})

