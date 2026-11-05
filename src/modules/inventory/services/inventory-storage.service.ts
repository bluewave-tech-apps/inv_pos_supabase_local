/**
 * Inventory Storage Constraints & 3-Tier Hierarchy Resolution Service
 * Feature: 006-inventory-items-tracking (US4 / T037)
 */

import { prisma } from '@/lib/db/prisma'
import {
  SaveStorageConstraintSchema,
  ResolveStorageConstraintsInputSchema,
  type SaveStorageConstraintInput,
  type ResolveStorageConstraintsInput,
  type StorageConstraintScope,
} from '../schemas/inventory-storage.schema'
import type {
  StorageConstraintDto,
  ResolvedStorageConstraintsDto,
} from '../types/inventory-storage.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

function toNumOrNull(val: unknown): number | null {
  if (val === null || val === undefined) return null
  return Number(val)
}

function mapConstraintRow(row: {
  id: bigint
  inventoryItemId: bigint
  warehouseId: bigint | null
  locationId: bigint | null
  scope: StorageConstraintScope
  minStorageQty: unknown
  maxStorageQty: unknown
  maxWeight: unknown
  maxStackHeight: number | null
  minTemperature: unknown
  maxTemperature: unknown
  minHumidity: unknown
  maxHumidity: unknown
  specialHandlingNotes: string | null
  createdAt: Date
  updatedAt: Date
  warehouse?: { warehouseCode: string; name: string } | null
  location?: { locationCode: string; name: string | null } | null
}): StorageConstraintDto {
  return {
    id: row.id.toString(),
    inventoryItemId: row.inventoryItemId.toString(),
    warehouseId: row.warehouseId ? row.warehouseId.toString() : null,
    warehouseCode: row.warehouse?.warehouseCode ?? null,
    warehouseName: row.warehouse?.name ?? null,
    locationId: row.locationId ? row.locationId.toString() : null,
    locationCode: row.location?.locationCode ?? null,
    locationName: row.location?.name ?? null,
    scope: row.scope,
    minStorageQty: toNumOrNull(row.minStorageQty),
    maxStorageQty: toNumOrNull(row.maxStorageQty),
    maxWeight: toNumOrNull(row.maxWeight),
    maxStackHeight: row.maxStackHeight ?? null,
    minTemperature: toNumOrNull(row.minTemperature),
    maxTemperature: toNumOrNull(row.maxTemperature),
    minHumidity: toNumOrNull(row.minHumidity),
    maxHumidity: toNumOrNull(row.maxHumidity),
    specialHandlingNotes: row.specialHandlingNotes ?? null,
    isActive: true,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function getStorageConstraintsForItem(
  companyId: bigint,
  inventoryItemId: bigint
): Promise<StorageConstraintDto[]> {
  const rows = await prisma.inventoryItemStorageConstraint.findMany({
    where: {
      companyId,
      inventoryItemId,
    },
    include: {
      warehouse: { select: { warehouseCode: true, name: true } },
      location: { select: { locationCode: true, name: true } },
    },
    orderBy: [{ warehouseId: 'asc' }, { locationId: 'asc' }, { createdAt: 'asc' }],
  })

  return rows.map(mapConstraintRow)
}

/**
 * 3-Tier Storage & Environmental Constraint Resolution:
 * LOCATION_OVERRIDE > WAREHOUSE_OVERRIDE > ITEM_DEFAULT
 */
export async function resolveEffectiveStorageConstraints(
  companyId: bigint,
  rawInput: ResolveStorageConstraintsInput
): Promise<ResolvedStorageConstraintsDto> {
  const input = ResolveStorageConstraintsInputSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const warehouseId = BigInt(input.warehouseId)
  const locationId = input.locationId ? BigInt(input.locationId) : null

  const candidates = await prisma.inventoryItemStorageConstraint.findMany({
    where: {
      companyId,
      inventoryItemId,
      OR: [
        { warehouseId: null, locationId: null },
        { warehouseId, locationId: null },
        ...(locationId ? [{ warehouseId, locationId }] : []),
      ],
    },
  })

  const itemDefault = candidates.find((c) => c.warehouseId === null && c.locationId === null)
  const warehouseOverride = candidates.find(
    (c) => c.warehouseId === warehouseId && c.locationId === null
  )
  const locationOverride = locationId
    ? candidates.find((c) => c.warehouseId === warehouseId && c.locationId === locationId)
    : undefined

  const effectiveScope: StorageConstraintScope = locationOverride
    ? 'LOCATION_OVERRIDE'
    : warehouseOverride
      ? 'WAREHOUSE_OVERRIDE'
      : 'ITEM_DEFAULT'

  // Resolve field-by-field with 3-tier precedence so partial overrides inherit unspecified parameters
  const tiers = [locationOverride, warehouseOverride, itemDefault].filter(
    (t): t is NonNullable<typeof itemDefault> => Boolean(t)
  )

  const pickNum = (
    getter: (row: NonNullable<typeof itemDefault>) => unknown
  ): { val: number | null; origin: StorageConstraintScope | null } => {
    for (const tier of tiers) {
      const v = toNumOrNull(getter(tier))
      if (v !== null) {
        return { val: v, origin: tier.scope }
      }
    }
    return { val: null, origin: null }
  }

  const pickInt = (
    getter: (row: NonNullable<typeof itemDefault>) => number | null
  ): { val: number | null; origin: StorageConstraintScope | null } => {
    for (const tier of tiers) {
      const v = getter(tier)
      if (v !== null && v !== undefined) {
        return { val: v, origin: tier.scope }
      }
    }
    return { val: null, origin: null }
  }

  const pickStr = (
    getter: (row: NonNullable<typeof itemDefault>) => string | null
  ): string | null => {
    for (const tier of tiers) {
      const v = getter(tier)
      if (v !== null && v !== undefined && v.trim().length > 0) {
        return v
      }
    }
    return null
  }

  const minStorageQty = pickNum((r) => r.minStorageQty)
  const maxStorageQty = pickNum((r) => r.maxStorageQty)
  const maxWeight = pickNum((r) => r.maxWeight)
  const maxStackHeight = pickInt((r) => r.maxStackHeight)
  const minTemperature = pickNum((r) => r.minTemperature)
  const maxTemperature = pickNum((r) => r.maxTemperature)
  const minHumidity = pickNum((r) => r.minHumidity)
  const maxHumidity = pickNum((r) => r.maxHumidity)
  const specialHandlingNotes = pickStr((r) => r.specialHandlingNotes)

  return {
    inventoryItemId: input.inventoryItemId,
    warehouseId: input.warehouseId,
    locationId: input.locationId ?? null,
    effectiveScope,
    minStorageQty: minStorageQty.val,
    maxStorageQty: maxStorageQty.val,
    maxWeight: maxWeight.val,
    maxStackHeight: maxStackHeight.val,
    minTemperature: minTemperature.val,
    maxTemperature: maxTemperature.val,
    minHumidity: minHumidity.val,
    maxHumidity: maxHumidity.val,
    specialHandlingNotes,
    appliedRulesOrigins: {
      temperatureOrigin: minTemperature.origin ?? maxTemperature.origin ?? null,
      humidityOrigin: minHumidity.origin ?? maxHumidity.origin ?? null,
      weightOrigin: maxWeight.origin ?? null,
      stackOrigin: maxStackHeight.origin ?? null,
    },
  }
}

export async function upsertStorageConstraint(
  companyId: bigint,
  rawInput: SaveStorageConstraintInput,
  actorEmployeeId?: bigint | null
): Promise<StorageConstraintDto> {
  const input = SaveStorageConstraintSchema.parse(rawInput)
  const inventoryItemId = BigInt(input.inventoryItemId)
  const warehouseId = input.warehouseId ? BigInt(input.warehouseId) : null
  const locationId = input.locationId ? BigInt(input.locationId) : null

  const scope: StorageConstraintScope = locationId
    ? 'LOCATION_OVERRIDE'
    : warehouseId
      ? 'WAREHOUSE_OVERRIDE'
      : 'ITEM_DEFAULT'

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

    if (locationId !== null) {
      if (warehouseId === null) {
        throw new Error('Location override requires a parent warehouse ID')
      }
      const loc = await tx.warehouseLocation.findFirst({
        where: { id: locationId },
      })
      if (!loc) {
        throw new Error('Storage location not found')
      }
      if (loc.warehouseId !== warehouseId) {
        throw new Error('Location does not belong to the specified warehouse')
      }
    }

    const existing = await tx.inventoryItemStorageConstraint.findFirst({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
        locationId,
      },
    })

    const dataPayload = {
      scope,
      minStorageQty: input.minStorageQty ?? null,
      maxStorageQty: input.maxStorageQty ?? null,
      maxWeight: input.maxWeight ?? null,
      maxStackHeight: input.maxStackHeight ?? null,
      minTemperature: input.minTemperature ?? null,
      maxTemperature: input.maxTemperature ?? null,
      minHumidity: input.minHumidity ?? null,
      maxHumidity: input.maxHumidity ?? null,
      specialHandlingNotes: input.specialHandlingNotes ?? null,
    }

    let record
    let prevData: Record<string, unknown> | null = null

    if (existing) {
      prevData = {
        scope: existing.scope,
        minStorageQty: toNumOrNull(existing.minStorageQty),
        maxStorageQty: toNumOrNull(existing.maxStorageQty),
        maxWeight: toNumOrNull(existing.maxWeight),
        maxStackHeight: existing.maxStackHeight,
        minTemperature: toNumOrNull(existing.minTemperature),
        maxTemperature: toNumOrNull(existing.maxTemperature),
        minHumidity: toNumOrNull(existing.minHumidity),
        maxHumidity: toNumOrNull(existing.maxHumidity),
        specialHandlingNotes: existing.specialHandlingNotes,
      }

      record = await tx.inventoryItemStorageConstraint.update({
        where: { id: existing.id },
        data: dataPayload,
        include: {
          warehouse: { select: { warehouseCode: true, name: true } },
          location: { select: { locationCode: true, name: true } },
        },
      })
    } else {
      record = await tx.inventoryItemStorageConstraint.create({
        data: {
          companyId,
          inventoryItemId,
          warehouseId,
          locationId,
          ...dataPayload,
        },
        include: {
          warehouse: { select: { warehouseCode: true, name: true } },
          location: { select: { locationCode: true, name: true } },
        },
      })
    }

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'StorageConstraint',
        entityId: record.id,
        action: existing ? 'UPDATE' : 'CREATE',
        previousData: prevData,
        newData: dataPayload,
        actorEmployeeId,
        changeReason: `${existing ? 'Updated' : 'Created'} ${scope} storage constraint`,
      },
      tx
    )

    return record
  })

  return mapConstraintRow(saved)
}

export async function deleteStorageConstraint(
  companyId: bigint,
  constraintId: bigint,
  changeReason?: string,
  actorEmployeeId?: bigint | null
): Promise<{ success: boolean }> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItemStorageConstraint.findFirst({
      where: { id: constraintId, companyId },
    })
    if (!existing) {
      throw new Error('Storage constraint not found')
    }

    await tx.inventoryItemStorageConstraint.delete({
      where: { id: existing.id },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'StorageConstraint',
        entityId: existing.id,
        action: 'STATUS_CHANGE',
        previousData: {
          scope: existing.scope,
          warehouseId: existing.warehouseId?.toString() ?? null,
          locationId: existing.locationId?.toString() ?? null,
        },
        newData: { deleted: true },
        actorEmployeeId,
        changeReason: changeReason ?? 'Deleted storage constraint override',
      },
      tx
    )
  })

  return { success: true }
}

