/**
 * Inventory Audit Log Query Service
 * Feature: 006-inventory-items-tracking (US8 / T066)
 */

import { prisma } from '@/lib/db/prisma'
import {
  ListInventoryAuditLogsSchema,
  type ListInventoryAuditLogsInput,
} from '../schemas/inventory-audit.schema'
import type {
  InventoryAuditLogDto,
  InventoryAuditLogPageDto,
} from '../types/inventory-audit.types'

export async function queryInventoryAuditLogs(
  companyId: bigint,
  rawInput?: ListInventoryAuditLogsInput
): Promise<InventoryAuditLogPageDto> {
  const input = ListInventoryAuditLogsSchema.parse(rawInput ?? {})
  const { entityType, entityId, action, page, pageSize } = input
  const skip = (page - 1) * pageSize

  const where = {
    companyId,
    ...(entityType ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
    ...(action ? { action } : {}),
  }

  const [total, rows] = await Promise.all([
    prisma.inventoryItemAuditLog.count({ where }),
    prisma.inventoryItemAuditLog.findMany({
      where,
      include: {
        actorEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: pageSize,
    }),
  ])

  const logs: InventoryAuditLogDto[] = rows.map((r) => ({
    id: r.id.toString(),
    companyId: r.companyId.toString(),
    entityType: r.entityType,
    entityId: r.entityId,
    action: r.action,
    previousData: (r.previousData as Record<string, unknown> | null) ?? null,
    newData: (r.newData as Record<string, unknown>) ?? {},
    actorEmployeeName: r.actorEmployee
      ? `${r.actorEmployee.firstName} ${r.actorEmployee.lastName}`.trim()
      : null,
    ipAddress: r.ipAddress,
    changeReason: r.changeReason,
    createdAt: r.createdAt.toISOString(),
  }))

  return {
    logs,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize) || 1,
  }
}

