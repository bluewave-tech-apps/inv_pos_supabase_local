/**
 * Inventory Item Immutable Audit Logging Service
 * Feature: 006-inventory-items-tracking
 */

import { prisma } from '@/lib/db/prisma'
import type { Prisma } from '@/generated/prisma/client'

export type InventoryAuditEntityType =
  | 'InventoryItem'
  | 'TrackingPolicy'
  | 'WarehouseSetting'
  | 'ReorderPolicy'
  | 'StorageConstraint'
  | 'InventoryBatch'
  | 'Batch'
  | 'InventorySerialNumber'
  | 'SerialNumber'
  | 'InventoryDocument'
  | 'Document'

export type InventoryAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'STATUS_CHANGE'
  | 'ARCHIVE'
  | 'DEFAULT_SWITCH'
  | 'QUARANTINE'
  | 'RECALL'

export interface RecordInventoryAuditInput {
  companyId: bigint
  entityType: InventoryAuditEntityType
  entityId: string | bigint
  action: InventoryAuditAction
  previousData?: Record<string, unknown> | null
  newData: Record<string, unknown>
  actorEmployeeId?: bigint | null
  ipAddress?: string | null
  changeReason?: string | null
}

function sanitizeJsonSnapshot(data: Record<string, unknown> | null | undefined): Prisma.InputJsonValue | undefined {
  if (!data) return undefined
  return JSON.parse(
    JSON.stringify(data, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  ) as Prisma.InputJsonValue
}

/**
 * Records an immutable before/after snapshot in `inventory_item_audit_logs`.
 * Can participate in an active Prisma interactive transaction (`tx`) or run standalone.
 */
export async function recordInventoryAuditLog(
  input: RecordInventoryAuditInput,
  tx?: Prisma.TransactionClient
) {
  const client = tx ?? prisma
  const previousJson = sanitizeJsonSnapshot(input.previousData)
  const newJson = sanitizeJsonSnapshot(input.newData) ?? {}

  return client.inventoryItemAuditLog.create({
    data: {
      companyId: input.companyId,
      entityType: input.entityType,
      entityId: input.entityId.toString(),
      action: input.action,
      previousData: previousJson,
      newData: newJson,
      actorEmployeeId: input.actorEmployeeId ?? null,
      ipAddress: input.ipAddress ?? null,
      changeReason: input.changeReason ?? null,
    },
  })
}

