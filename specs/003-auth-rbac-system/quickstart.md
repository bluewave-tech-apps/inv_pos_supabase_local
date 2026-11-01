# Quickstart Guide: Authentication, RBAC & Authorization Management System
**Branch**: `003-auth-rbac-system` | **Date**: 2026-11-02

---

## 1. Prerequisites & Environment Setup

Verify the following environment variables in `.env`:

```env
# Supabase Local
VITE_SUPABASE_URL="http://localhost:8001"
VITE_SUPABASE_KEY="sb_publishable_..."
SUPABASE_SERVICE_ROLE_KEY="sb_service_role_..."

# PostgreSQL Database (Direct connection for Prisma & Migrations)
DIRECT_URL="postgresql://postgres:password@localhost:5433/inventory"
DATABASE_URL="postgresql://postgres:password@localhost:6543/inventory?pgbouncer=true"

# Application
PORT=3055
NODE_ENV="development"
```

> [!CAUTION]
> Never expose `SUPABASE_SERVICE_ROLE_KEY` to client-side code (`VITE_` prefix). It is strictly used in server-side functions and Edge operations.

---

## 2. Database Migration & Catalog Seeding

Execute Prisma migration and seed the standard Modules, Screens, and Permissions catalog:

```powershell
# Generate Prisma Client with new Auth & RBAC models
pnpm prisma:generate

# Execute migration against local PostgreSQL
pnpm prisma:migrate

# Seed standard Module, Screen, Permission catalogs and default Business Roles
node scripts/seed-auth-rbac.js
```

---

## 3. Bootstrapping the Super Admin Account

To establish the initial root administrative identity safely:

```powershell
node scripts/bootstrap-super-admin.js --email "admin@enterprise.local" --name "Root Admin" --branch "BR-HQ"
```

This script:
1. Provisions a Supabase Auth identity under `auth.users`.
2. Creates an active `Employee` record linked via `auth_user_id`.
3. Assigns the `super_admin` System Role with `COMPANY` scope.
4. Marks the assignment as protected so it cannot be accidentally revoked.

---

## 4. Key Workflows & Routes

### 4.1 Authentication Screens
- **Sign In**: `/auth/login`
- **Forgot Password**: `/auth/forgot-password`
- **Reset Password**: `/auth/reset-password`
- **Accept Employee Invitation**: `/auth/accept-invitation`

### 4.2 Security Administration Workspace
- **Security Dashboard**: `/settings/security`
- **Interactive Role Permission Matrix**: `/settings/security/role-matrix`
- **Roles & Permissions Management**: `/settings/security/roles`
- **Employee Management & Guided Invite**: `/employees` & `/employees/invite`
- **Role Assignments & Scopes**: `/settings/security/assignments`
- **User Permission Overrides (GRANT / DENY)**: `/settings/security/overrides`
- **Employee Authorization Profile Inspector**: `/settings/security/users/:id`
- **Approval Policies**: `/settings/security/approval-policies`
- **Immutable Security Audit Log**: `/settings/security/audit-logs`

---

## 5. Developer Code Usage

### 5.1 Frontend Route Guarding (TanStack Router)

```tsx
import { createFileRoute, redirect } from '@tanstack/react-router'
import { getMyAuthorizationServerFn } from '@/modules/auth/api/auth.server'

export const Route = createFileRoute('/inventory/adjustments')({
  beforeLoad: async () => {
    const auth = await getMyAuthorizationServerFn()
    if (!auth.isAuthenticated) {
      throw redirect({ to: '/auth/login' })
    }
    if (!auth.permissions.includes('inventory.adjustment.view')) {
      throw redirect({ to: '/unauthorized' })
    }
  },
  component: InventoryAdjustmentsPage,
})
```

### 5.2 Frontend UI Component Gating

```tsx
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'

export function ProductActionButtons({ productId }: { productId: string }) {
  return (
    <div className="flex gap-2">
      <PermissionGate permission="products.product.update">
        <Button variant="outline">Edit Product</Button>
      </PermissionGate>

      <PermissionGate permission="products.product.delete">
        <Button variant="destructive">Delete Product</Button>
      </PermissionGate>
    </div>
  )
}
```

### 5.3 Server-Side Authorization Enforcement

```tsx
import { createServerFn } from '@tanstack/react-start'
import { authorizeOperation } from '@/modules/rbac/services/authorization.server'

export const postStockAdjustmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: AdjustmentPostInput) => adjustmentSchema.parse(data))
  .handler(async ({ data }) => {
    // Evaluates Active Employee + Role Grants + Scopes + Overrides + Anti-Self-Approval
    await authorizeOperation({
      permissionKey: 'inventory.adjustment.post',
      branchId: data.branchId,
      warehouseId: data.warehouseId,
    })

    // Atomic business transaction continues securely...
  })
```

---

## 6. Running Tests

```powershell
# Run full authorization & RBAC test suite
pnpm test src/test/auth-rbac
```

