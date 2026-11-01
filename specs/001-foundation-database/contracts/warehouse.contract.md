# Interface Contract: Warehouse Foundation Service (Phase C)

**Scope**: Physical Warehouses, Functional Zones, Hierarchical Storage Locations, and Environmental Storage Conditions.

---

## 1. Data Transfer Objects (DTOs)

### `CreateWarehouseDTO`
```typescript
interface CreateWarehouseDTO {
  branchId: number | bigint
  warehouseTypeId: number
  warehouseStatusId: number
  warehouseCode: string // Unique per branch
  name: string
  description?: string
  allowNegativeStock?: boolean // Default false
}
```

### `CreateWarehouseZoneDTO`
```typescript
interface CreateWarehouseZoneDTO {
  warehouseId: number | bigint
  zoneTypeId: number
  code: string // Unique per warehouse
  name: string
  description?: string
  isActive?: boolean
}
```

### `CreateWarehouseLocationDTO`
```typescript
interface CreateWarehouseLocationDTO {
  warehouseId: number | bigint
  zoneId?: number | bigint // Must belong to same warehouse
  parentLocationId?: number | bigint // Must belong to same warehouse
  locationTypeId: number
  locationCode: string // Unique per warehouse
  name?: string
  maxWeight?: string | number // Positive numeric
  maxVolume?: string | number // Positive numeric
  isActive?: boolean
}
```

### `ConfigureStorageConditionDTO`
```typescript
interface ConfigureStorageConditionDTO {
  warehouseId: number | bigint
  storageConditionId: number
  minTemperature?: number
  maxTemperature?: number
  minHumidity?: number // 0-100
  maxHumidity?: number // 0-100
  notes?: string
}
```

---

## 2. Server Function Signatures

### `createWarehouseServerFn`
- **Method**: `POST`
- **Validation**: Verifies branch existence, unique `(branchId, warehouseCode)`.
- **Response**: `WarehouseResponse`

### `listWarehousesByBranchServerFn`
- **Method**: `GET`
- **Query**: `{ branchId: number | bigint, statusId?: number }`
- **Response**: `WarehouseListItem[]`

### `createWarehouseLocationServerFn`
- **Method**: `POST`
- **Validation**: Enforces same-warehouse membership for `zoneId` and `parentLocationId`, non-negative capacity thresholds, and unique `locationCode`.
- **Response**: `WarehouseLocationResponse`

### `getWarehouseLocationTreeServerFn`
- **Method**: `GET`
- **Query**: `{ warehouseId: number | bigint, zoneId?: number | bigint }`
- **Response**: `WarehouseLocationTreeNode[]` (Recursive CTE-backed hierarchy: Aisle -> Rack -> Shelf -> Bin)

### `setWarehouseStorageConditionServerFn`
- **Method**: `POST`
- **Validation**: Validates temperature ranges (`min <= max`) and humidity bounds (`0 <= min <= max <= 100`).
- **Response**: `WarehouseStorageConditionResponse`

