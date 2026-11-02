import { createServerFn } from '@tanstack/react-start'
import { WarehouseService } from '../services/warehouse.service'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  createWarehouseSchema,
  updateWarehouseStatusSchema,
  createWarehouseZoneSchema,
  createWarehouseLocationSchema,
  configureStorageConditionSchema,
} from '../schemas/warehouse.schema'

export const createWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'warehouse.topology.create',
      branchId: String(data.branchId),
      throwOnDenied: false,
    })
    return WarehouseService.createWarehouse(data)
  })

export const updateWarehouseStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateWarehouseStatusSchema.parse(data))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'warehouse.topology.update',
      throwOnDenied: false,
    })
    return WarehouseService.updateWarehouseStatus(data)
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
  .handler(async () => {
    return WarehouseService.listWarehouseStatuses()
  })

export const createWarehouseStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return WarehouseService.createWarehouseStatus(data)
  })

export const listWarehousesServerFn = createServerFn({ method: 'GET' })
  .validator((branchId: unknown) => (branchId ? String(branchId) : undefined))
  .handler(async ({ data }) => {
    return WarehouseService.listWarehouses(data)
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
