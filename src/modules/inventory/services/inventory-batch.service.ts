/**
 * Inventory Batch/Lot Lifecycle, Shelf-Life & Issue Governance Service
 * Feature: 006-inventory-items-tracking (US5 / T044)
 */

import { prisma } from '@/lib/db/prisma'
import {
  UpdateTrackingPolicySchema,
  CreateBatchSchema,
  UpdateBatchStatusSchema,
  ListBatchesQuerySchema,
  type UpdateTrackingPolicyInput,
  type CreateBatchInput,
  type UpdateBatchStatusInput,
  type ListBatchesQueryInput,
  type BatchStatus,
} from '../schemas/inventory-tracking.schema'
import type { TrackingPolicyDto, BatchDto } from '../types/inventory-tracking.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

function toDateStr(d: Date | null | undefined): string | null {
  if (!d) return null
  return d.toISOString().split('T')[0]
}

function computeDaysUntilExpiry(expiryDate: Date | null | undefined): number | null {
  if (!expiryDate) return null
  const now = new Date()
  now.setUTCHours(0, 0, 0, 0)
  const exp = new Date(expiryDate)
  exp.setUTCHours(0, 0, 0, 0)
  return Math.round((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
}

function mapBatchRow(row: {
  id: bigint
  inventoryItemId: bigint
  batchNumber: string
  supplierBatchNumber: string | null
  supplierId: bigint | null
  manufactureDate: Date | null
  expiryDate: Date | null
  retestDate: Date | null
  status: BatchStatus
  quarantineReason: string | null
  qualityNotes: string | null
  createdAt: Date
  updatedAt: Date
  inventoryItem: {
    inventoryCode: string
    productVariant: { variantName: string; sku: string }
  }
  createdByEmployee?: { firstName: string; lastName: string } | null
}): BatchDto {
  const daysUntilExpiry = computeDaysUntilExpiry(row.expiryDate)
  const isExpiredByDate = daysUntilExpiry !== null && daysUntilExpiry < 0
  const isIssuable =
    row.status === 'ACTIVE' && !isExpiredByDate

  return {
    id: row.id.toString(),
    inventoryItemId: row.inventoryItemId.toString(),
    inventoryCode: row.inventoryItem.inventoryCode,
    variantName: row.inventoryItem.productVariant.variantName,
    sku: row.inventoryItem.productVariant.sku,
    batchNumber: row.batchNumber,
    supplierBatchNumber: row.supplierBatchNumber,
    supplierId: row.supplierId ? row.supplierId.toString() : null,
    manufactureDate: toDateStr(row.manufactureDate),
    expiryDate: toDateStr(row.expiryDate),
    retestDate: toDateStr(row.retestDate),
    status: row.status,
    isIssuable,
    daysUntilExpiry,
    quarantineReason: row.quarantineReason,
    qualityNotes: row.qualityNotes,
    createdByEmployeeName: row.createdByEmployee
      ? `${row.createdByEmployee.firstName} ${row.createdByEmployee.lastName}`.trim()
      : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function updateTrackingPolicy(
  companyId: bigint,
  rawInput: UpdateTrackingPolicyInput,
  actorEmployeeId?: bigint | null
): Promise<TrackingPolicyDto> {
  const input = UpdateTrackingPolicySchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)

  const updated = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, companyId },
      include: { trackingPolicy: true },
    })
    if (!item) {
      throw new Error('Inventory item not found in company')
    }

    const prevPolicy = item.trackingPolicy
      ? {
          isBatchTracked: item.trackingPolicy.isBatchTracked,
          isSerialTracked: item.trackingPolicy.isSerialTracked,
          isExpiryTracked: item.trackingPolicy.isExpiryTracked,
          isMfgDateTracked: item.trackingPolicy.isMfgDateTracked,
          issueStrategy: item.trackingPolicy.issueStrategy,
          minShelfLifeDays: item.trackingPolicy.minShelfLifeDays,
          requireSupplierBatch: item.trackingPolicy.requireSupplierBatch,
        }
      : null

    const newPolicyData = {
      isBatchTracked: input.isBatchTracked,
      isSerialTracked: input.isSerialTracked,
      isExpiryTracked: input.isExpiryTracked,
      isMfgDateTracked: input.isMfgDateTracked,
      issueStrategy: input.issueStrategy,
      minShelfLifeDays: input.minShelfLifeDays,
      requireSupplierBatch: input.requireSupplierBatch,
    }

    const policyRecord = await tx.inventoryItemTrackingPolicy.upsert({
      where: { inventoryItemId },
      create: {
        inventoryItemId,
        ...newPolicyData,
      },
      update: newPolicyData,
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'TrackingPolicy',
        entityId: policyRecord.id,
        action: prevPolicy ? 'UPDATE' : 'CREATE',
        previousData: prevPolicy,
        newData: newPolicyData,
        actorEmployeeId,
        changeReason: input.changeReason ?? 'Updated tracking & shelf-life policy',
      },
      tx
    )

    return policyRecord
  })

  return {
    id: updated.id.toString(),
    inventoryItemId: updated.inventoryItemId.toString(),
    isBatchTracked: updated.isBatchTracked,
    isSerialTracked: updated.isSerialTracked,
    isExpiryTracked: updated.isExpiryTracked,
    isMfgDateTracked: updated.isMfgDateTracked,
    issueStrategy: updated.issueStrategy,
    minShelfLifeDays: updated.minShelfLifeDays,
    requireSupplierBatch: updated.requireSupplierBatch,
    updatedAt: updated.updatedAt.toISOString(),
  }
}

export async function getBatches(
  companyId: bigint,
  rawQuery?: ListBatchesQueryInput
): Promise<BatchDto[]> {
  const query = ListBatchesQuerySchema.parse(rawQuery ?? {})

  const rows = await prisma.inventoryBatch.findMany({
    where: {
      companyId,
      ...(query.inventoryItemId ? { inventoryItemId: BigInt(query.inventoryItemId) } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { batchNumber: { contains: query.search, mode: 'insensitive' } },
              { supplierBatchNumber: { contains: query.search, mode: 'insensitive' } },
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
      createdByEmployee: { select: { firstName: true, lastName: true } },
    },
    orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
  })

  return rows.map(mapBatchRow)
}

export async function createBatch(
  companyId: bigint,
  rawInput: CreateBatchInput,
  actorEmployeeId?: bigint | null
): Promise<BatchDto> {
  const input = CreateBatchSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, companyId },
      include: { trackingPolicy: true },
    })
    if (!item) {
      throw new Error('Inventory item not found in company')
    }

    if (!item.trackingPolicy?.isBatchTracked) {
      throw new Error('Batch registration is not enabled for this inventory item')
    }

    if (item.trackingPolicy.requireSupplierBatch && !input.supplierBatchNumber) {
      throw new Error('Supplier batch number is required by item tracking policy')
    }

    if (item.trackingPolicy.isExpiryTracked && !input.expiryDate) {
      throw new Error('Expiration date is required for expiry-tracked inventory items')
    }

    const existing = await tx.inventoryBatch.findUnique({
      where: {
        companyId_inventoryItemId_batchNumber: {
          companyId,
          inventoryItemId,
          batchNumber: input.batchNumber,
        },
      },
    })
    if (existing) {
      throw new Error(`Batch number '${input.batchNumber}' already exists for this item`)
    }

    const mfgDate = input.manufactureDate ? new Date(input.manufactureDate) : null
    const expDate = input.expiryDate ? new Date(input.expiryDate) : null
    const retestDate = input.retestDate ? new Date(input.retestDate) : null

    const now = new Date()
    now.setUTCHours(0, 0, 0, 0)
    const initialStatus: BatchStatus =
      expDate && expDate < now ? 'EXPIRED' : 'ACTIVE'

    const batch = await tx.inventoryBatch.create({
      data: {
        companyId,
        inventoryItemId,
        batchNumber: input.batchNumber,
        supplierBatchNumber: input.supplierBatchNumber ?? null,
        supplierId: input.supplierId ? BigInt(input.supplierId) : null,
        manufactureDate: mfgDate,
        expiryDate: expDate,
        retestDate,
        status: initialStatus,
        qualityNotes: input.qualityNotes ?? null,
        createdByEmployeeId: actorEmployeeId ?? null,
      },
      include: {
        inventoryItem: {
          select: {
            inventoryCode: true,
            productVariant: { select: { variantName: true, sku: true } },
          },
        },
        createdByEmployee: { select: { firstName: true, lastName: true } },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'Batch',
        entityId: batch.id,
        action: 'CREATE',
        previousData: null,
        newData: {
          inventoryItemId: inventoryItemId.toString(),
          batchNumber: batch.batchNumber,
          expiryDate: toDateStr(batch.expiryDate),
          status: batch.status,
        },
        actorEmployeeId,
        changeReason: `Registered batch ${batch.batchNumber}`,
      },
      tx
    )

    return batch
  })

  return mapBatchRow(created)
}

export async function updateBatchStatus(
  companyId: bigint,
  rawInput: UpdateBatchStatusInput,
  actorEmployeeId?: bigint | null
): Promise<BatchDto> {
  const input = UpdateBatchStatusSchema.parse(rawInput)
  const batchId = BigInt(input.batchId)

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryBatch.findFirst({
      where: { id: batchId, companyId },
    })
    if (!existing) {
      throw new Error('Batch not found in company')
    }

    const record = await tx.inventoryBatch.update({
      where: { id: batchId },
      data: {
        status: input.status,
        quarantineReason:
          input.quarantineReason !== undefined ? input.quarantineReason : existing.quarantineReason,
        qualityNotes:
          input.qualityNotes !== undefined ? input.qualityNotes : existing.qualityNotes,
      },
      include: {
        inventoryItem: {
          select: {
            inventoryCode: true,
            productVariant: { select: { variantName: true, sku: true } },
          },
        },
        createdByEmployee: { select: { firstName: true, lastName: true } },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'Batch',
        entityId: record.id,
        action: 'STATUS_CHANGE',
        previousData: {
          status: existing.status,
          quarantineReason: existing.quarantineReason,
        },
        newData: {
          status: record.status,
          quarantineReason: record.quarantineReason,
        },
        actorEmployeeId,
        changeReason: input.quarantineReason ?? `Batch status changed to ${record.status}`,
      },
      tx
    )

    return record
  })

  return mapBatchRow(updated)
}

/**
 * Returns only ACTIVE, non-expired batches ordered by the item's configured issue strategy
 * (FEFO -> earliest expiryDate first; LIFO -> newest createdAt first; FIFO -> oldest createdAt first).
 * Explicitly excludes EXPIRED, RECALLED, and QUARANTINED batches.
 */
export async function getAvailableBatchesForIssue(
  companyId: bigint,
  inventoryItemId: bigint
): Promise<BatchDto[]> {
  const item = await prisma.inventoryItem.findFirst({
    where: { id: inventoryItemId, companyId },
    include: { trackingPolicy: true },
  })
  if (!item) {
    throw new Error('Inventory item not found in company')
  }

  const strategy = item.trackingPolicy?.issueStrategy ?? 'FIFO'
  const minShelfLifeDays = item.trackingPolicy?.minShelfLifeDays ?? 0

  const minAllowedExpiry = new Date()
  minAllowedExpiry.setUTCHours(0, 0, 0, 0)
  if (minShelfLifeDays > 0) {
    minAllowedExpiry.setUTCDate(minAllowedExpiry.getUTCDate() + minShelfLifeDays)
  }

  const orderBy =
    strategy === 'FEFO'
      ? [{ expiryDate: 'asc' as const }, { id: 'asc' as const }]
      : strategy === 'LIFO'
        ? [{ createdAt: 'desc' as const }, { id: 'desc' as const }]
        : [{ createdAt: 'asc' as const }, { id: 'asc' as const }]

  const rows = await prisma.inventoryBatch.findMany({
    where: {
      companyId,
      inventoryItemId,
      status: 'ACTIVE',
      OR: [{ expiryDate: null }, { expiryDate: { gte: minAllowedExpiry } }],
    },
    include: {
      inventoryItem: {
        select: {
          inventoryCode: true,
          productVariant: { select: { variantName: true, sku: true } },
        },
      },
      createdByEmployee: { select: { firstName: true, lastName: true } },
    },
    orderBy,
  })

  return rows.map(mapBatchRow)
}

