# Centralized Tenant Context Resolution & Access Validation Architecture

## 1. Existing Database & Architecture Analysis
- **Runtime**: TanStack Start (React 19, TanStack Router, TanStack Query, Zustand, `i18next` EN/AR RTL), Prisma 7 (`@prisma/adapter-pg` + shared `pg.Pool`), Supabase SSR (`@supabase/ssr`).
- **Control Plane (`bluewave_core`)**: 125 tables with RLS enabled, including `tenants`, `tenant_deployments`, `tenant_registration_requests`, `tenant_settings`, `tenant_status_history`, `subscriptions`, `plans`, `plan_versions`, `billing_intervals`, `invoices`, `payments`, `platform_users`, `platform_roles`, `platform_permissions`, `platform_audit_logs`, `notification_events`, `notification_templates`, plus `provision_tenant_schema` and `approve_tenant_registration`.
- **Application Schema (`public`)**: 295 Prisma-managed operational tables (`companies`, `branches`, `employees`, `roles`, `permissions`, `app_notifications`, etc.).
- **PostgREST Boundary**: `authenticator.rolconfig` exposes `public, graphql_public, bluewave_core`; dedicated `tenant_*` schemas remain unexposed to PostgREST (`anon` has zero usage privileges).

## 2. Tenant Relationship & Schema Mapping
- **`bluewave_core.tenant_users`**: Authoritative directory mapping `auth_user_id (unique)` → `parent_tenant_id (FK -> bluewave_core.tenants.id)` with `user_type` (`tenant_owner` | `tenant_admin` | `tenant_user`), `external_employee_id`, `email`, and `status`.
- **Dual-Mode Schema Support**:
  - `shared_schema`: `tenant_deployments.schema_name = 'public'`, `tenants.tenant_schema_name = NULL`, `tenant_deployments.external_company_id = <public.companies.id>`.
  - `dedicated_schema`: `tenants.tenant_schema_name` and `tenant_deployments.schema_name` store `tenant_<slug>_<short8>` (validated against `^(public|tenant_[a-z0-9][a-z0-9_]{2,55})$`).
- **Tenant-Local Defense Columns**: `public.companies.parent_tenant_id` and `public.employees.parent_tenant_id` (and cloned into future `tenant_*` schemas by `bluewave_core.provision_tenant_schema`).

## 3. Identified Gaps & Migrations
1. Missing `schema_name` column and partial unique dedicated-schema index on `bluewave_core.tenant_deployments`.
2. Missing centralized `bluewave_core.tenant_users` directory for dependent staff before schema routing.
3. Unmapped existing company `CORP-HQ-01` (`id=336`) and unlinked deployment for `BW-T-20261207-AB7C04` (`id=365`).
4. Missing `dedup_key` idempotency constraints on `bluewave_core.notification_events` and `public.app_notifications`.
5. Missing `bluewave_core.tenant_support_sessions` for audited platform admin support access.

**Applied Migrations & Rollbacks**:
- `prisma/migrations/20261209000001_tenant_context_core_schema/migration.sql` (+ `rollback.sql`)
- `prisma/migrations/20261209000002_public_tenant_columns_and_backfill/migration.sql` (+ `rollback.sql`)

## 4. PostgreSQL Functions, Triggers & Security Policies
- `bluewave_core.validate_tenant_schema_ready(p_schema_name text)`: Validates strict schema regex, `information_schema.schemata` existence, and presence of required tables (`companies`, `branches`, `employees`, `roles`, `app_notifications`). Restricted to `service_role`.
- `bluewave_core.resolve_user_tenant_context_raw(p_auth_user_id uuid, p_email text)`: Single round-trip `SECURITY DEFINER` resolver restricted to `service_role` (`REVOKE ALL FROM PUBLIC, anon, authenticated`).
- `bluewave_core.prevent_tenant_user_reparenting()` & `public.prevent_employee_reparenting()`: Triggers blocking unauthorized changes to `parent_tenant_id` or `auth_user_id`.
- `bluewave_core.sync_tenant_owner_to_tenant_users()`: Trigger keeping `tenant_users` synchronized with `tenants.owner_auth_user_id` and status.
- `bluewave_core.notify_tenant_context_change()`: Trigger firing `pg_notify('tenant_context_changed', ...)` on mutations to `tenants`, `tenant_deployments`, `subscriptions`, `tenant_users`, `tenant_settings`, and `tenant_support_sessions`.

## 5. Centralized Context Resolution, Routing & Guards
- **Request Isolation & Schema Routing**:
  - [src/server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/server.ts) runs every request inside `runWithTenantRequestScope()`.
  - [src/lib/db/tenant-request-store.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/db/tenant-request-store.server.ts) stores the active `TenantContext` and validated `schemaName` in `AsyncLocalStorage`.
  - [src/lib/db/prisma.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/db/prisma.ts) exports a transparent `Proxy` over `PrismaClient` backed by a bounded LRU cache of `PrismaPg(pgPool, { schema })` clients.
  - [src/lib/db/tenant-db.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/db/tenant-db.server.ts) provides `withTenantDatabaseContext()` setting `app.current_tenant_id`, `app.current_schema`, and optional `SET LOCAL ROLE authenticated`.
- **Guards**:
  - [src/modules/tenant-context/services/tenant-context-resolver.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/tenant-context/services/tenant-context-resolver.server.ts) validates Account Status, Schema Provisioning, and Subscription Status independently.
  - [src/modules/auth/services/request-guard.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/auth/services/request-guard.server.ts) & [src/modules/dashboard/security/auth-context.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/dashboard/security/auth-context.server.ts) fail closed before querying tenant tables and cross-check `employee.primaryBranch.companyId === tenantContext.companyId`.
  - [src/modules/rbac/utils/route-guards.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/utils/route-guards.ts) enforces `requireAuth` redirects and `requirePlatformAdmin` for `/platform/*`.

## 6. Subscription Calculation Rules
- Implemented in [src/modules/tenant-context/services/subscription-validator.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/tenant-context/services/subscription-validator.server.ts).
- Uses `current_period_start` / `current_period_end` (and `trial_start_at` / `trial_end_at` for trials) in UTC:
  `remainingDays = MAX(0, CEIL((effectiveEnd - now) / 86_400_000))`.
- Allows full access with warning banner during active grace (`now <= grace_until`), expiring-soon windows (default `[7, 3, 0]` days), and `cancelled` subscriptions while paid period remains valid; blocks expired (past grace), `paused`, `incomplete`, `unpaid`, `past_due` (past grace), and missing subscriptions.

## 7. Notifications, Status Pages & Platform Console
- **Notifications**: [tenant-notification.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/tenant-context/services/tenant-notification.server.ts) dual-writes deduplicated (`dedup_key`) events and restricts billing/payment alerts via `billing.notifications.view` + role checks in [notification.service.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/notifications/services/notification.service.ts).
- **UI & Routes**:
  - `TenantContextProvider`, `TenantSubscriptionBanner`, and `TenantStatusPageShell`.
  - Routes: `/tenant/pending-approval`, `/tenant/suspended`, `/tenant/inactive`, `/tenant/provisioning`, `/tenant/schema-unavailable`, `/tenant/subscription-required`, `/tenant/subscription-expired`, `/tenant/payment-pending`, `/tenant/system-error`, `/unauthorized`, `/settings/subscription`, `/platform/tenants`.
- **Audited Support Access**: [support-session.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/tenant-context/services/support-session.server.ts) uses HMAC-SHA256 signed HttpOnly cookie `bw_support_session` validated against `bluewave_core.tenant_support_sessions` and logged to `bluewave_core.platform_audit_logs`.

## 8. Verification
Run:
```powershell
pnpm run typecheck
pnpm run lint
pnpm vitest run src/test/tenant-context/
pnpm vitest run src/tests/security.test.ts src/tests/modules-i18n.test.ts src/tests/routes-i18n-coverage.test.ts src/tests/router-configuration.test.ts
pnpm run build
```
