/**
 * Sales Channel Pricing Assignments Service (T033 / US3 — Q1 Option A)
 * Consolidated cleanly over PriceListAssignment + PriceListAssignmentService
 * Feature: 015-sales-channels-management
 */

import { prisma } from '@/lib/db/prisma'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import {
  AssignChannelPriceListContractSchema,
  UpdateChannelPriceListContractSchema,
} from '../schemas/sales-channels-listings.schema'
import type {
  CompanyActivePriceListDto,
  SalesChannelPriceListAssignmentDto,
} from '../types/sales-channels.types'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export class SalesChannelPricingError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelPricingError'
  }
}

export interface AvailablePriceListOptionDto extends CompanyActivePriceListDto {
  currencyMatchesChannel: boolean
}

function rangesOverlap(
  aFrom: Date,
  aTo: Date | null,
  bFrom: Date,
  bTo: Date | null
): boolean {
  const aStart = aFrom.getTime()
  const aEnd = aTo ? aTo.getTime() : Number.POSITIVE_INFINITY
  const bStart = bFrom.getTime()
  const bEnd = bTo ? bTo.getTime() : Number.POSITIVE_INFINITY
  return aStart <= bEnd && bStart <= aEnd
}

export class SalesChannelPricingService {
  /**
   * Lists price list assignments for a sales channel, resolved with price list & currency details.
   */
  async listChannelPriceLists(
    companyId: string | bigint,
    channelId: string
  ): Promise<SalesChannelPriceListAssignmentDto[]> {
    const cid = BigInt(String(companyId))

    const rows = await prisma.priceListAssignment.findMany({
      where: {
        companyId: cid,
        OR: [
          { salesChannelId: channelId },
          { scopeType: 'SALES_CHANNEL', targetId: channelId },
        ],
      },
      include: {
        priceList: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            versions: {
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              include: {
                currency: { select: { id: true, code: true } },
              },
            },
          },
        },
      },
      orderBy: [{ isActive: 'desc' }, { isDefault: 'desc' }, { priority: 'asc' }],
    })

    return rows.map((row) => this.mapDto(channelId, row))
  }

  /**
   * Lists ONLY ACTIVE, non-archived company price lists with currency & published-version metadata.
   * Used by the Create Sales Channel wizard and Channel Pricing attachment selector.
   */
  async listCompanyActivePriceLists(
    companyId: string | bigint
  ): Promise<CompanyActivePriceListDto[]> {
    const cid = BigInt(String(companyId))
    const priceLists = await prisma.priceList.findMany({
      where: { companyId: cid, status: 'ACTIVE', archivedAt: null },
      include: {
        versions: {
          orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
          include: { currency: { select: { id: true, code: true } } },
        },
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    })

    return priceLists.map((pl) => {
      const ver = this.pickRepresentativeVersion(pl.versions)
      const publishedVer = pl.versions.find((v) => v.status === 'PUBLISHED') ?? null
      return {
        id: pl.id.toString(),
        code: pl.code,
        name: pl.name,
        type: pl.type,
        status: pl.status,
        currencyId: ver?.currencyId ?? null,
        currencyCode: ver?.currency?.code ?? null,
        hasPublishedVersion: Boolean(publishedVer),
        publishedVersionNumber: publishedVer?.versionNumber ?? null,
      }
    })
  }

  /**
   * Lists ACTIVE, non-archived company price lists annotated with currency compatibility against the channel.
   */
  async listAvailablePriceLists(
    companyId: string | bigint,
    channelId: string
  ): Promise<AvailablePriceListOptionDto[]> {
    const cid = BigInt(String(companyId))
    const [channel, activePriceLists] = await Promise.all([
      prisma.salesChannel.findFirst({
        where: { id: channelId, companyId: cid },
        select: { defaultCurrencyId: true },
      }),
      this.listCompanyActivePriceLists(cid),
    ])

    if (!channel) {
      throw new SalesChannelPricingError(`Sales channel ${channelId} not found.`, 'NOT_FOUND')
    }

    return activePriceLists.map((pl) => ({
      ...pl,
      currencyMatchesChannel:
        pl.currencyId !== null && pl.currencyId === channel.defaultCurrencyId,
    }))
  }

  /**
   * Assigns a centralized PriceList to a channel via PriceListAssignmentService
   * while enforcing currency match (FR-016/Q1) and single active default per overlapping period.
   */
  async assignPriceList(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelPriceListAssignmentDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = AssignChannelPriceListContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.pricing.assign',
        salesChannelId: validated.channelId,
      })
    }

    const [channel, priceList] = await Promise.all([
      prisma.salesChannel.findFirst({
        where: { id: validated.channelId, companyId },
        include: { defaultCurrency: { select: { id: true, code: true } } },
      }),
      prisma.priceList.findFirst({
        where: { id: BigInt(validated.priceListId), companyId },
        include: {
          versions: {
            orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
            include: { currency: { select: { id: true, code: true } } },
          },
        },
      }),
    ])

    if (!channel) {
      throw new SalesChannelPricingError(
        `Sales channel ${validated.channelId} not found.`,
        'NOT_FOUND'
      )
    }
    if (!priceList) {
      throw new SalesChannelPricingError(
        `Price list ${validated.priceListId} not found.`,
        'NOT_FOUND'
      )
    }

    if (priceList.status !== 'ACTIVE' || priceList.archivedAt !== null) {
      throw new SalesChannelPricingError(
        `PRICE_LIST_NOT_ACTIVE: Price list '${priceList.name}' is ${priceList.status}. Only ACTIVE, non-archived price lists can be assigned to a sales channel.`,
        'PRICE_LIST_NOT_ACTIVE'
      )
    }

    const activeVersion = this.pickRepresentativeVersion(priceList.versions)
    if (!activeVersion) {
      throw new SalesChannelPricingError(
        `PRICE_LIST_NO_VERSION: Price list '${priceList.name}' has no version configured.`,
        'PRICE_LIST_NO_VERSION'
      )
    }

    if (activeVersion.currencyId !== channel.defaultCurrencyId) {
      throw new SalesChannelPricingError(
        `CURRENCY_MISMATCH: Cannot assign price list '${priceList.name}' (${activeVersion.currency.code}) to channel '${channel.code}' (${channel.defaultCurrency.code}).`,
        'CURRENCY_MISMATCH'
      )
    }

    const validFromDate = validated.effectiveFrom
      ? new Date(validated.effectiveFrom)
      : new Date()
    const validToDate = validated.effectiveTo ? new Date(validated.effectiveTo) : null

    if (validated.isActive && validated.isDefault) {
      await this.assertNoOverlappingDefault({
        companyId,
        channelId: channel.id,
        validFrom: validFromDate,
        validTo: validToDate,
      })
    }

    const created = await PriceListAssignmentService.createAssignment(
      {
        companyId: companyId.toString(),
        priceListId: priceList.id.toString(),
        scopeType: 'SALES_CHANNEL',
        targetId: channel.id,
        salesChannelId: channel.id,
        isDefault: validated.isDefault,
        priority: validated.priority,
        validFrom: validFromDate.toISOString(),
        validTo: validToDate?.toISOString() ?? null,
        isActive: validated.isActive,
      },
      actorEmployeeId
    )

    await prisma.$transaction(async (tx) => {
      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_PRICE_LIST',
        entityId: created.id,
        action: 'ASSIGNED',
        newValues: {
          priceListId: priceList.id.toString(),
          priceListCode: priceList.code,
          priority: created.priority,
          isDefault: validated.isDefault,
          validFrom: created.validFrom,
          validTo: created.validTo,
          isActive: created.isActive,
        },
      })
    })

    const saved = await prisma.priceListAssignment.findUniqueOrThrow({
      where: { id: BigInt(created.id) },
      include: {
        priceList: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            versions: {
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              include: { currency: { select: { id: true, code: true } } },
            },
          },
        },
      },
    })

    return this.mapDto(channel.id, saved)
  }

  /**
   * Updates priority, default flag, validity window, or active status on a channel assignment.
   */
  async updateAssignment(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelPriceListAssignmentDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpdateChannelPriceListContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.pricing.manage',
        salesChannelId: validated.channelId,
      })
    }

    const existing = await prisma.priceListAssignment.findFirst({
      where: {
        id: BigInt(validated.assignmentId),
        companyId,
        OR: [
          { salesChannelId: validated.channelId },
          { scopeType: 'SALES_CHANNEL', targetId: validated.channelId },
        ],
      },
    })

    if (!existing) {
      throw new SalesChannelPricingError(
        `Price list assignment ${validated.assignmentId} not found for channel.`,
        'NOT_FOUND'
      )
    }

    const nextActive = validated.isActive ?? existing.isActive
    const nextDefault = validated.isDefault ?? existing.isDefault
    const nextFrom =
      validated.effectiveFrom !== undefined && validated.effectiveFrom !== null
        ? new Date(validated.effectiveFrom)
        : existing.validFrom
    const nextTo =
      validated.effectiveTo !== undefined
        ? validated.effectiveTo
          ? new Date(validated.effectiveTo)
          : null
        : existing.validTo

    if (nextActive && nextDefault) {
      await this.assertNoOverlappingDefault({
        companyId,
        channelId: validated.channelId,
        validFrom: nextFrom,
        validTo: nextTo,
        excludeAssignmentId: existing.id,
      })
    }

    const updated = await PriceListAssignmentService.updateAssignment(existing.id, {
      priority: validated.priority,
      isDefault: validated.isDefault,
      validFrom:
        validated.effectiveFrom !== undefined && validated.effectiveFrom !== null
          ? validated.effectiveFrom
          : undefined,
      validTo: validated.effectiveTo,
      isActive: validated.isActive,
    })

    await prisma.$transaction(async (tx) => {
      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: validated.channelId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_PRICE_LIST',
        entityId: existing.id.toString(),
        action: 'UPDATED',
        previousValues: {
          priority: existing.priority,
          isDefault: existing.isDefault,
          isActive: existing.isActive,
        },
        newValues: {
          priority: updated.priority,
          isDefault: updated.isDefault ?? false,
          isActive: updated.isActive,
        },
      })
    })

    const saved = await prisma.priceListAssignment.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        priceList: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            versions: {
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              include: { currency: { select: { id: true, code: true } } },
            },
          },
        },
      },
    })

    return this.mapDto(validated.channelId, saved)
  }

  /**
   * Deactivates a channel price list assignment cleanly.
   */
  async removeAssignment(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    channelId: string
    assignmentId: string
  }): Promise<{ removed: true; assignmentId: string }> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.pricing.remove',
        salesChannelId: params.channelId,
      })
    }

    const existing = await prisma.priceListAssignment.findFirst({
      where: {
        id: BigInt(params.assignmentId),
        companyId,
        OR: [
          { salesChannelId: params.channelId },
          { scopeType: 'SALES_CHANNEL', targetId: params.channelId },
        ],
      },
    })
    if (!existing) {
      throw new SalesChannelPricingError(
        `Price list assignment ${params.assignmentId} not found.`,
        'NOT_FOUND'
      )
    }

    await prisma.$transaction(async (tx) => {
      await tx.priceListAssignment.update({
        where: { id: existing.id },
        data: { isActive: false, isDefault: false },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: params.channelId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_PRICE_LIST',
        entityId: existing.id.toString(),
        action: 'REMOVED',
        previousValues: { isActive: existing.isActive, isDefault: existing.isDefault },
        newValues: { isActive: false, isDefault: false },
      })
    })

    return { removed: true, assignmentId: params.assignmentId }
  }

  private async assertNoOverlappingDefault(params: {
    companyId: bigint
    channelId: string
    validFrom: Date
    validTo: Date | null
    excludeAssignmentId?: bigint
  }): Promise<void> {
    const existingDefaults = await prisma.priceListAssignment.findMany({
      where: {
        companyId: params.companyId,
        salesChannelId: params.channelId,
        isDefault: true,
        isActive: true,
        ...(params.excludeAssignmentId
          ? { id: { not: params.excludeAssignmentId } }
          : {}),
      },
      include: { priceList: { select: { name: true } } },
    })

    const conflict = existingDefaults.find((a) =>
      rangesOverlap(params.validFrom, params.validTo, a.validFrom, a.validTo)
    )
    if (conflict) {
      throw new SalesChannelPricingError(
        `OVERLAPPING_DEFAULT_PRICE_LIST: Active default price list '${conflict.priceList.name}' already covers an overlapping validity window.`,
        'OVERLAPPING_DEFAULT_PRICE_LIST'
      )
    }
  }

  private pickRepresentativeVersion<
    T extends { status: string; currencyId: number; currency: { id: number; code: string } },
  >(versions: T[]): T | null {
    return (
      versions.find((v) => v.status === 'PUBLISHED' || v.status === 'ACTIVE') ??
      versions[0] ??
      null
    )
  }

  private mapDto(
    channelId: string,
    row: {
      id: bigint
      companyId: bigint
      salesChannelId: string | null
      priceListId: bigint
      priority: number
      isDefault: boolean
      validFrom: Date
      validTo: Date | null
      isActive: boolean
      createdAt: Date
      updatedAt: Date
      priceList: {
        code: string
        name: string
        status?: string
        versions: Array<{
          status: string
          versionNumber?: number
          currencyId: number
          currency: { id: number; code: string }
        }>
      }
    }
  ): SalesChannelPriceListAssignmentDto {
    const ver = this.pickRepresentativeVersion(row.priceList.versions)
    const publishedVer = row.priceList.versions.find((v) => v.status === 'PUBLISHED') ?? null
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      salesChannelId: row.salesChannelId ?? channelId,
      priceListId: row.priceListId.toString(),
      priceListCode: row.priceList.code,
      priceListName: row.priceList.name,
      priceListStatus: row.priceList.status ?? 'ACTIVE',
      hasPublishedVersion: Boolean(publishedVer),
      publishedVersionNumber: publishedVer?.versionNumber ?? null,
      currencyId: ver?.currencyId ?? null,
      currencyCode: ver?.currency.code ?? null,
      priority: row.priority,
      isDefault: row.isDefault,
      effectiveFrom: row.validFrom.toISOString(),
      effectiveTo: row.validTo?.toISOString() ?? null,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelPricingService = new SalesChannelPricingService()

