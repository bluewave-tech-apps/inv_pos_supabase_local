# Service Contract: Warehouse Foundation

**Module**: Warehouse Foundation  
**Domain**: Phase C  
**Type**: DTOs, Validation Schemas & Server Functions  

---

## 1. DTO Schemas (Zod)

```typescript
import { z } from 'zod'

export const WarehouseSchema = z.object({
  id: z.string().uuid().optional(),
  branchId: z.string().uuid(),
  warehouseTypeId: z.number().int(),
  warehouseStatusId: z.number().int(),
  warehouseCode: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(150),
  description: z.string().max(500).optional(),
  allowNegativeStock: z.boolean().default(false),
})

export const WarehouseZoneSchema = z.object({
  id: z.string().uuid().optional(),
  warehouseId: z.string().uuid(),
  zoneTypeId: z.number().int(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})

export const WarehouseLocationSchema = z.object({
  id: z.string().uuid().optional(),
  warehouseId: z.string().uuid(),
  zoneId: z.string().uuid().nullable().optional(),
  parentLocationId: z.string().uuid().nullable().optional(),
  locationTypeId: z.number().int(),
  locationCode: z.string().trim().min(1).max(50).toUpperCase(),
  name: z.string().trim().min(1).max(150),
  maxWeight: z.number().min(0).nullable().optional(),
  maxVolume: z.number().min(0).nullable().optional(),
  isActive: z.boolean().default(true),
})

export const StorageConditionSchema = z.object({
  id: z.number().int().optional(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})

export const WarehouseStorageConditionSchema = z.object({
  warehouseId: z.string().uuid(),
  storageConditionId: z.number().int(),
  minTemperature: z.number(),
  maxTemperature: z.number(),
  minHumidity: z.number().min(0).max(100),
  maxHumidity: z.number().min(0).max(100),
  notes: z.string().max(500).optional(),
}).refine((data) => data.minTemperature <= data.maxTemperature, {
  message: 'Minimum temperature cannot exceed maximum temperature',
  path: ['minTemperature'],
}).refine((data) => data.minHumidity <= data.maxHumidity, {
  message: 'Minimum humidity cannot exceed maximum humidity',
  path: ['minHumidity'],
})
```

---

## 2. Server Functions

- `getWarehouses(params?: LookupListParams & { branchId?: string })`: Retrieves warehouses with branch names and status.
- `saveWarehouse(data: WarehouseInput)`: Persists warehouse and validates code uniqueness per branch.
- `getWarehouseZones(warehouseId: string)`: Retrieves functional zones for a warehouse.
- `saveWarehouseZone(data: WarehouseZoneInput)`: Persists zone with code uniqueness within warehouse.
- `getWarehouseLocationTree(warehouseId: string)`: Retrieves multi-tier location hierarchy (Aisle -> Rack -> Shelf -> Bin).
- `saveWarehouseLocation(data: WarehouseLocationInput)`: Enforces composite same-warehouse constraints on parent and zone.
- `getWarehouseStorageConditions(warehouseId: string)`: Retrieves environmental regulatory thresholds.
- `saveWarehouseStorageCondition(data: WarehouseStorageConditionInput)`: Validates temperature and humidity boundaries.

