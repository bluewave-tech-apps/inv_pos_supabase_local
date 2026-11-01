# Service Contract: Units & Measurements

**Module**: Units & Measurements  
**Domain**: Phase D  
**Type**: DTOs, Validation Schemas & Server Functions  

---

## 1. DTO Schemas (Zod)

```typescript
import { z } from 'zod'

export const UnitCategorySchema = z.object({
  id: z.number().int().optional(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})

export const UnitOfMeasureSchema = z.object({
  id: z.number().int().optional(),
  categoryId: z.number().int(),
  code: z.string().trim().min(1).max(20).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  symbol: z.string().trim().min(1).max(10),
  factorToBase: z.string().refine((val) => {
    const num = parseFloat(val)
    return !isNaN(num) && num > 0
  }, { message: 'Conversion factor must be a positive number' }),
  isBaseUnit: z.boolean().default(false),
  decimalPlaces: z.number().int().min(0).max(6).default(2),
  isActive: z.boolean().default(true),
}).refine((data) => {
  if (data.isBaseUnit) {
    return parseFloat(data.factorToBase) === 1.0
  }
  return true
}, {
  message: 'Base unit must have a factor of exactly 1.0',
  path: ['factorToBase'],
})

export const UnitConversionRequestSchema = z.object({
  quantity: z.string().or(z.number()),
  fromUnitId: z.number().int(),
  toUnitId: z.number().int(),
})
```

---

## 2. Server Functions

- `getUnitCategories()`: Retrieves unit categories with base unit indicators.
- `getUnitsOfMeasure(categoryId?: number)`: Retrieves units of measure optionally filtered by category.
- `saveUnitOfMeasure(data: UnitOfMeasureInput)`: Persists unit, enforcing single base unit per category and exact 1.0 base factor.
- `convertQuantity(params: UnitConversionRequest)`: Converts quantity between compatible units using high-precision linear arithmetic (`Target = Source * SourceFactor / TargetFactor`), rejecting incompatible categories.

