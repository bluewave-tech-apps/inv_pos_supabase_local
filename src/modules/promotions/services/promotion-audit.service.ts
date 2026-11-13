import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  CalculationResultStatus,
  PromotionChannelType,
} from '../types/promotions.types'

type DbClient = Prisma.TransactionClient | typeof prisma

export interface RecordPromotionAuditInput {
  companyId: bigint | number | string
  promotionId?: bigint | number | string | null
  promotionVersionId?: bigint | number | string | null
  entityType: string
  entityId: string | number | bigint
  action: string
  actorEmployeeId?: bigint | number | string | null
  reason?: string | null
  beforeState?: unknown
  afterState?: unknown
  ipAddress?: string | null
}

export interface RecordCalculationLogInput {
  companyId: bigint | number | string
  branchId?: bigint | number | string | null
  channel: PromotionChannelType
  correlationId: string
  isSimulation: boolean
  resultStatus: CalculationResultStatus
  durationMs: number
  evaluatedPromosCount: number
  appliedPromosCount: number
  totalDiscountAmount: string | number
  requestSummary: unknown
  responseSummary: unknown
}

export interface ListAuditLogsFilter {
  companyId: bigint | number | string
  promotionId?: string | number | bigint
  entityType?: string
  action?: string
  fromDate?: string
  toDate?: string
  limit?: number
  offset?: number
}

function toJsonSafe(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined
  return JSON.parse(
    JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))
  ) as Prisma.InputJsonValue
}

export class PromotionAuditService {
  /**
   * Append an immutable audit trail entry. Runs inside caller's transaction when supplied.
   */
  async recordAudit(input: RecordPromotionAuditInput, tx?: DbClient) {
    const db = tx ?? prisma
    return db.promotionAuditLog.create({
      data: {
        companyId: BigInt(input.companyId),
        promotionId: input.promotionId != null ? BigInt(input.promotionId) : null,
        promotionVersionId:
          input.promotionVersionId != null ? BigInt(input.promotionVersionId) : null,
        entityType: input.entityType,
        entityId: String(input.entityId),
        action: input.action,
        actorEmployeeId:
          input.actorEmployeeId != null ? BigInt(input.actorEmployeeId) : null,
        reason: input.reason ?? null,
        beforeState: toJsonSafe(input.beforeState) ?? Prisma.DbNull,
        afterState: toJsonSafe(input.afterState) ?? Prisma.DbNull,
        ipAddress: input.ipAddress ?? null,
      },
    })
  }

  /**
   * Append structured calculation observability telemetry (non-blocking if caller wraps).
   */
  async recordCalculationLog(input: RecordCalculationLogInput, tx?: DbClient) {
    const db = tx ?? prisma
    return db.promotionCalculationLog.create({
      data: {
        companyId: BigInt(input.companyId),
        branchId: input.branchId != null ? BigInt(input.branchId) : null,
        channel: input.channel as any,
        correlationId: input.correlationId,
        isSimulation: input.isSimulation,
        resultStatus: input.resultStatus as any,
        durationMs: Math.max(0, Math.round(input.durationMs)),
        evaluatedPromosCount: input.evaluatedPromosCount,
        appliedPromosCount: input.appliedPromosCount,
        totalDiscountAmount: String(input.totalDiscountAmount),
        requestSummaryJson: (toJsonSafe(input.requestSummary) ?? {}) as Prisma.InputJsonValue,
        responseSummaryJson: (toJsonSafe(input.responseSummary) ?? {}) as Prisma.InputJsonValue,
      },
    })
  }

  async listAuditLogs(filter: ListAuditLogsFilter) {
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200)
    const offset = Math.max(filter.offset ?? 0, 0)
    const where: Prisma.PromotionAuditLogWhereInput = {
      companyId: BigInt(filter.companyId),
      ...(filter.promotionId ? { promotionId: BigInt(filter.promotionId) } : {}),
      ...(filter.entityType ? { entityType: filter.entityType } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.fromDate || filter.toDate
        ? {
            createdAt: {
              ...(filter.fromDate ? { gte: new Date(filter.fromDate) } : {}),
              ...(filter.toDate ? { lte: new Date(filter.toDate) } : {}),
            },
          }
        : {}),
    }

    const [items, total] = await Promise.all([
      prisma.promotionAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          actorEmployee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
          promotion: { select: { id: true, code: true, name: true } },
        },
      }),
      prisma.promotionAuditLog.count({ where }),
    ])

    return { items, total, limit, offset }
  }
}

export const promotionAuditService = new PromotionAuditService()
