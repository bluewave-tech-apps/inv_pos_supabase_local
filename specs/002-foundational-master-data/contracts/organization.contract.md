# Service Contract: Organization & Branches

**Module**: Organization  
**Domain**: Phase B  
**Type**: DTOs, Validation Schemas & Server Functions  

---

## 1. DTO Schemas (Zod)

```typescript
import { z } from 'zod'

export const CompanyProfileSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  legalName: z.string().trim().min(1).max(255),
  commercialName: z.string().trim().max(255).optional(),
  taxNumber: z.string().trim().min(1).max(50),
  registrationNumber: z.string().trim().min(1).max(50),
  countryId: z.number().int(),
  defaultCurrencyId: z.number().int(),
  email: z.string().email().optional(),
  phone: z.string().trim().max(50).optional(),
  website: z.string().url().optional(),
  isActive: z.boolean().default(true),
})

export const BranchSchema = z.object({
  id: z.string().uuid().optional(),
  companyId: z.string().uuid(),
  branchCode: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(150),
  branchTypeId: z.number().int(),
  parentBranchId: z.string().uuid().nullable().optional(),
  email: z.string().email().optional(),
  phone: z.string().trim().max(50).optional(),
  isActive: z.boolean().default(true),
})

export const DepartmentSchema = z.object({
  id: z.string().uuid().optional(),
  branchId: z.string().uuid(),
  parentDepartmentId: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(150),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})

export const BusinessActivitySchema = z.object({
  id: z.number().int().optional(),
  code: z.string().trim().min(1).max(30).toUpperCase(),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})
```

---

## 2. Server Functions

- `getCompanyProfile()`: Returns the single operating enterprise profile.
- `updateCompanyProfile(data: CompanyProfileInput)`: Updates enterprise legal details and validates locked base currency.
- `getBranchTypes()`: Returns branch classifications.
- `getBranches(params?: LookupListParams)`: Returns branch list and hierarchical relations.
- `saveBranch(data: BranchInput)`: Creates or updates a branch with code uniqueness and cycle check.
- `getDepartmentsByBranch(branchId: string)`: Returns department tree for a branch.
- `saveDepartment(data: DepartmentInput)`: Creates or updates department ensuring parent belongs to the identical branch.
- `getBusinessActivities()`: Returns business activities and company assignments.
- `setCompanyBusinessActivities(activityIds: number[], primaryActivityId?: number)`: Updates company activities and designates single primary activity.

