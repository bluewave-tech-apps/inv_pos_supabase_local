/**
 * Price List Master Management Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/price-list.service
 */

import { prisma } from '@/lib/db/prisma'
import { PricingAuditService } from './pricing-audit.service'
import type {
  PriceListDTO,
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
   * Archive Master Price List
   */
  static async archivePriceList(
    id: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(id)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const updated = await p.priceList.update({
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
      notes: 'Activated price list',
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
        },
      },
    })

    if (!priceList) {
      throw new Error(`PRICE_LIST_NOT_FOUND: Price list with ID ${id} was not found.`)
    }

    const activePublished = priceList.versions.find((v: any) => v.status === 'PUBLISHED')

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
          },
        },
        orderBy: [{ isDefault: 'desc' }, { code: 'asc' }],
        skip,
        take: pageSize,
      }),
    ])

    const items: PriceListDTO[] = records.map((pl: any) => {
      const activePublished = pl.versions.find((v: any) => v.status === 'PUBLISHED')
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
      }
    })

    return { items, total, page, pageSize }
  }
}
