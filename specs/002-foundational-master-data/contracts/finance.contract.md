# Service Contract: Currencies & Taxes

**Module**: Financial Setup  
**Domain**: Phase E  
**Type**: DTOs, Validation Schemas & Server Functions  

---

## 1. DTO Schemas (Zod)

```typescript
import { z } from 'zod'

export const CurrencySchema = z.object({
  id: z.number().int().optional(),
  code: z.string().trim().length(3).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  symbol: z.string().trim().min(1).max(10),
  decimalPlaces: z.number().int().min(0).max(6).default(2),
  isActive: z.boolean().default(true),
})

export const CurrencyRateSchema = z.object({
  id: z.string().uuid().optional(),
  fromCurrencyId: z.number().int(),
  toCurrencyId: z.number().int(),
  rate: z.string().refine((val) => {
    const num = parseFloat(val)
    return !isNaN(num) && num > 0
  }, { message: 'Exchange rate must be a positive number' }),
  rateType: z.enum(['SPOT', 'CASH', 'ACCOUNTING', 'MANUAL']).default('SPOT'),
  source: z.string().max(100).optional(),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').nullable().optional(),
}).refine((data) => data.fromCurrencyId !== data.toCurrencyId, {
  message: 'Source and target currencies must differ',
  path: ['toCurrencyId'],
}).refine((data) => {
  if (data.effectiveTo) {
    return data.effectiveTo >= data.effectiveFrom
  }
  return true
}, {
  message: 'Effective end date cannot precede effective start date',
  path: ['effectiveTo'],
})

export const TaxSchema = z.object({
  id: z.string().uuid().optional(),
  jurisdictionId: z.number().int(),
  taxTypeId: z.number().int(),
  taxCategoryId: z.number().int(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  isCompound: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

export const TaxRateSchema = z.object({
  id: z.string().uuid().optional(),
  taxId: z.string().uuid(),
  rate: z.number().min(0).max(100),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD').nullable().optional(),
}).refine((data) => {
  if (data.effectiveTo) {
    return data.effectiveTo >= data.effectiveFrom
  }
  return true
}, {
  message: 'Effective end date cannot precede effective start date',
  path: ['effectiveTo'],
})
```

---

## 2. Server Functions

- `getCurrencies(params?: LookupListParams)`: Retrieves ISO currencies and default currency flag.
- `saveCurrency(data: CurrencyInput)`: Persists ISO currency record.
- `getCurrencyRates(fromCurrencyId: number, toCurrencyId: number)`: Retrieves rate history schedule.
- `saveCurrencyRate(data: CurrencyRateInput)`: Persists rate interval, backed by PostgreSQL GiST exclusion constraint preventing overlapping date intervals.
- `getEffectiveExchangeRate(fromCurrencyId: number, toCurrencyId: number, transactionDate: string, rateType?: string)`: Resolves exact point-in-time exchange rate.
- `getTaxes(params?: LookupListParams & { jurisdictionId?: number })`: Retrieves statutory taxes.
- `saveTax(data: TaxInput)`: Persists tax definition.
- `getTaxRates(taxId: string)`: Retrieves effective date schedule for tax.
- `saveTaxRate(data: TaxRateInput)`: Persists tax percentage interval, backed by GiST exclusion constraint preventing date overlap.
- `getEffectiveTaxRate(taxId: string, transactionDate: string)`: Resolves exact point-in-time tax rate percentage for document.

