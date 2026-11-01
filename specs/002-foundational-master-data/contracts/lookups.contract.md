# Service Contract: Lookups Common Interfaces & Protocols

**Module**: Lookups Core  
**Domain**: Cross-Cutting  
**Type**: DTOs, Server Function Signatures & UI Contracts  

---

## 1. Common Query Parameters & Responses

All Lookups list endpoints and server functions adhere to a standard pagination, search, and filtering contract.

### Request Contract: `LookupListParams`

```typescript
export interface LookupListParams {
  search?: string          // Case-insensitive substring search on code/name
  isActive?: boolean       // Filter by active status (undefined = all)
  page?: number            // 1-based page index (default: 1)
  pageSize?: number        // Page size limit (default: 25, max: 100)
  sortBy?: string          // Sort column identifier
  sortDirection?: 'asc' | 'desc' // Sort direction (default: 'asc')
}
```

### Response Contract: `LookupPaginatedResult<T>`

```typescript
export interface LookupPaginatedResult<T> {
  data: T[]
  meta: {
    total: number
    page: number
    pageSize: number
    totalPages: number
  }
}
```

---

## 2. Standard Mutation Response & Error Structure

All create, update, and toggle operations return a typed result with actionable field errors if validation fails.

```typescript
export type ActionResult<T = unknown> = 
  | { success: true; data: T; message?: string }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }
```

### Standard Error Codes

- `DUPLICATE_CODE`: A record with the specified business code already exists in the same scope.
- `CIRCULAR_HIERARCHY`: The requested parent-child assignment forms a cycle.
- `CROSS_BOUNDARY_VIOLATION`: The parent or zone belongs to a different warehouse or country.
- `REFERENCED_RESTRICT`: Cannot delete because the record is referenced by active operational entities.
- `OVERLAPPING_PERIOD`: The effective date interval overlaps an existing active rate.

---

## 3. UI Component Contract: `LookupDataTable`

```typescript
export interface ColumnDef<T> {
  header: string
  accessorKey: keyof T | string
  cell?: (item: T) => React.ReactNode
  sortable?: boolean
  className?: string
}

export interface LookupDataTableProps<T> {
  title: string
  description?: string
  columns: ColumnDef<T>[]
  data: T[]
  isLoading?: boolean
  totalCount?: number
  page?: number
  pageSize?: number
  onPageChange?: (page: number) => void
  onSearchChange?: (search: string) => void
  onStatusFilterChange?: (status: 'all' | 'active' | 'inactive') => void
  onCreateNew?: () => void
  onEdit?: (item: T) => void
  onToggleActive?: (item: T) => void
  onDelete?: (item: T) => void
  actions?: (item: T) => React.ReactNode
}
```

