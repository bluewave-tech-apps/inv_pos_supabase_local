# Interface Contract: Currencies & Taxes Service (Phase E)

**Scope**: ISO Currencies, Historical Point-in-Time Exchange Rates, Tax Jurisdictions, Tax Definitions, and Effective Tax Rates.

---

## 1. Data Transfer Objects (DTOs)

### `CreateCurrencyDTO`
```typescript
interface CreateCurrencyDTO {
  code: string // 3-letter ISO 4217 uppercase, e.g. "USD", "EUR", "EGP"
  name: string
  symbol?: string
  decimalPlaces?: number // 0 to 6, default 2
  isActive?: boolean
}
```

### `CreateCurrencyRateDTO`
```typescript
interface CreateCurrencyRateDTO {
  fromCurrencyId: number
  toCurrencyId: number // Must differ from fromCurrencyId
  rate: string | number // Positive high-precision decimal
  rateType?: 'SPOT' | 'CASH' | 'ACCOUNTING' | 'MANUAL' // Default 'SPOT'
  source?: string
  effectiveFrom: string // YYYY-MM-DD
  effectiveTo?: string // YYYY-MM-DD (exclusive, optional)
}
```

### `GetEffectiveExchangeRateQuery`
```typescript
interface GetEffectiveExchangeRateQuery {
  fromCurrencyId: number
  toCurrencyId: number
  rateType?: 'SPOT' | 'CASH' | 'ACCOUNTING' | 'MANUAL'
  documentDate: string // YYYY-MM-DD
}
```

### `CreateTaxRateDTO`
```typescript
interface CreateTaxRateDTO {
  taxId: number | bigint
  rate: string | number // 0.000000 to 100.000000
  effectiveFrom: string // YYYY-MM-DD
  effectiveTo?: string // YYYY-MM-DD (exclusive, optional)
}
```

### `GetEffectiveTaxRateQuery`
```typescript
interface GetEffectiveTaxRateQuery {
  taxId: number | bigint
  documentDate: string // YYYY-MM-DD
}
```

---

## 2. Server Function Signatures

### `listCurrenciesServerFn`
- **Method**: `GET`
- **Query**: `{ isActive?: boolean }`
- **Response**: `CurrencyResponse[]`

### `recordCurrencyRateServerFn`
- **Method**: `POST`
- **Validation**: Enforces non-overlapping effective dates via PostgreSQL GiST exclusion constraint and validates positive rate.
- **Response**: `CurrencyRateResponse`

### `getExchangeRateForDateServerFn`
- **Method**: `GET`
- **Query**: `GetEffectiveExchangeRateQuery`
- **Behavior**: Queries `currency_rates` where `from_currency_id = $1 AND to_currency_id = $2 AND rate_type = $3 AND effective_from <= $4 AND (effective_to IS NULL OR effective_to > $4)`. If identical currencies requested, returns `rate = 1.0`.
- **Response**: `EffectiveRateResponse`

### `recordTaxRateServerFn`
- **Method**: `POST`
- **Validation**: Enforces `rate` between 0 and 100, and non-overlapping effective period via GiST exclusion constraint.
- **Response**: `TaxRateResponse`

### `getTaxRateForDateServerFn`
- **Method**: `GET`
- **Query**: `GetEffectiveTaxRateQuery`
- **Behavior**: Retrieves active statutory tax percentage matching the exact document transaction date.
- **Response**: `EffectiveTaxRateResponse`

