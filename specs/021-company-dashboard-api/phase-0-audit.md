# Phase 0 — Mandatory Existing-System Audit Report: Company-Wide Inventory & POS Dashboard API

**Feature**: `021-company-dashboard-api`  
**Audit Date**: 2026-11-30  
**Mode**: Read-Only Codebase, Schema, Migration, View/Function/Trigger, RLS, RBAC, Realtime & Export Audit (Zero database or source code modifications performed)

---

## 1. Application Architecture & Verified Technology Stack

| Layer | Verified Technology / Implementation | Evidence |
|---|---|---|
| **Package Manager** | `pnpm@10.26.1` | `package.json`, `pnpm-lock.yaml` |
| **Framework & Routing** | TanStack Start (`@tanstack/react-start@^1.112.0`), TanStack Router (`^1.112.0`), React `^19.0.0`, Vite `^6.2.0`, TypeScript `^5.7.3` | `package.json`, `src/routes/`, `src/server.ts` |
| **ORM & Database** | Prisma 7 (`prisma@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.13.3`) against PostgreSQL 17.6 (Supabase Local) | `src/lib/db/prisma.ts`, `prisma/schema.prisma` (9,078 lines, 275 models, 134 enums) |
| **Auth & Realtime** | `@supabase/supabase-js@^2.49.1`, `@supabase/ssr@^0.5.2` | `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/admin.ts` |
| **Server State & Tables** | `@tanstack/react-query@^5.66.9`, `@tanstack/react-table@^8.21.2` | `package.json` |
| **Validation, Math & Dates** | `zod@^3.24.2`, `decimal.js@^10.6.0`, `date-fns@^4.4.0` | `package.json`, `src/lib/math/` |
| **UI & Localization** | Tailwind CSS `^4.0.9`, Radix UI / shadcn, `lucide-react`, `framer-motion`, `zustand@^5.0.3`, `i18next@^26.5.12` (EN + AR) | `package.json`, `src/lib/i18n/` |
| **Testing** | `vitest@^3.0.7` | `vitest.config.ts`, `src/test/`, `src/tests/` |
| **Explicitly Absent** | **No Redis / BullMQ**, **no `supabase/migrations/`**, **no SQL views or materialized views**, **no `supabase_realtime` table publications**, **no `postgres_changes` listeners**, **no Excel (`xlsx`/`exceljs`) or PDF (`jspdf`/`pdfmake`) libraries**, **no `next-intl`** | Verified across `package.json`, `prisma/migrations/`, `supabase/`, `src/` |

### Server Entry Patterns (`src/routes/api/**/*.ts` & `src/modules/**/api/*.server.ts`)
- **HTTP API Routes**: `createFileRoute('/api/...')({ server: { handlers: { GET, POST, PATCH, DELETE } } })` dynamically importing server-only services/guards inside handlers (`await import(...)`) so Vite excludes Prisma/Node from client bundles.
- **UI Server Functions**: `createServerFn({ method: 'GET' | 'POST' }).validator(...).handler(...)` in `src/modules/*/api/*.server.ts`.
- **Modular Monolith**: 31 domain modules exist under `src/modules/` (`admin`, `auth`, `customers`, `documents`, `employees`, `events`, `finance`, `fulfillment`, `geography`, `inventory`, `notifications`, `organization`, `payments`, `pos`, `pricing`, `products`, `promotions`, `purchasing`, `rbac`, `refunds`, `restaurant`, `returns`, `sales`, `sales-channels`, `stock-balance`, `stock-count`, `suppliers`, `transactions`, `transfers`, `units`, `warehouse`).
- **Response Format**: No shared wrapper exists in `src/lib/api/` (`src/lib/api/hello.ts` only invokes a demo edge function). Existing routes duplicate per-module helpers returning raw JSON payloads (`jsonOk`, `jsonError`) with `BigInt` → string serialization (`src/lib/db/prisma.ts` also patches `BigInt.prototype.toJSON`). `src/lib/security/headers.ts` provides `defaultSecurityHeaders` and `applySecurityHeaders`.

---

## 2. Database Audit — Relevant Existing Objects & Primary Key Types

Across `prisma/schema.prisma` and **61 migration directories**, the database contains **275 tables**, **0 SQL views**, **0 materialized views**, **54 PostgreSQL functions**, and **74 triggers** (plus 22 `REVOKE UPDATE, DELETE` immutability statements).

### Primary Key Type Reality Check
Not all entities use UUIDs! Dashboard filter and route parameter validation MUST match actual PostgreSQL column types:
- **`BIGINT` (numeric string IDs in JSON)**: `companies`, `branches`, `warehouses`, `warehouse_zones`, `warehouse_locations`, `products`, `product_variants`, `product_barcodes`, `product_unit_conversions`, `product_approval_history`, `inventory_items`, `inventory_item_warehouse_settings`, `inventory_reorder_policies`, `stock_balances`, `inventory_transactions`, `inventory_transaction_lines`, `inventory_ledger_entries`, `stock_reservations`, `stock_reservation_lines`, `stock_reconciliations`, `suppliers`, `supplier_evaluations`, `purchase_orders`, `purchase_order_lines`, `purchase_order_approvals`, `purchase_receipts`, `purchase_receipt_lines`, `purchase_receipt_inspections`, `purchase_price_variances`, `purchasing_settings`, `pos_sessions`, `pos_register_sessions`, `pos_session_cash_movements`, `pos_employee_shifts`, `sales_orders`, `sales_invoices`, `sales_invoice_lines`, `payment_transactions`, `refund_requests`, `refund_payments`, `inventory_transfers`, `inventory_transfer_items`, `inventory_transfer_pickings`, `inventory_transfer_dispatches`, `inventory_transfer_receipts`, `inventory_transfer_exceptions`, `security_audit_logs`, `assignment_scopes`.
- **`TEXT` (UUID string without `@db.Uuid`)**: `stores`, `store_warehouses`, `warehouse_service_branches`, `pos_terminals`, `calendar_events`, `event_outbox`.
- **`UUID` (`@db.Uuid`)**: `pos_devices`, `pos_cash_registers`, `pos_terminal_registers`, `pos_terminal_warehouses`, `inventory_count_plans`, `inventory_count_sessions`, `inventory_count_snapshot_items`, `inventory_count_entries`, `inventory_count_assignments`, `inventory_count_variances`, `inventory_count_recounts`, `inventory_count_operational_locks`, `app_notifications`, `permissions`, `roles`, `employee_role_assignments`, `user_permission_overrides`.
- **`SMALLINT` / `INT`**: `currencies`, `modules`, `screens`, `inventory_transfer_settings`.

### Domain-by-Domain Verified Schema Findings

1. **Organization & Finance**:
   - `companies` (`default_currency_id`, `is_active`), `branches` (`company_id`, `parent_branch_id`, `manager_employee_id`, `is_active`), `stores` (`branch_id`, `currency_id`, `deleted_at`), `store_warehouses` (`store_id`, `warehouse_id`, `can_sell`, `can_fulfill`, `approval_status`, `is_active`), `warehouse_service_branches` (`warehouse_id`, `branch_id`, `approval_status`, `is_active`), `warehouses` (`branch_id`, `allow_negative_stock`, `is_central`, `deleted_at`), `warehouse_zones`, `warehouse_locations`, `currencies`, `currency_rates` (`from_currency_id`, `to_currency_id`, `rate DECIMAL(24,12)`, `rate_type = 'SPOT'`, `effective_from`, `effective_to`).
   - Note: `warehouses` derives `company_id` via `warehouses.branch_id -> branches.company_id`.
2. **Products**:
   - `products` (`status`: `DRAFT | PENDING_APPROVAL | ACTIVE | INACTIVE | ARCHIVED | REJECTED`; `product_type`, `has_variants`, `base_uom_id`, `primary_sku`, `deleted_at`), `product_variants` (`sku`, `is_active`, `deleted_at`), `product_barcodes`, `product_unit_conversions`, `product_approval_history`.
   - **No cost/price columns exist on `products` or `product_variants`** (selling prices live in `price_list_items`).
3. **Inventory & Stock Balances**:
   - `stock_balances` (`UNIQUE NULLS NOT DISTINCT (company_id, inventory_item_id, warehouse_id, location_id, batch_id, stock_status)`): Each `StockStatus` (`AVAILABLE | QUARANTINED | DAMAGED | EXPIRED | BLOCKED | IN_TRANSIT`) is stored in its **own separate row**. Reservations (`stock_reservations` / `stock_reservation_lines`) only lock `AVAILABLE` rows. CHECK constraint enforces `quantity_on_hand >= 0 OR is_negative_override = TRUE`.
   - `inventory_reorder_policies`: `warehouse_id` nullable (`NULL` = company-level default; non-null = warehouse override per item). `inventory_item_warehouse_settings` holds operational flags only (`is_receiving_allowed`, `is_issuing_allowed`, etc.), not reorder thresholds.
   - **Costing Reality**: `stock_balances` and `inventory_items` have **zero** cost columns (`averageCost`/`standardCost` do not exist). Authoritative unit cost exists only on `inventory_ledger_entries.unit_cost` (nullable `DECIMAL(18,4)`), `inventory_transaction_lines.unit_cost`, `purchase_receipt_lines.po_unit_price_base`, `sales_invoice_lines.unit_cost_snapshot`, and `inventory_count_snapshot_items.unit_cost`.
   - `stock_reconciliations` records ledger-vs-balance reconciliation runs (`DISCREPANCY_DETECTED` / `BALANCED` / `RESOLVED`).
4. **Purchasing & Receiving**:
   - `purchase_orders` (`status`: `DRAFT | PENDING_APPROVAL | APPROVED | REJECTED | PARTIALLY_RECEIVED | FULLY_RECEIVED | CLOSED | CANCELLED`, `currency_id`, `exchange_rate`, `grand_total`, `expected_delivery_date`), `purchase_order_lines` (`ordered_base_quantity`, `received_base_quantity`, `remaining_base_quantity`, `unit_price`), `purchase_order_approvals`.
   - `purchase_receipts` (`status`: `DRAFT | PENDING_APPROVAL | APPROVED | POSTED | REJECTED | CANCELLED | REVERSED`, `received_date`, `inventory_transaction_id`), `purchase_receipt_lines` (`received/accepted/damaged_stock/damaged_rejected/rejected/quarantine/reversed_base_quantity`, `po_unit_price_base`, `actual_supplier_price_base`, `price_variance_amount`, `inspection_status`), `purchase_receipt_inspections`, `purchase_price_variances`.
5. **POS, Register Sessions, Sales, Refunds & Shifts**:
   - **Three strictly distinct entities**:
     - `pos_terminals` (`DRAFT | ACTIVE | INACTIVE | MAINTENANCE | SUSPENDED | DECOMMISSIONED`; no heartbeat column). Linked to `pos_devices` (`last_seen_at TIMESTAMPTZ(6)?`, `status`, no `is_online` column or polling heartbeat) and `pos_terminal_warehouses`.
     - `pos_register_sessions` (`OPEN | CLOSING | CLOSED | PENDING_VARIANCE_APPROVAL | RECONCILED | FORCE_CLOSED`; authoritative drawer financials: `opening_balance`, `cash_sales_total`, `cash_refunds_total`, `cash_in_total`, `cash_out_total`, `adjustment_total`, `expected_cash`, `actual_cash`, `cash_variance`, `variance_approved`), paired via `pos_terminal_registers` & `pos_cash_registers`.
     - `pos_sessions` (terminal operating session: `OPEN | CLOSED | RECONCILED | FORCE_CLOSED`, `last_activity_at`, links to `register_session_id` & `device_id`) and `pos_employee_shifts` (`ACTIVE | HANDED_OVER | ENDED | FORCE_ENDED`, `started_at`, `ended_at`, `sales_count`, `sales_total`, `returns_total`, handover chain).
   - `pos_session_cash_movements` (`OPENING_FLOAT | CASH_SALE | CASH_REFUND | CASH_IN | CASH_OUT | ADJUSTMENT`).
   - `sales_invoices` (`pos_terminal_id`, `pos_session_id`, `register_session_id`, `employee_shift_id`, `cashier_employee_id`, `currency_id`, `exchange_rate`, `grand_total`, `posted_at`), `payment_transactions` (`payment_method`, `amount`, `currency_id`, `status`), `refund_requests` & `refund_payments`.
   - **Gap**: No HR attendance/clock-in table exists. `calendar_events` (`event_type = 'STAFF_SHIFT'`) links only to `store_id` with no `employee_id` FK.
6. **Stock Count**:
   - `inventory_count_plans`, `inventory_count_sessions` (`DRAFT | SCHEDULED | RELEASED | IN_PROGRESS | PAUSED | COUNT_COMPLETED | UNDER_REVIEW | RECOUNT_REQUIRED | PENDING_APPROVAL | APPROVED | POSTED | CLOSED | CANCELLED | REJECTED`), `inventory_count_snapshot_items`, `inventory_count_entries` (`round_number`, `snapshot_item_id`, `physical_quantity`), `inventory_count_assignments`, `inventory_count_variances` (`expected_quantity`, `final_counted_quantity`, `variance_quantity`, `variance_value`, `requires_recount`, `recount_status`, `is_approved`), `inventory_count_recounts`, `inventory_count_operational_locks` (`HARD_FREEZE | SOFT_LOCK | SNAPSHOT_COUNT`, `status`: `ACTIVE | RELEASED | OVERRIDDEN`, `warehouse_id`, `location_id?`, `inventory_item_id?`).
7. **Warehouse Transfers**:
   - `inventory_transfers` (`DRAFT | PENDING_APPROVAL | APPROVED | PARTIALLY_PICKED | PICKED | PARTIALLY_DISPATCHED | IN_TRANSIT | PARTIALLY_RECEIVED | RECEIVED | UNDER_INVESTIGATION | COMPLETED | CANCELLED | REJECTED`), `inventory_transfer_items` (`quantity_requested/approved/picked/dispatched/received_good/received_damaged/reconciled_loss/cancelled`, `unit_cost`), `inventory_transfer_pickings`, `inventory_transfer_dispatches`, `inventory_transfer_receipts`, `inventory_transfer_exceptions`, `inventory_transfer_settings` (`transit_warehouse_id`, `default_aging_sla_hours`).
   - Note: Transfers dispatch stock into the singleton virtual transit warehouse (`WH-TRANSIT-VIRTUAL`) under `stock_status = 'IN_TRANSIT'`—never into the destination warehouse's `AVAILABLE` stock.
8. **Notifications & Audit**:
   - `app_notifications` (16 columns: `id`, `company_id`, `branch_id?`, `recipient_employee_id?`, `target_permission_key?`, `event_type`, `entity_type`, `entity_id`, `title_en/ar`, `body_en/ar`, `action_url?`, `is_read`, `read_at?`, `created_at`). **Missing `acknowledged_at`, missing `severity`, and broadcast rows (`recipient_employee_id IS NULL`) share one `is_read` boolean.**
   - `security_audit_logs` (`actor_auth_id`, `actor_employee_id`, `event_type`, `target_entity_type`, `target_entity_id`, `old_values`, `new_values`, `reason`, `ip_address`, `user_agent`, `created_at`).

---

## 3. Operational Module Relationships

- **Company → Branch → Store ↔ Warehouse**: `companies.id ← branches.company_id ← stores.branch_id ↔ store_warehouses.store_id/warehouse_id → warehouses.id ← warehouse_service_branches.warehouse_id/branch_id` (`warehouses` also belongs to a primary `branch_id`).
- **Catalog → Stock → Procurement**: `products → product_variants → inventory_items → {stock_balances, inventory_ledger_entries, inventory_reorder_policies}`; `suppliers → purchase_orders/lines → purchase_receipts/lines → inventory_transactions/lines`.
- **Store/Warehouse → POS → Sales/Refunds**: `stores + warehouses → pos_terminals ↔ pos_terminal_registers ↔ pos_cash_registers → pos_register_sessions ← pos_sessions ← pos_employee_shifts → sales_invoices / payment_transactions / refund_requests`.
- **Warehouse → Stock Count & Transfers**: `warehouses → inventory_count_sessions → {snapshot_items, entries, variances, recounts, operational_locks}`; `warehouses (source/dest) ↔ inventory_transfers → WH-TRANSIT-VIRTUAL → {dispatches, receipts, exceptions}`.

---

## 4. Existing API Endpoints, Reusable Logic & Verified Code Quirks

### Existing Report/Dashboard/Notification Endpoints
- `src/routes/api/pos/reports/index.ts` (`GET ?type=dashboard|variance|performance|audit&format=csv`)
- `src/routes/api/refunds/reports.summary.ts` (`GET`)
- `src/routes/api/sales-channels/reports.ts` (`GET ?export=csv|json`)
- `src/routes/api/customers/export.ts` (`GET` CSV)
- `src/routes/api/promotion-reports/index.ts` & `src/routes/api/events.ts` *(currently unauthenticated/unscoped — do not copy their pattern!)*
- `src/modules/purchasing/api/purchasing-reports.api.ts` (`getPurchasingDashboardKPIsServerFn`, `getSupplierScorecardsServerFn`, `getDamagedGoodsBreakdownServerFn`)
- `src/modules/notifications/api/notifications.server.ts` (`getNotificationsFn`, `markNotificationReadFn`, `markAllNotificationsReadFn`)
- `src/modules/rbac/api/dashboard.server.ts` (`getSecurityDashboardMetricsServerFn`, `getSecurityAuditLogsServerFn`)
- `src/routes/index.tsx` *(renders hardcoded mock dashboard data; `requireAuth` unused)*

### Reusable Services & Math Utilities to Reuse Directly
- **RBAC & Audit**: `evaluateEffectivePermission` (`src/modules/rbac/schemas/override.schema.ts`), `authorizeOperation` & `resolveAuthorizedWarehouseScope` (`src/modules/rbac/services/operation-authorizer.server.ts`), `logSecurityEvent` (`src/modules/rbac/services/audit.server.ts`), `resolveAuthenticatedUser` (`src/modules/auth/services/auth-session.server.ts`).
- **Inventory & Reorder**: `resolveEffectiveReorderPolicy` (`src/modules/inventory/services/inventory-reorder.service.ts`), `StoreAvailabilityService` (`src/modules/stock-balance/services/store-availability.service.ts`), `StockReconciliationsService` (`src/modules/stock-balance/services/stock-reconciliations.service.ts`).
- **Products**: `LifecycleService.validateProductCompleteness` & `getApprovalHistory` (`src/modules/products/services/lifecycle.service.ts`).
- **Purchasing & Receiving**: `purchasing-calculations.ts`, `PurchaseReceiveService.getPOLineBalances`, `SupplierPricingService.getPriceVariances`, `PurchasingReportsService`.
- **POS**: `pos-math.ts` (`calculateExpectedCash`, `calculateCashVariance`, `isVarianceWithinTolerance`), `PosReportsService` (`src/modules/pos/services/pos-reports.service.ts`).
- **Stock Count**: `count-math.ts`, `CountLockService` (`src/modules/stock-count/services/count-lock.service.ts`).
- **Transfers**: `transfer-math.ts` (`calculateRemainingToDispatch`, `calculateRemainingInTransit`, `calculateLineValuation`), `transferReportingService` (`src/modules/transfers/services/transfer-reporting.service.ts`).
- **Formatting & Security Headers**: `formatMoney` (`src/lib/currency/currency-utils.ts`), `defaultSecurityHeaders` (`src/lib/security/headers.ts`).

### Six Verified Quirks/Bugs in Existing Code That Dashboard Must Guard Against
1. **`StockBalancesService.computeKPIForWhere` (`stock-balances.service.ts:839-923`)**: Sums `quantity_on_hand` across ALL `stock_status` values (`AVAILABLE`, `IN_TRANSIT`, `QUARANTINED`, `DAMAGED`, `BLOCKED`, `EXPIRED`) before subtracting `quantity_reserved`, inflating available stock. **Dashboard MUST filter `stock_status = 'AVAILABLE'` for `available_quantity` and bucket restricted statuses separately.**
2. **`WH-TRANSIT-VIRTUAL` in `stock_balances`**: The virtual transit warehouse holds active `IN_TRANSIT` transfer stock. **Dashboard inventory balances/KPIs MUST exclude `WH-TRANSIT-VIRTUAL` from physical warehouse totals while including it in transfer in-transit reconciliation.**
3. **`InventoryCountSession.total_items_counted` (`count-execution.service.ts:78-86`)**: Increments blindly on every entry/recount attempt. **Dashboard MUST compute progress via `COUNT(DISTINCT snapshot_item_id)` in `inventory_count_entries` against `COUNT(*)` in `inventory_count_snapshot_items`.**
4. **`CountReportsService.generateShrinkageReport` (`count-reports.service.ts:111-121`)**: Lacks status/`is_approved` filter. **Dashboard MUST filter to `is_approved = true` / `APPROVED|POSTED|CLOSED` for official shrinkage & accuracy.**
5. **`PurchasingReportsService.getDashboardKPIs` (`purchasing-reports.service.ts:67-80`)**: Includes `DRAFT` and `PENDING_APPROVAL` POs in committed totals. **Dashboard MUST restrict incoming stock strictly to `APPROVED` and `PARTIALLY_RECEIVED` POs (`remaining_base_quantity > 0`).**
6. **`PurchaseReceiveService.postPurchaseReceipt` (`purchase-receive.service.ts:982`)**: Passes `'QUARANTINE'` instead of `'QUARANTINED'` enum *(pre-existing bug in receiving; Dashboard should inspect `QUARANTINED` balances and flag inspection discrepancies cleanly)*.

---

## 5. Existing Permissions & Role Model Audit

- **Catalog Totals**: 29 modules (`modules.registry.ts`; `dashboard` is `id = 1`, `routePrefix = '/'`), **609 permissions** (`permissions.catalog.ts`), **48 default roles** (`default-roles.ts`: 5 `SYSTEM`, 43 `BUSINESS`).
- **Existing `dashboard.*` Permissions (1)**: Only `dashboard.analytics.view` (`moduleKey: 'dashboard'`, `sensitivity: 'STANDARD'`) exists, assigned to `super_admin` (`*`), `security_administrator`, `compliance_auditor`, `system_support`, `store_manager`, `assistant_manager`, `inventory_manager`, and `accountant`. Executive/management roles added later (`system_owner`, `company_admin`, `branch_manager`, `sales_manager`, `pos_manager`, `auditor`) lack even `dashboard.analytics.view`.
- **Overlapping Module Permissions**: `reports.sales.view`, `reports.inventory.view`, `reports.financial.view`; `purchasing.dashboard.view`; `pos.admin.dashboard.view`; `fulfillment.dashboard.view`; `promotions.dashboard.view`; 22 `*.reports.*` permissions; 14 `*.export*` permissions; **0 `notifications.*` permissions**.
- **Scope Types**: `'COMPANY' | 'BRANCH' | 'WAREHOUSE'` (`assignment_scopes` & `user_permission_overrides`).
- **RBAC Engine Gaps**:
  - `employeeRoleAssignment` queries in `authorization.server.ts` and `operation-authorizer.server.ts` ignore `effective_from` / `effective_to`.
  - `authorizeOperation` matches `BRANCH`/`WAREHOUSE` roles when `branchId`/`warehouseId` is omitted from input, so aggregate queries MUST use `resolveAuthorizedWarehouseScope` + explicit scope filtering.
  - `getMyAuthorizationServerFn` returns a flat union of permissions without branch/warehouse scope breakdown.

---

## 6. Existing RLS Policies & Security Risks

- **RLS Coverage**: 231/275 tables have `ENABLE ROW LEVEL SECURITY` (772 static policies + dynamic loops). Only **13** tables (`12` refund tables + `app_notifications`) have `FORCE ROW LEVEL SECURITY`. **44 tables lack RLS**, including all 13 RBAC/security tables (`users`, `employees`, `roles`, `permissions`, `role_permissions`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`, `approval_policies`, `approval_actions`, `security_audit_logs`, `modules`, `screens`), `event_outbox`, `calendar_events`, and 26 lookup/topology tables.
- **High-Risk RLS Findings**:
  1. **Prisma Bypasses RLS at Runtime**: `src/lib/db/prisma.ts` connects via `pg.Pool` (`DATABASE_URL`/`DIRECT_URL`) as `postgres` owner/superuser without setting `SET LOCAL ROLE` or `request.jwt.claims`. All Prisma queries rely on application-layer `company_id`, scope, and RBAC predicates.
  2. **Silent Fallback in `getTenantContext()` (`tenant-context.server.ts`)**: Falls back to `COMPANY-ENTERPRISE` with `employeeId: null` on missing/invalid sessions. Any endpoint not rejecting `employeeId === null` leaks company data.
  3. **33 Open `USING (true)` Tables**: All 12 `inventory_count_*` tables (`20261117200002`) and 21 `fulfillment_*`/`shipment_*` tables (`20261119000002`) grant unrestricted `authenticated` access at PostgreSQL RLS level.
  4. **Stale Permissive Policy on `products`**: `"products_modify_policy"` (`20261102000002`) lacks `company_id` and was never dropped by `20261103000002`.
  5. **Broadcast Notification Update Flaw**: `app_notifications` `UPDATE` policy permits any company user to mutate `is_read` on broadcast rows (`recipient_employee_id IS NULL`), and `NotificationService` currently delegates scope to `refundAuthorizationService`.
  6. **Active Unauthenticated Existing Routes** *(out of scope to modify silently, logged as security findings)*: `/api/events`, `/api/promotion-reports` (accepts arbitrary `?companyId=`), and `src/modules/rbac/api/dashboard.server.ts`.

---

## 7. Missing API Capabilities (Gap Analysis)

1. **Zero `/api/dashboard/*` routes** exist (`src/routes/index.tsx` is static mock data).
2. **No shared Dashboard response envelope, strict auth guard (`employeeId` required), or assignment-window-aware branch/warehouse scope validator**.
3. **68 missing `dashboard.*` permissions** (`69` required total; `1` reused: `dashboard.analytics.view`).
4. **No PostgreSQL aggregation queries/CTEs** for cross-module Executive Overview, Attention Center, Inventory Ledger-Cost Valuation, Catalog Health, POS vs Register vs Shift reconciliation, or 16 Analytics endpoints.
5. **No `acknowledged_at`, `severity`, or per-employee read receipts** on `app_notifications`, and no `notifications` permissions.
6. **No Supabase Realtime dashboard invalidation publisher/hook** (only `system:security-authorization` broadcast exists).
7. **No shared audited CSV/XLSX/PDF export engine** (`exceljs` not installed; PDF generator not installed; existing CSV exporters lack unified column-level RBAC redaction and audit logging).
8. **No HR attendance/schedule table** linked to `pos_employee_shifts` (requires documented mapping to `calendar_events` `STAFF_SHIFT` and shift metrics).

---

## 8. Recommended Implementation Approach

1. **Strict Phase 0 Gate**: Present this audit, source mapping, permission matrix, and minimal additive schema proposals (`68` permissions, `app_notification_receipts` + `severity`, optional `dashboard_export_jobs`, and targeted indexes) for review/approval before creating any migration.
2. **Zero Operational Duplication**: Read exclusively from existing operational tables via parameterized PostgreSQL CTEs (`prisma.$queryRaw`) and reuse existing math/service helpers.
3. **Defense-in-Depth Auth & Scope**: Never use `getTenantContext()` fallback; enforce strict auth + `DashboardAuthorizer` (checking `effective_from`/`effective_to` and `COMPANY`/`BRANCH`/`WAREHOUSE` scope) + explicit `company_id`/branch/warehouse predicates + optional `withDashboardRlsContext` transaction helper (`SET LOCAL ROLE authenticated` + `request.jwt.claim.sub`) where RLS is hardened.
4. **Incremental Delivery**: Follow Phases 1–7 from foundation/security → Overview/Products/Inventory → Purchasing/Receiving → POS/Shifts → Stock Count/Transfers → Notifications/Analytics → Realtime/Export/Optimization & Verification.
