/**
 * Sales Channel Core Registry & Extensible Types Service (T021)
 * Feature: 015-sales-channels-management
 */

import { Prisma, type PromotionChannelType, type SalesChannelStatus } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  ChannelLifecycleActionContractSchema,
  CreateSalesChannelContractSchema,
  CreateSalesChannelTypeContractSchema,
  ListSalesChannelsQueryContractSchema,
  UpdateSalesChannelContractSchema,
  UpdateSalesChannelTypeContractSchema,
  type ListSalesChannelsQueryInput,
} from '../schemas/sales-channels-core.schema'
import type {
  PaginatedResult,
  PromotionChannelMap,
  SalesChannelApprovalRequestDto,
  SalesChannelDetailDto,
  SalesChannelDto,
  SalesChannelStatus as DomainSalesChannelStatus,
  SalesChannelTypeDto,
} from '../types/sales-channels.types'
import { SPECIFICITY_RANKS } from '@/modules/pricing/types/pricing.types'
import { salesChannelApprovalService } from './sales-channel-approval.service'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export interface LifecycleTransitionResult {
  status: 'APPLIED' | 'PENDING_APPROVAL'
  channel: SalesChannelDetailDto
  approvalRequest: SalesChannelApprovalRequestDto | null
}

export class SalesChannelError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelError'
  }
}

export class SalesChannelService {
  /**
   * Lists sales channel types configured for a company (8 seeded system types + custom types).
   */
  async listChannelTypes(
    companyId: string | bigint,
    includeInactive = false
  ): Promise<SalesChannelTypeDto[]> {
    const cid = BigInt(String(companyId))
    const rows = await prisma.salesChannelType.findMany({
      where: {
        companyId: cid,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
    })
    return rows.map((r) => this.mapChannelTypeDto(r))
  }

  /**
   * Registers a custom extensible SalesChannelType (`isSystem = false`) without schema changes.
   */
  async createChannelType(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelTypeDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = CreateSalesChannelTypeContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
      })
    }

    const existing = await prisma.salesChannelType.findUnique({
      where: { companyId_code: { companyId, code: validated.code } },
      select: { id: true },
    })
    if (existing) {
      throw new SalesChannelError(
        `Channel type code '${validated.code}' already exists in this company.`,
        'DUPLICATE_CHANNEL_TYPE_CODE'
      )
    }

    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.salesChannelType.create({
        data: {
          companyId,
          code: validated.code,
          name: validated.name,
          nameAr: validated.nameAr ?? null,
          description: validated.description ?? null,
          isSystem: false,
          defaultIsInternal: validated.defaultIsInternal,
          promotionChannelMap:
            (validated.promotionChannelMap as PromotionChannelType | null) ?? null,
          isActive: true,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_TYPE',
        entityId: row.id,
        action: 'CREATED',
        newValues: {
          code: row.code,
          name: row.name,
          isSystem: false,
          defaultIsInternal: row.defaultIsInternal,
          promotionChannelMap: row.promotionChannelMap,
        },
      })

      return row
    })

    return this.mapChannelTypeDto(created)
  }

  /**
   * Updates a custom SalesChannelType. System-protected types (`isSystem = true`) are strictly immutable.
   */
  async updateChannelType(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelTypeDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpdateSalesChannelTypeContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
      })
    }

    const existing = await prisma.salesChannelType.findFirst({
      where: { id: validated.channelTypeId, companyId },
    })
    if (!existing) {
      throw new SalesChannelError(
        `Channel type ${validated.channelTypeId} not found.`,
        'NOT_FOUND'
      )
    }
    if (existing.isSystem) {
      throw new SalesChannelError(
        `SYSTEM_TYPE_IMMUTABLE: System channel type '${existing.code}' cannot be modified or deleted.`,
        'SYSTEM_TYPE_IMMUTABLE'
      )
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.salesChannelType.update({
        where: { id: existing.id },
        data: {
          ...(validated.name !== undefined ? { name: validated.name } : {}),
          ...(validated.nameAr !== undefined ? { nameAr: validated.nameAr } : {}),
          ...(validated.description !== undefined
            ? { description: validated.description }
            : {}),
          ...(validated.defaultIsInternal !== undefined
            ? { defaultIsInternal: validated.defaultIsInternal }
            : {}),
          ...(validated.promotionChannelMap !== undefined
            ? {
                promotionChannelMap:
                  validated.promotionChannelMap as PromotionChannelType | null,
              }
            : {}),
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_TYPE',
        entityId: row.id,
        action: 'UPDATED',
        previousValues: {
          name: existing.name,
          nameAr: existing.nameAr,
          description: existing.description,
          defaultIsInternal: existing.defaultIsInternal,
          promotionChannelMap: existing.promotionChannelMap,
        },
        newValues: {
          name: row.name,
          nameAr: row.nameAr,
          description: row.description,
          defaultIsInternal: row.defaultIsInternal,
          promotionChannelMap: row.promotionChannelMap,
        },
      })

      return row
    })

    return this.mapChannelTypeDto(updated)
  }

  /**
   * Lists sales channels for a company with search, type, internal/external, and status filters.
   */
  async listChannels(
    companyId: string | bigint,
    rawQuery: Partial<ListSalesChannelsQueryInput> = {}
  ): Promise<PaginatedResult<SalesChannelDto>> {
    const cid = BigInt(String(companyId))
    const query = ListSalesChannelsQueryContractSchema.parse(rawQuery)

    const where: Prisma.SalesChannelWhereInput = {
      companyId: cid,
      ...(query.status ? { status: query.status as SalesChannelStatus } : {}),
      ...(query.isInternal !== undefined ? { isInternal: query.isInternal } : {}),
      ...(query.channelTypeCode
        ? { channelType: { code: query.channelTypeCode.toUpperCase() } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
              { nameAr: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const skip = (query.page - 1) * query.pageSize
    const [rows, total] = await Promise.all([
      prisma.salesChannel.findMany({
        where,
        include: {
          channelType: true,
          defaultCurrency: { select: { id: true, code: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { code: 'asc' }],
        skip,
        take: query.pageSize,
      }),
      prisma.salesChannel.count({ where }),
    ])

    return {
      items: rows.map((r) => this.mapChannelDto(r)),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    }
  }

  /**
   * Fetches complete SalesChannel detail including type, settings, order settings, inventory policy & summary counts.
   */
  async getChannelDetail(
    companyId: string | bigint,
    channelId: string
  ): Promise<SalesChannelDetailDto> {
    const cid = BigInt(String(companyId))
    const row = await prisma.salesChannel.findFirst({
      where: { id: channelId, companyId: cid },
      include: {
        channelType: true,
        defaultCurrency: { select: { id: true, code: true } },
        settings: true,
        orderSettings: true,
        inventoryPolicy: true,
      },
    })

    if (!row) {
      throw new SalesChannelError(`Sales channel ${channelId} not found.`, 'NOT_FOUND')
    }

    const [
      listings,
      publishedListings,
      fulfillmentLocations,
      priceLists,
      paymentMethods,
      integrations,
      pendingApprovals,
    ] = await Promise.all([
      prisma.salesChannelListing.count({ where: { companyId: cid, salesChannelId: row.id } }),
      prisma.salesChannelListing.count({
        where: { companyId: cid, salesChannelId: row.id, listingStatus: 'PUBLISHED' },
      }),
      prisma.salesChannelFulfillmentLocation.count({
        where: { companyId: cid, salesChannelId: row.id, isActive: true },
      }),
      prisma.priceListAssignment.count({
        where: { companyId: cid, salesChannelId: row.id, isActive: true },
      }),
      prisma.salesChannelPaymentMethod.count({
        where: { companyId: cid, salesChannelId: row.id, isActive: true },
      }),
      prisma.salesChannelIntegration.count({
        where: { companyId: cid, salesChannelId: row.id },
      }),
      prisma.salesChannelApprovalRequest.count({
        where: { companyId: cid, salesChannelId: row.id, status: 'PENDING' },
      }),
    ])

    return {
      ...this.mapChannelDto(row),
      channelType: this.mapChannelTypeDto(row.channelType),
      settings: row.settings
        ? {
            id: row.settings.id,
            salesChannelId: row.settings.salesChannelId,
            allowGuestCheckout: row.settings.allowGuestCheckout,
            requireCustomer: row.settings.requireCustomer,
            allowDiscount: row.settings.allowDiscount,
            allowReturns: row.settings.allowReturns,
            allowBackorders: row.settings.allowBackorders,
            minimumOrderAmount: row.settings.minimumOrderAmount?.toString() ?? null,
            maximumOrderAmount: row.settings.maximumOrderAmount?.toString() ?? null,
            createdAt: row.settings.createdAt.toISOString(),
            updatedAt: row.settings.updatedAt.toISOString(),
          }
        : null,
      orderSettings: row.orderSettings
        ? {
            id: row.orderSettings.id,
            salesChannelId: row.orderSettings.salesChannelId,
            requirePaymentBeforeConfirmation:
              row.orderSettings.requirePaymentBeforeConfirmation,
            reservationPolicy: row.orderSettings.reservationPolicy,
            reservationExpiryMinutes: row.orderSettings.reservationExpiryMinutes,
            allowPartialFulfillment: row.orderSettings.allowPartialFulfillment,
            allowOrderCancellation: row.orderSettings.allowOrderCancellation,
            autoConfirmOrders: row.orderSettings.autoConfirmOrders,
            shipmentTriggerStage: row.orderSettings.shipmentTriggerStage,
            createdAt: row.orderSettings.createdAt.toISOString(),
            updatedAt: row.orderSettings.updatedAt.toISOString(),
          }
        : null,
      inventoryPolicy: row.inventoryPolicy
        ? {
            id: row.inventoryPolicy.id,
            salesChannelId: row.inventoryPolicy.salesChannelId,
            inventoryPolicy: row.inventoryPolicy.inventoryPolicy,
            safetyStock: row.inventoryPolicy.safetyStock.toString(),
            bufferQuantity: row.inventoryPolicy.bufferQuantity.toString(),
            maxSellableQuantity:
              row.inventoryPolicy.maxSellableQuantity?.toString() ?? null,
            allowNegativeStock: false,
            createdAt: row.inventoryPolicy.createdAt.toISOString(),
            updatedAt: row.inventoryPolicy.updatedAt.toISOString(),
          }
        : null,
      counts: {
        listings,
        publishedListings,
        fulfillmentLocations,
        priceLists,
        paymentMethods,
        integrations,
        pendingApprovals,
      },
    }
  }

  /**
   * Creates a new Sales Channel along with default settings, order rules, and non-negative inventory policy.
   */
  async createChannel(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelDetailDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = CreateSalesChannelContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission:
          validated.status === 'ACTIVE'
            ? 'sales_channels.activate'
            : 'sales_channels.create',
      })

      if (validated.defaultPriceListId) {
        await salesChannelAuthService.assertAccess({
          companyId,
          employeeId: actorEmployeeId,
          authUserId: params.authUserId,
          requiredPermission: 'sales_channels.pricing.assign',
        })
      }
    }

    const defaultPriceListIdTrimmed = validated.defaultPriceListId?.trim() || null

    const [channelType, currency, duplicate, defaultPriceList] = await Promise.all([
      prisma.salesChannelType.findUnique({
        where: {
          companyId_code: {
            companyId,
            code: validated.channelTypeCode.toUpperCase(),
          },
        },
      }),
      prisma.currency.findFirst({
        where: { id: validated.defaultCurrencyId, isActive: true },
        select: { id: true, code: true },
      }),
      prisma.salesChannel.findUnique({
        where: { companyId_code: { companyId, code: validated.code } },
        select: { id: true },
      }),
      defaultPriceListIdTrimmed
        ? prisma.priceList.findFirst({
            where: { id: BigInt(defaultPriceListIdTrimmed), companyId },
            include: {
              versions: {
                orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
                include: { currency: { select: { id: true, code: true } } },
              },
            },
          })
        : Promise.resolve(null),
    ])

    if (!channelType || !channelType.isActive) {
      throw new SalesChannelError(
        `Channel type '${validated.channelTypeCode}' was not found or is inactive.`,
        'INVALID_CHANNEL_TYPE'
      )
    }
    if (!currency) {
      throw new SalesChannelError(
        `Currency #${validated.defaultCurrencyId} not found or inactive.`,
        'INVALID_CURRENCY'
      )
    }
    if (duplicate) {
      throw new SalesChannelError(
        `Sales channel code '${validated.code}' already exists in this company.`,
        'DUPLICATE_CHANNEL_CODE'
      )
    }

    if (defaultPriceListIdTrimmed) {
      if (!defaultPriceList) {
        throw new SalesChannelError(
          `Price list ${defaultPriceListIdTrimmed} not found.`,
          'PRICE_LIST_NOT_FOUND'
        )
      }
      if (defaultPriceList.status !== 'ACTIVE' || defaultPriceList.archivedAt !== null) {
        throw new SalesChannelError(
          `PRICE_LIST_NOT_ACTIVE: Price list '${defaultPriceList.name}' is ${defaultPriceList.status}. Only ACTIVE, non-archived price lists can be assigned.`,
          'PRICE_LIST_NOT_ACTIVE'
        )
      }
      const repVersion =
        defaultPriceList.versions.find(
          (v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE'
        ) ?? defaultPriceList.versions[0]
      if (!repVersion) {
        throw new SalesChannelError(
          `PRICE_LIST_NO_VERSION: Price list '${defaultPriceList.name}' has no version configured.`,
          'PRICE_LIST_NO_VERSION'
        )
      }
      if (repVersion.currencyId !== currency.id) {
        throw new SalesChannelError(
          `CURRENCY_MISMATCH: Cannot assign price list '${defaultPriceList.name}' (${repVersion.currency.code}) to channel '${validated.code}' (${currency.code}).`,
          'CURRENCY_MISMATCH'
        )
      }
    }

    // If caller requests initial ACTIVE status while an ApprovalPolicy governs ACTIVATE_CHANNEL,
    // create in DRAFT and trigger approval flow cleanly afterward via activateChannel semantics.
    const activationPolicy =
      validated.status === 'ACTIVE'
        ? await salesChannelApprovalService.findMatchingPolicy({
            operationType: 'ACTIVATE_CHANNEL',
          })
        : null

    const initialStatus: SalesChannelStatus =
      validated.status === 'ACTIVE' && !activationPolicy
        ? 'ACTIVE'
        : validated.status === 'ACTIVE'
          ? 'DRAFT'
          : (validated.status as SalesChannelStatus)

    const isInternal = validated.isInternal ?? channelType.defaultIsInternal

    const created = await prisma.$transaction(async (tx) => {
      const channel = await tx.salesChannel.create({
        data: {
          companyId,
          channelTypeId: channelType.id,
          code: validated.code,
          name: validated.name,
          nameAr: validated.nameAr ?? null,
          description: validated.description ?? null,
          status: initialStatus,
          isInternal,
          defaultCurrencyId: currency.id,
          activatedAt: initialStatus === 'ACTIVE' ? new Date() : null,
          createdByEmployeeId: actorEmployeeId,
          updatedByEmployeeId: actorEmployeeId,
        },
      })

      await tx.salesChannelSettings.create({
        data: {
          companyId,
          salesChannelId: channel.id,
          allowGuestCheckout: !isInternal,
          requireCustomer: isInternal,
          allowDiscount: true,
          allowReturns: true,
          allowBackorders: false,
        },
      })

      await tx.salesChannelOrderSettings.create({
        data: {
          companyId,
          salesChannelId: channel.id,
          requirePaymentBeforeConfirmation: false,
          reservationPolicy: 'RESERVE_ON_CONFIRMATION',
          reservationExpiryMinutes: 30,
          allowPartialFulfillment: true,
          allowOrderCancellation: true,
          autoConfirmOrders: false,
          shipmentTriggerStage: 'ON_ORDER_CONFIRMATION',
        },
      })

      await tx.salesChannelInventoryPolicy.create({
        data: {
          companyId,
          salesChannelId: channel.id,
          inventoryPolicy: 'SHARED',
          safetyStock: new Prisma.Decimal(0),
          bufferQuantity: new Prisma.Decimal(0),
          allowNegativeStock: false,
        },
      })

      if (defaultPriceList) {
        const assignment = await tx.priceListAssignment.create({
          data: {
            companyId,
            priceListId: defaultPriceList.id,
            scopeType: 'SALES_CHANNEL',
            targetId: channel.id,
            salesChannelId: channel.id,
            isDefault: true,
            specificityRank: SPECIFICITY_RANKS.SALES_CHANNEL,
            priority: 100,
            validFrom: new Date(),
            validTo: null,
            isActive: true,
            createdByEmployeeId: actorEmployeeId,
          },
        })

        await salesChannelAuditService.recordInTx(tx, {
          companyId,
          salesChannelId: channel.id,
          actorEmployeeId,
          actorAuthId: params.authUserId ?? null,
          entityType: 'SALES_CHANNEL_PRICE_LIST',
          entityId: assignment.id.toString(),
          action: 'ASSIGNED',
          newValues: {
            priceListId: defaultPriceList.id.toString(),
            priceListCode: defaultPriceList.code,
            priority: 100,
            isDefault: true,
            isActive: true,
          },
        })
      }

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL',
        entityId: channel.id,
        action: 'CREATED',
        newValues: {
          code: channel.code,
          name: channel.name,
          channelTypeCode: channelType.code,
          status: channel.status,
          isInternal: channel.isInternal,
          defaultCurrencyId: channel.defaultCurrencyId,
        },
        domainEvent: {
          eventType: 'sales_channel.created',
          aggregateType: 'SalesChannel',
          aggregateId: channel.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: channel.id,
            salesChannelCode: channel.code,
            channelTypeCode: channelType.code,
            status: channel.status,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })

      return channel
    })

    if (validated.status === 'ACTIVE' && activationPolicy) {
      await salesChannelApprovalService.createPendingApprovalRequest({
        companyId,
        requestedByEmployeeId: actorEmployeeId,
        authUserId: params.authUserId,
        approvalPolicyId: activationPolicy.id,
        enforceRbac: false,
        data: {
          channelId: created.id,
          operationType: 'ACTIVATE_CHANNEL',
          referenceEntityType: 'SALES_CHANNEL',
          referenceEntityId: created.id,
          requestedPayload: { targetStatus: 'ACTIVE', fromCreation: true },
          reason: `Initial activation request for channel ${created.code}`,
        },
      })
    }

    return this.getChannelDetail(companyId, created.id)
  }

  /**
   * Updates mutable identity and currency fields on an existing sales channel.
   */
  async updateChannel(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelDetailDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpdateSalesChannelContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.update',
        salesChannelId: validated.channelId,
      })
    }

    const existing = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      include: { channelType: true },
    })
    if (!existing) {
      throw new SalesChannelError(`Sales channel ${validated.channelId} not found.`, 'NOT_FOUND')
    }

    if (
      validated.defaultCurrencyId !== undefined &&
      validated.defaultCurrencyId !== existing.defaultCurrencyId
    ) {
      const currency = await prisma.currency.findFirst({
        where: { id: validated.defaultCurrencyId, isActive: true },
        select: { id: true, code: true },
      })
      if (!currency) {
        throw new SalesChannelError(
          `Currency #${validated.defaultCurrencyId} not found or inactive.`,
          'INVALID_CURRENCY'
        )
      }

      const conflictingAssignments = await prisma.priceListAssignment.findMany({
        where: {
          companyId,
          salesChannelId: existing.id,
          isActive: true,
        },
        include: {
          priceList: {
            select: {
              id: true,
              name: true,
              versions: {
                orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
                select: { id: true, currencyId: true, status: true, versionNumber: true },
              },
            },
          },
        },
      })
      const mismatch = conflictingAssignments.find((a) => {
        const activeVer =
          a.priceList.versions.find(
            (v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE'
          ) ?? a.priceList.versions[0]
        return activeVer !== undefined && activeVer.currencyId !== validated.defaultCurrencyId
      })
      if (mismatch) {
        throw new SalesChannelError(
          `CURRENCY_MISMATCH: Cannot change channel currency while active price list '${mismatch.priceList.name}' uses a different currency.`,
          'CURRENCY_MISMATCH'
        )
      }
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.salesChannel.update({
        where: { id: existing.id },
        data: {
          ...(validated.name !== undefined ? { name: validated.name } : {}),
          ...(validated.nameAr !== undefined ? { nameAr: validated.nameAr } : {}),
          ...(validated.description !== undefined
            ? { description: validated.description }
            : {}),
          ...(validated.isInternal !== undefined
            ? { isInternal: validated.isInternal }
            : {}),
          ...(validated.defaultCurrencyId !== undefined
            ? { defaultCurrencyId: validated.defaultCurrencyId }
            : {}),
          updatedByEmployeeId: actorEmployeeId,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: existing.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL',
        entityId: existing.id,
        action: 'UPDATED',
        previousValues: {
          name: existing.name,
          nameAr: existing.nameAr,
          description: existing.description,
          isInternal: existing.isInternal,
          defaultCurrencyId: existing.defaultCurrencyId,
        },
        newValues: {
          name: updated.name,
          nameAr: updated.nameAr,
          description: updated.description,
          isInternal: updated.isInternal,
          defaultCurrencyId: updated.defaultCurrencyId,
        },
        domainEvent: {
          eventType: 'sales_channel.updated',
          aggregateType: 'SalesChannel',
          aggregateId: existing.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: existing.id,
            salesChannelCode: existing.code,
            channelTypeCode: existing.channelType.code,
            status: updated.status,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })
    })

    return this.getChannelDetail(companyId, existing.id)
  }

  /**
   * Activates a sales channel or creates a PENDING ApprovalPolicy hold when dual control applies.
   */
  async activateChannel(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<LifecycleTransitionResult> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = ChannelLifecycleActionContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.activate',
        salesChannelId: validated.channelId,
      })
    }

    const existing = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      include: { channelType: true },
    })
    if (!existing) {
      throw new SalesChannelError(`Sales channel ${validated.channelId} not found.`, 'NOT_FOUND')
    }
    if (existing.status === 'ARCHIVED') {
      throw new SalesChannelError(
        `Cannot activate archived sales channel '${existing.code}'.`,
        'INVALID_TRANSITION'
      )
    }
    if (existing.status === 'ACTIVE') {
      return {
        status: 'APPLIED',
        channel: await this.getChannelDetail(companyId, existing.id),
        approvalRequest: null,
      }
    }

    const policy = await salesChannelApprovalService.findMatchingPolicy({
      operationType: 'ACTIVATE_CHANNEL',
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
            channelId: existing.id,
            operationType: 'ACTIVATE_CHANNEL',
            referenceEntityType: 'SALES_CHANNEL',
            referenceEntityId: existing.id,
            requestedPayload: {
              fromStatus: existing.status,
              targetStatus: 'ACTIVE',
            },
            reason: validated.reason ?? `Activate sales channel ${existing.code}`,
          },
        })

      return {
        status: 'PENDING_APPROVAL',
        channel: await this.getChannelDetail(companyId, existing.id),
        approvalRequest,
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.salesChannel.update({
        where: { id: existing.id },
        data: {
          status: 'ACTIVE',
          activatedAt: new Date(),
          updatedByEmployeeId: actorEmployeeId,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: existing.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL',
        entityId: existing.id,
        action: 'ACTIVATED',
        previousValues: { status: existing.status },
        newValues: { status: 'ACTIVE', reason: validated.reason ?? null },
        securityEventType: 'SALES_CHANNEL_ACTIVATED',
        securityReason: validated.reason ?? null,
        domainEvent: {
          eventType: 'sales_channel.activated',
          aggregateType: 'SalesChannel',
          aggregateId: existing.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: existing.id,
            salesChannelCode: existing.code,
            channelTypeCode: existing.channelType.code,
            status: 'ACTIVE',
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })
    })

    return {
      status: 'APPLIED',
      channel: await this.getChannelDetail(companyId, existing.id),
      approvalRequest: null,
    }
  }

  /**
   * Deactivates or suspends a sales channel (historical orders/invoices remain intact).
   * Honors active ApprovalPolicy holds for `SUSPEND_CHANNEL` when configured.
   */
  async deactivateChannel(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    targetStatus?: 'INACTIVE' | 'SUSPENDED'
    enforceRbac?: boolean
    data: unknown
  }): Promise<LifecycleTransitionResult> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const targetStatus = params.targetStatus ?? 'INACTIVE'
    const validated = ChannelLifecycleActionContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.deactivate',
        salesChannelId: validated.channelId,
      })
    }

    const existing = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      include: { channelType: true },
    })
    if (!existing) {
      throw new SalesChannelError(`Sales channel ${validated.channelId} not found.`, 'NOT_FOUND')
    }

    if (existing.status === targetStatus) {
      return {
        status: 'APPLIED',
        channel: await this.getChannelDetail(companyId, existing.id),
        approvalRequest: null,
      }
    }

    const policy =
      targetStatus === 'SUSPENDED'
        ? await salesChannelApprovalService.findMatchingPolicy({
            operationType: 'SUSPEND_CHANNEL',
          })
        : null

    if (policy) {
      const approvalRequest =
        await salesChannelApprovalService.createPendingApprovalRequest({
          companyId,
          requestedByEmployeeId: actorEmployeeId,
          authUserId: params.authUserId,
          approvalPolicyId: policy.id,
          enforceRbac: false,
          data: {
            channelId: existing.id,
            operationType: 'SUSPEND_CHANNEL',
            referenceEntityType: 'SALES_CHANNEL',
            referenceEntityId: existing.id,
            requestedPayload: {
              fromStatus: existing.status,
              status: targetStatus,
            },
            reason: validated.reason ?? `Suspend sales channel ${existing.code}`,
          },
        })

      return {
        status: 'PENDING_APPROVAL',
        channel: await this.getChannelDetail(companyId, existing.id),
        approvalRequest,
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.salesChannel.update({
        where: { id: existing.id },
        data: {
          status: targetStatus,
          deactivatedAt: new Date(),
          updatedByEmployeeId: actorEmployeeId,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: existing.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL',
        entityId: existing.id,
        action: targetStatus === 'SUSPENDED' ? 'SUSPENDED' : 'DEACTIVATED',
        previousValues: { status: existing.status },
        newValues: { status: targetStatus, reason: validated.reason ?? null },
        securityEventType:
          targetStatus === 'SUSPENDED'
            ? 'SALES_CHANNEL_SUSPENDED'
            : 'SALES_CHANNEL_DEACTIVATED',
        securityReason: validated.reason ?? null,
        domainEvent: {
          eventType:
            targetStatus === 'SUSPENDED'
              ? 'sales_channel.suspended'
              : 'sales_channel.deactivated',
          aggregateType: 'SalesChannel',
          aggregateId: existing.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: existing.id,
            salesChannelCode: existing.code,
            channelTypeCode: existing.channelType.code,
            status: targetStatus,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })
    })

    return {
      status: 'APPLIED',
      channel: await this.getChannelDetail(companyId, existing.id),
      approvalRequest: null,
    }
  }

  /**
   * Hard-deletes an unused DRAFT/INACTIVE channel with zero historical references.
   * Rejects channels with linked orders, invoices, returns, payments, terminals, price lists, listings, or mappings.
   */
  async deleteChannel(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    channelId: string
    reason?: string
  }): Promise<{ deleted: true; channelId: string; code: string }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.delete',
        salesChannelId: params.channelId,
      })
    }

    const existing = await prisma.salesChannel.findFirst({
      where: { id: params.channelId, companyId },
      include: { channelType: { select: { code: true } } },
    })
    if (!existing) {
      throw new SalesChannelError(`Sales channel ${params.channelId} not found.`, 'NOT_FOUND')
    }

    if (existing.status === 'ACTIVE') {
      throw new SalesChannelError(
        `CHANNEL_HAS_HISTORICAL_TRANSACTIONS: Active sales channel '${existing.code}' must be deactivated before deletion.`,
        'CHANNEL_HAS_HISTORICAL_TRANSACTIONS'
      )
    }

    const [
      ordersCount,
      invoicesCount,
      returnsCount,
      paymentsCount,
      terminalsCount,
      priceListsCount,
      listingsCount,
      mappingsCount,
      logsCount,
      approvalsCount,
      integrationsCount,
    ] = await Promise.all([
      prisma.salesOrder.count({ where: { salesChannelId: existing.id } }),
      prisma.salesInvoice.count({ where: { salesChannelId: existing.id } }),
      prisma.salesReturn.count({ where: { salesChannelId: existing.id } }),
      prisma.paymentTransaction.count({ where: { salesChannelId: existing.id } }),
      prisma.posTerminal.count({ where: { salesChannelId: existing.id } }),
      prisma.priceListAssignment.count({ where: { salesChannelId: existing.id } }),
      prisma.salesChannelListing.count({ where: { salesChannelId: existing.id } }),
      prisma.salesChannelExternalMapping.count({ where: { salesChannelId: existing.id } }),
      prisma.salesChannelIntegrationLog.count({ where: { salesChannelId: existing.id } }),
      prisma.salesChannelApprovalRequest.count({ where: { salesChannelId: existing.id } }),
      prisma.salesChannelIntegration.count({ where: { salesChannelId: existing.id } }),
    ])

    const totalLinkedHistory =
      ordersCount +
      invoicesCount +
      returnsCount +
      paymentsCount +
      terminalsCount +
      priceListsCount +
      listingsCount +
      mappingsCount +
      logsCount +
      approvalsCount +
      integrationsCount

    if (totalLinkedHistory > 0) {
      throw new SalesChannelError(
        `CHANNEL_HAS_HISTORICAL_TRANSACTIONS: Sales channel '${existing.code}' has ${totalLinkedHistory} linked record(s) and cannot be deleted.`,
        'CHANNEL_HAS_HISTORICAL_TRANSACTIONS'
      )
    }

    await prisma.$transaction(async (tx) => {
      // Remove initialized 1:1 / child setup rows when zero history exists
      await tx.salesChannelInventoryAllocation.deleteMany({
        where: { companyId, salesChannelId: existing.id },
      })
      await tx.salesChannelPaymentMethod.deleteMany({
        where: { companyId, salesChannelId: existing.id },
      })
      await tx.salesChannelFulfillmentLocation.deleteMany({
        where: { companyId, salesChannelId: existing.id },
      })
      await tx.salesChannelInventoryPolicy.deleteMany({
        where: { companyId, salesChannelId: existing.id },
      })
      await tx.salesChannelOrderSettings.deleteMany({
        where: { companyId, salesChannelId: existing.id },
      })
      await tx.salesChannelSettings.deleteMany({
        where: { companyId, salesChannelId: existing.id },
      })

      await tx.salesChannel.delete({
        where: { id: existing.id },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: null,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL',
        entityId: existing.id,
        action: 'DELETED',
        previousValues: {
          code: existing.code,
          name: existing.name,
          status: existing.status,
          channelTypeCode: existing.channelType.code,
        },
        newValues: null,
        metadata: {
          deletedChannelId: existing.id,
          reason: params.reason ?? 'Unused draft channel deleted',
        },
        securityEventType: 'SALES_CHANNEL_DELETED',
        securityReason: params.reason ?? 'Unused draft channel deleted',
      })
    })

    return {
      deleted: true,
      channelId: existing.id,
      code: existing.code,
    }
  }

  private mapChannelTypeDto(row: {
    id: string
    companyId: bigint
    code: string
    name: string
    nameAr: string | null
    description: string | null
    isSystem: boolean
    defaultIsInternal: boolean
    promotionChannelMap: PromotionChannelType | null
    createdAt: Date
    updatedAt: Date
  }): SalesChannelTypeDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      code: row.code,
      name: row.name,
      nameAr: row.nameAr,
      description: row.description,
      isSystem: row.isSystem,
      defaultIsInternal: row.defaultIsInternal,
      promotionChannelMap: (row.promotionChannelMap as PromotionChannelMap | null) ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapChannelDto(row: {
    id: string
    companyId: bigint
    code: string
    name: string
    nameAr: string | null
    channelTypeId: string
    description: string | null
    status: string
    isInternal: boolean
    defaultCurrencyId: number
    activatedAt: Date | null
    deactivatedAt: Date | null
    createdByEmployeeId: bigint | null
    updatedByEmployeeId: bigint | null
    createdAt: Date
    updatedAt: Date
    channelType: { code: string; name: string }
    defaultCurrency?: { id: number; code: string } | null
  }): SalesChannelDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      code: row.code,
      name: row.name,
      nameAr: row.nameAr,
      channelTypeId: row.channelTypeId,
      channelTypeCode: row.channelType.code,
      channelTypeName: row.channelType.name,
      description: row.description,
      status: row.status as DomainSalesChannelStatus,
      isInternal: row.isInternal,
      defaultCurrencyId: row.defaultCurrencyId,
      defaultCurrencyCode: row.defaultCurrency?.code,
      activatedAt: row.activatedAt?.toISOString() ?? null,
      deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
      createdByEmployeeId: row.createdByEmployeeId?.toString() ?? null,
      updatedByEmployeeId: row.updatedByEmployeeId?.toString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelService = new SalesChannelService()
