# Interface Contract: Units & Measurements Service (Phase D)

**Scope**: Unit Categories, Units of Measure, Base Unit Integrity, and Linear Quantity Conversion.

---

## 1. Data Transfer Objects (DTOs)

### `CreateUnitCategoryDTO`
```typescript
interface CreateUnitCategoryDTO {
  code: string // COUNT, MASS, LENGTH, AREA, VOLUME, TIME
  name: string
  description?: string
  isActive?: boolean
}
```

### `CreateUnitOfMeasureDTO`
```typescript
interface CreateUnitOfMeasureDTO {
  categoryId: number
  code: string // e.g. "KG", "G", "TON", "PCS"
  name: string
  symbol?: string
  isBaseUnit: boolean
  factorToBase: string | number // Must be 1.0 if isBaseUnit = true, > 0 for all
  decimalPlaces?: number // Default 2
  isActive?: boolean
}
```

### `ConvertUnitQuantityDTO`
```typescript
interface ConvertUnitQuantityDTO {
  sourceUnitId: number | bigint
  targetUnitId: number | bigint
  quantity: string | number // Exact high-precision decimal representation
}
```

### `UnitConversionResultDTO`
```typescript
interface UnitConversionResultDTO {
  sourceUnit: { id: number | bigint; code: string; factorToBase: string }
  targetUnit: { id: number | bigint; code: string; factorToBase: string }
  originalQuantity: string
  convertedQuantity: string // Evaluated via (quantity * sourceFactor) / targetFactor
  category: { id: number; code: string }
}
```

---

## 2. Server Function Signatures

### `listUnitCategoriesServerFn`
- **Method**: `GET`
- **Query**: `{ includeUnits?: boolean }`
- **Response**: `UnitCategoryResponse[]`

### `createUnitOfMeasureServerFn`
- **Method**: `POST`
- **Validation**: Enforces single base unit per category rule (partial unique index), positive factor, and `factorToBase === 1.0` if `isBaseUnit`.
- **Response**: `UnitOfMeasureResponse`

### `convertQuantityServerFn`
- **Method**: `POST`
- **Behavior**:
  1. Validates that both units belong to the exact same `category_id`.
  2. If categories differ, throws `IncompatibleUnitCategoryError`.
  3. Computes: $\text{Target} = \frac{\text{Source Quantity} \times \text{Source Factor}}{\text{Target Factor}}$ using `Decimal.js` with 12 decimal places.
- **Response**: `UnitConversionResultDTO`

