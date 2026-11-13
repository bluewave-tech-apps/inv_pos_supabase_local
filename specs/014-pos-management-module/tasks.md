# Tasks: Point of Sale (POS) Management Module

**Input**: Design documents from `specs/014-pos-management-module/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features `001`–`013` applied, `pnpm` installed, Vitest test suite ready, local Supabase PostgreSQL running.  
**Tests**: Automated Vitest unit, integration, security/ABAC, RLS isolation, concurrency, E2E, and P95 latency tests are explicitly requested and included per user story and in the final verification phase.  
**Organization**: Tasks are grouped by user story (`US1`–`US7`) in priority order (`P1` $\to$ `P2` $\to$ `P3`) so each story is independently implementable and testable.

## Format: `[ID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`–`[US7]`) for user story phases only (omitted in Setup, Foundational, and Polish phases)
- Exact file paths are included in every task.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the POS module structure, shared DTO/types, Zod schemas aligned with `contracts/`, `decimal.js` cash/checkout math helpers, domain outbox events, and English/Arabic i18n keys.

- [X] T001 Initialize POS module directories (`src/modules/pos/types/`, `src/modules/pos/utils/`, `src/modules/pos/adapters/`) and barrel export in `src/modules/pos/index.ts`
- [X] T002 [P] Create comprehensive TypeScript DTOs and enums mirroring `contracts/` in `src/modules/pos/types/pos.types.ts`
- [X] T003 [P] Create modular Zod validation schemas for terminals, employees/PIN, devices, registers/shifts, settings, checkout/returns, approvals, and offline sync in `src/modules/pos/schemas/pos-terminals.schema.ts`, `src/modules/pos/schemas/pos-rbac.schema.ts`, `src/modules/pos/schemas/pos-registers.schema.ts`, and extend `src/modules/pos/schemas/pos.schema.ts`
- [X] T004 [P] Implement `decimal.js` cash expected/variance math, split-payment reconciliation, and safe discount cap helpers in `src/modules/pos/utils/pos-math.ts`
- [X] T005 [P] Register all 18 POS outbox domain event payload types (`pos.terminal.*` through `pos.offline.sync_failed`) in `src/lib/events/domain-events.ts`
- [X] T006 [P] Add `pos.*` English and Arabic localization keys covering all 20 Admin screens, 21 Operational screens, statuses, and validation errors in `src/lib/i18n/locales/en.json` and `src/lib/i18n/locales/ar.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema extensions, normalized POS tables, PostgreSQL integrity triggers, non-recursive Supabase RLS policies, RBAC catalog/screen/role seeds, PIN crypto/lockout, ABAC authorizer, and audit helper.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and Prisma client is regenerated.

- [X] T007 Update `prisma/schema.prisma` to extend `Store` (`@@unique([id, branchId])`), `PosTerminal`, `PosSession`, `PosSessionCashMovement`, `SalesInvoice`, `PosSessionStatus`, `CashMovementType`, `PaymentMethod` (`GIFT_CARD`), and add the 14 new POS models (`PosTerminalWarehouse`, `PosTerminalEmployee`, `EmployeePosCredential`, `PosDevice`, `PosTerminalPrinter`, `PosCashRegister`, `PosTerminalRegister`, `PosRegisterSession`, `PosEmployeeShift`, `PosTerminalPaymentMethod`, `PosSetting`, `PosSuspendedCart`, `PosSuspendedCartLine`, `PosActionApproval`, `PosOfflineOperation`)
- [X] T008 Create SQL migration for terminal extensions, store-branch composite FK + trigger, `pos_terminal_warehouses`, `pos_terminal_employees`, `employee_pos_credentials`, `pos_devices`, and `pos_terminal_printers` in `prisma/migrations/20261113100001_pos_terminals_warehouses_devices/migration.sql`
- [X] T009 Create SQL migration for `pos_cash_registers`, `pos_terminal_registers`, `pos_register_sessions`, `pos_employee_shifts`, `pos_sessions` / `pos_session_cash_movements` extensions + historical backfill, partial unique concurrency indexes, and cash movement immutability trigger in `prisma/migrations/20261113100002_pos_registers_shifts_sessions/migration.sql`
- [X] T010 Create SQL migration for `pos_terminal_payment_methods`, `pos_settings`, `pos_suspended_carts`, `pos_suspended_cart_lines`, `pos_action_approvals`, `pos_offline_operations`, and `sales_invoices` attribution columns in `prisma/migrations/20261113100003_pos_settings_carts_approvals_offline/migration.sql`
- [X] T011 Create non-recursive `public.has_pos_terminal_access()` helper, table RLS policies (including zero client `SELECT` on `employee_pos_credentials`), and SQL seeds for POS module, 41 screens, 88+ permissions, and 7 role templates in `prisma/migrations/20261113100004_pos_rls_and_rbac_seed/migration.sql`
- [X] T012 Apply migrations and regenerate Prisma Client types (`pnpm prisma migrate deploy` and `pnpm prisma generate`) verified against `prisma/schema.prisma`
- [X] T013 [P] Register all 20 POS Admin screens and 21 POS Operational screens in `src/modules/rbac/registry/screens.registry.ts`
- [X] T014 [P] Register complete 10-group POS permission catalog (preserving all 10 existing `pos.*` keys) in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T015 [P] Register the 7 configurable POS business role templates (`pos_administrator`, `pos_manager`, `senior_cashier`, `cashier`, `sales_associate`, `stock_controller`, `pos_auditor`) in `src/modules/rbac/registry/default-roles.ts`
- [X] T016 Implement `PosPinService` (Node `crypto.scrypt` per-user salted PIN hash, `timingSafeEqual` verify, complexity validation, rate-limit/lockout enforcement, never exposing hashes) in `src/modules/pos/services/pos-pin.service.ts`
- [X] T017 Implement `PosAuthorizationService` (unified RBAC + ABAC evaluator checking active employee, role/override permissions, branch/warehouse scope, terminal assignment & validity dates, terminal/session/register status, and approval thresholds) in `src/modules/pos/services/pos-authorization.service.ts` (depends on T016)
- [X] T018 [P] Implement `PosAuditService` (wrapping `SecurityAuditLog` + `stageEventInOutbox` post-commit domain event staging) in `src/modules/pos/services/pos-audit.service.ts`

**Checkpoint**: Schema, triggers, RLS, RBAC registry, PIN crypto, ABAC evaluator, and audit infrastructure ready.

---

## Phase 3: User Story 1 - POS Terminal Lifecycle, Store Linkage & Warehouse Policy Management (Priority: P1) 🎯 MVP

**Goal**: Full CRUD, lifecycle transitions (`DRAFT` $\to$ `ACTIVE` / `INACTIVE` / `MAINTENANCE` / `SUSPENDED` / `DECOMMISSIONED`), store-inherited branch integrity, default & allowed warehouse management validated against `StoreWarehouse` / `WarehouseServiceBranch`, and terminal activity history.

**Independent Test**: Create a terminal in `DRAFT` linked to an active retail store, verify branch auto-inheritance, assign a default warehouse and valid secondary warehouses (confirming out-of-scope warehouses fail), transition through `ACTIVE` $\to$ `MAINTENANCE` $\to$ `SUSPENDED` $\to$ `DECOMMISSIONED`, verify unused draft soft-delete works while used terminals cannot be deleted, and inspect activity history.

### Tests for User Story 1
- [X] T019 [P] [US1] Create Vitest tests for terminal CRUD, branch-store DB consistency, warehouse authorization validation, status lifecycle rules, and activity history in `src/test/pos/pos-terminals.spec.ts`

### Implementation for User Story 1
- [X] T020 [US1] Extend `PosTerminalService` (create, paginated/filtered/sorted list, get details, update, status transitions, soft-delete unused, warehouse allowlist & default swap, activity history query) in `src/modules/pos/services/pos-terminal.service.ts`
- [X] T021 [US1] Implement `createServerFn` APIs and REST handlers for `/api/pos/terminals`, `/api/pos/terminals/$terminalId`, `/api/pos/terminals/$terminalId/activate`, `/api/pos/terminals/$terminalId/suspend`, and `/api/pos/terminals/$terminalId/warehouses` in `src/modules/pos/api/pos-terminals.api.ts` and `src/routes/api/pos/terminals/`
- [X] T022 [P] [US1] Build reusable terminal UI components (`PosTerminalsTable`, `PosTerminalForm`, `PosTerminalStatusDialog`, `PosWarehouseAssignmentPanel`, `PosTerminalActivityTimeline`) in `src/modules/pos/components/admin/`
- [X] T023 [US1] Implement Admin routes for POS Terminals List (`/pos/admin/terminals`), Create Terminal (`/pos/admin/terminals/create`), Edit Terminal (`/pos/admin/terminals/$terminalId/edit`), Terminal Details (`/pos/admin/terminals/$terminalId`), and Warehouse Assignment (`/pos/admin/terminals/$terminalId/warehouses`) under `src/routes/pos/admin/`

**Checkpoint**: User Story 1 (MVP terminal & warehouse administration) functional and independently testable.

---

## Phase 4: User Story 2 - Employee POS Assignments, Fast PIN Switching & Dynamic RBAC/ABAC Governance (Priority: P1)

**Goal**: Manage time-bounded many-to-many employee-to-terminal assignments, manage/verify employee POS PINs with brute-force lockout, manage POS roles & permissions visibility, and enforce deny-by-default ABAC across all POS screens and operations.

**Independent Test**: Assign active employee to Terminal A (not Terminal B), verify access on Terminal A and denial on Terminal B, test expired assignment & inactive employee denial, switch cashier via PIN, trigger lockout on 5 consecutive bad PINs, and inspect POS Roles & Permissions screen.

### Tests for User Story 2
- [X] T024 [P] [US2] Create Vitest tests for N:M terminal assignments, overlapping/expired assignment rejection, PIN complexity/scrypt verification/brute-force lockout, and ABAC/RLS cross-branch & unassigned-terminal security scenarios in `src/test/pos/pos-employees-rbac.spec.ts`

### Implementation for User Story 2
- [X] T025 [US2] Implement `PosEmployeeService` (assign active employee with branch/store scope check, unassign with history preservation, list terminal employees, manage employee PIN via `PosPinService`, unlock locked PIN) in `src/modules/pos/services/pos-employee.service.ts`
- [X] T026 [US2] Implement `createServerFn` APIs and REST handlers for `/api/pos/terminals/$terminalId/employees` and PIN verification/management in `src/modules/pos/api/pos-employees.api.ts` and `src/routes/api/pos/terminals/$terminalId/employees.ts`
- [X] T027 [P] [US2] Implement `usePosOperatorStore` Zustand store and `PinSwitchModal` / `PosRoleMatrixView` / `PosEmployeeAssignmentPanel` components in `src/modules/pos/stores/pos-operator.store.ts` and `src/modules/pos/components/admin/`
- [X] T028 [US2] Implement Admin & Operational routes for Employee Assignment (`/pos/admin/terminals/$terminalId/employees`), POS Roles & Permissions (`/pos/admin/roles`), Employee Login (`/pos/login`), and PIN Login (`/pos/pin`) under `src/routes/pos/`

**Checkpoint**: User Stories 1 & 2 work independently with full dynamic RBAC, ABAC, and PIN security.

---

## Phase 5: User Story 3 - Cash Registers, Register Sessions, POS Sessions & Independent Employee Shifts (Priority: P1)

**Goal**: Separate Cash Registers, Register Sessions, POS Operating Sessions, and Employee Shifts; enforce flexible terminal-register pairing (Clarification Q1 Option B), concurrency-safe single active session per register, mandatory opening float, immutable cash movements (`CASH_IN`, `CASH_OUT`, `ADJUSTMENT`), exact cash expected/variance reconciliation, variance discrepancy approval, force-close authorization, and shift handovers.

**Independent Test**: Create a Cash Register paired to Terminal A (and shared with Terminal B), open a Register Session with float (verifying simultaneous second open fails), start POS Session & Shift for Cashier 1, hand over Shift to Cashier 2 while Register Session stays open, record cash-in/out, close Register Session with counted cash, verify exact expected/variance calculation, and trigger discrepancy approval on variance.

### Tests for User Story 3
- [X] T029 [P] [US3] Create Vitest unit, integration, and concurrency race tests (simultaneous register open, simultaneous register close, independent shift handover, cash variance math) in `src/test/pos/pos-registers-sessions.spec.ts`

### Implementation for User Story 3
- [X] T030 [US3] Implement `PosRegisterService` (create/assign cash registers, `FOR UPDATE` open/close/force-close register sessions, `CASH_IN`/`CASH_OUT`/`ADJUSTMENT` immutable movements, expected/variance math, discrepancy approval trigger) in `src/modules/pos/services/pos-register.service.ts`
- [X] T031 [US3] Extend `PosSessionService` (separate device operating session start/end/force-close from independent `PosEmployeeShift` start/end/handover) in `src/modules/pos/services/pos-session.service.ts`
- [X] T032 [US3] Extend `src/modules/pos/api/pos-sessions.api.ts` and create `src/modules/pos/api/pos-registers.api.ts` plus REST routes under `src/routes/api/pos/registers/` and `src/routes/api/pos/sessions/`
- [X] T033 [P] [US3] Build Cash Register, Register Session, Cash Movement, and Shift Handover UI components (`CashRegisterTable`, `RegisterSessionsList`, `OpenRegisterForm`, `CloseRegisterForm`, `ShiftHandoverDialog`) in `src/modules/pos/components/`
- [X] T034 [US3] Implement Admin & Operational routes for Cash Register Management (`/pos/admin/registers`), Register Sessions (`/pos/admin/register-sessions`), Open Cash Register (`/pos/open-register`), Close Cash Register (`/pos/close-register`), and Cash Movements (`/pos/cash-movements`) under `src/routes/pos/`

**Checkpoint**: Independent cash drawer control, operating sessions, and shift handovers verified.

---

## Phase 6: User Story 4 - Retail POS Checkout, Barcode Scanning, Pricing, Promotions, Stock Validation & Split Payments (Priority: P1)

**Goal**: Server-authoritative retail checkout integrated with Product/Barcode lookup, `PricingResolutionService`, `PromotionCalculationService`, `StockBalance` row-locked validation (`Available = On Hand - Reserved - Safety Stock` with `BLOCK`/`MANAGER_APPROVAL`/`ALTERNATIVE_WAREHOUSE`/`BACKORDER`/`ALLOW_NEGATIVE`), suspended/resumed normalized carts, split/partial payments across all 6 methods (incl. `GIFT_CARD` adapter), atomic `SalesInvoice` + `InventoryTransaction` + `PaymentTransaction` + `PosSessionCashMovement` + `DocumentPrintLog` + `EventOutbox` commit with idempotency.

**Independent Test**: Execute barcode scan, suspend & resume cart, select customer, apply promotion + coupon + authorized discount, test stock shortage policies across warehouses, complete split payment (`CASH` + `CARD` + `GIFT_CARD`), retry with same idempotency key (verifying exact replay with zero duplicate records), and print/reprint receipt.

### Tests for User Story 4
- [X] T035 [P] [US4] Create Vitest integration & concurrency tests for server-authoritative pricing (rejecting tampered client prices), stock locking (`last unit race`), alternative warehouse fulfillment, suspended carts, split/gift-card payments, and idempotent checkout replay in `src/test/pos/pos-checkout-concurrency.spec.ts`

### Implementation for User Story 4
- [X] T036 [P] [US4] Implement `PosGiftCardAdapter` extensible interface & default reference adapter in `src/modules/pos/adapters/pos-gift-card.adapter.ts`
- [X] T037 [US4] Refactor `PosSalesService` (ABAC enforcement, fast barcode/variant/UOM lookup, server-authoritative price/tax/promo/discount calculation, deterministic `StockBalance` `FOR UPDATE` availability policy enforcement, suspended cart CRUD, split/partial payment + gift card + store credit, atomic invoice/inventory/cash-movement/print-log/outbox commit) in `src/modules/pos/services/pos-sales.service.ts`
- [X] T038 [US4] Extend `src/modules/pos/api/pos-checkout.api.ts` and add REST endpoints `/api/pos/checkout/carts`, `/api/pos/checkout/carts/:id/{items,suspend,complete}` under `src/routes/api/pos/checkout/`
- [X] T039 [P] [US4] Extend `usePOSCartStore` and build keyboard/touch-friendly Operational Checkout UI components (`BarcodeScannerPanel`, `ProductSearchPanel`, `CartLineEditor`, `CustomerSelectorDrawer`, `DiscountApprovalModal`, `SplitPaymentWorkbench`, `InvoiceReceiptPreview`, `SuspendedCartsTable`) in `src/modules/pos/stores/pos-cart.store.ts` and `src/modules/pos/components/`
- [X] T040 [US4] Implement/upgrade Operational Checkout routes: POS Home (`/pos`), Product Search (`/pos/search`), Barcode Scanner (`/pos/scanner`), Shopping Cart (`/pos/cart`), Customer Selection (`/pos/customers`), Discount Management (`/pos/discounts`), Payment Selection (`/pos/payment`), Split Payment (`/pos/split-payment`), Payment Confirmation (`/pos/confirmation`), Invoice Preview (`/pos/invoice/$invoiceId`), Receipt Printing (`/pos/receipt/$invoiceId`), Suspended Sales (`/pos/suspended`), and Sales History (`/pos/history`) under `src/routes/pos/`

**Checkpoint**: Complete server-authoritative POS checkout and receipt printing operational.

---

## Phase 7: User Story 5 - POS Returns, Refunds, Exchanges & Manager Approval Workflows (Priority: P2)

**Goal**: Full/partial POS returns & exchanges integrated with `SalesReturnService` / `ProductExchangeService` / `TransactionPostingEngine`, over-return protection, condition/disposition & warehouse restocking policies, original payment method refund rules, and unified manager approval workflows (both inline supervisor PIN override and async approval queue).

**Independent Test**: Look up completed POS invoice, process partial return (verifying excess quantity fails), test damaged/quarantine vs sellable warehouse restock, execute exchange with net difference, test inline supervisor PIN override and async manager approval queue (rejecting self-approval), and verify refund payment + cash movement + audit trail.

### Tests for User Story 5
- [X] T041 [P] [US5] Create Vitest integration & security tests for POS returns/exchanges, over-return prevention, warehouse restock disposition, refund method rules, inline supervisor PIN override, and self-approval blocking in `src/test/pos/pos-returns-approvals.spec.ts`

### Implementation for User Story 5
- [X] T042 [US5] Implement `PosApprovalService` (integrating `ApprovalPolicy` / `ApprovalAction` + `PosActionApproval` for inline PIN override & async queue decisions with self-approval prevention) in `src/modules/pos/services/pos-approval.service.ts`
- [X] T043 [US5] Implement `PosReturnsService` (POS facade over `SalesReturnService` & `ProductExchangeService` enforcing terminal `allowReturns`, return warehouse policy, refundable quantity checks, refund payment/cash register movement, and approval checks) in `src/modules/pos/services/pos-returns.service.ts`
- [X] T044 [US5] Implement `createServerFn` APIs and REST routes `/api/pos/returns`, `/api/pos/returns/$returnId`, `/api/pos/returns/$returnId/approve`, and `/api/pos/approvals` in `src/modules/pos/api/pos-returns.api.ts` and `src/routes/api/pos/returns/`
- [X] T045 [P] [US5] Build Return & Exchange workbench and Manager Approval queue UI components in `src/modules/pos/components/`
- [X] T046 [US5] Implement Operational & Admin routes for Return and Exchange (`/pos/returns`), Operational Manager Approval (`/pos/approvals`), and Admin Approval Management (`/pos/admin/approvals`) under `src/routes/pos/`

**Checkpoint**: POS returns, exchanges, refunds, and manager approval governance operational.

---

## Phase 8: User Story 6 - POS Device Management, Hierarchical Settings & Receipt Configuration (Priority: P2)

**Goal**: Register, assign, monitor, and revoke physical POS devices & terminal printers; configure terminal payment methods; resolve hierarchical settings (`COMPANY` $\to$ `BRANCH` $\to$ `STORE` $\to$ `TERMINAL` override) across all 7 setting groups (`GENERAL`, `CHECKOUT`, `PAYMENT`, `INVENTORY`, `REGISTER`, `RECEIPT`, `OFFLINE`); and configure receipt templates & print behaviors.

**Independent Test**: Register & assign a POS device and thermal printer, test device heartbeat & revocation (blocking revoked device sessions), configure Branch vs Terminal setting override (confirming inheritance + override precedence), configure terminal payment methods, and test receipt layout & reprint logging.

### Tests for User Story 6
- [X] T047 [P] [US6] Create Vitest tests for device registration/revocation, printer uniqueness, payment method limits, and 4-tier hierarchical POS settings resolution in `src/test/pos/pos-devices-settings.spec.ts`

### Implementation for User Story 6
- [X] T048 [US6] Implement `PosDeviceService` (device/printer CRUD, terminal assignment, heartbeat update, immediate revocation) in `src/modules/pos/services/pos-device.service.ts`
- [X] T049 [US6] Implement `PosSettingsService` (hierarchical 4-level resolver + Zod-typed validation per group + payment method configuration CRUD) in `src/modules/pos/services/pos-settings.service.ts`
- [X] T050 [US6] Implement `createServerFn` APIs for devices, printers, payment methods, and settings in `src/modules/pos/api/pos-devices.api.ts` and `src/modules/pos/api/pos-settings.api.ts`
- [X] T051 [P] [US6] Build Device Management, Payment Methods Config, and 4 Setting Group forms in `src/modules/pos/components/admin/`
- [X] T052 [US6] Implement Admin routes for Device Management (`/pos/admin/devices`), Payment Methods Configuration (`/pos/admin/payment-methods`), POS General Settings (`/pos/admin/settings/general`), POS Checkout Settings (`/pos/admin/settings/checkout`), POS Inventory Settings (`/pos/admin/settings/inventory`), and Receipt Settings (`/pos/admin/settings/receipt`) under `src/routes/pos/admin/`

**Checkpoint**: Hardware lifecycle, payment configuration, receipt config, and hierarchical settings operational.

---

## Phase 9: User Story 7 - POS Dashboards, Operational/Financial Reports, Audit Logs & Offline Queue Readiness (Priority: P3)

**Goal**: Real-time POS Administration Dashboard, branch-scoped operational/financial/cash/employee performance reports with export, immutable POS audit log viewer, and offline checkout queueing with idempotent sync & conflict management.

**Independent Test**: Inspect live KPIs on POS Dashboard, run and export terminal/cash/employee performance reports scoped to authorized branches, verify POS Auditor read-only access on audit logs, queue an offline sale within limits on an offline-enabled terminal, reconnect and sync idempotently, and verify conflict surfacing when warehouse stock depleted while offline.

### Tests for User Story 7
- [X] T053 [P] [US7] Create Vitest tests for dashboard KPI aggregation, branch-scoped reporting/auditor read-only enforcement, offline limit validation, idempotent sync replay, and offline stock conflict detection in `src/test/pos/pos-reports-offline.spec.ts`

### Implementation for User Story 7
- [X] T054 [US7] Implement `PosReportsService` (dashboard KPIs, terminal sales, cash register variance, employee shift/performance reports, audit log queries, CSV export) in `src/modules/pos/services/pos-reports.service.ts`
- [X] T055 [US7] Implement `PosOfflineSyncService` (offline cap enforcement, idempotent operation replay into `PosSalesService`, conflict classification & resolution workflow) in `src/modules/pos/services/pos-offline-sync.service.ts`
- [X] T056 [US7] Implement `createServerFn` APIs and client offline storage adapter in `src/modules/pos/api/pos-reports.api.ts`, `src/modules/pos/api/pos-offline.api.ts`, and `src/modules/pos/stores/pos-offline-queue.store.ts`
- [X] T057 [P] [US7] Build POS Dashboard KPI cards/charts, Reports tables, Employee Performance view, Audit Log viewer, and Offline Queue conflict resolution UI in `src/modules/pos/components/`
- [X] T058 [US7] Implement Admin & Operational routes for POS Dashboard (`/pos/admin`), POS Reports (`/pos/admin/reports`), Employee Performance (`/pos/admin/employee-performance`), POS Audit Logs (`/pos/admin/audit-logs`), and Offline Queue (`/pos/offline-queue`) under `src/routes/pos/`

**Checkpoint**: All 7 user stories (20 Admin screens + 21 Operational screens) complete and independently testable.

---

## Phase 10: Polish, Security/Performance Verification & Production Documentation

**Purpose**: End-to-end verification across all 12 security attack scenarios, Supabase RLS bypass verification, concurrency stress tests, P95 performance benchmarks, full regression testing, and complete POS documentation deliverables.

- [X] T059 Implement comprehensive security & RLS negative test suite covering all 12 attack vectors (unauthorized employee, unassigned terminal, cross-branch, unauthorized warehouse, cashier attempting manager op, unauthorized refund, expired assignment, inactive employee, suspended terminal, direct API bypass, RLS bypass, PIN brute-force) in `src/test/pos/pos-security-rls.spec.ts`
- [X] T060 Implement full E2E lifecycle workflow test (create terminal $\to$ assign warehouse & employee $\to$ register device $\to$ open POS session & register $\to$ perform split-payment sale $\to$ generate invoice & inventory movement $\to$ close register & reconcile cash $\to$ generate report) and P95 latency assertions in `src/test/pos/pos-e2e-performance.spec.ts`
- [X] T061 [P] Author comprehensive POS Architecture, ERD, Permission/Role/ABAC Matrix, RLS, API, Settings, Security & Performance documentation in `docs/pos/` (linking all 23 required deliverables)
- [X] T062 Run `pnpm typecheck`, `pnpm test src/test/pos`, and full regression `pnpm test`, verify `quickstart.md` steps end-to-end, and resolve any regressions

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 — **BLOCKS all User Stories (`US1`–`US7`)**.
- **Phase 3 (`US1` P1 🎯 MVP)** & **Phase 4 (`US2` P1)**: Start immediately after Phase 2; `US2` integrates with `PosTerminal` created in `US1` for terminal-employee UI but service/PIN layers run in parallel.
- **Phase 5 (`US3` P1)**: Depends on Phase 2 (and `PosTerminal` from `US1` for pairing).
- **Phase 6 (`US4` P1)**: Depends on Phase 2 and integrates cleanly with `US1` (warehouses), `US2` (ABAC/PIN), and `US3` (open POS/register sessions & shifts).
- **Phase 7 (`US5` P2)** & **Phase 8 (`US6` P2)**: Depend on Phase 2 and integrate with `US1`–`US4` (Phase 8 settings/devices can run in parallel with Phase 7 returns/approvals).
- **Phase 9 (`US7` P3)**: Depends on `US1`–`US6` data sources for reporting and checkout replay for offline sync.
- **Phase 10 (Polish & Verification)**: Depends on all desired stories completing.

### Parallel Opportunities

- Within **Phase 1**: `T002`, `T003`, `T004`, `T005`, `T006` all execute in parallel.
- Within **Phase 2**: `T013`, `T014`, `T015` (RBAC registries) and `T018` (`PosAuditService`) execute in parallel once `T012` passes.
- Within each User Story (`US1`–`US7`): Test files (`[P]`), adapter/store helpers (`[P]`), and UI component bundles (`[P]`) execute in parallel before final route wiring.
- **Cross-Story Parallelism**: After Phase 6, `US5` (Phase 7) and `US6` (Phase 8) operate on disjoint services/routes and can run in parallel.

### Parallel Example: User Story 4 (Checkout)

```text
# Parallel test & adapter/store tasks after US1-US3 foundations:
T035: Vitest checkout concurrency & pricing tests in src/test/pos/pos-checkout-concurrency.spec.ts
T036: PosGiftCardAdapter in src/modules/pos/adapters/pos-gift-card.adapter.ts
T039: Zustand cart store & checkout UI components in src/modules/pos/stores/ and src/modules/pos/components/
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + User Stories 1–4)

1. Complete **Phase 1 (Setup)** + **Phase 2 (Foundational)** — schema, migrations, triggers, RLS, RBAC, PIN, ABAC.
2. Deliver **US1** (Terminals & Warehouses) $\to$ **US2** (Employee Assignments, PIN, RBAC/ABAC) $\to$ **US3** (Cash Registers, Register Sessions, POS Sessions, Shifts) $\to$ **US4** (Server-Authoritative Retail Checkout).
3. **STOP and VALIDATE**: Core retail POS operations are secure, concurrency-safe, and production-testable end-to-end.

### Incremental Enterprise Completion

4. Add **US5** (Returns, Exchanges & Manager Approvals) and **US6** (Devices, Printers, Hierarchical Settings & Receipts) in parallel.
5. Add **US7** (Dashboards, Reports, Employee Performance, Audit Logs & Offline Queue).
6. Complete **Phase 10** (12-scenario Security/RLS suite, E2E + P95 verification, full regression, docs).

