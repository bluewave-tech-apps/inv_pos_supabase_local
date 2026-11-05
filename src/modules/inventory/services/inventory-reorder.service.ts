/**
 * Inventory Reorder Policy Governance & Sub-20ms Resolution Service
 * Feature: 006-inventory-items-tracking
 */

import { prisma } from '@/lib/db/prisma'
import {
  SaveReorderPolicySchema,
  ResolveReorderPolicyInputSchema,
  type SaveReorderPolicyInput,
  type ResolveReorderPolicyInput,
} from '../schemas/inventory-reorder.schema'
import type {
  ReorderPolicyDto,
  ResolvedReorderPolicyDto,
  ReorderPolicyHistoryEntryDto,
} from '../types/inventory-reorder.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

function toNum(val: unknown): number {
  if (val === null || val === undefined) return 0
  return Number(val)
}

export async function getReorderPoliciesForItem(
  companyId: bigint,
  inventoryItemId: bigint
): Promise<ReorderPolicyDto[]> {
  const rows = await prisma.inventoryReorderPolicy.findMany({
    where: {
      companyId,
      inventoryItemId,
      isActive: true,
    },
    include: {
      warehouse: { select: { id: true, warehouseCode: true, name: true } },
    },
    orderBy: [{ warehouseId: 'asc' }, { createdAt: 'asc' }],
  })

  return rows.map((row) => ({
    id: row.id.toString(),
    inventoryItemId: row.inventoryItemId.toString(),
    warehouseId: row.warehouseId ? row.warehouseId.toString() : null,
    warehouseCode: row.warehouse?.warehouseCode ?? null,
    warehouseName: row.warehouse?.name ?? null,
    planningMethod: row.planningMethod,
    minStock: toNum(row.minStock),
    safetyStock: toNum(row.safetyStock),
    reorderPoint: toNum(row.reorderPoint),
    maxStock: toNum(row.maxStock),
    reorderQuantity: toNum(row.reorderQuantity),
    leadTimeDays: row.leadTimeDays,
    averageDailyDemand: toNum(row.averageDailyDemand),
    preferredSupplierId: row.preferredSupplierId ? row.preferredSupplierId.toString() : null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }))
}

/**
 * Deterministic sub-20ms hierarchical resolution:
 * Warehouse Override > Company Default > UNCONFIGURED
 */
export async function resolveEffectiveReorderPolicy(
  companyId: bigint,
  rawInput: ResolveReorderPolicyInput
): Promise<ResolvedReorderPolicyDto> {
  const input = ResolveReorderPolicyInputSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const warehouseId = BigInt(input.warehouseId)

  // Single indexed query fetching both candidate policies (warehouse override + company default)
  const candidates = await prisma.inventoryReorderPolicy.findMany({
    where: {
      companyId,
      inventoryItemId,
      isActive: true,
      OR: [{ warehouseId }, { warehouseId: null }],
    },
  })

  const warehouseOverride = candidates.find((c) => c.warehouseId === warehouseId)
  const companyDefault = candidates.find((c) => c.warehouseId === null)
  const effective = warehouseOverride ?? companyDefault

  if (!effective) {
    return {
      inventoryItemId: input.inventoryItemId,
      warehouseId: input.warehouseId,
      resolutionOrigin: 'UNCONFIGURED',
      policyId: null,
      planningMethod: null,
      minStock: null,
      safetyStock: null,
      reorderPoint: null,
      maxStock: null,
      reorderQuantity: null,
      leadTimeDays: null,
      averageDailyDemand: null,
      dynamicSuggestedReorderPoint: null,
      preferredSupplierId: null,
      isConfigured: false,
    }
  }

  const safetyStock = toNum(effective.safetyStock)
  const avgDailyDemand = toNum(effective.averageDailyDemand)
  const leadTimeDays = effective.leadTimeDays
  // Edge case: zero-demand items default to pure safety stock without divide-by-zero errors
  const dynamicSuggestedReorderPoint =
    avgDailyDemand > 0 ? Number((avgDailyDemand * leadTimeDays + safetyStock).toFixed(4)) : safetyStock

  return {
    inventoryItemId: input.inventoryItemId,
    warehouseId: input.warehouseId,
    resolutionOrigin: warehouseOverride ? 'WAREHOUSE_OVERRIDE' : 'COMPANY_DEFAULT',
    policyId: effective.id.toString(),
    planningMethod: effective.planningMethod,
    minStock: toNum(effective.minStock),
    safetyStock,
    reorderPoint: toNum(effective.reorderPoint),
    maxStock: toNum(effective.maxStock),
    reorderQuantity: toNum(effective.reorderQuantity),
    leadTimeDays,
    averageDailyDemand: avgDailyDemand,
    dynamicSuggestedReorderPoint,
    preferredSupplierId: effective.preferredSupplierId
      ? effective.preferredSupplierId.toString()
      : null,
    isConfigured: true,
  }
}

export async function upsertReorderPolicy(
  companyId: bigint,
  rawInput: SaveReorderPolicyInput,
  actorEmployeeId?: bigint | null
): Promise<ReorderPolicyDto> {
  const input = SaveReorderPolicySchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const warehouseId = input.warehouseId ? BigInt(input.warehouseId) : null
  const preferredSupplierId = input.preferredSupplierId ? BigInt(input.preferredSupplierId) : null

  const saved = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, companyId },
    })
    if (!item) {
      throw new Error('Inventory item not found in company')
    }

    if (warehouseId !== null) {
      const wh = await tx.warehouse.findFirst({
        where: { id: warehouseId, branch: { companyId } },
      })
      if (!wh) {
        throw new Error('Warehouse not found in company')
      }
    }

    const existing = await tx.inventoryReorderPolicy.findFirst({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
        isActive: true,
      },
    })

    const newSnapshot = {
      planningMethod: input.planningMethod,
      minStock: input.minStock,
      safetyStock: input.safetyStock,
      reorderPoint: input.reorderPoint,
      maxStock: input.maxStock,
      reorderQuantity: input.reorderQuantity,
      leadTimeDays: input.leadTimeDays,
      averageDailyDemand: input.averageDailyDemand,
      preferredSupplierId: input.preferredSupplierId ?? null,
    }

    let policyRecord
    let changeType: string
    let prevSnapshot: Record<string, unknown> | null = null

    if (existing) {
      changeType = 'UPDATED'
      prevSnapshot = {
        planningMethod: existing.planningMethod,
        minStock: toNum(existing.minStock),
        safetyStock: toNum(existing.safetyStock),
        reorderPoint: toNum(existing.reorderPoint),
        maxStock: toNum(existing.maxStock),
        reorderQuantity: toNum(existing.reorderQuantity),
        leadTimeDays: existing.leadTimeDays,
        averageDailyDemand: toNum(existing.averageDailyDemand),
        preferredSupplierId: existing.preferredSupplierId
          ? existing.preferredSupplierId.toString()
          : null,
      }

      policyRecord = await tx.inventoryReorderPolicy.update({
        where: { id: existing.id },
        data: {
          planningMethod: input.planningMethod,
          minStock: input.minStock,
          safetyStock: input.safetyStock,
          reorderPoint: input.reorderPoint,
          maxStock: input.maxStock,
          reorderQuantity: input.reorderQuantity,
          leadTimeDays: input.leadTimeDays,
          averageDailyDemand: input.averageDailyDemand,
          preferredSupplierId,
        },
        include: {
          warehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      })
    } else {
      changeType = 'CREATED'
      policyRecord = await tx.inventoryReorderPolicy.create({
        data: {
          companyId,
          inventoryItemId,
          warehouseId,
          planningMethod: input.planningMethod,
          minStock: input.minStock,
          safetyStock: input.safetyStock,
          reorderPoint: input.reorderPoint,
          maxStock: input.maxStock,
          reorderQuantity: input.reorderQuantity,
          leadTimeDays: input.leadTimeDays,
          averageDailyDemand: input.averageDailyDemand,
          preferredSupplierId,
          isActive: true,
        },
        include: {
          warehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      })
    }

    // Write immutable reorder policy history entry
    await tx.inventoryReorderPolicyHistory.create({
      data: {
        policyId: policyRecord.id,
        companyId,
        inventoryItemId,
        warehouseId,
        changeType,
        previousValues: prevSnapshot ? (prevSnapshot as object) : undefined,
        newValues: newSnapshot as object,
        changedByEmployeeId: actorEmployeeId ?? null,
        changeReason: input.changeReason ?? `${changeType} reorder policy`,
      },
    })

    // Write master audit log entry
    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'ReorderPolicy',
        entityId: policyRecord.id,
        action: existing ? 'UPDATE' : 'CREATE',
        previousData: prevSnapshot,
        newData: newSnapshot,
        actorEmployeeId,
        changeReason: input.changeReason ?? `${changeType} reorder policy`,
      },
      tx
    )

    return policyRecord
  })

  return {
    id: saved.id.toString(),
    inventoryItemId: saved.inventoryItemId.toString(),
    warehouseId: saved.warehouseId ? saved.warehouseId.toString() : null,
    warehouseCode: saved.warehouse?.warehouseCode ?? null,
    warehouseName: saved.warehouse?.name ?? null,
    planningMethod: saved.planningMethod,
    minStock: toNum(saved.minStock),
    safetyStock: toNum(saved.safetyStock),
    reorderPoint: toNum(saved.reorderPoint),
    maxStock: toNum(saved.maxStock),
    reorderQuantity: toNum(saved.reorderQuantity),
    leadTimeDays: saved.leadTimeDays,
    averageDailyDemand: toNum(saved.averageDailyDemand),
    preferredSupplierId: saved.preferredSupplierId ? saved.preferredSupplierId.toString() : null,
    isActive: saved.isActive,
    createdAt: saved.createdAt.toISOString(),
    updatedAt: saved.updatedAt.toISOString(),
  }
}

export async function deactivateReorderPolicy(
  companyId: bigint,
  policyId: bigint,
  changeReason?: string,
  actorEmployeeId?: bigint | null
): Promise<{ success: boolean }> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryReorderPolicy.findFirst({
      where: { id: policyId, companyId },
    })
    if (!existing) {
      throw new Error('Reorder policy not found')
    }

    await tx.inventoryReorderPolicy.update({
      where: { id: policyId },
      data: { isActive: false },
    })

    await tx.inventoryReorderPolicyHistory.create({
      data: {
        policyId: existing.id,
        companyId,
        inventoryItemId: existing.inventoryItemId,
        warehouseId: existing.warehouseId,
        changeType: 'DEACTIVATED',
        previousValues: {
          isActive: true,
          minStock: toNum(existing.minStock),
          reorderPoint: toNum(existing.reorderPoint),
          maxStock: toNum(existing.maxStock),
        },
        newValues: { isActive: false },
        changedByEmployeeId: actorEmployeeId ?? null,
        changeReason: changeReason ?? 'Deactivated reorder policy',
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'ReorderPolicy',
        entityId: existing.id,
        action: 'STATUS_CHANGE',
        previousData: { isActive: true },
        newData: { isActive: false },
        actorEmployeeId,
        changeReason: changeReason ?? 'Deactivated reorder policy',
      },
      tx
    )
  })

  return { success: true }
}

export async function getReorderPolicyHistoryForItem(
  companyId: bigint,
  inventoryItemId: bigint
): Promise<ReorderPolicyHistoryEntryDto[]> {
  const rows = await prisma.inventoryReorderPolicyHistory.findMany({
    where: { companyId, inventoryItemId },
    include: {
      warehouse: { select: { name: true } },
      changedByEmployee: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  return rows.map((r) => ({
    id: r.id.toString(),
    policyId: r.policyId.toString(),
    inventoryItemId: r.inventoryItemId.toString(),
    warehouseId: r.warehouseId ? r.warehouseId.toString() : null,
    warehouseName: r.warehouse?.name ?? 'Company Default',
    changeType: r.changeType,
    previousValues: (r.previousValues as Record<string, unknown> | null) ?? null,
    newValues: (r.newValues as Record<string, unknown>) ?? {},
    changedByEmployeeName: r.changedByEmployee
      ? `${r.changedByEmployee.firstName} ${r.changedByEmployee.lastName}`.trim()
      : null,
    changeReason: r.changeReason,
    createdAt: r.createdAt.toISOString(),
  }))
}

