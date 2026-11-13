/**
 * Sales Channel Redacted Immutable Audit & Outbox Service (T019)
 * Feature: 015-sales-channels-management
 */

import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { AppDomainEvent } from '@/lib/events/domain-events'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { redactSensitiveFields } from '@/lib/security/integration-crypto'
import type { ListChannelAuditLogsQueryInput } from '../schemas/sales-channels-core.schema'
import { ListChannelAuditLogsQueryContractSchema } from '../schemas/sales-channels-core.schema'
import type { PaginatedResult, SalesChannelAuditLogDto } from '../types/sales-channels.types'

export interface SalesChannelAuditRecordInput {
  companyId: bigint | string
  salesChannelId?: string | null
  branchId?: bigint | string | null
  warehouseId?: bigint | string | null
  actorEmployeeId?: bigint | string | null
  actorAuthId?: string | null
  entityType: string
  entityId: string
  action: string
  previousValues?: Record<string, unknown> | null
  newValues?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  ipAddress?: string | null
  userAgent?: string | null
  /** Optional bridge into platform SecurityAuditLog for security-sensitive actions */
  securityEventType?: string
  securityReason?: string | null
  targetEmployeeId?: bigint | string | null
  /** Optional transactional Domain Event staged into EventOutbox */
  domainEvent?: AppDomainEvent
}

export class SalesChannelAuditService {
  /**
   * Appends a secret-redacted immutable record to `sales_channel_audit_logs`,
   * optionally bridges into `security_audit_logs`, and stages any domain event
   * inside the caller's Prisma transaction.
   */
  async recordInTx(
    tx: Prisma.TransactionClient,
    input: SalesChannelAuditRecordInput
  ): Promise<{ auditId: string }> {
    const companyId = BigInt(String(input.companyId))
    const actorEmployeeId =
      input.actorEmployeeId !== undefined && input.actorEmployeeId !== null
        ? BigInt(String(input.actorEmployeeId))
        : null
    const branchId =
      input.branchId !== undefined && input.branchId !== null
        ? BigInt(String(input.branchId))
        : null
    const warehouseId =
      input.warehouseId !== undefined && input.warehouseId !== null
        ? BigInt(String(input.warehouseId))
        : null

    const safePrevious = input.previousValues
      ? redactSensitiveFields(input.previousValues)
      : null
    const safeNew = input.newValues
      ? redactSensitiveFields(input.newValues)
      : null
    const safeMetadata = input.metadata
      ? redactSensitiveFields(input.metadata)
      : null

    const row = await tx.salesChannelAuditLog.create({
      data: {
        companyId,
        salesChannelId: input.salesChannelId ?? null,
        branchId,
        warehouseId,
        actorEmployeeId,
        entityType: input.entityType,
        entityId: String(input.entityId),
        action: input.action,
        previousValues: safePrevious
          ? (safePrevious as Prisma.InputJsonValue)
          : undefined,
        newValues: safeNew ? (safeNew as Prisma.InputJsonValue) : undefined,
        metadata: safeMetadata
          ? (safeMetadata as Prisma.InputJsonValue)
          : undefined,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
      select: { id: true },
    })

    if (input.securityEventType) {
      await tx.securityAuditLog.create({
        data: {
          actorAuthId: input.actorAuthId ?? null,
          actorEmployeeId,
          eventType: input.securityEventType,
          targetEntityType: input.entityType,
          targetEntityId: String(input.entityId),
          targetEmployeeId:
            input.targetEmployeeId !== undefined && input.targetEmployeeId !== null
              ? BigInt(String(input.targetEmployeeId))
              : null,
          oldValues: safePrevious
            ? (safePrevious as Prisma.InputJsonValue)
            : undefined,
          newValues: {
            companyId: companyId.toString(),
            ...(input.salesChannelId ? { salesChannelId: input.salesChannelId } : {}),
            ...(safeNew ?? {}),
          } as Prisma.InputJsonValue,
          reason: input.securityReason ?? null,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
        },
      })
    }

    if (input.domainEvent) {
      await stageEventInOutbox(input.domainEvent, tx)
    }

    return { auditId: row.id }
  }

  /**
   * Appends a secret-redacted immutable audit log inside its own transaction.
   */
  async record(input: SalesChannelAuditRecordInput): Promise<{ auditId: string }> {
    return prisma.$transaction((tx) => this.recordInTx(tx, input))
  }

  /**
   * Best-effort audit writer used for security denials or pre-throw failures so logs
   * still persist when an outer request aborts with an authorization error.
   */
  async recordOutsideTxBestEffort(
    input: SalesChannelAuditRecordInput
  ): Promise<void> {
    try {
      await this.record(input)
    } catch (err) {
      console.error('[SalesChannelAuditService] Best-effort audit write failed:', err)
    }
  }

  /**
   * Queries immutable sales channel audit logs for a company with optional scope and entity filters.
   */
  async queryLogs(
    companyId: bigint | string,
    rawQuery: Partial<ListChannelAuditLogsQueryInput> = {},
    allowedScope?: {
      isCompanyWide: boolean
      allowedBranchIds: bigint[]
      allowedWarehouseIds: bigint[]
    }
  ): Promise<PaginatedResult<SalesChannelAuditLogDto>> {
    const query = ListChannelAuditLogsQueryContractSchema.parse(rawQuery)
    const cid = BigInt(String(companyId))

    const where: Prisma.SalesChannelAuditLogWhereInput = {
      companyId: cid,
    }

    if (query.channelId) where.salesChannelId = query.channelId
    if (query.entityType) where.entityType = query.entityType
    if (query.action) where.action = query.action
    if (query.actorEmployeeId) {
      where.actorEmployeeId = BigInt(query.actorEmployeeId)
    }
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
        ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
      }
    }

    if (allowedScope && !allowedScope.isCompanyWide) {
      where.OR = [
        {
          AND: [
            { branchId: null },
            { warehouseId: null },
          ],
        },
        ...(allowedScope.allowedBranchIds.length > 0
          ? [{ branchId: { in: allowedScope.allowedBranchIds } }]
          : []),
        ...(allowedScope.allowedWarehouseIds.length > 0
          ? [{ warehouseId: { in: allowedScope.allowedWarehouseIds } }]
          : []),
      ]
    }

    const skip = (query.page - 1) * query.pageSize
    const [rows, total] = await Promise.all([
      prisma.salesChannelAuditLog.findMany({
        where,
        include: {
          actorEmployee: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      prisma.salesChannelAuditLog.count({ where }),
    ])

    const totalPages = Math.max(1, Math.ceil(total / query.pageSize))

    return {
      items: rows.map((row) => ({
        id: row.id,
        companyId: row.companyId.toString(),
        salesChannelId: row.salesChannelId,
        branchId: row.branchId?.toString() ?? null,
        warehouseId: row.warehouseId?.toString() ?? null,
        entityType: row.entityType,
        entityId: row.entityId,
        action: row.action,
        actorEmployeeId: row.actorEmployeeId?.toString() ?? null,
        actorName: row.actorEmployee
          ? `${row.actorEmployee.firstName} ${row.actorEmployee.lastName}`.trim()
          : null,
        beforeState: row.previousValues
          ? (redactSensitiveFields(row.previousValues) as Record<string, unknown>)
          : null,
        afterState: row.newValues
          ? (redactSensitiveFields(row.newValues) as Record<string, unknown>)
          : null,
        metadata: row.metadata
          ? (redactSensitiveFields(row.metadata) as Record<string, unknown>)
          : null,
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages,
    }
  }
}

export const salesChannelAuditService = new SalesChannelAuditService()
