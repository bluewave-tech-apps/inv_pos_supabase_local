/**
 * Serial Number Registration, Enterprise-Wide Uniqueness & Lifecycle Service
 * Feature: 006-inventory-items-tracking (US6 / T052)
 */

import { prisma } from '@/lib/db/prisma'
import {
  RegisterSerialNumbersSchema,
  TransitionSerialStatusSchema,
  ListSerialNumbersQuerySchema,
  LookupSerialInputSchema,
  type RegisterSerialNumbersInput,
  type TransitionSerialStatusInput,
  type ListSerialNumbersQueryInput,
  type SerialNumberStatus,
} from '../schemas/inventory-serial.schema'
import type { SerialNumberDto } from '../types/inventory-serial.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

function toDateStr(d: Date | null | undefined): string | null {
  if (!d) return null
  return d.toISOString().split('T')[0]
}

const ALLOWED_SERIAL_TRANSITIONS: Record<SerialNumberStatus, SerialNumberStatus[]> = {
  REGISTERED: ['IN_STOCK', 'DEFECTIVE'],
  IN_STOCK: ['RESERVED', 'ISSUED', 'DEFECTIVE'],
  RESERVED: ['IN_STOCK', 'ISSUED', 'DEFECTIVE'],
  ISSUED: ['RETURNED', 'DEFECTIVE'],
  RETURNED: ['IN_STOCK', 'DEFECTIVE'],
  DEFECTIVE: ['IN_STOCK'],
}

function mapSerialRow(row: {
  id: bigint
  inventoryItemId: bigint
  batchId: bigint | null
  serialNumber: string
  status: SerialNumberStatus
  registeredAt: Date
  issuedAt: Date | null
  issuedToOrderReference: string | null
  warrantyStartDate: Date | null
  warrantyEndDate: Date | null
  notes: string | null
  createdAt: Date
  updatedAt: Date
  inventoryItem: {
    inventoryCode: string
    productVariant: { variantName: string; sku: string }
  }
  batch?: { batchNumber: string } | null
  lastScannedByEmployee?: { firstName: string; lastName: string } | null
}): SerialNumberDto {
  return {
    id: row.id.toString(),
    inventoryItemId: row.inventoryItemId.toString(),
    inventoryCode: row.inventoryItem.inventoryCode,
    variantName: row.inventoryItem.productVariant.variantName,
    sku: row.inventoryItem.productVariant.sku,
    batchId: row.batchId ? row.batchId.toString() : null,
    batchNumber: row.batch?.batchNumber ?? null,
    serialNumber: row.serialNumber,
    status: row.status,
    isAvailableForIssue: row.status === 'IN_STOCK',
    registeredAt: row.registeredAt.toISOString(),
    issuedAt: row.issuedAt ? row.issuedAt.toISOString() : null,
    issuedToOrderReference: row.issuedToOrderReference,
    warrantyStartDate: toDateStr(row.warrantyStartDate),
    warrantyEndDate: toDateStr(row.warrantyEndDate),
    notes: row.notes,
    lastScannedByEmployeeName: row.lastScannedByEmployee
      ? `${row.lastScannedByEmployee.firstName} ${row.lastScannedByEmployee.lastName}`.trim()
      : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function getSerialNumbers(
  companyId: bigint,
  rawQuery?: ListSerialNumbersQueryInput
): Promise<SerialNumberDto[]> {
  const query = ListSerialNumbersQuerySchema.parse(rawQuery ?? {})

  const rows = await prisma.inventorySerialNumber.findMany({
    where: {
      companyId,
      ...(query.inventoryItemId ? { inventoryItemId: BigInt(query.inventoryItemId) } : {}),
      ...(query.batchId ? { batchId: BigInt(query.batchId) } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { serialNumber: { contains: query.search, mode: 'insensitive' } },
              { issuedToOrderReference: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      inventoryItem: {
        select: {
          inventoryCode: true,
          productVariant: { select: { variantName: true, sku: true } },
        },
      },
      batch: { select: { batchNumber: true } },
      lastScannedByEmployee: { select: { firstName: true, lastName: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  })

  return rows.map(mapSerialRow)
}

export async function registerSerialNumbers(
  companyId: bigint,
  rawInput: RegisterSerialNumbersInput,
  actorEmployeeId?: bigint | null
): Promise<SerialNumberDto[]> {
  const input = RegisterSerialNumbersSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const batchId = input.batchId ? BigInt(input.batchId) : null

  // Deduplicate check inside payload
  const normalizedSerials = input.serialNumbers.map((s) => s.trim())
  const uniqueSet = new Set(normalizedSerials)
  if (uniqueSet.size !== normalizedSerials.length) {
    throw new Error('Duplicate serial numbers detected within the registration payload')
  }

  const createdRows = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, companyId },
      include: { trackingPolicy: true },
    })
    if (!item) {
      throw new Error('Inventory item not found in company')
    }

    if (!item.trackingPolicy?.isSerialTracked) {
      throw new Error('Serial number tracking is not enabled for this inventory item')
    }

    if (batchId !== null) {
      const batch = await tx.inventoryBatch.findFirst({
        where: { id: batchId, companyId },
      })
      if (!batch) {
        throw new Error('Batch not found in company')
      }
      if (batch.inventoryItemId !== inventoryItemId) {
        throw new Error('Batch does not belong to the specified inventory item')
      }
    }

    // Company-wide uniqueness check across all variants/items
    const existingConflicts = await tx.inventorySerialNumber.findMany({
      where: {
        companyId,
        serialNumber: { in: normalizedSerials },
      },
      select: { serialNumber: true, inventoryItemId: true },
    })

    if (existingConflicts.length > 0) {
      const dupList = existingConflicts.map((c) => c.serialNumber).join(', ')
      throw new Error(
        `Serial number already registered in company (enterprise-wide uniqueness violation): ${dupList}`
      )
    }

    const warrantyStart = input.warrantyStartDate ? new Date(input.warrantyStartDate) : null
    const warrantyEnd = input.warrantyEndDate ? new Date(input.warrantyEndDate) : null
    const initialStatus = input.initialStatus ?? 'REGISTERED'

    const results = []
    for (const sn of normalizedSerials) {
      const created = await tx.inventorySerialNumber.create({
        data: {
          companyId,
          inventoryItemId,
          batchId,
          serialNumber: sn,
          status: initialStatus,
          warrantyStartDate: warrantyStart,
          warrantyEndDate: warrantyEnd,
          notes: input.notes ?? null,
          lastScannedByEmployeeId: actorEmployeeId ?? null,
        },
        include: {
          inventoryItem: {
            select: {
              inventoryCode: true,
              productVariant: { select: { variantName: true, sku: true } },
            },
          },
          batch: { select: { batchNumber: true } },
          lastScannedByEmployee: { select: { firstName: true, lastName: true } },
        },
      })
      results.push(created)
    }

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'SerialNumber',
        entityId: results[0].id,
        action: 'CREATE',
        previousData: null,
        newData: {
          inventoryItemId: inventoryItemId.toString(),
          batchId: batchId?.toString() ?? null,
          count: normalizedSerials.length,
          serialNumbers: normalizedSerials,
          initialStatus,
        },
        actorEmployeeId,
        changeReason: `Registered ${normalizedSerials.length} serial number(s)`,
      },
      tx
    )

    return results
  })

  return createdRows.map(mapSerialRow)
}

export async function transitionSerialStatus(
  companyId: bigint,
  rawInput: TransitionSerialStatusInput,
  actorEmployeeId?: bigint | null
): Promise<SerialNumberDto> {
  const input = TransitionSerialStatusSchema.parse(rawInput)
  const serialNumberId = BigInt(input.serialNumberId)

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.inventorySerialNumber.findFirst({
      where: { id: serialNumberId, companyId },
    })
    if (!existing) {
      throw new Error('Serial number not found in company')
    }

    if (existing.status === input.targetStatus) {
      throw new Error(`Serial number '${existing.serialNumber}' is already in ${existing.status} state`)
    }

    const allowedNext = ALLOWED_SERIAL_TRANSITIONS[existing.status] ?? []
    if (!allowedNext.includes(input.targetStatus)) {
      throw new Error(
        `Invalid serial lifecycle transition from ${existing.status} to ${input.targetStatus}`
      )
    }

    const now = new Date()
    const record = await tx.inventorySerialNumber.update({
      where: { id: serialNumberId },
      data: {
        status: input.targetStatus,
        issuedAt: input.targetStatus === 'ISSUED' ? now : existing.issuedAt,
        issuedToOrderReference:
          input.issuedToOrderReference !== undefined
            ? input.issuedToOrderReference
            : existing.issuedToOrderReference,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        lastScannedByEmployeeId: actorEmployeeId ?? existing.lastScannedByEmployeeId,
      },
      include: {
        inventoryItem: {
          select: {
            inventoryCode: true,
            productVariant: { select: { variantName: true, sku: true } },
          },
        },
        batch: { select: { batchNumber: true } },
        lastScannedByEmployee: { select: { firstName: true, lastName: true } },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'SerialNumber',
        entityId: record.id,
        action: 'STATUS_CHANGE',
        previousData: {
          serialNumber: existing.serialNumber,
          status: existing.status,
        },
        newData: {
          serialNumber: record.serialNumber,
          status: record.status,
          issuedToOrderReference: record.issuedToOrderReference,
        },
        actorEmployeeId,
        changeReason:
          input.notes ?? `Serial ${record.serialNumber} transitioned ${existing.status} -> ${record.status}`,
      },
      tx
    )

    return record
  })

  return mapSerialRow(updated)
}

export async function lookupSerialNumber(
  companyId: bigint,
  rawSerial: string
): Promise<SerialNumberDto | null> {
  const { serialNumber } = LookupSerialInputSchema.parse({ serialNumber: rawSerial })

  const row = await prisma.inventorySerialNumber.findUnique({
    where: {
      companyId_serialNumber: {
        companyId,
        serialNumber: serialNumber.trim(),
      },
    },
    include: {
      inventoryItem: {
        select: {
          inventoryCode: true,
          productVariant: { select: { variantName: true, sku: true } },
        },
      },
      batch: { select: { batchNumber: true } },
      lastScannedByEmployee: { select: { firstName: true, lastName: true } },
    },
  })

  return row ? mapSerialRow(row) : null
}

