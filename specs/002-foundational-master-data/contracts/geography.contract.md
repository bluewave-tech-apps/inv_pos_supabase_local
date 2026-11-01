# Service Contract: Geography & Address Registry

**Module**: Geography  
**Domain**: Phase A  
**Type**: DTOs, Validation Schemas & Server Functions  

---

## 1. DTO Schemas (Zod)

```typescript
import { z } from 'zod'

export const CountrySchema = z.object({
  id: z.number().int().optional(),
  iso2: z.string().trim().length(2).toUpperCase(),
  iso3: z.string().trim().length(3).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  phoneCode: z.string().trim().min(1).max(10),
  isActive: z.boolean().default(true),
})

export const RegionSchema = z.object({
  id: z.number().int().optional(),
  countryId: z.number().int(),
  parentRegionId: z.number().int().nullable().optional(),
  code: z.string().trim().min(1).max(20).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  regionType: z.string().trim().min(1).max(50),
  isActive: z.boolean().default(true),
})

export const AddressTypeSchema = z.object({
  id: z.number().int().optional(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().default(true),
})

export const AddressSchema = z.object({
  id: z.string().uuid().optional(),
  countryId: z.number().int(),
  regionId: z.number().int().nullable().optional(),
  city: z.string().trim().min(1).max(100),
  district: z.string().trim().max(100).optional(),
  street: z.string().trim().min(1).max(255),
  building: z.string().trim().max(50).optional(),
  floor: z.string().trim().max(20).optional(),
  apartment: z.string().trim().max(20).optional(),
  postalCode: z.string().trim().max(20).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  additionalInformation: z.string().max(1000).optional(),
})
```

---

## 2. Server Functions

- `getCountries(params?: LookupListParams)`: Retrieves paginated countries.
- `getRegionsByCountry(countryId: number)`: Retrieves region hierarchy for a specific country.
- `getAddressTypes()`: Retrieves address type classifications.
- `getAddresses(params?: LookupListParams)`: Retrieves paginated normalized addresses.
- `saveCountry(data: CountryInput)`: Creates or updates a country.
- `saveRegion(data: RegionInput)`: Creates or updates an administrative region with cycle check.
- `saveAddress(data: AddressInput)`: Validates country-region consistency and coordinates, then persists.
- `linkEntityAddress(entityType: 'branch' | 'warehouse', entityId: string, addressId: string, addressTypeId: number, isPrimary: boolean)`: Associates address, enforcing at most one primary address per type.

