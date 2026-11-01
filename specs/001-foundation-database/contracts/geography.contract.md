# Interface Contract: Geography & Addresses Service (Phase A)

**Scope**: Geography, Administrative Regions, Address Registry, and Entity Address Mappings.

---

## 1. Data Transfer Objects (DTOs)

### `CreateCountryDTO`
```typescript
interface CreateCountryDTO {
  iso2: string // Regex /^[A-Z]{2}$/
  iso3: string // Regex /^[A-Z]{3}$/
  name: string // 1-100 characters
  phoneCode?: string // Optional, e.g. "+20"
  isActive?: boolean // Default true
}
```

### `CreateRegionDTO`
```typescript
interface CreateRegionDTO {
  countryId: number // SMALLINT
  parentRegionId?: number | bigint // Optional parent in same country
  code: string // 1-30 chars
  name: string // 1-120 chars
  regionType: 'GOVERNORATE' | 'PROVINCE' | 'STATE' | 'CITY' | 'DISTRICT'
  isActive?: boolean
}
```

### `CreateAddressDTO`
```typescript
interface CreateAddressDTO {
  countryId: number
  regionId?: number | bigint
  cityName?: string
  district?: string
  street?: string
  buildingNumber?: string
  floorNumber?: string
  apartmentNumber?: string
  postalCode?: string
  latitude?: number // -90.0 to 90.0
  longitude?: number // -180.0 to 180.0
  additionalInformation?: string
}
```

### `AssignEntityAddressDTO`
```typescript
interface AssignEntityAddressDTO {
  entityId: number | bigint // branchId or warehouseId
  addressId: number | bigint
  addressTypeId: number
  isPrimary: boolean
}
```

---

## 2. Server Function Signatures

### `listCountriesServerFn`
- **Method**: `GET`
- **Query**: `{ isActive?: boolean }`
- **Response**: `CountryResponse[]`

### `listRegionsByCountryServerFn`
- **Method**: `GET`
- **Query**: `{ countryId: number, parentRegionId?: number | bigint, isActive?: boolean }`
- **Response**: `RegionTreeNode[]` (Hierarchy with children)

### `createAddressServerFn`
- **Method**: `POST`
- **Validation**: Zod schema validating coordinate bounds and region-to-country membership.
- **Response**: `AddressResponse`

### `assignBranchAddressServerFn`
- **Method**: `POST`
- **Behavior**: If `isPrimary = true`, demotes existing primary address of the same `addressTypeId` for the branch within a database transaction.
- **Response**: `{ success: boolean, branchAddress: BranchAddressResponse }`

