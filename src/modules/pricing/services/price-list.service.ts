/**
 * Price List Master Management Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/price-list.service
 */

import { prisma } from '@/lib/db/prisma'
import { PricingAuditService } from './pricing-audit.service'
import type {
  PriceListDTO,
  PriceListDisableImpactDTO,
  PriceListType,
  PriceListStatus,
} from '../types/pricing.types'
import type {
  CreatePriceListInput,
  UpdatePriceListInput,
} from '../schemas/price-list.schema'

export interface ListPriceListsFilter {
  companyId: string | bigint
  type?: PriceListType
  status?: PriceListStatus
  search?: string
  page?: number
  pageSize?: number
}

export class PriceListService {
  /**
   * Create a new Master Price List and its initial Version 1 Draft
   */
  static async createPriceList(
    input: CreatePriceListInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListDTO> {
    const p = prisma as any
    const companyIdBigInt = BigInt(input.companyId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null
    const currencyIdInt = Number(input.currencyId)

    // Execute atomic transaction creating the master list and Version 1 (Draft)
    const result = await p.$transaction(async (tx: any) => {
      // 1. Verify code uniqueness within company
      const existing = await tx.priceList.findFirst({
        where: {
          companyId: companyIdBigInt,
          code: input.code.toUpperCase(),
        },
      })

      if (existing) {
        throw new Error(`PRICE_LIST_CODE_EXISTS: A price list with code "${input.code}" already exists for this company.`)
      }

      // 2. Create master price list
      const priceList = await tx.priceList.create({
        data: {
          companyId: companyIdBigInt,
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description ?? null,
          type: input.type,
          status: 'ACTIVE',
          allowManualOverride: input.allowManualOverride ?? false,
          createdByEmployeeId: actorEmployeeIdBigInt,
          updatedByEmployeeId: actorEmployeeIdBigInt,
        },
      })

      // 3. Create initial Version 1 as DRAFT
      const effectiveFrom = input.initialEffectiveFrom
        ? new Date(input.initialEffectiveFrom)
        : new Date()

      const version = await tx.priceListVersion.create({
        data: {
          priceListId: priceList.id,
          versionNumber: 1,
          currencyId: currencyIdInt,
          status: 'DRAFT',
          effectiveFrom,
          taxInclusive: false,
          notes: 'Initial master draft version',
          createdByEmployeeId: actorEmployeeIdBigInt,
        },
      })

      // 4. Log version history
      await tx.priceListVersionHistory.create({
        data: {
          priceListId: priceList.id,
          priceListVersionId: version.id,
          action: 'CREATED',
          actorEmployeeId: actorEmployeeIdBigInt,
          notes: `Created Price List "${priceList.name}" (${priceList.code}) with initial Draft Version 1`,
        },
      })

      return { priceList, version }
    })

    return {
      id: result.priceList.id.toString(),
      companyId: result.priceList.companyId.toString(),
      code: result.priceList.code,
      name: result.priceList.name,
      description: result.priceList.description,
      type: result.priceList.type as PriceListType,
      status: result.priceList.status as PriceListStatus,
      allowManualOverride: result.priceList.allowManualOverride,
      isDefault: result.priceList.isDefault,
      createdByEmployeeId: result.priceList.createdByEmployeeId?.toString() ?? null,
      updatedByEmployeeId: result.priceList.updatedByEmployeeId?.toString() ?? null,
      createdAt: result.priceList.createdAt.toISOString(),
      updatedAt: result.priceList.updatedAt.toISOString(),
      versionsCount: 1,
      activeVersionId: null,
      activeVersionNumber: null,
    }
  }

  /**
   * Update Master Price List metadata
   */
  static async updatePriceList(
    id: string | bigint,
    input: UpdatePriceListInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceList.findUnique({
      where: { id: priceListIdBigInt },
    })

    if (!existing) {
      throw new Error(`PRICE_LIST_NOT_FOUND: Price list with ID ${id} was not found.`)
    }

    const updated = await p.priceList.update({
      where: { id: priceListIdBigInt },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.allowManualOverride !== undefined ? { allowManualOverride: input.allowManualOverride } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedByEmployeeId: actorEmployeeIdBigInt,
      },
    })

    await PricingAuditService.logAction({
      priceListId: priceListIdBigInt,
      action: 'UPDATED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: 'Updated master price list metadata',
      diffPayload: input as any,
    })

    return this.getPriceListById(id)
  }

  /**
   * Assess impact of disabling (or archiving) a Master Price List.
   * Blocks disabling the company default fallback price list and counts active references.
   */
  static async getDisableImpact(id: string | bigint): Promise<PriceListDisableImpactDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)

    const priceList = await p.priceList.findUnique({
      where: { id: priceListIdBigInt },
      select: {
        id: true,
        companyId: true,
        code: true,
        name: true,
        status: true,
        isDefault: true,
      },
    })

    if (!priceList) {
      throw new Error(`PRICE_LIST_NOT_FOUND: Price list with ID ${id} was not found.`)
    }

    const [defaultInSettings, activeAssignments, posTerminalDefaultsCount, customerGroupDefaultsCount] =
      await Promise.all([
        p.pricingSetting?.findFirst?.({
          where: { companyId: priceList.companyId, defaultPriceListId: priceList.id },
          select: { id: true },
        }) ?? Promise.resolve(null),
        p.priceListAssignment.findMany({
          where: { priceListId: priceList.id, isActive: true },
          select: { id: true, scopeType: true, salesChannelId: true },
        }),
        prisma.posTerminal?.count
          ? prisma.posTerminal.count({
              where: {
                companyId: priceList.companyId,
                deletedAt: null,
                defaultPriceListId: priceList.id,
              },
            })
          : Promise.resolve(0),
        prisma.customerGroup?.count
          ? prisma.customerGroup.count({
              where: {
                companyId: priceList.companyId,
                isActive: true,
                defaultPriceListId: priceList.id,
              },
            })
          : Promise.resolve(0),
      ])

    const activeChannelAssignmentsCount = activeAssignments.filter(
      (a: any) => a.scopeType === 'SALES_CHANNEL' || Boolean(a.salesChannelId)
    ).length
    const activeOtherAssignmentsCount = activeAssignments.length - activeChannelAssignmentsCount
    const isCompanyDefault = Boolean(defaultInSettings) || Boolean(priceList.isDefault)
    const totalActiveReferences =
      activeAssignments.length + posTerminalDefaultsCount + customerGroupDefaultsCount

    return {
      priceListId: priceList.id.toString(),
      code: priceList.code,
      name: priceList.name,
      status: priceList.status as PriceListStatus,
      isCompanyDefault,
      activeChannelAssignmentsCount,
      activeOtherAssignmentsCount,
      posTerminalDefaultsCount,
      customerGroupDefaultsCount,
      totalActiveReferences,
      canDisable: !isCompanyDefault,
      blockReason: isCompanyDefault
        ? 'This price list is designated as the company default price list. Reassign the company default before disabling it.'
        : null,
    }
  }

  /**
   * Disable (deactivate) a Master Price List (ACTIVE -> INACTIVE) with company-default safeguard.
   */
  static async deactivatePriceList(
    id: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const impact = await this.getDisableImpact(id)
    if (!impact.canDisable) {
      throw new Error(
        `CANNOT_DISABLE_COMPANY_DEFAULT: ${impact.blockReason ?? 'Company default price list cannot be disabled.'}`
      )
    }

    if (impact.status === 'ARCHIVED') {
      throw new Error(
        'CANNOT_DISABLE_ARCHIVED: Archived price lists cannot be disabled. Enable it to restore ACTIVE status.'
      )
    }

    if (impact.status === 'INACTIVE') {
      return this.getPriceListById(id)
    }

    await p.priceList.update({
      where: { id: priceListIdBigInt },
      data: {
        status: 'INACTIVE',
        updatedByEmployeeId: actorEmployeeIdBigInt,
      },
    })

    await PricingAuditService.logAction({
      priceListId: priceListIdBigInt,
      action: 'UPDATED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: 'Disabled price list (status set to INACTIVE)',
      diffPayload: {
        previousStatus: impact.status,
        newStatus: 'INACTIVE',
        activeChannelAssignmentsCount: impact.activeChannelAssignmentsCount,
        activeOtherAssignmentsCount: impact.activeOtherAssignmentsCount,
      },
    })

    return this.getPriceListById(id)
  }

  /**
   * Archive Master Price List
   */
  static async archivePriceList(
    id: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const impact = await this.getDisableImpact(id)
    if (!impact.canDisable) {
      throw new Error(
        `CANNOT_ARCHIVE_COMPANY_DEFAULT: ${impact.blockReason ?? 'Company default price list cannot be archived.'}`
      )
    }

    await p.priceList.update({
      where: { id: priceListIdBigInt },
      data: {
        status: 'ARCHIVED',
        archivedAt: new Date(),
        updatedByEmployeeId: actorEmployeeIdBigInt,
      },
    })

    await PricingAuditService.logAction({
      priceListId: priceListIdBigInt,
      action: 'UPDATED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: 'Archived price list',
      diffPayload: {
        previousStatus: impact.status,
        newStatus: 'ARCHIVED',
      },
    })

    return this.getPriceListById(id)
  }

  /**
   * Activate an Archived or Inactive Price List
   */
  static async activatePriceList(
    id: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceList.findUnique({
      where: { id: priceListIdBigInt },
      select: { id: true, status: true },
    })

    if (!existing) {
      throw new Error(`PRICE_LIST_NOT_FOUND: Price list with ID ${id} was not found.`)
    }

    await p.priceList.update({
      where: { id: priceListIdBigInt },
      data: {
        status: 'ACTIVE',
        archivedAt: null,
        updatedByEmployeeId: actorEmployeeIdBigInt,
      },
    })

    await PricingAuditService.logAction({
      priceListId: priceListIdBigInt,
      action: 'UPDATED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: 'Enabled price list (status set to ACTIVE)',
      diffPayload: {
        previousStatus: existing.status,
        newStatus: 'ACTIVE',
      },
    })

    return this.getPriceListById(id)
  }

  /**
   * Get single Price List details by ID
   */
  static async getPriceListById(id: string | bigint): Promise<PriceListDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)

    const priceList = await p.priceList.findUnique({
      where: { id: priceListIdBigInt },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            currency: { select: { id: true, code: true } },
          },
        },
        assignments: {
          where: { isActive: true },
          select: { id: true },
        },
      },
    })

    if (!priceList) {
      throw new Error(`PRICE_LIST_NOT_FOUND: Price list with ID ${id} was not found.`)
    }

    const activePublished = priceList.versions.find((v: any) => v.status === 'PUBLISHED')
    const representativeVersion = activePublished ?? priceList.versions[0] ?? null

    return {
      id: priceList.id.toString(),
      companyId: priceList.companyId.toString(),
      code: priceList.code,
      name: priceList.name,
      description: priceList.description,
      type: priceList.type as PriceListType,
      status: priceList.status as PriceListStatus,
      allowManualOverride: priceList.allowManualOverride,
      isDefault: priceList.isDefault,
      createdByEmployeeId: priceList.createdByEmployeeId?.toString() ?? null,
      updatedByEmployeeId: priceList.updatedByEmployeeId?.toString() ?? null,
      createdAt: priceList.createdAt.toISOString(),
      updatedAt: priceList.updatedAt.toISOString(),
      archivedAt: priceList.archivedAt?.toISOString() ?? null,
      versionsCount: priceList.versions.length,
      activeVersionId: activePublished ? activePublished.id.toString() : null,
      activeVersionNumber: activePublished ? activePublished.versionNumber : null,
      currencyId: representativeVersion?.currencyId ? String(representativeVersion.currencyId) : null,
      currencyCode: representativeVersion?.currency?.code ?? null,
      activeAssignmentsCount: priceList.assignments?.length ?? 0,
    }
  }

  /**
   * List Price Lists for a company with filters and pagination
   */
  static async listPriceLists(filter: ListPriceListsFilter): Promise<{
    items: PriceListDTO[]
    total: number
    page: number
    pageSize: number
  }> {
    const p = prisma as any
    const companyIdBigInt = BigInt(filter.companyId)
    const page = filter.page && filter.page > 0 ? filter.page : 1
    const pageSize = filter.pageSize && filter.pageSize > 0 ? filter.pageSize : 20
    const skip = (page - 1) * pageSize

    const where: any = {
      companyId: companyIdBigInt,
    }

    if (filter.type) {
      where.type = filter.type
    }

    if (filter.status) {
      where.status = filter.status
    }

    if (filter.search && filter.search.trim()) {
      const q = filter.search.trim()
      where.OR = [
        { code: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
      ]
    }

    const [total, records] = await Promise.all([
      p.priceList.count({ where }),
      p.priceList.findMany({
        where,
        include: {
          versions: {
            orderBy: { versionNumber: 'desc' },
            include: {
              currency: { select: { id: true, code: true } },
            },
          },
          assignments: {
            where: { isActive: true },
            select: { id: true },
          },
        },
        orderBy: [{ isDefault: 'desc' }, { code: 'asc' }],
        skip,
        take: pageSize,
      }),
    ])

    const items: PriceListDTO[] = records.map((pl: any) => {
      const activePublished = pl.versions.find((v: any) => v.status === 'PUBLISHED')
      const representativeVersion = activePublished ?? pl.versions[0] ?? null
      return {
        id: pl.id.toString(),
        companyId: pl.companyId.toString(),
        code: pl.code,
        name: pl.name,
        description: pl.description,
        type: pl.type as PriceListType,
        status: pl.status as PriceListStatus,
        allowManualOverride: pl.allowManualOverride,
        isDefault: pl.isDefault,
        createdByEmployeeId: pl.createdByEmployeeId?.toString() ?? null,
        updatedByEmployeeId: pl.updatedByEmployeeId?.toString() ?? null,
        createdAt: pl.createdAt.toISOString(),
        updatedAt: pl.updatedAt.toISOString(),
        archivedAt: pl.archivedAt?.toISOString() ?? null,
        versionsCount: pl.versions.length,
        activeVersionId: activePublished ? activePublished.id.toString() : null,
        activeVersionNumber: activePublished ? activePublished.versionNumber : null,
        currencyId: representativeVersion?.currencyId ? String(representativeVersion.currencyId) : null,
        currencyCode: representativeVersion?.currency?.code ?? null,
        activeAssignmentsCount: pl.assignments?.length ?? 0,
      }
    })

    return { items, total, page, pageSize }
  }
}
