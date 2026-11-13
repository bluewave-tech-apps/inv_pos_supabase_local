import { prisma } from '@/lib/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import type { AppDomainEvent } from '@/lib/events/domain-events'
import { stageEventInOutbox } from '@/lib/events/outbox'

export type PosAuditTargetEntityType =
  | 'POS_TERMINAL'
  | 'POS_TERMINAL_WAREHOUSE'
  | 'POS_TERMINAL_EMPLOYEE'
  | 'POS_PIN'
  | 'POS_DEVICE'
  | 'POS_PRINTER'
  | 'POS_PAYMENT_METHOD'
  | 'POS_REGISTER'
  | 'POS_CASH_REGISTER'
  | 'POS_TERMINAL_REGISTER'
  | 'POS_CASH_MOVEMENT'
  | 'POS_REGISTER_SESSION'
  | 'POS_SESSION'
  | 'POS_SHIFT'
  | 'POS_EMPLOYEE_SHIFT'
  | 'POS_SALE'
  | 'POS_CART'
  | 'POS_RETURN'
  | 'POS_APPROVAL'
  | 'POS_SETTINGS'
  | 'POS_OFFLINE'

export interface PosAuditRecordInput {
  companyId: bigint | string
  actorAuthId?: string | null
  actorEmployeeId?: bigint | string | null
  eventType: string
  targetEntityType: PosAuditTargetEntityType
  targetEntityId: string
  targetEmployeeId?: bigint | string | null
  terminalId?: string | null
  oldValues?: Record<string, unknown> | null
  newValues?: Record<string, unknown> | null
  reason?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  domainEvent?: AppDomainEvent
}

export interface PosAuditLogFilter {
  eventType?: string
  targetEntityType?: string
  targetEntityId?: string
  actorEmployeeId?: string
  fromDate?: string
  toDate?: string
  limit?: number
  offset?: number
}

export class PosAuditService {
  /**
   * Appends an immutable record to `security_audit_logs` and optionally stages
   * a transactional outbox event inside the caller's Prisma transaction.
   */
  async recordInTx(
    tx: Prisma.TransactionClient,
    input: PosAuditRecordInput
  ): Promise<{ auditId: string }> {
    const companyIdStr = String(input.companyId)
    const enrichedNewValues = {
      companyId: companyIdStr,
      ...(input.terminalId ? { terminalId: input.terminalId } : {}),
      ...(input.newValues ?? {}),
    }

    const row = await tx.securityAuditLog.create({
      data: {
        actorAuthId: input.actorAuthId ?? null,
        actorEmployeeId:
          input.actorEmployeeId !== undefined && input.actorEmployeeId !== null
            ? BigInt(String(input.actorEmployeeId))
            : null,
        eventType: input.eventType,
        targetEntityType: input.targetEntityType,
        targetEntityId: String(input.targetEntityId),
        targetEmployeeId:
          input.targetEmployeeId !== undefined && input.targetEmployeeId !== null
            ? BigInt(String(input.targetEmployeeId))
            : null,
        oldValues: input.oldValues ? (input.oldValues as Prisma.InputJsonValue) : undefined,
        newValues: enrichedNewValues as Prisma.InputJsonValue,
        reason: input.reason ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
      select: { id: true },
    })

    if (input.domainEvent) {
      await stageEventInOutbox(input.domainEvent, tx)
    }

    return { auditId: row.id.toString() }
  }

  /**
   * Standalone helper when outside an active Prisma transaction.
   */
  async record(input: PosAuditRecordInput): Promise<{ auditId: string }> {
    return prisma.$transaction((tx) => this.recordInTx(tx, input))
  }

  async queryLogs(
    companyId: string | bigint,
    filter: PosAuditLogFilter = {}
  ) {
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200)
    const offset = Math.max(filter.offset ?? 0, 0)
    const where: Prisma.SecurityAuditLogWhereInput = {
      targetEntityType: filter.targetEntityType
        ? filter.targetEntityType
        : { startsWith: 'POS_' },
      newValues: {
        path: ['companyId'],
        equals: String(companyId),
      },
    }

    if (filter.eventType) where.eventType = filter.eventType
    if (filter.targetEntityId) where.targetEntityId = filter.targetEntityId
    if (filter.actorEmployeeId) {
      where.actorEmployeeId = BigInt(filter.actorEmployeeId)
    }
    if (filter.fromDate || filter.toDate) {
      where.createdAt = {
        ...(filter.fromDate ? { gte: new Date(filter.fromDate) } : {}),
        ...(filter.toDate ? { lte: new Date(filter.toDate) } : {}),
      }
    }

    const [rows, total] = await Promise.all([
      prisma.securityAuditLog.findMany({
        where,
        include: {
          actorEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          targetEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.securityAuditLog.count({ where }),
    ])

    return {
      total,
      limit,
      offset,
      logs: rows.map((r) => ({
        id: r.id.toString(),
        eventType: r.eventType,
        targetEntityType: r.targetEntityType,
        targetEntityId: r.targetEntityId,
        actorEmployeeId: r.actorEmployeeId?.toString() ?? null,
        actorName: r.actorEmployee
          ? `${r.actorEmployee.firstName} ${r.actorEmployee.lastName}`.trim()
          : null,
        targetEmployeeId: r.targetEmployeeId?.toString() ?? null,
        targetName: r.targetEmployee
          ? `${r.targetEmployee.firstName} ${r.targetEmployee.lastName}`.trim()
          : null,
        oldValues: r.oldValues as Record<string, unknown> | null,
        newValues: r.newValues as Record<string, unknown> | null,
        reason: r.reason,
        ipAddress: r.ipAddress,
        createdAt: r.createdAt.toISOString(),
      })),
    }
  }
}

export const posAuditService = new PosAuditService()
