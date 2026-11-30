# Tasks: Company-Wide Inventory & POS Dashboard API

**Input**: Design documents from `/specs/021-company-dashboard-api/`  
**Prerequisites**: `plan.md`, `spec.md`, `phase-0-audit.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Comprehensive automated tests (API contracts, 10-persona RBAC & scope isolation, PostgreSQL RLS verification, business calculation rules, Supabase Realtime invalidation, and cross-module regression) are explicitly required by the specification (`SC-001`–`SC-010`) and included in each story phase.

**Organization**: Tasks are grouped by Setup, Foundational (blocking prerequisites), User Stories (`US1`–`US9` in priority order), and Polish/Optimization.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks in the same phase)
- **[Story]**: User story label (`[US1]`–`[US9]`) for User Story phases only (omitted in Setup, Foundational, and Polish phases)
- Every task includes an exact target file path.

## Path Conventions

- **Domain Module**: `src/modules/dashboard/` (`security/`, `permissions/`, `schemas/`, `services/`, `repositories/`, `export/`, `realtime/`, `types/`, `utils/`)
- **API Routes (TanStack Start)**: `src/routes/api/dashboard/`
- **Automated Tests (Vitest)**: `src/test/dashboard/`
- **Migrations**: `prisma/migrations/`
- **Documentation**: `specs/021-company-dashboard-api/`, `docs/api/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the `src/modules/dashboard/` layered architecture, shared response/error utilities, PK-aware Zod validation, permission key registry, and multi-currency conversion helper.

- [X] T001 Create layered directory structure under `src/modules/dashboard/` and route folder tree under `src/routes/api/dashboard/`
- [X] T002 [P] Implement BigInt/Decimal safe JSON serializer and standard `{ success, data, meta }` / `{ success, error }` envelope helpers with `defaultSecurityHeaders` in `src/modules/dashboard/utils/api-response.ts`
- [X] T003 [P] Implement shared dashboard error classes (`DashboardAuthError`, `DashboardForbiddenError`, `DashboardScopeViolationError`, `DashboardValidationError`, `DashboardNotFoundError`, `DashboardUnsupportedFormatError`) in `src/modules/dashboard/utils/dashboard-errors.ts`
- [X] T004 [P] Implement PK-type-aware Zod identifier schemas (`NumericBigIntIdSchema`, `UuidIdSchema`, `TerminalIdSchema`), date-range validator (max 366 days), pagination (`page_size <= 100`), sort whitelist helper, and `DashboardCommonFilterSchema` in `src/modules/dashboard/schemas/dashboard-filters.schema.ts`
- [X] T005 [P] Implement shared TypeScript DTOs and domain filter types in `src/modules/dashboard/types/dashboard.types.ts`
- [X] T006 [P] Implement `DASHBOARD_PERMISSIONS` catalog constants (69 keys: 1 reused `dashboard.analytics.view` plus 68 new) and endpoint-to-permission metadata map in `src/modules/dashboard/permissions/dashboard-permissions.ts`
- [X] T007 [P] Implement company base-currency resolution and `currency_rates` (`SPOT`) conversion helper with explicit `PARTIAL_UNCONVERTED` and `by_currency` fallback in `src/modules/dashboard/services/dashboard-currency.service.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Apply approved RBAC permissions migration, build strict authentication/RBAC/scope/RLS guards, and establish shared SQL scope helpers and test fixtures.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete. Execute `T008`–`T010` only after Phase 0 audit & Migration A approval.

- [X] T008 Create idempotent SQL migration inserting the 68 missing `dashboard.*` permissions under module `dashboard` (`ON CONFLICT (key) DO NOTHING`), conservative `role_permissions` grants per `contracts/permission-matrix.md`, and `security_audit_logs` record in `prisma/migrations/20261130000001_dashboard_permissions_and_roles/migration.sql`
- [X] T009 [P] Register the 68 new `dashboard.*` permission definitions (reusing existing `dashboard.analytics.view`) in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T010 [P] Add conservative dashboard role-permission mappings for executive, management, and domain roles in `src/modules/rbac/registry/default-roles.ts`
- [X] T011 Implement strict authentication context resolver `requireDashboardAuth` wrapping `resolveAuthenticatedUser` and enforcing active non-blocked `Employee` (never falling back to anonymous `COMPANY-ENTERPRISE`) in `src/modules/dashboard/security/auth-context.server.ts`
- [X] T012 Implement `DashboardAuthorizer` reusing `evaluateEffectivePermission` and `resolveAuthorizedWarehouseScope` with `effectiveFrom`/`effectiveTo` assignment window checks, `dashboard.filters.use` check, strict `COMPANY`/`BRANCH`/`WAREHOUSE` scope intersection, and branch-warehouse validation in `src/modules/dashboard/security/authorizer.server.ts`
- [X] T013 [P] Implement PostgreSQL RLS defense-in-depth transaction helper `withDashboardRlsContext` (`SET LOCAL ROLE authenticated` plus `request.jwt.claim.sub` propagation) in `src/modules/dashboard/security/rls-context.server.ts`
- [X] T014 [P] Implement reusable `createDashboardGetHandler` and `createDashboardPostHandler` route wrappers wiring auth, RBAC, scope validation, Zod parsing, safe error scrubbing, and response metadata in `src/modules/dashboard/security/dashboard-route-handler.server.ts`
- [X] T015 [P] Implement virtual transit warehouse exclusion helper (`WH-TRANSIT-VIRTUAL`) and parameterized SQL scope predicate builder in `src/modules/dashboard/repositories/dashboard-sql-helpers.ts`
- [X] T016 [P] Create shared Vitest dashboard test harness and multi-persona fixtures (10 security personas, branches, warehouses, inventory, POs, POS sessions, shifts, counts, transfers) in `src/test/dashboard/helpers/dashboard-test-fixtures.ts`

**Checkpoint**: Foundation ready — user story implementation (`US1`–`US9`) can now proceed sequentially or in parallel.

---

## Phase 3: User Story 1 — Unified Executive Overview, KPIs & Operational Attention Center (Priority: P1) 🎯 MVP

**Goal**: Deliver unified company-wide Overview summary, KPI cards, prioritized operational attention alerts (filtered by user permissions and scope), recent operational activities, and comparative trend series across all modules.

**Independent Test**: Open Overview endpoints with company-wide vs branch-restricted credentials and verify all 5 KPI sections match underlying authoritative sources, alerts respect `required_permission` and scope, and unauthorized financial figures are omitted.

### Tests for User Story 1

- [X] T017 [P] [US1] Write API contract and KPI accuracy tests for `/api/dashboard/overview/*` covering Products, Inventory, Purchasing, POS, Stock Count KPIs, attention alert permission filtering, and branch/warehouse filters in `src/test/dashboard/overview.api.test.ts`

### Implementation for User Story 1

- [X] T018 [US1] Implement PostgreSQL CTE repository for overview summary, KPIs, 9-type union attention alerts, recent activity feed, and trend series in `src/modules/dashboard/repositories/dashboard-overview.repository.ts`
- [X] T019 [US1] Implement `DashboardOverviewService` enforcing secondary metric redaction (`stock_valuation`, `cash_reconciliation_discrepancies`), alert permission/scope post-filtering, and currency conversion in `src/modules/dashboard/services/dashboard-overview.service.ts`
- [X] T020 [P] [US1] Implement `GET /api/dashboard/overview/summary` route in `src/routes/api/dashboard/overview/summary.ts`
- [X] T021 [P] [US1] Implement `GET /api/dashboard/overview/kpis` route in `src/routes/api/dashboard/overview/kpis.ts`
- [X] T022 [P] [US1] Implement `GET /api/dashboard/overview/attention` route in `src/routes/api/dashboard/overview/attention.ts`
- [X] T023 [P] [US1] Implement `GET /api/dashboard/overview/activity` route in `src/routes/api/dashboard/overview/activity.ts`
- [X] T024 [P] [US1] Implement `GET /api/dashboard/overview/trends` route in `src/routes/api/dashboard/overview/trends.ts`

**Checkpoint**: User Story 1 (MVP) is complete and independently testable.

---

## Phase 4: User Story 2 — Granular Role-Based Access Control, Data Scope Enforcement & Financial Data Protection (Priority: P1)

**Goal**: Verify and expose authoritative authorization metadata for UI rendering, field-level financial redaction, and database-level RLS isolation across all 10 required security personas.

**Independent Test**: Execute the 10-persona RBAC test suite and RLS isolation suite, verifying zero unauthorized data exposure across API endpoints, filter tampering attempts, and PostgreSQL `authenticated` role queries.

### Tests for User Story 2

- [X] T025 [P] [US2] Write 10-persona RBAC and scope isolation test suite covering unauthenticated, missing `dashboard.view`, overview-only, tab-without-metric, branch/warehouse tampering, expired assignment, cross-user notification, and unauthorized export/financial analytics in `src/test/dashboard/rbac-security.test.ts`
- [X] T026 [P] [US2] Write database-level PostgreSQL RLS enforcement tests verifying `withDashboardRlsContext` and company/branch/warehouse isolation in `src/test/dashboard/rls-enforcement.test.ts`

### Implementation for User Story 2

- [X] T027 [US2] Implement `DashboardPermissionMetadataService` computing effective `permissions` boolean map and authorized `scope` (`is_unrestricted`, `allowed_branch_ids`, `allowed_warehouse_ids`) in `src/modules/dashboard/permissions/permission-metadata.service.ts`
- [X] T028 [US2] Implement `GET /api/dashboard/auth/permissions` route returning UI authorization contract metadata in `src/routes/api/dashboard/auth.permissions.ts`
- [X] T029 [US2] Implement field-level sensitive metric redaction utility for cost, valuation, PPV, POS sales/refunds, cash variance, and financial analytics fields in `src/modules/dashboard/security/field-redactor.ts`

**Checkpoint**: User Stories 1 and 2 are independently verified with full RBAC & RLS protection.

---

## Phase 5: User Story 3 — Inventory Balances, Availability, Valuation & Integrity Monitoring (Priority: P1)

**Goal**: Deliver all 13 Inventory Dashboard endpoints strictly enforcing `AVAILABLE`-only availability (no double-subtraction of `DAMAGED`/`QUARANTINED`), `WH-TRANSIT-VIRTUAL` exclusion, item/warehouse reorder override precedence, ledger-cost valuation, eligible incoming stock, and read-only integrity alerts.

**Independent Test**: Verify Inventory API responses against a test dataset containing `AVAILABLE`, `RESERVED`, `DAMAGED`, `QUARANTINED`, `IN_TRANSIT`, warehouse reorder overrides, approved vs cancelled POs, ledger unit costs, and negative stock anomalies.

### Tests for User Story 3

- [X] T030 [P] [US3] Write Inventory API and business-rule tests covering `AVAILABLE`-only subtraction, `WH-TRANSIT-VIRTUAL` exclusion, reorder policy override precedence, ledger-cost valuation (never selling price), incoming stock eligibility, and read-only negative-stock integrity alerts in `src/test/dashboard/inventory.api.test.ts`

### Implementation for User Story 3

- [X] T031 [US3] Implement PostgreSQL CTE repository for all 13 inventory endpoints (reusing `InventoryReorderPolicy` precedence, `DISTINCT ON` latest `inventory_ledger_entries.unit_cost`, `stock_reservations`, `stock_reconciliations`, and negative balance checks) in `src/modules/dashboard/repositories/dashboard-inventory.repository.ts`
- [X] T032 [US3] Implement `DashboardInventoryService` enforcing valuation permission redaction, `unvalued_quantity` reporting, and read-only integrity alerts in `src/modules/dashboard/services/dashboard-inventory.service.ts`
- [X] T033 [P] [US3] Implement `GET /api/dashboard/inventory/summary` route in `src/routes/api/dashboard/inventory/summary.ts`
- [X] T034 [P] [US3] Implement `GET /api/dashboard/inventory/balances` route in `src/routes/api/dashboard/inventory/balances.ts`
- [X] T035 [P] [US3] Implement `GET /api/dashboard/inventory/low-stock` route in `src/routes/api/dashboard/inventory/low-stock.ts`
- [X] T036 [P] [US3] Implement `GET /api/dashboard/inventory/out-of-stock` route in `src/routes/api/dashboard/inventory/out-of-stock.ts`
- [X] T037 [P] [US3] Implement `GET /api/dashboard/inventory/valuation` route in `src/routes/api/dashboard/inventory/valuation.ts`
- [X] T038 [P] [US3] Implement `GET /api/dashboard/inventory/incoming` route in `src/routes/api/dashboard/inventory/incoming.ts`
- [X] T039 [P] [US3] Implement `GET /api/dashboard/inventory/reserved` route in `src/routes/api/dashboard/inventory/reserved.ts`
- [X] T040 [P] [US3] Implement `GET /api/dashboard/inventory/damaged` route in `src/routes/api/dashboard/inventory/damaged.ts`
- [X] T041 [P] [US3] Implement `GET /api/dashboard/inventory/movements` route in `src/routes/api/dashboard/inventory/movements.ts`
- [X] T042 [P] [US3] Implement `GET /api/dashboard/inventory/by-warehouse` route in `src/routes/api/dashboard/inventory/by-warehouse.ts`
- [X] T043 [P] [US3] Implement `GET /api/dashboard/inventory/by-location` route in `src/routes/api/dashboard/inventory/by-location.ts`
- [X] T044 [P] [US3] Implement `GET /api/dashboard/inventory/slow-moving` route in `src/routes/api/dashboard/inventory/slow-moving.ts`
- [X] T045 [P] [US3] Implement `GET /api/dashboard/inventory/integrity` route in `src/routes/api/dashboard/inventory/integrity.ts`

**Checkpoint**: User Story 3 (all 13 Inventory endpoints) is complete and verified.

---

## Phase 6: User Story 4 — Product Catalog Status, Pending Approvals & Movement Health (Priority: P2)

**Goal**: Deliver all 9 Products Dashboard endpoints covering status distribution, pending approvals, accurate catalog health (never flagging optional SKU, barcode, image, price, or tax fields as missing), movement rankings, and product operational details.

**Independent Test**: Verify Products API responses against active, inactive, draft, and pending-approval products (including valid products omitting optional barcode/image/tax attributes) and varied outbound movement histories.

### Tests for User Story 4

- [X] T046 [P] [US4] Write Products API tests covering status distribution, `ProductApprovalHistory` pending approvals, mandatory-only catalog completeness rules, top/slow/non-moving products, and product detail views in `src/test/dashboard/products.api.test.ts`

### Implementation for User Story 4

- [X] T047 [US4] Implement PostgreSQL repository for all 9 product endpoints reusing `CreateProductInputSchema` and `LifecycleService.validateProductCompleteness` completeness rules in `src/modules/dashboard/repositories/dashboard-products.repository.ts`
- [X] T048 [US4] Implement `DashboardProductsService` with permission-gated cost/revenue projection and movement lookback handling in `src/modules/dashboard/services/dashboard-products.service.ts`
- [X] T049 [P] [US4] Implement `GET /api/dashboard/products/summary` route in `src/routes/api/dashboard/products/summary.ts`
- [X] T050 [P] [US4] Implement `GET /api/dashboard/products/statuses` route in `src/routes/api/dashboard/products/statuses.ts`
- [X] T051 [P] [US4] Implement `GET /api/dashboard/products/pending-approval` route in `src/routes/api/dashboard/products/pending-approval.ts`
- [X] T052 [P] [US4] Implement `GET /api/dashboard/products/catalog-health` route in `src/routes/api/dashboard/products/catalog-health.ts`
- [X] T053 [P] [US4] Implement `GET /api/dashboard/products/missing-data` route in `src/routes/api/dashboard/products/missing-data.ts`
- [X] T054 [P] [US4] Implement `GET /api/dashboard/products/top-moving` route in `src/routes/api/dashboard/products/top-moving.ts`
- [X] T055 [P] [US4] Implement `GET /api/dashboard/products/slow-moving` route in `src/routes/api/dashboard/products/slow-moving.ts`
- [X] T056 [P] [US4] Implement `GET /api/dashboard/products/non-moving` route in `src/routes/api/dashboard/products/non-moving.ts`
- [X] T057 [P] [US4] Implement `GET /api/dashboard/products/:productId` route in `src/routes/api/dashboard/products/$productId.ts`

**Checkpoint**: User Story 4 (all 9 Products endpoints) is complete and verified.

---

## Phase 7: User Story 5 — Purchasing Pipeline, Receiving Operations & Supplier Variance Visibility (Priority: P2)

**Goal**: Deliver all 9 Purchasing and 6 Receiving read-only endpoints with accurate partial receiving remaining quantities, unit conversions, 6-way inspection breakdowns, supplier performance, lead times, and purchase price variances.

**Independent Test**: Verify Purchasing and Receiving APIs against draft, pending-approval, approved, partially-received, overdue, and cancelled POs plus unit-converted and inspected receipts with price variances, confirming zero operational mutations.

### Tests for User Story 5

- [X] T058 [P] [US5] Write Purchasing and Receiving API tests verifying PO lifecycle states, partial receiving remaining quantities, overdue POs, receipt unit conversion, ordered/received/accepted/rejected/damaged/remaining breakdowns, PPV rules, and read-only safety in `src/test/dashboard/purchasing-receiving.api.test.ts`

### Implementation for User Story 5

- [X] T059 [P] [US5] Implement PostgreSQL repository for all 9 Purchasing views across `purchase_orders`, `purchase_order_lines`, `purchase_order_approvals`, `suppliers`, `supplier_evaluations`, and `purchase_price_variances` in `src/modules/dashboard/repositories/dashboard-purchasing.repository.ts`
- [X] T060 [P] [US5] Implement PostgreSQL repository for all 6 Receiving views across `purchase_receipts`, `purchase_receipt_lines`, `purchase_receipt_inspections`, and `purchase_price_variances` in `src/modules/dashboard/repositories/dashboard-receiving.repository.ts`
- [X] T061 [P] [US5] Implement `DashboardPurchasingService` reusing `purchasing-calculations.ts`, currency conversion, and PPV permission gates in `src/modules/dashboard/services/dashboard-purchasing.service.ts`
- [X] T062 [P] [US5] Implement `DashboardReceivingService` exposing 6-way receipt quantities, approved unit conversions, and PPV permission gates in `src/modules/dashboard/services/dashboard-receiving.service.ts`
- [X] T063 [P] [US5] Implement `GET /api/dashboard/purchasing/summary` route in `src/routes/api/dashboard/purchasing/summary.ts`
- [X] T064 [P] [US5] Implement `GET /api/dashboard/purchasing/orders` route in `src/routes/api/dashboard/purchasing/orders.ts`
- [X] T065 [P] [US5] Implement `GET /api/dashboard/purchasing/pending-approval` route in `src/routes/api/dashboard/purchasing/pending-approval.ts`
- [X] T066 [P] [US5] Implement `GET /api/dashboard/purchasing/awaiting-delivery` route in `src/routes/api/dashboard/purchasing/awaiting-delivery.ts`
- [X] T067 [P] [US5] Implement `GET /api/dashboard/purchasing/partially-received` route in `src/routes/api/dashboard/purchasing/partially-received.ts`
- [X] T068 [P] [US5] Implement `GET /api/dashboard/purchasing/overdue` route in `src/routes/api/dashboard/purchasing/overdue.ts`
- [X] T069 [P] [US5] Implement `GET /api/dashboard/purchasing/supplier-performance` route in `src/routes/api/dashboard/purchasing/supplier-performance.ts`
- [X] T070 [P] [US5] Implement `GET /api/dashboard/purchasing/price-variance` route in `src/routes/api/dashboard/purchasing/price-variance.ts`
- [X] T071 [P] [US5] Implement `GET /api/dashboard/purchasing/lead-time` route in `src/routes/api/dashboard/purchasing/lead-time.ts`
- [X] T072 [P] [US5] Implement `GET /api/dashboard/receiving/summary` route in `src/routes/api/dashboard/receiving/summary.ts`
- [X] T073 [P] [US5] Implement `GET /api/dashboard/receiving/pending` route in `src/routes/api/dashboard/receiving/pending.ts`
- [X] T074 [P] [US5] Implement `GET /api/dashboard/receiving/history` route in `src/routes/api/dashboard/receiving/history.ts`
- [X] T075 [P] [US5] Implement `GET /api/dashboard/receiving/discrepancies` route in `src/routes/api/dashboard/receiving/discrepancies.ts`
- [X] T076 [P] [US5] Implement `GET /api/dashboard/receiving/inspection` route in `src/routes/api/dashboard/receiving/inspection.ts`
- [X] T077 [P] [US5] Implement `GET /api/dashboard/receiving/supplier-variance` route in `src/routes/api/dashboard/receiving/supplier-variance.ts`

**Checkpoint**: User Story 5 (all 15 Purchasing & Receiving endpoints) is complete and verified.

---

## Phase 8: User Story 6 — POS Operations, Register Sessions & Independent Employee Shift Monitoring (Priority: P2)

**Goal**: Deliver all 9 POS and 7 Employee Shifts endpoints keeping POS Terminals, Register Sessions, and Employee Shifts strictly independent, exposing full cash drawer variance reconciliation (`pos-math.ts`), and reporting device heartbeats honestly without fabricating online state.

**Independent Test**: Verify POS and Shifts APIs against active terminals without open register sessions, multi-shift register sessions with handovers, and closed drawers with cash pay-in/pay-out/refund movements.

### Tests for User Story 6

- [X] T078 [P] [US6] Write POS and Shifts API tests verifying `PosTerminal`/`PosRegisterSession`/`PosEmployeeShift` independence, `pos_devices.last_seen_at` reporting, full cash variance formula (`pos-math.ts`), `calendar_events` upcoming shifts, and sales/cash-variance redaction in `src/test/dashboard/pos-shifts.api.test.ts`

### Implementation for User Story 6

- [X] T079 [P] [US6] Implement PostgreSQL repository for all 9 POS endpoints across `pos_terminals`, `pos_devices`, `pos_register_sessions`, `pos_sessions`, `pos_session_cash_movements`, `sales_invoices`, `payment_transactions`, and `refund_requests` in `src/modules/dashboard/repositories/dashboard-pos.repository.ts`
- [X] T080 [P] [US6] Implement PostgreSQL repository for all 7 Shifts endpoints across `pos_employee_shifts`, `pos_register_sessions`, and `calendar_events` (`STAFF_SHIFT`) in `src/modules/dashboard/repositories/dashboard-shifts.repository.ts`
- [X] T081 [P] [US6] Implement `DashboardPosService` reusing `pos-math.ts` (`calculateExpectedCash`, `calculateCashVariance`) and sensitive POS permission gates in `src/modules/dashboard/services/dashboard-pos.service.ts`
- [X] T082 [P] [US6] Implement `DashboardShiftsService` enforcing independent shift lifecycles and explicit `data_source_note` for POS-derived attendance metrics in `src/modules/dashboard/services/dashboard-shifts.service.ts`
- [X] T083 [P] [US6] Implement `GET /api/dashboard/pos/summary` route in `src/routes/api/dashboard/pos/summary.ts`
- [X] T084 [P] [US6] Implement `GET /api/dashboard/pos/terminals` route in `src/routes/api/dashboard/pos/terminals.ts`
- [X] T085 [P] [US6] Implement `GET /api/dashboard/pos/register-sessions` route in `src/routes/api/dashboard/pos/register-sessions.ts`
- [X] T086 [P] [US6] Implement `GET /api/dashboard/pos/active-sessions` route in `src/routes/api/dashboard/pos/active-sessions.ts`
- [X] T087 [P] [US6] Implement `GET /api/dashboard/pos/awaiting-close` route in `src/routes/api/dashboard/pos/awaiting-close.ts`
- [X] T088 [P] [US6] Implement `GET /api/dashboard/pos/sales-summary` route in `src/routes/api/dashboard/pos/sales-summary.ts`
- [X] T089 [P] [US6] Implement `GET /api/dashboard/pos/payment-summary` route in `src/routes/api/dashboard/pos/payment-summary.ts`
- [X] T090 [P] [US6] Implement `GET /api/dashboard/pos/refunds` route in `src/routes/api/dashboard/pos/refunds.ts`
- [X] T091 [P] [US6] Implement `GET /api/dashboard/pos/cash-variances` route in `src/routes/api/dashboard/pos/cash-variances.ts`
- [X] T092 [P] [US6] Implement `GET /api/dashboard/shifts/summary` route in `src/routes/api/dashboard/shifts/summary.ts`
- [X] T093 [P] [US6] Implement `GET /api/dashboard/shifts/active` route in `src/routes/api/dashboard/shifts/active.ts`
- [X] T094 [P] [US6] Implement `GET /api/dashboard/shifts/upcoming` route in `src/routes/api/dashboard/shifts/upcoming.ts`
- [X] T095 [P] [US6] Implement `GET /api/dashboard/shifts/completed` route in `src/routes/api/dashboard/shifts/completed.ts`
- [X] T096 [P] [US6] Implement `GET /api/dashboard/shifts/exceptions` route in `src/routes/api/dashboard/shifts/exceptions.ts`
- [X] T097 [P] [US6] Implement `GET /api/dashboard/shifts/attendance` route in `src/routes/api/dashboard/shifts/attendance.ts`
- [X] T098 [P] [US6] Implement `GET /api/dashboard/shifts/reconciliation` route in `src/routes/api/dashboard/shifts/reconciliation.ts`

**Checkpoint**: User Story 6 (all 16 POS & Shifts endpoints) is complete and verified.

---

## Phase 9: User Story 7 — Stock Count Progress, Discrepancies, Operational Restrictions & Warehouse Transfer Pipeline (Priority: P2)

**Goal**: Deliver all 8 Stock Count and 8 Warehouse Transfers endpoints accurately computing distinct eligible item progress with latest valid recount results, exposing warehouse-scoped count locks without blocking unrelated branches, excluding unapproved adjustments from official balances, and never counting in-transit transfers as destination stock.

**Independent Test**: Verify Stock Count and Transfers APIs against multi-round recount sessions with active `HARD_FREEZE` locks on one warehouse and partially received in-transit transfers between warehouses.

### Tests for User Story 7

- [X] T099 [P] [US7] Write Stock Count and Transfers API tests verifying `COUNT(DISTINCT snapshot_item_id)` progress, latest valid recount selection, unapproved adjustment exclusion, warehouse-scoped operational lock visibility, and in-transit transfer destination exclusion in `src/test/dashboard/stock-count-transfers.api.test.ts`

### Implementation for User Story 7

- [X] T100 [P] [US7] Implement PostgreSQL repository for all 8 Stock Count endpoints using `COUNT(DISTINCT snapshot_item_id)`, `DISTINCT ON` latest recount round, and `inventory_count_operational_locks` in `src/modules/dashboard/repositories/dashboard-stock-count.repository.ts`
- [X] T101 [P] [US7] Implement PostgreSQL repository for all 8 Warehouse Transfers endpoints across `inventory_transfers`, `inventory_transfer_items`, `dispatches`, `receipts`, and `exceptions` in `src/modules/dashboard/repositories/dashboard-transfers.repository.ts`
- [X] T102 [P] [US7] Implement `DashboardStockCountService` reusing `count-math.ts` and `CountLockService` restriction metadata in `src/modules/dashboard/services/dashboard-stock-count.service.ts`
- [X] T103 [P] [US7] Implement `DashboardTransfersService` reusing `transfer-math.ts` and `transferReportingService` in `src/modules/dashboard/services/dashboard-transfers.service.ts`
- [X] T104 [P] [US7] Implement `GET /api/dashboard/stock-count/summary` route in `src/routes/api/dashboard/stock-count/summary.ts`
- [X] T105 [P] [US7] Implement `GET /api/dashboard/stock-count/active` route in `src/routes/api/dashboard/stock-count/active.ts`
- [X] T106 [P] [US7] Implement `GET /api/dashboard/stock-count/planned` route in `src/routes/api/dashboard/stock-count/planned.ts`
- [X] T107 [P] [US7] Implement `GET /api/dashboard/stock-count/awaiting-review` route in `src/routes/api/dashboard/stock-count/awaiting-review.ts`
- [X] T108 [P] [US7] Implement `GET /api/dashboard/stock-count/awaiting-approval` route in `src/routes/api/dashboard/stock-count/awaiting-approval.ts`
- [X] T109 [P] [US7] Implement `GET /api/dashboard/stock-count/variances` route in `src/routes/api/dashboard/stock-count/variances.ts`
- [X] T110 [P] [US7] Implement `GET /api/dashboard/stock-count/recounts` route in `src/routes/api/dashboard/stock-count/recounts.ts`
- [X] T111 [P] [US7] Implement `GET /api/dashboard/stock-count/:countId` route in `src/routes/api/dashboard/stock-count/$countId.ts`
- [X] T112 [P] [US7] Implement `GET /api/dashboard/transfers/summary` route in `src/routes/api/dashboard/transfers/summary.ts`
- [X] T113 [P] [US7] Implement `GET /api/dashboard/transfers/pending` route in `src/routes/api/dashboard/transfers/pending.ts`
- [X] T114 [P] [US7] Implement `GET /api/dashboard/transfers/awaiting-approval` route in `src/routes/api/dashboard/transfers/awaiting-approval.ts`
- [X] T115 [P] [US7] Implement `GET /api/dashboard/transfers/preparing` route in `src/routes/api/dashboard/transfers/preparing.ts`
- [X] T116 [P] [US7] Implement `GET /api/dashboard/transfers/in-transit` route in `src/routes/api/dashboard/transfers/in-transit.ts`
- [X] T117 [P] [US7] Implement `GET /api/dashboard/transfers/partial-receiving` route in `src/routes/api/dashboard/transfers/partial-receiving.ts`
- [X] T118 [P] [US7] Implement `GET /api/dashboard/transfers/exceptions` route in `src/routes/api/dashboard/transfers/exceptions.ts`
- [X] T119 [P] [US7] Implement `GET /api/dashboard/transfers/history` route in `src/routes/api/dashboard/transfers/history.ts`

**Checkpoint**: User Story 7 (all 16 Stock Count & Transfers endpoints) is complete and verified.

---

## Phase 10: User Story 8 — Actionable Notifications & Real-Time Live Dashboard Refresh (Priority: P3)

**Goal**: Deliver all 8 Notifications endpoints backed by per-employee read/acknowledge receipts (`app_notification_receipts`) plus Supabase Realtime Broadcast invalidation across all 12 operational event categories without Redis or sensitive Realtime payloads.

**Independent Test**: Verify per-employee notification read/acknowledge isolation, cross-employee denial, audit logging on acknowledge, and Realtime tab-scoped debounced query invalidation, cleanup, reconnect, and session-expiry teardown.

**⚠️ Gate**: Apply `T120`–`T121` (Migration B) only with Phase 0 migration approval.

### Migration & Tests for User Story 8

- [X] T120 [US8] Create Migration B adding `app_notifications.severity`, `app_notification_receipts` with `ENABLE` and `FORCE ROW LEVEL SECURITY`, and hardened `p_app_notifications_update` policy in `prisma/migrations/20261130000002_dashboard_notification_receipts/migration.sql`
- [X] T121 [US8] Add `severity` and `AppNotificationReceipt` model mapping to `prisma/schema.prisma` and regenerate Prisma Client
- [X] T122 [P] [US8] Write Notifications API tests verifying personal vs permission/branch-targeted filtering, per-employee broadcast read/ack isolation, cross-employee access denial, and acknowledgement audit logging in `src/test/dashboard/notifications.api.test.ts`
- [X] T123 [P] [US8] Write Supabase Realtime tests verifying tab-scoped channel subscriptions, 500ms debouncing, deduplication, unmount cleanup, reconnect recovery, expired-session teardown, and zero unauthorized updates in `src/test/dashboard/realtime.test.ts`

### Implementation for User Story 8

- [X] T124 [US8] Implement PostgreSQL repository for `app_notifications` joined with per-employee `app_notification_receipts` in `src/modules/dashboard/repositories/dashboard-notifications.repository.ts`
- [X] T125 [US8] Implement `DashboardNotificationsService` validating recipient ownership, permission targeting, branch scope, and auditing acknowledgements via `logSecurityEvent` in `src/modules/dashboard/services/dashboard-notifications.service.ts`
- [X] T126 [P] [US8] Implement `GET /api/dashboard/notifications/summary` route in `src/routes/api/dashboard/notifications/summary.ts`
- [X] T127 [P] [US8] Implement `GET /api/dashboard/notifications` route in `src/routes/api/dashboard/notifications/index.ts`
- [X] T128 [P] [US8] Implement `GET /api/dashboard/notifications/unread` route in `src/routes/api/dashboard/notifications/unread.ts`
- [X] T129 [P] [US8] Implement `GET /api/dashboard/notifications/critical` route in `src/routes/api/dashboard/notifications/critical.ts`
- [X] T130 [P] [US8] Implement `GET /api/dashboard/notifications/:notificationId` route in `src/routes/api/dashboard/notifications/$notificationId.ts`
- [X] T131 [P] [US8] Implement `POST /api/dashboard/notifications/:notificationId/read` route in `src/routes/api/dashboard/notifications/$notificationId.read.ts`
- [X] T132 [P] [US8] Implement `POST /api/dashboard/notifications/:notificationId/acknowledge` route in `src/routes/api/dashboard/notifications/$notificationId.acknowledge.ts`
- [X] T133 [P] [US8] Implement `POST /api/dashboard/notifications/read-all` route in `src/routes/api/dashboard/notifications/read-all.ts`
- [X] T134 [P] [US8] Implement server-side invalidation-only Supabase Realtime Broadcast publisher covering all 12 domain event categories in `src/modules/dashboard/realtime/dashboard-realtime-publisher.server.ts`
- [X] T135 [P] [US8] Implement client-side debounced, deduped, tab-scoped, auth-aware `useDashboardRealtime` React Query invalidation hook in `src/modules/dashboard/realtime/useDashboardRealtime.ts`

**Checkpoint**: User Story 8 (Notifications & Realtime live invalidation) is complete and verified.

---

## Phase 11: User Story 9 — Cross-Functional Business Analytics & Audited Data Exports (Priority: P3)

**Goal**: Deliver all 16 Analytics endpoints (respecting multi-currency conversion, timezone conventions, and financial permissions) and all 3 audited Export endpoints (CSV with UTF-8 BOM & formula-injection protection, `.xlsx` via `exceljs`, and column-level RBAC redaction).

**Independent Test**: Verify all 16 Analytics endpoints across multi-currency datasets and financial permission gates, and verify CSV/XLSX exports enforce filters, omit unauthorized columns, handle unsupported PDF cleanly (`422 UNSUPPORTED_FORMAT`), and log security audit records.

### Dependencies, Optional Migration C & Tests for User Story 9

- [X] T136 [US9] Install `exceljs` dependency via `pnpm add exceljs` and verify lockfile update in `package.json`
- [X] T137 [US9] Create optional Migration C (`dashboard_export_jobs` with `FORCE ROW LEVEL SECURITY` scoped to `requested_by_employee_id = current_employee_id()`) in `prisma/migrations/20261130000003_dashboard_export_jobs/migration.sql`
- [X] T138 [US9] Add `DashboardExportJob` model to `prisma/schema.prisma` and regenerate Prisma Client
- [X] T139 [P] [US9] Write Analytics API tests covering all 16 metrics, multi-currency conversion vs `PARTIAL_UNCONVERTED`, timezone boundaries, empty-dataset zero safety, and `dashboard.analytics.financial.view` gating in `src/test/dashboard/analytics.api.test.ts`
- [X] T140 [P] [US9] Write Export API tests verifying `dashboard.export` plus dataset permissions, column redaction, filter parity, UTF-8 BOM + CSV formula neutralization, `.xlsx` metadata, `422 UNSUPPORTED_FORMAT` for PDF, owner download access, and audit logging in `src/test/dashboard/export.api.test.ts`

### Implementation for User Story 9

- [X] T141 [US9] Implement PostgreSQL Analytics CTE repository for all 16 historical analytics metrics in `src/modules/dashboard/repositories/dashboard-analytics.repository.ts`
- [X] T142 [US9] Implement `DashboardAnalyticsService` applying currency conversion, lookback defaults, documented assumptions, and financial gating in `src/modules/dashboard/services/dashboard-analytics.service.ts`
- [X] T143 [P] [US9] Implement `GET /api/dashboard/analytics/inventory-valuation` route in `src/routes/api/dashboard/analytics/inventory-valuation.ts`
- [X] T144 [P] [US9] Implement `GET /api/dashboard/analytics/inventory-turnover` route in `src/routes/api/dashboard/analytics/inventory-turnover.ts`
- [X] T145 [P] [US9] Implement `GET /api/dashboard/analytics/days-of-inventory` route in `src/routes/api/dashboard/analytics/days-of-inventory.ts`
- [X] T146 [P] [US9] Implement `GET /api/dashboard/analytics/dead-stock` route in `src/routes/api/dashboard/analytics/dead-stock.ts`
- [X] T147 [P] [US9] Implement `GET /api/dashboard/analytics/stock-accuracy` route in `src/routes/api/dashboard/analytics/stock-accuracy.ts`
- [X] T148 [P] [US9] Implement `GET /api/dashboard/analytics/supplier-reliability` route in `src/routes/api/dashboard/analytics/supplier-reliability.ts`
- [X] T149 [P] [US9] Implement `GET /api/dashboard/analytics/receiving-lead-time` route in `src/routes/api/dashboard/analytics/receiving-lead-time.ts`
- [X] T150 [P] [US9] Implement `GET /api/dashboard/analytics/purchase-price-variance` route in `src/routes/api/dashboard/analytics/purchase-price-variance.ts`
- [X] T151 [P] [US9] Implement `GET /api/dashboard/analytics/sales-by-branch` route in `src/routes/api/dashboard/analytics/sales-by-branch.ts`
- [X] T152 [P] [US9] Implement `GET /api/dashboard/analytics/sales-by-terminal` route in `src/routes/api/dashboard/analytics/sales-by-terminal.ts`
- [X] T153 [P] [US9] Implement `GET /api/dashboard/analytics/sales-by-employee` route in `src/routes/api/dashboard/analytics/sales-by-employee.ts`
- [X] T154 [P] [US9] Implement `GET /api/dashboard/analytics/refund-rate` route in `src/routes/api/dashboard/analytics/refund-rate.ts`
- [X] T155 [P] [US9] Implement `GET /api/dashboard/analytics/payment-mix` route in `src/routes/api/dashboard/analytics/payment-mix.ts`
- [X] T156 [P] [US9] Implement `GET /api/dashboard/analytics/cash-variance-trends` route in `src/routes/api/dashboard/analytics/cash-variance-trends.ts`
- [X] T157 [P] [US9] Implement `GET /api/dashboard/analytics/stock-count-trends` route in `src/routes/api/dashboard/analytics/stock-count-trends.ts`
- [X] T158 [P] [US9] Implement `GET /api/dashboard/analytics/transfer-lead-time` route in `src/routes/api/dashboard/analytics/transfer-lead-time.ts`
- [X] T159 [P] [US9] Implement Zod export schemas and per-dataset column permission definitions in `src/modules/dashboard/schemas/dashboard-export.schema.ts`
- [X] T160 [P] [US9] Implement CSV formatter with UTF-8 BOM (`\uFEFF`) and formula-injection sanitization in `src/modules/dashboard/export/csv-formatter.ts`
- [X] T161 [P] [US9] Implement Excel (`.xlsx`) formatter via `exceljs` with metadata header block (`generated_at`, filters, currency) in `src/modules/dashboard/export/xlsx-formatter.ts`
- [X] T162 [US9] Implement `DashboardExportService` enforcing permissions, column redaction, sync `<=10k` / async `>10k` short-lived signed URLs, and `logSecurityEvent` audit entries in `src/modules/dashboard/export/dashboard-export.service.ts`
- [X] T163 [P] [US9] Implement `POST /api/dashboard/export` route in `src/routes/api/dashboard/export/index.ts`
- [X] T164 [P] [US9] Implement `GET /api/dashboard/export/:exportId/status` route in `src/routes/api/dashboard/export/$exportId.status.ts`
- [X] T165 [P] [US9] Implement `GET /api/dashboard/export/:exportId/download` route in `src/routes/api/dashboard/export/$exportId.download.ts`

**Checkpoint**: User Story 9 (all 16 Analytics & 3 Export endpoints) is complete and verified.

---

## Phase 12: Polish, Performance Optimization, API Documentation & Full Regression

**Purpose**: Apply approved performance indexes, benchmark query plans with `EXPLAIN ANALYZE`, publish structured API documentation, run security & regression verification, and validate `quickstart.md`.

- [X] T166 Create approved Migration D adding the 7 targeted partial and composite indexes from `data-model.md` in `prisma/migrations/20261130000004_dashboard_performance_indexes/migration.sql`
- [X] T167 Run PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` benchmarks on Overview, Inventory, Purchasing, POS, and Analytics CTEs and record actual measured p50/p95 timings in `specs/021-company-dashboard-api/performance-report.md`
- [X] T168 [P] Publish complete API reference documentation covering all 102 endpoints, schemas, error codes, permission matrices, KPI formulas, Realtime events, and examples in `docs/api/dashboard-api.md`
- [X] T169 [P] Write security verification and regression tests confirming zero service-role leaks, zero SQL error exposure, zero operational mutations by read-only routes, and intact existing module RLS policies in `src/test/dashboard/security-audit-verification.test.ts`
- [X] T170 Run `pnpm run typecheck` (`tsconfig.json`) and full Vitest regression suite (`pnpm test` across `src/test/`) verifying zero regressions across products, inventory, reservations, purchasing, receiving, POS, shifts, stock counts, transfers, notifications, and RBAC
- [X] T171 Validate all verification checklists and benchmark procedures in `specs/021-company-dashboard-api/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 completion AND Phase 0 migration approval (`T008`–`T010`). **BLOCKS all User Stories (`US1`–`US9`).**
- **Phase 3–11 (User Stories `US1`–`US9`)**: All depend on Phase 2 completion.
  - `US1` (Overview) is the **MVP**, aggregating metrics that cross-check cleanly as `US3`–`US7` repositories land.
  - `US2` (RBAC/RLS verification) validates the foundational security layer immediately alongside `US1`.
  - `US3` (Inventory), `US4` (Products), `US5` (Purchasing & Receiving), `US6` (POS & Shifts), `US7` (Stock Count & Transfers), `US8` (Notifications & Realtime), and `US9` (Analytics & Exports) can be implemented sequentially in priority order or in parallel across separate module files.
- **Phase 12 (Polish)**: Depends on completion of all desired User Story phases (`US1`–`US9`).

### Within Each User Story

1. Write story tests (`src/test/dashboard/*.test.ts`) first and confirm they fail before implementation.
2. Implement PostgreSQL CTE repository (`src/modules/dashboard/repositories/*.repository.ts`).
3. Implement domain service (`src/modules/dashboard/services/*.service.ts`) with currency & permission redaction.
4. Implement TanStack Start routes (`src/routes/api/dashboard/**/*.ts`) in parallel (`[P]`).
5. Run story tests and `pnpm run typecheck` before advancing.

### Parallel Execution Examples

```text
# Phase 1 parallel utilities (after T001):
T002 (api-response.ts), T003 (dashboard-errors.ts), T004 (dashboard-filters.schema.ts),
T005 (dashboard.types.ts), T006 (dashboard-permissions.ts), T007 (dashboard-currency.service.ts)

# Phase 3 (US1) parallel routes (after T019 DashboardOverviewService):
T020 (overview/summary.ts), T021 (overview/kpis.ts), T022 (overview/attention.ts),
T023 (overview/activity.ts), T024 (overview/trends.ts)

# Cross-story parallel execution (after Phase 2 Foundational completes):
Developer A: Phase 5 (US3 Inventory — T030..T045)
Developer B: Phase 7 (US5 Purchasing & Receiving — T058..T077)
Developer C: Phase 8 (US6 POS & Shifts — T078..T098)
Developer D: Phase 9 (US7 Stock Count & Transfers — T099..T119)
```

---

## Implementation Strategy

### MVP First (Phases 1–4: Setup + Foundational + US1 Overview + US2 Security)

1. Complete **Phase 1** (`T001`–`T007`) and **Phase 2** (`T008`–`T016`) after Phase 0 approval.
2. Complete **Phase 3 (`US1`)** (`T017`–`T024`) and **Phase 4 (`US2`)** (`T025`–`T029`).
3. **STOP & VALIDATE**: Run `pnpm vitest run src/test/dashboard/overview.api.test.ts src/test/dashboard/rbac-security.test.ts src/test/dashboard/rls-enforcement.test.ts` to verify the Executive Overview MVP and 10-persona security boundaries.

### Incremental Delivery

1. **Increment 1 (MVP + Security)**: Phases 1–4 (`US1` + `US2`)
2. **Increment 2 (Core Stock & Catalog)**: Phase 5 (`US3` Inventory) + Phase 6 (`US4` Products)
3. **Increment 3 (Supply Chain & Store Operations)**: Phase 7 (`US5` Purchasing/Receiving) + Phase 8 (`US6` POS/Shifts)
4. **Increment 4 (Control & Logistics)**: Phase 9 (`US7` Stock Count/Transfers)
5. **Increment 5 (Live Ops, Analytics & Exports)**: Phase 10 (`US8` Notifications/Realtime) + Phase 11 (`US9` Analytics/Exports)
6. **Increment 6 (Production Hardening)**: Phase 12 (Indexes, `EXPLAIN ANALYZE`, API Docs, Full Regression)
