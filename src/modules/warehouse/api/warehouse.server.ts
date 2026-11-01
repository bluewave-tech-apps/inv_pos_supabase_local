import { createServerFn } from '@tanstack/react-start'
import { WarehouseService } from '../services/warehouse.service'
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
    return WarehouseService.createWarehouse(data)
  })

export const updateWarehouseStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateWarehouseStatusSchema.parse(data))
  .handler(async ({ data }) => {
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
