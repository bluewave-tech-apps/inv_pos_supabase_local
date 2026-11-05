/**
 * Inventory Item Warehouse Settings & Assignments Service
 * Feature: 006-inventory-items-tracking
 */

import { prisma } from '@/lib/db/prisma'
import {
  AssignWarehouseItemSchema,
  UpdateWarehouseCapabilitiesSchema,
  SetDefaultWarehouseSchema,
  type AssignWarehouseItemInput,
  type UpdateWarehouseCapabilitiesInput,
  type SetDefaultWarehouseInput,
} from '../schemas/inventory-warehouse.schema'
import type { InventoryItemWarehouseAssignmentDto } from '../types/inventory-warehouse.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

function mapWarehouseAssignmentDto(row: {
  id: bigint
  inventoryItemId: bigint
  warehouseId: bigint
  isDefault: boolean
  isReceivingAllowed: boolean
  isIssuingAllowed: boolean
  isTransferAllowed: boolean
  isPurchasingAllowed: boolean
  isActive: boolean
  notes: string | null
  createdAt: Date
  updatedAt: Date
  warehouse: {
    id: bigint
    warehouseCode: string
    name: string
    isCentral: boolean
    branch: {
      id: bigint
      name: string
    }
  }
}): InventoryItemWarehouseAssignmentDto {
  return {
    id: row.id.toString(),
    inventoryItemId: row.inventoryItemId.toString(),
    warehouseId: row.warehouseId.toString(),
    warehouseCode: row.warehouse.warehouseCode,
    warehouseName: row.warehouse.name,
    branchId: row.warehouse.branch.id.toString(),
    branchName: row.warehouse.branch.name,
    isCentral: row.warehouse.isCentral,
    isDefault: row.isDefault,
    isReceivingAllowed: row.isReceivingAllowed,
    isIssuingAllowed: row.isIssuingAllowed,
    isTransferAllowed: row.isTransferAllowed,
    isPurchasingAllowed: row.isPurchasingAllowed,
    isActive: row.isActive,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function getWarehouseSettingsForItem(
  companyId: bigint,
  inventoryItemId: bigint
): Promise<InventoryItemWarehouseAssignmentDto[]> {
  const rows = await prisma.inventoryItemWarehouseSetting.findMany({
    where: {
      companyId,
      inventoryItemId,
    },
    include: {
      warehouse: {
        include: {
          branch: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  })

  return rows.map(mapWarehouseAssignmentDto)
}

export async function assignWarehouseToItem(
  companyId: bigint,
  rawInput: AssignWarehouseItemInput,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemWarehouseAssignmentDto> {
  const input = AssignWarehouseItemSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const warehouseId = BigInt(input.warehouseId)

  const row = await prisma.$transaction(async (tx) => {
    // 1. Verify item exists, belongs to company, and is active
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, companyId },
    })
    if (!item) {
      throw new Error('Inventory item not found in company')
    }
    if (item.status !== 'ACTIVE' || item.isArchived) {
      throw new Error('Cannot assign warehouses to an inactive or archived inventory item')
    }

    // 2. Verify warehouse exists, belongs to company, and is active
    const warehouse = await tx.warehouse.findFirst({
      where: { id: warehouseId },
      include: {
        branch: true,
        warehouseStatus: true,
      },
    })
    if (!warehouse) {
      throw new Error('Warehouse not found')
    }
    if (warehouse.branch.companyId !== companyId) {
      throw new Error('Security violation: Warehouse belongs to another company')
    }
    if (!warehouse.branch.isActive || !warehouse.warehouseStatus.isActive) {
      throw new Error('Cannot assign inventory item to an inactive warehouse or branch')
    }

    // 3. If a targetBranchId is specified that differs from warehouse.branchId, verify approved service relationship
    if (input.targetBranchId) {
      const targetBranchId = BigInt(input.targetBranchId)
      if (targetBranchId !== warehouse.branchId) {
        const serviceRel = await tx.warehouseServiceBranch.findUnique({
          where: {
            warehouseId_branchId: {
              warehouseId,
              branchId: targetBranchId,
            },
          },
        })
        if (!serviceRel || !serviceRel.isActive || serviceRel.approvalStatus !== 'APPROVED') {
          throw new Error(
            'Warehouse does not have an approved service branch relationship for the target branch'
          )
        }
      }
    }

    // 4. If setting as default, atomically clear any previous default warehouse for this item
    if (input.isDefault) {
      await tx.inventoryItemWarehouseSetting.updateMany({
        where: {
          companyId,
          inventoryItemId,
          isDefault: true,
        },
        data: {
          isDefault: false,
        },
      })
    }

    // 5. Upsert the assignment
    const createdOrUpdated = await tx.inventoryItemWarehouseSetting.upsert({
      where: {
        inventoryItemId_warehouseId: {
          inventoryItemId,
          warehouseId,
        },
      },
      update: {
        isDefault: input.isDefault,
        isReceivingAllowed: input.isReceivingAllowed,
        isIssuingAllowed: input.isIssuingAllowed,
        isTransferAllowed: input.isTransferAllowed,
        isPurchasingAllowed: input.isPurchasingAllowed,
        isActive: true,
        notes: input.notes ?? null,
      },
      create: {
        companyId,
        inventoryItemId,
        warehouseId,
        isDefault: input.isDefault,
        isReceivingAllowed: input.isReceivingAllowed,
        isIssuingAllowed: input.isIssuingAllowed,
        isTransferAllowed: input.isTransferAllowed,
        isPurchasingAllowed: input.isPurchasingAllowed,
        isActive: true,
        notes: input.notes ?? null,
      },
      include: {
        warehouse: {
          include: {
            branch: { select: { id: true, name: true } },
          },
        },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'WarehouseSetting',
        entityId: createdOrUpdated.id,
        action: 'CREATE',
        previousData: null,
        newData: {
          inventoryItemId: inventoryItemId.toString(),
          warehouseId: warehouseId.toString(),
          isDefault: createdOrUpdated.isDefault,
          isReceivingAllowed: createdOrUpdated.isReceivingAllowed,
          isIssuingAllowed: createdOrUpdated.isIssuingAllowed,
          isTransferAllowed: createdOrUpdated.isTransferAllowed,
          isPurchasingAllowed: createdOrUpdated.isPurchasingAllowed,
        },
        actorEmployeeId,
        changeReason: `Assigned item to warehouse ${warehouse.warehouseCode}`,
      },
      tx
    )

    return createdOrUpdated
  })

  return mapWarehouseAssignmentDto(row)
}

export async function updateWarehouseCapabilities(
  companyId: bigint,
  rawInput: UpdateWarehouseCapabilitiesInput,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemWarehouseAssignmentDto> {
  const input = UpdateWarehouseCapabilitiesSchema.parse(rawInput)
  const assignmentId = BigInt(input.assignmentId)

  const row = await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItemWarehouseSetting.findFirst({
      where: { id: assignmentId, companyId },
    })
    if (!existing) {
      throw new Error('Warehouse assignment not found')
    }

    const updated = await tx.inventoryItemWarehouseSetting.update({
      where: { id: assignmentId },
      data: {
        isReceivingAllowed: input.isReceivingAllowed ?? existing.isReceivingAllowed,
        isIssuingAllowed: input.isIssuingAllowed ?? existing.isIssuingAllowed,
        isTransferAllowed: input.isTransferAllowed ?? existing.isTransferAllowed,
        isPurchasingAllowed: input.isPurchasingAllowed ?? existing.isPurchasingAllowed,
        isActive: input.isActive ?? existing.isActive,
        isDefault: input.isActive === false ? false : existing.isDefault,
        notes: input.notes !== undefined ? input.notes : existing.notes,
      },
      include: {
        warehouse: {
          include: {
            branch: { select: { id: true, name: true } },
          },
        },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'WarehouseSetting',
        entityId: updated.id,
        action: 'UPDATE',
        previousData: {
          isReceivingAllowed: existing.isReceivingAllowed,
          isIssuingAllowed: existing.isIssuingAllowed,
          isTransferAllowed: existing.isTransferAllowed,
          isPurchasingAllowed: existing.isPurchasingAllowed,
          isActive: existing.isActive,
        },
        newData: {
          isReceivingAllowed: updated.isReceivingAllowed,
          isIssuingAllowed: updated.isIssuingAllowed,
          isTransferAllowed: updated.isTransferAllowed,
          isPurchasingAllowed: updated.isPurchasingAllowed,
          isActive: updated.isActive,
        },
        actorEmployeeId,
        changeReason: 'Updated warehouse operational capabilities',
      },
      tx
    )

    return updated
  })

  return mapWarehouseAssignmentDto(row)
}

export async function setDefaultWarehouseForItem(
  companyId: bigint,
  rawInput: SetDefaultWarehouseInput,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemWarehouseAssignmentDto> {
  const input = SetDefaultWarehouseSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const warehouseId = BigInt(input.warehouseId)

  const row = await prisma.$transaction(async (tx) => {
    const target = await tx.inventoryItemWarehouseSetting.findFirst({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
      },
    })

    if (!target) {
      throw new Error('Warehouse must be assigned to the inventory item before setting as default')
    }
    if (!target.isActive) {
      throw new Error('Cannot set an inactive warehouse assignment as default')
    }

    const previousDefaults = await tx.inventoryItemWarehouseSetting.findMany({
      where: {
        companyId,
        inventoryItemId,
        isDefault: true,
      },
      select: { warehouseId: true },
    })

    // Atomically clear previous defaults first to satisfy partial unique index
    await tx.inventoryItemWarehouseSetting.updateMany({
      where: {
        companyId,
        inventoryItemId,
        isDefault: true,
      },
      data: {
        isDefault: false,
      },
    })

    const promoted = await tx.inventoryItemWarehouseSetting.update({
      where: { id: target.id },
      data: {
        isDefault: true,
      },
      include: {
        warehouse: {
          include: {
            branch: { select: { id: true, name: true } },
          },
        },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'WarehouseSetting',
        entityId: promoted.id,
        action: 'DEFAULT_SWITCH',
        previousData: {
          previousDefaultWarehouseIds: previousDefaults.map((p) => p.warehouseId.toString()),
        },
        newData: {
          defaultWarehouseId: warehouseId.toString(),
          inventoryItemId: inventoryItemId.toString(),
        },
        actorEmployeeId,
        changeReason: `Promoted warehouse ${promoted.warehouse.warehouseCode} to default`,
      },
      tx
    )

    return promoted
  })

  return mapWarehouseAssignmentDto(row)
}

export async function removeWarehouseAssignment(
  companyId: bigint,
  assignmentId: bigint,
  reason?: string,
  actorEmployeeId?: bigint | null
): Promise<{ success: boolean }> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItemWarehouseSetting.findFirst({
      where: { id: assignmentId, companyId },
    })
    if (!existing) {
      throw new Error('Warehouse assignment not found')
    }

    await tx.inventoryItemWarehouseSetting.delete({
      where: { id: assignmentId },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'WarehouseSetting',
        entityId: existing.id,
        action: 'DELETE',
        previousData: {
          inventoryItemId: existing.inventoryItemId.toString(),
          warehouseId: existing.warehouseId.toString(),
          isDefault: existing.isDefault,
        },
        newData: { deleted: true },
        actorEmployeeId,
        changeReason: reason ?? 'Removed warehouse assignment',
      },
      tx
    )
  })

  return { success: true }
}

