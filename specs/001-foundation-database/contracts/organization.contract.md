# Interface Contract: Organization & Branches Service (Phase B)

**Scope**: Company Profile, Default Accounting Currency, Branch Hierarchy, Departments, and Business Activities.

---

## 1. Data Transfer Objects (DTOs)

### `UpsertCompanyDTO`
```typescript
interface UpsertCompanyDTO {
  code: string // 1-30 chars, uppercase recommended
  legalName: string // 1-200 chars
  commercialName?: string
  taxNumber?: string
  registrationNumber?: string
  countryId: number // Country domicile
  defaultCurrencyId: number // Base accounting currency (locked)
  email?: string
  phone?: string
  website?: string
  isActive?: boolean
}
```

### `CreateBranchDTO`
```typescript
interface CreateBranchDTO {
  companyId: number | bigint
  branchCode: string // Unique per company
  name: string
  branchTypeId: number
  parentBranchId?: number | bigint // Hierarchy link
  email?: string
  phone?: string
  isActive?: boolean
}
```

### `CreateDepartmentDTO`
```typescript
interface CreateDepartmentDTO {
  branchId: number | bigint
  parentDepartmentId?: number | bigint
  code: string // Unique per branch
  name: string
  isActive?: boolean
}
```

### `AssignCompanyActivityDTO`
```typescript
interface AssignCompanyActivityDTO {
  companyId: number | bigint
  businessActivityId: number
  isPrimary: boolean
}
```

---

## 2. Server Function Signatures

### `getCompanyProfileServerFn`
- **Method**: `GET`
- **Response**: `CompanyDetailResponse` (includes base currency, domicile country, and primary activity)

### `updateCompanyProfileServerFn`
- **Method**: `POST`
- **Behavior**: Updates legal details. If `defaultCurrencyId` is being changed and financial transactions already exist in the system, operation is strictly rejected.

### `createBranchServerFn`
- **Method**: `POST`
- **Validation**: Enforces unique `(companyId, branchCode)` and validates `parentBranchId` cycle absence.
- **Response**: `BranchResponse`

### `getBranchTreeServerFn`
- **Method**: `GET`
- **Query**: `{ companyId: number | bigint }`
- **Response**: `BranchNode[]` (Hierarchical tree of branches)

### `createDepartmentServerFn`
- **Method**: `POST`
- **Validation**: Enforces unique `(branchId, code)` and parent cycle checks.
- **Response**: `DepartmentResponse`

