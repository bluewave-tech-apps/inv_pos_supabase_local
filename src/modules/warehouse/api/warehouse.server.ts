import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { WarehouseService } from '../services/warehouse.service'
import {
  authorizeOperation,
  resolveAuthorizedWarehouseScope,
} from '@/modules/rbac/services/operation-authorizer.server'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import {
  createWarehouseSchema,
  updateWarehouseSchema,
  warehouseIdSchema,
  softDeleteWarehouseSchema,
  updateWarehouseStatusSchema,
  createWarehouseZoneSchema,
  createWarehouseLocationSchema,
  configureStorageConditionSchema,
} from '../schemas/warehouse.schema'

export const createWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    const auth = await authorizeOperation({
      requiredPermission: 'warehouses.warehouse.create',
      branchId: String(data.branchId),
      throwOnDenied: true,
    })

    const created = await WarehouseService.createWarehouse(data)

    await logSecurityEvent({
      actorAuthId: auth.authUserId,
      actorEmployeeId: auth.employeeId,
      eventType: 'WAREHOUSE_CREATED',
      targetEntityType: 'WAREHOUSE',
      targetEntityId: created.id.toString(),
      newValues: {
        branchId: created.branchId.toString(),
        warehouseCode: created.warehouseCode,
        name: created.name,
        warehouseTypeId: created.warehouseTypeId,
        warehouseStatusId: created.warehouseStatusId,
        allowNegativeStock: created.allowNegativeStock,
        isCentral: created.isCentral,
      },
    })

    return {
      id: created.id.toString(),
      branchId: created.branchId.toString(),
      warehouseCode: created.warehouseCode,
      name: created.name,
      warehouseTypeId: created.warehouseTypeId,
      warehouseStatusId: created.warehouseStatusId,
      allowNegativeStock: created.allowNegativeStock,
      isCentral: created.isCentral,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    }
  })

export const getWarehouseByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    if (typeof data === 'string' || typeof data === 'number' || typeof data === 'bigint') {
      return { warehouseId: BigInt(data) }
    }
    return warehouseIdSchema.parse(data)
  })
  .handler(async ({ data }) => {
    const existing = await prisma.warehouse.findUnique({
      where: { id: data.warehouseId },
      select: { id: true, branchId: true },
    })
    if (!existing) {
      throw new Error(`Warehouse ID ${data.warehouseId} not found`)
    }

    await authorizeOperation({
      requiredPermission: 'warehouses.warehouse.view',
      branchId: existing.branchId.toString(),
      warehouseId: existing.id.toString(),
      throwOnDenied: true,
    })

    return WarehouseService.getWarehouseById(existing.id)
  })

export const updateWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    const existing = await prisma.warehouse.findUnique({
      where: { id: data.warehouseId },
      select: { id: true, branchId: true },
    })
    if (!existing) {
      throw new Error(`Warehouse ID ${data.warehouseId} not found`)
    }

    const auth = await authorizeOperation({
      requiredPermission: 'warehouses.warehouse.update',
      branchId: existing.branchId.toString(),
      warehouseId: existing.id.toString(),
      throwOnDenied: true,
    })

    if (data.branchId !== existing.branchId) {
      await authorizeOperation({
        requiredPermission: 'warehouses.warehouse.update',
        branchId: data.branchId.toString(),
        throwOnDenied: true,
      })
    }

    const { before, after } = await WarehouseService.updateWarehouse(data)

    await logSecurityEvent({
      actorAuthId: auth.authUserId,
      actorEmployeeId: auth.employeeId,
      eventType: 'WAREHOUSE_UPDATED',
      targetEntityType: 'WAREHOUSE',
      targetEntityId: after.id.toString(),
      oldValues: {
        branchId: before.branchId.toString(),
        warehouseCode: before.warehouseCode,
        name: before.name,
        description: before.description,
        warehouseTypeId: before.warehouseTypeId,
        warehouseStatusId: before.warehouseStatusId,
        allowNegativeStock: before.allowNegativeStock,
        isCentral: before.isCentral,
      },
      newValues: {
        branchId: after.branchId.toString(),
        warehouseCode: after.warehouseCode,
        name: after.name,
        description: after.description,
        warehouseTypeId: after.warehouseTypeId,
        warehouseStatusId: after.warehouseStatusId,
        allowNegativeStock: after.allowNegativeStock,
        isCentral: after.isCentral,
      },
    })

    return {
      id: after.id.toString(),
      branchId: after.branchId.toString(),
      warehouseCode: after.warehouseCode,
      name: after.name,
      warehouseTypeId: after.warehouseTypeId,
      warehouseStatusId: after.warehouseStatusId,
      allowNegativeStock: after.allowNegativeStock,
      isCentral: after.isCentral,
      updatedAt: after.updatedAt.toISOString(),
    }
  })

export const updateWarehouseStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateWarehouseStatusSchema.parse(data))
  .handler(async ({ data }) => {
    const existing = await prisma.warehouse.findUnique({
      where: { id: data.warehouseId },
      select: { id: true, branchId: true, warehouseStatusId: true },
    })
    if (!existing) {
      throw new Error(`Warehouse ID ${data.warehouseId} not found`)
    }

    const auth = await authorizeOperation({
      requiredPermission: 'warehouses.warehouse.update',
      branchId: existing.branchId.toString(),
      warehouseId: existing.id.toString(),
      throwOnDenied: true,
    })

    const updated = await WarehouseService.updateWarehouseStatus(data)

    await logSecurityEvent({
      actorAuthId: auth.authUserId,
      actorEmployeeId: auth.employeeId,
      eventType: 'WAREHOUSE_STATUS_UPDATED',
      targetEntityType: 'WAREHOUSE',
      targetEntityId: existing.id.toString(),
      oldValues: { warehouseStatusId: existing.warehouseStatusId },
      newValues: { warehouseStatusId: updated.warehouseStatusId },
    })

    return {
      id: updated.id.toString(),
      warehouseStatusId: updated.warehouseStatusId,
      updatedAt: updated.updatedAt.toISOString(),
    }
  })

export const checkWarehouseUsageServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    if (typeof data === 'string' || typeof data === 'number' || typeof data === 'bigint') {
      return { warehouseId: BigInt(data) }
    }
    return warehouseIdSchema.parse(data)
  })
  .handler(async ({ data }) => {
    const existing = await prisma.warehouse.findUnique({
      where: { id: data.warehouseId },
      select: { id: true, branchId: true },
    })
    if (!existing) {
      throw new Error(`Warehouse ID ${data.warehouseId} not found`)
    }

    await authorizeOperation({
      requiredPermission: 'warehouses.warehouse.view',
      branchId: existing.branchId.toString(),
      warehouseId: existing.id.toString(),
      throwOnDenied: true,
    })

    return WarehouseService.getWarehouseUsage(existing.id)
  })

export const softDeleteWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => softDeleteWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    const existing = await prisma.warehouse.findUnique({
      where: { id: data.warehouseId },
      select: { id: true, branchId: true },
    })
    if (!existing) {
      throw new Error(`Warehouse ID ${data.warehouseId} not found`)
    }

    const auth = await authorizeOperation({
      requiredPermission: 'warehouses.warehouse.delete',
      branchId: existing.branchId.toString(),
      warehouseId: existing.id.toString(),
      throwOnDenied: true,
    })

    const result = await WarehouseService.softDeleteWarehouse(existing.id, auth.employeeId)

    await logSecurityEvent({
      actorAuthId: auth.authUserId,
      actorEmployeeId: auth.employeeId,
      eventType: 'WAREHOUSE_SOFT_DELETED',
      targetEntityType: 'WAREHOUSE',
      targetEntityId: existing.id.toString(),
      oldValues: {
        warehouseCode: result.before.warehouseCode,
        name: result.before.name,
        warehouseStatusId: result.before.warehouseStatusId,
        deletedAt: null,
      },
      newValues: {
        warehouseStatusId: result.after.warehouseStatusId,
        deletedAt: result.after.deletedAt?.toISOString() ?? null,
        deletedByEmployeeId: result.after.deletedByEmployeeId?.toString() ?? null,
      },
      reason: data.reason ?? null,
    })

    return {
      success: true,
      warehouseId: existing.id.toString(),
      deletedAt: result.after.deletedAt?.toISOString() ?? null,
    }
  })

export const createWarehouseZoneServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createWarehouseZoneSchema.parse(data))
  .handler(async ({ data }) => {
    return WarehouseService.createWarehouseZone(data)
  })

export const createWarehouseLocationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createWarehouseLocationSchema.parse(data))
  .handler(async ({ data }) => {
    const loc = await WarehouseService.createWarehouseLocation(data)
    return {
      ...loc,
      maxWeight: loc.maxWeight ? loc.maxWeight.toString() : null,
      maxVolume: loc.maxVolume ? loc.maxVolume.toString() : null,
    }
  })

export const getWarehouseLocationTreeServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) => {
    const p = params as { warehouseId: string; zoneId?: string }
    return { warehouseId: String(p.warehouseId), zoneId: p.zoneId ? String(p.zoneId) : undefined }
  })
  .handler(async ({ data }) => {
    return WarehouseService.getLocationTree(data.warehouseId, data.zoneId)
  })

export const configureStorageConditionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => configureStorageConditionSchema.parse(data))
  .handler(async ({ data }) => {
    const sc = await WarehouseService.configureStorageCondition(data)
    return {
      ...sc,
      minTemperature: sc.minTemperature ? sc.minTemperature.toString() : null,
      maxTemperature: sc.maxTemperature ? sc.maxTemperature.toString() : null,
      minHumidity: sc.minHumidity ? sc.minHumidity.toString() : null,
      maxHumidity: sc.maxHumidity ? sc.maxHumidity.toString() : null,
    }
  })

export const listWarehouseTypesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listWarehouseTypes(data)
  })

export const createWarehouseTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return WarehouseService.createWarehouseType(data)
  })

export const listWarehouseStatusesServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => ({
    includeSystemDeleted: Boolean((input as { includeSystemDeleted?: boolean } | undefined)?.includeSystemDeleted),
  }))
  .handler(async ({ data }) => {
    return WarehouseService.listWarehouseStatuses(data.includeSystemDeleted)
  })

export const createWarehouseStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return WarehouseService.createWarehouseStatus(data)
  })

export const listWarehousesServerFn = createServerFn({ method: 'GET' })
  .validator((branchId: unknown) => (branchId ? String(branchId) : undefined))
  .handler(async ({ data }) => {
    const scope = await resolveAuthorizedWarehouseScope({
      requiredPermission: 'warehouses.warehouse.view',
      throwOnDenied: true,
    })

    return WarehouseService.listWarehouses({
      branchId: data,
      scope,
    })
  })

export const listWarehouseZoneTypesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listZoneTypes(data)
  })

export const createWarehouseZoneTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return WarehouseService.createZoneType(data)
  })

export const listWarehouseZonesServerFn = createServerFn({ method: 'GET' })
  .validator((warehouseId: unknown) => (warehouseId ? String(warehouseId) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listZones(data)
  })

export const listStorageLocationTypesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listLocationTypes(data)
  })

export const createStorageLocationTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return WarehouseService.createLocationType(data)
  })

export const listStorageLocationsServerFn = createServerFn({ method: 'GET' })
  .validator((warehouseId: unknown) => (warehouseId ? String(warehouseId) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listLocations(data)
  })

export const listStorageConditionsServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listStorageConditions(data)
  })

export const createStorageConditionServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return WarehouseService.createStorageCondition(data)
  })

export const listWarehouseStorageConditionsServerFn = createServerFn({ method: 'GET' })
  .validator((warehouseId: unknown) => String(warehouseId))
  .handler(async ({ data }) => {
    return WarehouseService.listWarehouseStorageConditions(data)
  })
