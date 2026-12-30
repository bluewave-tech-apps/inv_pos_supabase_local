# Technical Research & Architectural Decisions: Company-Wide Inventory & POS Dashboard API

**Feature**: `021-company-dashboard-api`  
**Date**: 2026-11-30  
**Status**: Resolved (Zero open clarifications)

---

## Decision 1: Backend Framework & Layered Module Organization
- **Decision**: Implement HTTP API endpoints as TanStack Start file-based server routes under `src/routes/api/dashboard/**/*.ts` using `createFileRoute('/api/dashboard/...')({ server: { handlers: { GET, POST } } })` with dynamic `await import(...)` for server-only modules, delegating into a layered domain module under `src/modules/dashboard/`:
  - `security/` (auth, RBAC, scope validator, RLS session helper)
  - `permissions/` (permission catalog constants & UI authorization contract)
  - `schemas/` (Zod request, filter, export, and parameter schemas)
  - `services/` (orchestration, currency conversion, attention aggregation, export, analytics)
  - `repositories/` (PostgreSQL-native CTE aggregations via `prisma.$queryRaw` and scoped Prisma queries)
  - `realtime/` (Supabase Realtime broadcast publisher & debounced React Query invalidation hook)
  - `export/` (CSV/Excel formatter, column redactor, audit hook)
  - `types/` & `utils/` (response envelope, serialization, math adapters)
- **Rationale**: Matches the repository's established TanStack Start REST route convention (`src/routes/api/pos/reports/`, `src/routes/api/refunds/`, `src/routes/api/sales-channels/`, `src/routes/api/customers/`) and 31-module monolith (`src/modules/*`) without introducing a second backend framework (e.g., NestJS) or diverging from existing `src/modules/` conventions.
- **Alternatives Considered**:
  - `src/features/dashboard/` standalone directory (rejected: repository uses `src/modules/<module>/` everywhere; `src/features/` does not exist).
  - `createServerFn`-only RPC endpoints (rejected: prompt explicitly specifies REST paths `/api/dashboard/...` with HTTP methods, status codes, query params, and OpenAPI/endpoint matrix; TanStack Start server routes serve HTTP REST cleanly and can be consumed by both React Query and external API tests).

---

## Decision 2: Identifier Validation Policy (`BigInt` vs `UUID` / `TEXT`)
- **Decision**: Support exact schema PK types per resource via distinct Zod validators:
  - `NumericBigIntIdSchema` (`^\d+$` → `bigint`) for `branch_id`, `warehouse_id`, `productId`, `orderId`, `shiftId`, `transferId`.
  - `UuidSchema` (`z.string().uuid()`) for `countId` (`inventory_count_sessions`), `notificationId` (`app_notifications`), `exportId` (`dashboard_export_jobs`).
  - `TerminalIdSchema` (`z.string().uuid()` or `z.string().min(1).max(64)` matching `pos_terminals.id` `TEXT` UUIDs).
- **Rationale**: Phase 0 database audit verified that core operational tables use `BIGINT` IDs while newer tables (`inventory_count_*`, `app_notifications`, `pos_devices`) use `UUID` and `pos_terminals` uses `TEXT`. Assuming every ID is a UUID would break branch, warehouse, product, and transfer filtering!
- **Alternatives Considered**: Enforcing UUID across all parameters (rejected: incompatible with existing `BIGINT` schema for branches, warehouses, products, POs, and shifts).

---

## Decision 3: Standard Dashboard Response & Error Envelope
- **Decision**: Implement a dedicated `src/modules/dashboard/utils/api-response.ts` adhering strictly to the prompt's envelope:
  - Success: `{ success: true, data, meta: { generated_at, filters, pagination } }`
  - Error: `{ success: false, error: { code, message, details? } }`
  - Automatically attaches `defaultSecurityHeaders` from `src/lib/security/headers.ts`, serializes `BigInt` → string and `Prisma.Decimal` → string/number cleanly without floating-point drift, and maps `ZodError` → `400 VALIDATION_ERROR`, unauthenticated → `401 UNAUTHORIZED`, missing permission → `403 FORBIDDEN`, invalid branch/warehouse scope → `403 SCOPE_VIOLATION`, missing entity → `404 NOT_FOUND`, and unexpected errors → `500 INTERNAL_ERROR` (logging server-side without leaking SQL or stack traces).
- **Rationale**: Existing modules lack a shared envelope (`src/lib/api/` has no global response helper). A dedicated dashboard helper guarantees uniform pagination, metadata, security headers, and safe error scrubbing without mutating unrelated modules.
- **Alternatives Considered**: Reusing `refunds/utils/api-response.ts` (rejected: returns unwrapped `{ summary }` without `success`/`meta` envelope and omits `defaultSecurityHeaders`).

---

## Decision 4: Authentication, RBAC & RLS Defense-in-Depth
- **Decision**:
  1. Never call `getTenantContext()` directly without rejecting `employeeId === null`. Build `requireDashboardAuth(request)` around `resolveAuthenticatedUser()` (`src/modules/auth/services/auth-session.server.ts`) so unauthenticated, missing-employee, or `DEACTIVATED`/`SUSPENDED`/`BLOCKED` employees receive `401`/`403` immediately.
  2. Build `DashboardAuthorizer` reusing `evaluateEffectivePermission` (`src/modules/rbac/schemas/override.schema.ts`) and `resolveAuthorizedWarehouseScope` (`src/modules/rbac/services/operation-authorizer.server.ts`), additionally filtering `employee_role_assignments` by `effective_from <= now() AND (effective_to IS NULL OR effective_to >= now())` and resolving `COMPANY`, `BRANCH`, and `WAREHOUSE` assignments strictly.
  3. Validate `branch_id` and `warehouse_id` against the user's authorized scope **and** verify `warehouse.branch_id === branch_id` (or `warehouse_service_branches` active approved link where applicable) so cross-branch parameter tampering is rejected with `403 SCOPE_VIOLATION` / `400 VALIDATION_ERROR`.
  4. Provide a `withDashboardRlsContext(authUserId, fn)` helper for PostgreSQL queries on RLS-protected tables (`SET LOCAL ROLE authenticated` + `set_config('request.jwt.claim.sub', authUserId, true)` inside `prisma.$transaction`) alongside explicit SQL `company_id` / `branch_id` / `warehouse_id` predicates, AND add a phase-gated RLS hardening check for `app_notifications` / `app_notification_receipts` / `dashboard_export_jobs`.
- **Rationale**: Audit confirmed Prisma connects as `postgres` owner role, bypassing RLS by default, while `getTenantContext()` silently falls back to `COMPANY-ENTERPRISE`. Strict auth + explicit SQL scope predicates + optional `SET LOCAL ROLE` defense-in-depth satisfies both Prisma performance and PostgreSQL RLS verification.
- **Alternatives Considered**: Relying solely on `getTenantContext()` or Supabase PostgREST client calls for 102 aggregate endpoints (rejected: `getTenantContext()` has a dangerous fallback; PostgREST cannot run complex multi-CTE aggregations without creating dozens of SQL views/RPCs).

---

## Decision 5: RBAC Permission Reuse & Catalog Expansion
- **Decision**:
  - Reuse existing `dashboard.analytics.view` (`moduleKey: 'dashboard'`, `id: 1`).
  - Insert **68** missing `dashboard.*` permissions (69 total across Core, Products, Inventory, Purchasing, Receiving, POS, Shifts, Stock Count, Transfers, Notifications, Analytics) into `src/modules/rbac/registry/permissions.catalog.ts` and via an idempotent versioned SQL migration (`ON CONFLICT (key) DO NOTHING`) **only after Phase 0 approval**.
  - Assign permissions conservatively in `default-roles.ts` and migration: executive/company roles (`system_owner`, `company_admin`, `accountant`, `auditor`, `compliance_auditor`) receive broad or domain-appropriate read permissions; operational managers (`branch_manager`, `store_manager`, `inventory_manager`, `warehouse_manager`, `pos_manager`, `sales_manager`) receive their domain permissions; operational staff (`cashier`, `warehouse_operator`, `delivery_driver`, etc.) do **not** receive blanket dashboard or financial permissions.
  - Record permission/role migration events in `security_audit_logs`.
- **Rationale**: Enforces prompt Section 6.12 strictly—zero duplicate keys, zero blanket grants, versioned idempotent migration, full auditability.
- **Alternatives Considered**: Creating a new `dashboard_v2` module or reusing `reports.financial.view` without `dashboard.analytics.financial.view` (rejected: `dashboard` module `id: 1` already exists, and the prompt requires explicit `dashboard.<resource>.<action>` permissions).

---

## Decision 6: Inventory Availability, Reorder Thresholds & Ledger-Cost Valuation
- **Decision**:
  - **Availability**: Filter `stock_balances.stock_status = 'AVAILABLE'` when computing `available = GREATEST(0, quantity_on_hand - quantity_reserved)` and exclude `WH-TRANSIT-VIRTUAL` from physical warehouse totals. Report `DAMAGED`, `QUARANTINED`, `EXPIRED`, `BLOCKED`, and `IN_TRANSIT` rows in separate buckets—never subtracting them from `AVAILABLE` rows.
  - **Low Stock**: Aggregate `available` per `(inventory_item_id, warehouse_id)`, resolve effective threshold using `InventoryReorderPolicy` (`warehouse_id = target` override first, `warehouse_id IS NULL` company default second), matching `resolveEffectiveReorderPolicy`.
  - **Incoming Stock**: Sum `GREATEST(0, remaining_base_quantity)` on `purchase_order_lines` where `purchase_orders.status IN ('APPROVED', 'PARTIALLY_RECEIVED')` only.
  - **Valuation**: Because `stock_balances` and `inventory_items` have no cost columns, compute latest non-null `unit_cost` per `(company_id, inventory_item_id)` (or warehouse-scoped fallback to company-wide latest) from `inventory_ledger_entries` ordered by `transaction_date DESC, id DESC`, matching `CountSnapshotService.captureBaselineSnapshot`. Never use selling price (`price_list_items`). Flag items with `quantity_on_hand > 0` and no costed ledger entry as `unvalued_quantity` in valuation metadata.
  - **Negative Stock / Integrity**: Surface `stock_balances.quantity_on_hand < 0 OR is_negative_override = TRUE` and open `stock_reconciliations` discrepancies (`DISCREPANCY_DETECTED`) in `/api/dashboard/inventory/integrity` without auto-correcting balances.
- **Rationale**: Directly prevents the double-counting bug discovered in `StockBalancesService.computeKPIForWhere` and matches the canonical patterns in `StoreAvailabilityService`, `CountSnapshotService`, and `PurchaseReceiveService`.
- **Alternatives Considered**: Calling `StockBalancesService.computeKPIForWhere` directly (rejected: confirmed bug counts `DAMAGED`/`QUARANTINED`/`IN_TRANSIT` stock as available).

---

## Decision 7: Multi-Currency Aggregation Policy
- **Decision**: Convert monetary amounts (PO totals, sales totals, inventory valuation, analytics revenue/variance) to the company's base currency (`companies.default_currency_id`) using `currency_rates` (`rate_type = 'SPOT'` effective on transaction/report date, or `exchange_rate` stored on `purchase_orders` / `sales_invoices` / `refund_requests` when converting to company base currency). If any record lacks a valid conversion rate to base currency, return `currency_conversion_status: 'PARTIAL_UNCONVERTED'` and a `by_currency` breakdown rather than blindly adding heterogeneous currency amounts.
- **Rationale**: Satisfies Business Rule 8 and Analytics requirement (`FR-045`) strictly.
- **Alternatives Considered**: Summing raw `grand_total` values across currencies (rejected: violates financial integrity).

---

## Decision 8: POS Terminal vs. Register Session vs. Employee Shift & Missing Attendance Table
- **Decision**:
  - Strictly query and return `pos_terminals`, `pos_register_sessions`, and `pos_employee_shifts` as separate projections (using `pos_register_sessions` as authoritative cash reconciliation source with `pos-math.ts` formula `opening_balance + cash_sales_total + cash_in_total - cash_refunds_total - cash_out_total + adjustment_total`, and `pos_sessions` for terminal operating sessions).
  - Expose `pos_devices.last_seen_at` and `pos_sessions.last_activity_at` as timestamps without synthesizing an `is_online` boolean where no automated heartbeat exists.
  - Because no HR attendance/clock-in table exists in `prisma/schema.prisma`, map `/api/dashboard/shifts/upcoming` to `calendar_events` (`event_type = 'STAFF_SHIFT'`, scoped by `store_id` → `branch_id`) and `/api/dashboard/shifts/attendance` to shift execution summaries derived from `pos_employee_shifts` (active, handed-over, ended, force-ended counts, duration, missing-handover flags) with an explicit `data_source_note` indicating no separate HR timeclock table exists.
- **Rationale**: Respects the existing schema faithfully without inventing fake operational tables or misrepresenting `PosTerminal` as `PosRegisterSession`.
- **Alternatives Considered**: Creating new HR shift-schedule/attendance tables in Dashboard (rejected: violates "Never create duplicate operational tables" and would invent an unbacked operational workflow).

---

## Decision 9: Notifications Per-Employee Read & Acknowledge State
- **Decision**: Extend notification tracking additively (gated on Phase 0 approval) via:
  1. Adding `severity VARCHAR(20) NOT NULL DEFAULT 'INFO'` to `app_notifications`.
  2. Creating `app_notification_receipts` (`notification_id`, `employee_id`, `is_read`, `read_at`, `acknowledged_at`, `created_at`, `updated_at`) with `ENABLE` + `FORCE ROW LEVEL SECURITY` scoped to `employee_id = current_employee_id()`.
  3. Keeping `NotificationService` intact for direct recipient rows while updating dashboard notification queries/actions (`read`, `acknowledge`, `read-all`) to use `app_notification_receipts` for per-employee read/ack state and core `DashboardAuthorizer` (instead of `refundAuthorizationService`) for permission/branch scope.
- **Rationale**: Solves both the missing `acknowledged_at` / `severity` fields and the verified broadcast `is_read` mutation bug on `app_notifications` without breaking existing `NotificationBell` consumers.
- **Alternatives Considered**: Adding `acknowledged_at` directly on `app_notifications` alone (rejected: leaves broadcast notifications `recipient_employee_id IS NULL` sharing a single mutable `is_read` / `acknowledged_at` flag across all employees).

---

## Decision 10: Supabase Realtime Integration (No Redis)
- **Decision**: Use Supabase Realtime **Broadcast** channels scoped by company, branch, warehouse, and employee:
  - `dashboard:company:{companyId}` (company-wide invalidations)
  - `dashboard:company:{companyId}:branch:{branchId}` (branch-scoped invalidations)
  - `dashboard:company:{companyId}:warehouse:{warehouseId}` (warehouse-scoped invalidations)
  - `dashboard:company:{companyId}:user:{employeeId}` (personal notification invalidations)
  - Emit **invalidation signals only** (`{ domain, eventType, branchId?, warehouseId?, entityId?, occurredAt }`) from domain action hooks/outbox dispatcher—zero financial amounts, customer PII, or record payloads.
  - On the frontend, create a `useDashboardRealtime(activeTab, scope)` hook that subscribes **only** to channels matching the active tab and user's authorized scope, debounces bursts (500ms), deduplicates channel instances, cleans up on tab switch/unmount, handles reconnects, tears down on session expiry, and triggers targeted `queryClient.invalidateQueries` to refetch authoritative data via authorized `/api/dashboard/*` routes.
- **Rationale**: Avoids exposing un-scoped `postgres_changes` across 33 open-RLS tables, avoids Redis, sends zero sensitive payloads over Realtime, and matches the existing `system:security-authorization` Broadcast pattern in `src/modules/rbac/services/realtime-invalidation.ts`.
- **Alternatives Considered**: `postgres_changes` across all operational tables (rejected: 0 tables are in `supabase_realtime` publication, and `inventory_count_*` has open `USING (true)` RLS policies that would leak unauthorized updates).

---

## Decision 11: Export Architecture (CSV, Excel, PDF)
- **Decision**: Build a unified `DashboardExportService` (`src/modules/dashboard/export/`):
  - **Authorization**: Requires `dashboard.export` **plus** the dataset's view permission; redacts/excludes columns tied to ungranted sensitive permissions (e.g., `unit_cost`, `valuation`, `cash_variance`).
  - **Formats**:
    - **CSV**: Standardized RFC-4180 CSV with UTF-8 BOM (`\uFEFF`) for Arabic/Excel compatibility and formula-injection sanitization (`^[=+\-@\t\r]`).
    - **Excel (`.xlsx`)**: Add `exceljs` during Phase 7 implementation (or generate clean multi-sheet `.xlsx` with metadata header block: generated_at, filters, currency).
    - **PDF**: Return `422 UNSUPPORTED_FORMAT` with clear message unless PDF generation (`pdfkit`/`pdfmake`) is explicitly approved for installation, OR render structured printable HTML/PDF when supported. *(Documented cleanly in contract.)*
  - **Sync vs Async**: Stream synchronously when row count `<= 10,000`; for larger exports, create a `dashboard_export_jobs` record (table proposed in `data-model.md` Migration C) and store the temporary file in private Supabase Storage bucket `dashboard-exports` with short-lived (15-minute) signed URLs. Every export request and download is logged via `logSecurityEvent`.
- **Rationale**: Eliminates ad-hoc CSV duplication, protects Arabic RTL exports, prevents formula injection, enforces column-level RBAC, and avoids breaking existing module exporters.
- **Alternatives Considered**: Adding Redis/BullMQ background export workers (rejected: Redis/BullMQ are absent and explicitly prohibited for Dashboard Realtime).

---

## Decision 12: PostgreSQL Aggregation & Query Performance
- **Decision**:
  - Perform all KPI, grouping, and analytics aggregations in PostgreSQL via parameterized `prisma.$queryRaw` CTEs (no N+1 loops, no loading thousands of raw rows into Node.js).
  - Enforce default/max caps (`page_size` default `25`, max `100`; date range max `366` days; analytics lookback defaults `30/60/90` days).
  - Add targeted partial/composite indexes (Migration D in `data-model.md`, subject to Phase 0 approval) and verify query plans via `EXPLAIN ANALYZE` against p95 targets (`<1s` Overview, `<1.5s` filtered endpoints, `<2s` paginated lists).
- **Rationale**: Directly satisfies Prompt Section 10 scalability requirements and `SC-001`–`SC-003`.
- **Alternatives Considered**: Fetching full Prisma entity graphs and reducing in JavaScript (rejected: high memory/latency under large catalogs and multi-branch transaction volumes).
