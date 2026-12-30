/**
 * Price List Assignments Management Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/price-list-assignment.service
 */

import { prisma } from '@/lib/db/prisma'
import { ScopeSpecificityResolver } from './scope-specificity-resolver.service'
import { SPECIFICITY_RANKS } from '../types/pricing.types'
import type {
  PriceListAssignmentDTO,
  ScopeType,
  PricingResolutionContext,
} from '../types/pricing.types'
import type {
  CreateAssignmentInput,
  UpdateAssignmentInput,
  CheckAssignmentConflictInput,
  CheckAssignmentConflictResult,
} from '../schemas/assignment.schema'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim())
}

export interface ListAssignmentsFilter {
  companyId: string | bigint
  priceListId?: string | bigint
  scopeType?: ScopeType
  targetId?: string
  isActive?: boolean
}

export class PriceListAssignmentService {
  /**
   * Create a new scope assignment
   */
  static async createAssignment(
    input: CreateAssignmentInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListAssignmentDTO> {
    const p = prisma as any
    const companyIdBigInt = BigInt(input.companyId)
    const priceListIdBigInt = BigInt(input.priceListId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null
    const specificityRank = SPECIFICITY_RANKS[input.scopeType]

    const assignment = await p.$transaction(async (tx: any) => {
      // 1. Verify Price List exists and belongs to company
      const priceList = await tx.priceList.findFirst({
        where: {
          id: priceListIdBigInt,
          companyId: companyIdBigInt,
        },
      })

      if (!priceList) {
        throw new Error(`PRICE_LIST_NOT_FOUND: Price List ${input.priceListId} not found in this company.`)
      }

      if (priceList.status !== 'ACTIVE' || priceList.archivedAt !== null) {
        throw new Error(
          `PRICE_LIST_NOT_ACTIVE: Price List "${priceList.name}" is ${priceList.status}. Only ACTIVE, non-archived price lists can be assigned.`
        )
      }

      // 2. Validate COMPANY scope has null target, others have non-null target
      let resolvedSalesChannelId: string | null = isValidUuid(input.salesChannelId)
        ? input.salesChannelId.trim()
        : null
      if (!resolvedSalesChannelId && input.scopeType === 'SALES_CHANNEL' && input.targetId) {
        const trimmedTarget = input.targetId.trim()
        if (isValidUuid(trimmedTarget)) {
          resolvedSalesChannelId = trimmedTarget
        } else {
          const matchedChannel = await tx.salesChannel?.findFirst?.({
            where: {
              companyId: companyIdBigInt,
              code: trimmedTarget,
              status: 'ACTIVE',
            },
            select: { id: true },
          })
          if (matchedChannel?.id && isValidUuid(matchedChannel.id)) {
            resolvedSalesChannelId = matchedChannel.id
          }
        }
      }
      const resolvedTargetId =
        input.targetId ??
        (input.scopeType === 'SALES_CHANNEL' ? resolvedSalesChannelId : null)

      if (input.scopeType === 'COMPANY' && resolvedTargetId) {
        throw new Error('INVALID_TARGET: Target ID must be null for COMPANY scope assignments.')
      }
      if (input.scopeType !== 'COMPANY' && !resolvedTargetId) {
        throw new Error(`TARGET_REQUIRED: Target ID is required for ${input.scopeType} scope assignments.`)
      }

      // 3. Create assignment
      const created = await tx.priceListAssignment.create({
        data: {
          companyId: companyIdBigInt,
          priceListId: priceListIdBigInt,
          scopeType: input.scopeType,
          targetId: resolvedTargetId ?? null,
          salesChannelId: resolvedSalesChannelId,
          isDefault: input.isDefault ?? false,
          specificityRank,
          priority: input.priority,
          validFrom: new Date(input.validFrom),
          validTo: input.validTo ? new Date(input.validTo) : null,
          isActive: input.isActive ?? true,
          createdByEmployeeId: actorEmployeeIdBigInt,
        },
        include: {
          priceList: { select: { code: true, name: true } },
        },
      })

      return created
    })

    return {
      id: assignment.id.toString(),
      companyId: assignment.companyId.toString(),
      priceListId: assignment.priceListId.toString(),
      priceListCode: assignment.priceList?.code,
      priceListName: assignment.priceList?.name,
      scopeType: assignment.scopeType as ScopeType,
      targetId: assignment.targetId,
      salesChannelId: assignment.salesChannelId ?? null,
      isDefault: assignment.isDefault ?? false,
      specificityRank: assignment.specificityRank,
      priority: assignment.priority,
      validFrom: assignment.validFrom.toISOString(),
      validTo: assignment.validTo?.toISOString() ?? null,
      isActive: assignment.isActive,
      createdByEmployeeId: assignment.createdByEmployeeId?.toString() ?? null,
      createdAt: assignment.createdAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString(),
    }
  }

  /**
   * Update assignment priority, validity window, or status
   */
  static async updateAssignment(
    id: string | bigint,
    input: UpdateAssignmentInput
  ): Promise<PriceListAssignmentDTO> {
    const p = prisma as any
    const assignmentIdBigInt = BigInt(id)

    const updated = await p.priceListAssignment.update({
      where: { id: assignmentIdBigInt },
      data: {
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        ...(input.validFrom ? { validFrom: new Date(input.validFrom) } : {}),
        ...(input.validTo !== undefined ? { validTo: input.validTo ? new Date(input.validTo) : null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        priceList: { select: { code: true, name: true } },
      },
    })

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      priceListId: updated.priceListId.toString(),
      priceListCode: updated.priceList?.code,
      priceListName: updated.priceList?.name,
      scopeType: updated.scopeType as ScopeType,
      targetId: updated.targetId,
      salesChannelId: updated.salesChannelId ?? null,
      isDefault: updated.isDefault ?? false,
      specificityRank: updated.specificityRank,
      priority: updated.priority,
      validFrom: updated.validFrom.toISOString(),
      validTo: updated.validTo?.toISOString() ?? null,
      isActive: updated.isActive,
      createdByEmployeeId: updated.createdByEmployeeId?.toString() ?? null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    }
  }

  /**
   * Deactivate an assignment
   */
  static async deactivateAssignment(id: string | bigint): Promise<void> {
    const p = prisma as any
    const assignmentIdBigInt = BigInt(id)
    await p.priceListAssignment.update({
      where: { id: assignmentIdBigInt },
      data: { isActive: false },
    })
  }

  /**
   * List assignments matching filter criteria
   */
  static async listAssignments(filter: ListAssignmentsFilter): Promise<PriceListAssignmentDTO[]> {
    const p = prisma as any
    const companyIdBigInt = BigInt(filter.companyId)

    const where: any = {
      companyId: companyIdBigInt,
    }

    if (filter.priceListId) {
      where.priceListId = BigInt(filter.priceListId)
    }

    if (filter.scopeType) {
      where.scopeType = filter.scopeType
    }

    if (filter.targetId !== undefined) {
      where.targetId = filter.targetId
    }

    if (filter.isActive !== undefined) {
      where.isActive = filter.isActive
    }

    const records = await p.priceListAssignment.findMany({
      where,
      include: {
        priceList: { select: { code: true, name: true, status: true } },
      },
      orderBy: [
        { specificityRank: 'desc' },
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    })

    return records.map((a: any) => ({
      id: a.id.toString(),
      companyId: a.companyId.toString(),
      priceListId: a.priceListId.toString(),
      priceListCode: a.priceList?.code,
      priceListName: a.priceList?.name,
      priceListStatus: a.priceList?.status,
      scopeType: a.scopeType as ScopeType,
      targetId: a.targetId,
      salesChannelId: a.salesChannelId ?? null,
      isDefault: a.isDefault ?? false,
      specificityRank: a.specificityRank,
      priority: a.priority,
      validFrom: a.validFrom.toISOString(),
      validTo: a.validTo?.toISOString() ?? null,
      isActive: a.isActive,
      createdByEmployeeId: a.createdByEmployeeId?.toString() ?? null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    }))
  }

  /**
   * Check for potential assignment ties/conflicts before saving
   */
  static async checkAssignmentConflict(
    input: CheckAssignmentConflictInput
  ): Promise<CheckAssignmentConflictResult> {
    const p = prisma as any
    const companyIdBigInt = BigInt(input.companyId)

    const where: any = {
      companyId: companyIdBigInt,
      scopeType: input.scopeType,
      targetId: input.targetId ?? null,
      priority: input.priority,
      isActive: true,
    }

    if (input.excludeAssignmentId) {
      where.id = { not: BigInt(input.excludeAssignmentId) }
    }

    const existing = await p.priceListAssignment.findMany({
      where,
      include: {
        priceList: { select: { code: true, name: true } },
      },
    })

    // Check date range overlap
    const newFrom = new Date(input.validFrom).getTime()
    const newTo = input.validTo ? new Date(input.validTo).getTime() : Infinity

    const overlapping = existing.filter((a: any) => {
      const aFrom = new Date(a.validFrom).getTime()
      const aTo = a.validTo ? new Date(a.validTo).getTime() : Infinity
      return newFrom <= aTo && newTo >= aFrom
    })

    if (overlapping.length > 0) {
      return {
        hasConflict: true,
        conflictingAssignments: overlapping.map((a: any) => ({
          id: a.id.toString(),
          priceListId: a.priceListId.toString(),
          priceListCode: a.priceList?.code ?? '',
          priceListName: a.priceList?.name ?? '',
          scopeType: a.scopeType as ScopeType,
          targetId: a.targetId,
          priority: a.priority,
          validFrom: a.validFrom.toISOString(),
          validTo: a.validTo?.toISOString() ?? null,
        })),
        message: `Conflict warning: Found ${overlapping.length} existing active assignment(s) with identical scope, target, and priority (${input.priority}) overlapping the proposed validity window.`,
      }
    }

    return {
      hasConflict: false,
      conflictingAssignments: [],
      message: 'No conflicts detected.',
    }
  }

  /**
   * Retrieve all matching active assignment candidates from the database for a commercial transaction context
   */
  static async getCandidateAssignmentsForContext(
    context: PricingResolutionContext
  ): Promise<PriceListAssignmentDTO[]> {
    const p = prisma as any
    const companyIdBigInt = BigInt(context.companyId)
    const targetTimestamp = context.transactionTimestamp
      ? new Date(context.transactionTimestamp)
      : new Date()

    // Build OR clauses for each commercial scope in context
    const scopeConditions: any[] = [
      // 1. Company scope
      { scopeType: 'COMPANY', targetId: null },
    ]

    // 2. Customer scope
    if (context.customerId) {
      scopeConditions.push({ scopeType: 'CUSTOMER', targetId: context.customerId })
    }

    // 3. Customer Groups (resolve from customer record if not explicitly passed)
    let resolvedGroupIds = context.customerGroupIds ? [...context.customerGroupIds] : []
    if (resolvedGroupIds.length === 0 && context.customerId) {
      const cust = await prisma.customer.findFirst({
        where: { id: BigInt(context.customerId), companyId: companyIdBigInt },
        select: { customerGroupId: true },
      })
      if (cust?.customerGroupId) {
        resolvedGroupIds = [cust.customerGroupId.toString()]
      }
    }

    if (resolvedGroupIds.length > 0) {
      scopeConditions.push({
        scopeType: 'CUSTOMER_GROUP',
        targetId: { in: resolvedGroupIds },
      })
    }

    // 4. POS Terminal
    if (context.posTerminalId) {
      scopeConditions.push({ scopeType: 'POS_TERMINAL', targetId: context.posTerminalId })
    }

    // 5. Store
    if (context.storeId) {
      scopeConditions.push({ scopeType: 'STORE', targetId: context.storeId })
    }

    // 6. Branch
    if (context.branchId) {
      scopeConditions.push({ scopeType: 'BRANCH', targetId: context.branchId })
    }

    // 7. Sales Channel (supports both legacy targetId and dedicated @db.Uuid salesChannelId column)
    if (context.salesChannelId && context.salesChannelId.trim()) {
      const rawChannel = context.salesChannelId.trim()
      scopeConditions.push({ scopeType: 'SALES_CHANNEL', targetId: rawChannel })

      if (isValidUuid(rawChannel)) {
        scopeConditions.push({ salesChannelId: rawChannel })
      } else {
        // Resolve channel code (e.g. "POS") to its SalesChannel UUID before querying @db.Uuid column
        const matchedChannel = await prisma.salesChannel?.findFirst?.({
          where: {
            companyId: companyIdBigInt,
            code: rawChannel,
            status: 'ACTIVE',
          },
          select: { id: true },
        })
        if (matchedChannel?.id && isValidUuid(matchedChannel.id)) {
          scopeConditions.push(
            { scopeType: 'SALES_CHANNEL', targetId: matchedChannel.id },
            { salesChannelId: matchedChannel.id }
          )
        }
      }
    }

    const records = await p.priceListAssignment.findMany({
      where: {
        companyId: companyIdBigInt,
        isActive: true,
        validFrom: { lte: targetTimestamp },
        OR: [
          { validTo: null },
          { validTo: { gte: targetTimestamp } },
        ],
        AND: [
          {
            OR: scopeConditions,
          },
        ],
      },
      include: {
        priceList: { select: { code: true, name: true, status: true, archivedAt: true } },
      },
      orderBy: [
        { specificityRank: 'desc' },
        { priority: 'desc' },
      ],
    })

    // Filter only those whose parent price list is ACTIVE and not archived
    const activeListAssignments = records.filter(
      (a: any) => a.priceList && a.priceList.status === 'ACTIVE' && !a.priceList.archivedAt
    )

    const mappedRecords: PriceListAssignmentDTO[] = activeListAssignments.map((a: any) => ({
      id: a.id.toString(),
      companyId: a.companyId.toString(),
      priceListId: a.priceListId.toString(),
      priceListCode: a.priceList?.code,
      priceListName: a.priceList?.name,
      scopeType: a.scopeType as ScopeType,
      targetId: a.targetId,
      salesChannelId: a.salesChannelId ?? null,
      isDefault: a.isDefault ?? false,
      specificityRank: a.specificityRank,
      priority: a.priority,
      validFrom: a.validFrom.toISOString(),
      validTo: a.validTo?.toISOString() ?? null,
      isActive: a.isActive,
      createdByEmployeeId: a.createdByEmployeeId?.toString() ?? null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    }))

    // Fallback to CustomerGroup.defaultPriceListId when no explicit CUSTOMER_GROUP assignment exists
    if (resolvedGroupIds.length > 0) {
      const explicitGroupTargets = new Set(
        mappedRecords
          .filter((r) => r.scopeType === 'CUSTOMER_GROUP' && r.targetId)
          .map((r) => r.targetId!)
      )
      const missingGroupIds = resolvedGroupIds
        .filter((gid) => !explicitGroupTargets.has(gid))
        .map((gid) => BigInt(gid))

      if (missingGroupIds.length > 0) {
        const groupsWithDefaults = await prisma.customerGroup.findMany({
          where: {
            companyId: companyIdBigInt,
            id: { in: missingGroupIds },
            isActive: true,
            defaultPriceListId: { not: null },
          },
          include: {
            defaultPriceList: {
              select: { id: true, code: true, name: true, status: true, archivedAt: true },
            },
          },
        })
        for (const grp of groupsWithDefaults) {
          if (
            grp.defaultPriceList &&
            grp.defaultPriceList.status === 'ACTIVE' &&
            !grp.defaultPriceList.archivedAt
          ) {
            mappedRecords.push({
              id: `group-default-${grp.id.toString()}`,
              companyId: companyIdBigInt.toString(),
              priceListId: grp.defaultPriceList.id.toString(),
              priceListCode: grp.defaultPriceList.code,
              priceListName: grp.defaultPriceList.name,
              scopeType: 'CUSTOMER_GROUP',
              targetId: grp.id.toString(),
              salesChannelId: null,
              isDefault: false,
              specificityRank: SPECIFICITY_RANKS.CUSTOMER_GROUP,
              priority: grp.priority,
              validFrom: new Date(0).toISOString(),
              validTo: null,
              isActive: true,
              createdByEmployeeId: null,
              createdAt: grp.createdAt.toISOString(),
              updatedAt: grp.updatedAt.toISOString(),
            })
          }
        }
      }
    }

    // Fallback to PosTerminal.defaultPriceListId when no explicit POS_TERMINAL assignment exists
    if (
      context.posTerminalId &&
      typeof (prisma as any).posTerminal?.findFirst === 'function'
    ) {
      const hasExplicitTerminalAssignment = mappedRecords.some(
        (r) => r.scopeType === 'POS_TERMINAL' && r.targetId === context.posTerminalId
      )
      if (!hasExplicitTerminalAssignment) {
        const terminal = await prisma.posTerminal.findFirst({
          where: {
            id: context.posTerminalId,
            companyId: companyIdBigInt,
            deletedAt: null,
            defaultPriceListId: { not: null },
          },
          include: {
            defaultPriceList: {
              select: { id: true, code: true, name: true, status: true, archivedAt: true },
            },
          },
        })
        if (
          terminal?.defaultPriceList &&
          terminal.defaultPriceList.status === 'ACTIVE' &&
          !terminal.defaultPriceList.archivedAt
        ) {
          mappedRecords.push({
            id: `terminal-default-${terminal.id}`,
            companyId: companyIdBigInt.toString(),
            priceListId: terminal.defaultPriceList.id.toString(),
            priceListCode: terminal.defaultPriceList.code,
            priceListName: terminal.defaultPriceList.name,
            scopeType: 'POS_TERMINAL',
            targetId: terminal.id,
            salesChannelId: null,
            isDefault: true,
            specificityRank: SPECIFICITY_RANKS.POS_TERMINAL,
            priority: 1,
            validFrom: new Date(0).toISOString(),
            validTo: null,
            isActive: true,
            createdByEmployeeId: null,
            createdAt: terminal.createdAt.toISOString(),
            updatedAt: terminal.updatedAt.toISOString(),
          })
        }
      }
    }

    return mappedRecords
  }
}
