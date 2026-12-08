import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { TaxAuditAction, TaxAuditLogDto } from '../types/tax.types'

export type PrismaTx = Prisma.TransactionClient | typeof prisma

export interface RecordTaxAuditInput {
  companyId: bigint
  actorEmployeeId?: bigint | null
  action: TaxAuditAction
  entityType: string
  entityId: string
  beforeState?: unknown
  afterState?: unknown
  reason?: string | null
  correlationId?: string | null
}

function serializeAuditState(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined
  return JSON.parse(
    JSON.stringify(value, (_key, val) => (typeof val === 'bigint' ? val.toString() : val)),
  ) as Prisma.InputJsonValue
}

export class TaxAuditService {
  static async record(tx: PrismaTx, input: RecordTaxAuditInput): Promise<TaxAuditLogDto> {
    const created = await tx.taxAuditLog.create({
      data: {
        companyId: input.companyId,
        actorEmployeeId: input.actorEmployeeId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        beforeState: serializeAuditState(input.beforeState),
        afterState: serializeAuditState(input.afterState),
        reason: input.reason ?? null,
        correlationId: input.correlationId ?? null,
      },
      include: {
        actorEmployee: {
          select: { firstName: true, lastName: true },
        },
      },
    })

    return {
      id: created.id,
      companyId: created.companyId.toString(),
      actorEmployeeId: created.actorEmployeeId ? created.actorEmployeeId.toString() : null,
      actorEmployeeName: created.actorEmployee
        ? `${created.actorEmployee.firstName} ${created.actorEmployee.lastName}`.trim()
        : null,
      action: created.action as TaxAuditAction,
      entityType: created.entityType,
      entityId: created.entityId,
      beforeState: created.beforeState,
      afterState: created.afterState,
      reason: created.reason,
      correlationId: created.correlationId,
      createdAt: created.createdAt.toISOString(),
    }
  }

  static async listAuditLogs(params: {
    companyId: bigint
    entityType?: string | null
    entityId?: string | null
    action?: TaxAuditAction | null
    actorEmployeeId?: bigint | null
    dateFrom?: string | null
    dateTo?: string | null
    page?: number
    pageSize?: number
  }): Promise<{ rows: TaxAuditLogDto[]; totalCount: number }> {
    const page = Math.max(1, params.page ?? 1)
    const pageSize = Math.min(200, Math.max(1, params.pageSize ?? 50))
    const where: Prisma.TaxAuditLogWhereInput = {
      companyId: params.companyId,
      ...(params.entityType ? { entityType: params.entityType } : {}),
      ...(params.entityId ? { entityId: params.entityId } : {}),
      ...(params.action ? { action: params.action } : {}),
      ...(params.actorEmployeeId ? { actorEmployeeId: params.actorEmployeeId } : {}),
      ...(params.dateFrom || params.dateTo
        ? {
            createdAt: {
              ...(params.dateFrom ? { gte: new Date(`${params.dateFrom}T00:00:00.000Z`) } : {}),
              ...(params.dateTo ? { lte: new Date(`${params.dateTo}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    }

    const [totalCount, logs] = await Promise.all([
      prisma.taxAuditLog.count({ where }),
      prisma.taxAuditLog.findMany({
        where,
        include: {
          actorEmployee: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ])

    return {
      totalCount,
      rows: logs.map((row) => ({
        id: row.id,
        companyId: row.companyId.toString(),
        actorEmployeeId: row.actorEmployeeId ? row.actorEmployeeId.toString() : null,
        actorEmployeeName: row.actorEmployee
          ? `${row.actorEmployee.firstName} ${row.actorEmployee.lastName}`.trim()
          : null,
        action: row.action as TaxAuditAction,
        entityType: row.entityType,
        entityId: row.entityId,
        beforeState: row.beforeState,
        afterState: row.afterState,
        reason: row.reason,
        correlationId: row.correlationId,
        createdAt: row.createdAt.toISOString(),
      })),
    }
  }
}
