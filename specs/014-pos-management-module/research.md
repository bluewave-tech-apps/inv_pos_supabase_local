# Research & Gap Analysis: Point of Sale (POS) Management Module

**Feature**: `014-pos-management-module` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)

---

## 1. Existing System Architecture Inspection & Domain Mapping

Before designing any schema changes or application code, the active repository (`prisma/schema.prisma`, `prisma/migrations/`, `src/modules/`, `src/routes/`, `package.json`) was inspected completely.

### 1.1 Conceptual Domain → Real Schema & Module Mapping

| Conceptual Domain | Existing Prisma Model(s) | Existing Backend / Service | Gap / Extension Needed for POS |
| :--- | :--- | :--- | :--- |
| **Company** | `Company` | `src/modules/organization/` | Reused as-is (`company_id` single-company scope; zero `tenant_id`). |
| **Branches & Stores** | `Branch`, `Store` | `src/modules/organization/` | Reused as-is; `PosTerminal` must enforce `pos_terminals.branch_id = stores.branch_id` via composite/trigger integrity. |
| **Warehouses & Store Rules** | `Warehouse`, `StoreWarehouse`, `WarehouseServiceBranch` | `src/modules/warehouse/` | Reused as-is; POS default & allowed warehouses must validate active, approved `StoreWarehouse` / `WarehouseServiceBranch` eligibility. |
| **Employees & Auth Users** | `Employee`, `User` | `src/modules/auth/`, `src/modules/employees/` | Reused as-is (`Employee.authUserId` $\to$ Supabase Auth UUID); add `EmployeePosCredential` for hashed fast-switch PIN + lockout state. |
| **Dynamic RBAC & ABAC** | `Module`, `Screen`, `Permission`, `Role`, `RolePermission`, `EmployeeRoleAssignment`, `AssignmentScope`, `UserPermissionOverride` | `src/modules/rbac/` (`authorizeOperation`, `evaluateEffectivePermission`) | Reuse 100%; register `pos` screens, full POS permission catalog (preserving 10 existing `pos.*` keys), and 7 POS business role templates. |
| **Approval Workflows** | `ApprovalPolicy`, `ApprovalAction` | `src/modules/rbac/api/approval.server.ts` | Reuse; add `PosActionApproval` operational bridge for POS overrides, variances, force-closes, and inline supervisor PIN authorization. |
| **Audit & Events** | `SecurityAuditLog`, `EventOutbox` | `transactionAuditService`, `src/lib/events/domain-events.ts` | Reuse; add POS domain event contracts and transactional outbox emission (`stageEventInOutbox`). |
| **Products, Variants, Barcodes, UOMs** | `Product`, `ProductVariant`, `ProductBarcode`, `UnitOfMeasure`, `ProductUnitConversion` | `src/modules/products/`, `src/modules/units/` | Reused as-is; optimize barcode & SKU lookup queries for POS scanner speed. |
| **Taxes & Price Lists** | `Tax`, `TaxRate`, `PriceList`, `PriceListVersion`, `PriceListItem`, `PriceListQuantityTier`, `PriceListAssignment` | `PricingResolutionService`, `PosPricingService` | Reused as-is; **fix gap** in `PosSalesService.executeCheckout` so unit prices are resolved server-side rather than trusted from client payload. |
| **Promotions & Coupons** | `Promotion`, `PromotionVersion`, `Coupon`, `CouponReservation`, `CouponRedemption`, `PromotionApplication` | `PromotionCalculationService`, `PosPromotionService` | Reused as-is; wire into full POS checkout, suspended cart preview, and return clawbacks. |
| **Customers & Store Credit** | `Customer`, `CustomerGroup`, `CustomerCredit` | `src/modules/sales/services/customer.service.ts` | Reused as-is; add inline POS customer creation gated by `pos.checkout.create_customer`. |
| **Inventory Engine** | `InventoryItem`, `StockBalance`, `StockReservation`, `InventoryTransaction`, `InventoryLedgerEntry`, `InventoryItemWarehouseSetting` | `TransactionPostingEngine`, `StoreAvailabilityService`, `StockReservationsService` | Reused 100% — zero duplicate inventory engine; enforce `Available = On Hand - Reserved - Safety Stock` (when enabled) + policies (`BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, `BACKORDER`). |
| **Sales, Invoices & Printing** | `SalesOrder`, `SalesInvoice`, `SalesInvoiceLine`, `DocumentSequence`, `InvoiceTemplate`, `DocumentPrintLog` | `PosSalesService`, `DocumentSequenceService` | Reused; link `PosTerminal.receiptTemplateId` $\to$ `InvoiceTemplate` and record every receipt print/reprint in `DocumentPrintLog`. |
| **Payments & Refunds** | `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction` | `src/modules/payments/` | Reused; extend `PaymentMethod` enum with `GIFT_CARD` (backward-compatible `ALTER TYPE`). |
| **Returns & Exchanges** | `SalesReturn`, `SalesReturnLine`, `SalesReturnInspection`, `SalesExchange` | `SalesReturnService`, `ProductExchangeService`, `ReturnInspectionService` | Reused; expose unified POS Return & Exchange operational workflow using existing engine. |
| **Existing POS Baseline** | `PosTerminal`, `PosSession`, `PosSessionCashMovement` | `src/modules/pos/` (`/pos`, `/pos/sessions`) | **Core Gap**: `PosTerminal` is minimal; `PosSession` conflates device operating session, employee shift, and cash register drawer; lacks employee assignments, devices, printers, hierarchical settings, suspended carts, action approvals, offline queue, and 39 of 41 screens. |

---

## 2. Key Architectural & Technical Decisions

### Decision 1: Framework & Real-Time Transport Alignment (Prompt vs. Codebase)
- **Observation**: The feature request mentions "Frontend: Next.js 16... Real-time: Supabase Realtime and existing Redis infrastructure where applicable." Inspection of `package.json`, `vite.config.ts`, `src/router.tsx`, and all existing modules (`001`–`013`) confirms the ERP is built on **TanStack Start (`@tanstack/react-start` v1.112) + TanStack Router + Vite 6 + React 19 + Prisma 7 + Supabase Auth/PostgreSQL RLS + Vitest 3**, with **no Next.js and no Redis** in the repository.
- **Decision**: Implement strictly on the established **TanStack Start + React 19 + Prisma 7 + Supabase Auth/PostgreSQL RLS + Supabase Realtime (`realtime-invalidation.ts`) + `EventOutbox`** stack. Do NOT introduce a parallel Next.js app or an unprovisioned Redis server; keep cacheable read helpers abstracted so optional Redis caching can plug in later without architectural churn.
- **Rationale**: Preserves 100% compatibility with existing `createServerFn` APIs, `RBACRouteGuard`, `getTenantContext()`, `shadcn/ui`, `i18next`, and `prisma/migrations`.
- **Alternatives Considered**: Introducing Next.js 16 or Redis sidecars — rejected as it conflicts with the existing ERP runtime and violates the instruction not to introduce duplicate stacks.

### Decision 2: Clean Separation of `PosTerminal`, `PosDevice`, `CashRegister`, `PosRegisterSession`, `PosSession`, `PosEmployeeShift`, and `PosTerminalEmployee`
- **Observation**: Currently `PosSession` holds both terminal session status and cash float/reconciliation fields (`openingFloat`, `expectedCash`, `actualCash`, `cashVariance`), and `PosSessionCashMovement` references `posSessionId`. Existing `SalesInvoice.posSessionId` and `PaymentTransaction.posSessionId` point to `pos_sessions.id`.
- **Decision**:
  1. Introduce dedicated **`pos_cash_registers`** (`PosCashRegister`) and **`pos_terminal_registers`** (flexible pairing within the same `Store`, satisfying Clarification Q1 Option B) plus **`pos_register_sessions`** (`PosRegisterSession`) as the authoritative financial cash drawer session with a PostgreSQL partial unique index `UNIQUE (cash_register_id) WHERE status = 'OPEN'`.
  2. Introduce **`pos_devices`** (`PosDevice`) and **`pos_terminal_printers`** (`PosTerminalPrinter`) for hardware registration, assignment, heartbeat tracking, and revocation.
  3. Extend **`pos_sessions`** (`PosSession`) as the application/device operating session (adding nullable `device_id`, `register_session_id`, `started_by_employee_id`, `force_closed_by_employee_id`, `force_close_reason`, `last_activity_at`), while keeping legacy float columns nullable/backward-compatible during transition so existing `SalesInvoice` / `PaymentTransaction` / historical `PosSession` records never break.
  4. Extend **`pos_session_cash_movements`** (`PosSessionCashMovement`) with `register_session_id` (and `performed_by_employee_id`, `ADJUSTMENT` movement type), backfilling existing historical rows from `pos_sessions` via a safe data migration so `pos_register_sessions` and `pos_session_cash_movements` maintain 100% historical integrity.
  5. Introduce **`pos_employee_shifts`** (`PosEmployeeShift`) to track employee working periods and shift handovers independently of financial register sessions.
  6. Introduce **`pos_terminal_employees`** (`PosTerminalEmployee`) for time-bounded many-to-many employee-to-terminal assignments.
- **Rationale**: Satisfies full entity separation (`Section 4.2`) while guaranteeing zero regression to existing `010-transactions-management` invoices, payments, and historical sessions.
- **Alternatives Considered**: Dropping/renaming `pos_sessions` — rejected because `sales_invoices`, `payment_transactions`, and `pos_session_cash_movements` already reference it in production schema.

### Decision 3: Authoritative Branch Consistency on `PosTerminal`
- **Observation**: Spec Section 4.1 notes: *"A POS terminal belongs to one store. A POS terminal inherits its branch from its store... Do not duplicate branch_id on POS records unless there is a strong integrity or performance reason. If stored redundantly, enforce consistency with the store relationship at the database level."* Existing `pos_terminals` already has `branch_id` alongside `store_id` (used by RLS indexes and queries).
- **Decision**: Retain `branch_id` on `pos_terminals` for query/RLS index performance AND enforce strict consistency with `stores.branch_id` via a `BEFORE INSERT OR UPDATE` PostgreSQL trigger (`enforce_pos_terminal_store_branch_match`) plus composite unique constraint on `stores(id, branch_id)` referenced by composite FK `(store_id, branch_id) -> stores(id, branch_id)`.
- **Rationale**: Database-level composite FK + trigger makes branch-store drift mathematically impossible while keeping existing `PosTerminal` queries and RLS policies fast.

### Decision 4: Existing vs. New POS Permission Key Reconciliation
- **Observation**: Existing `src/modules/rbac/registry/permissions.catalog.ts` already defines 10 `pos.*` keys (`pos.terminal.view`, `pos.sale.create`, `pos.discount.apply`, `pos.sale.void`, `pos.session.view`, `pos.session.open`, `pos.session.close`, `pos.session.cash_movement`, `pos.session.reconcile`, `pos.discount.override`) used by existing routes and default roles. The prompt's Section 8 defines ~80 granular keys (`pos.view`, `pos.create`, ..., `pos.employee.*`, `pos.session.*`, `pos.checkout.*`, `pos.payment.*`, `pos.return.*`, `pos.cash.*`, `pos.warehouse.*`, `pos.reports.*`, `pos.audit.*`, `pos.device.*`).
- **Decision**: Preserve all 10 existing keys as active (never removing or breaking existing roles/screens), register every single granular permission key from Section 8 in `permissions` + `permissions.catalog.ts`, and ensure `authorizeOperation()` and the 7 new POS role templates (`pos_administrator`, `pos_manager`, `senior_cashier`, `cashier`, `sales_associate`, `stock_controller`, `pos_auditor`) map cleanly without breaking existing `super_admin` or legacy test suites.
- **Rationale**: Zero breaking changes to Features `003` and `010` while delivering 100% granular compliance with Section 8.

### Decision 5: Secure Employee PIN Hashing & Brute-Force Protection
- **Decision**: Store employee PINs in a dedicated `employee_pos_credentials` table containing `pin_hash` (computed via Node.js `crypto.scrypt` with 16-byte random CSPRNG salt, stored as `scrypt$N$r$p$salt$hash`), `pin_length`, `failed_attempts`, `locked_until`, `last_failed_at`, `pin_updated_at`, `must_change_pin`. Never select or serialize `pin_hash` in any client DTO or GraphQL/RPC/query response; enforce RLS blocking direct `authenticated` client `SELECT` on `pin_hash` (exposed only via `SECURITY DEFINER` verification or server-only Prisma service). Enforce rate limiting + progressive/threshold lockout (default: 5 failed attempts $\to$ 15-minute lockout, configurable via POS General Settings) and write every success/failure/lockout to `SecurityAuditLog`.
- **Rationale**: Zero new crypto dependencies required (`node:crypto` built-in), timing-safe verification (`crypto.timingSafeEqual`), and strict separation from Supabase Auth passwords.

### Decision 6: Defaults for Remaining Clarifications (Q2–Q5)
Because `/speckit-plan` was invoked after Q1 (`Option B` flexible Cash Register pairing) was resolved, Q2–Q5 are locked as documented architectural defaults aligned with `spec.md` Assumptions:
- **Q2 (Gift Card Payment)**: Extend `PaymentMethod` enum with `GIFT_CARD` and capture card code/reference + authorized amount in `PaymentTransaction` via an extensible `PosGiftCardAdapter` interface (manual/external reference validation in v1, pluggable external balance API later; standalone gift card issuance/reload ledgers remain out of scope).
- **Q3 (Offline Mode Scope)**: When `allow_offline_sales` is enabled, offline mode permits `CASH` and offline-reference `CARD` sales using cached Price List pricing (`PosOfflinePricingService`) within configurable max offline transactions and max offline amount caps; disables live coupon redemption, store credit, gift cards, and returns while offline; queues in IndexedDB/localStorage + replays idempotently into `pos_offline_operations` upon reconnect with explicit conflict detection (`STOCK_CONFLICT`, `PRICE_CONFLICT`, `LIMIT_EXCEEDED`).
- **Q4 (Suspended Cart Stock Reservation)**: Suspended carts (`PosSuspendedCart`) do **not** create `StockReservation` rows while parked; stock availability is re-evaluated authoritatively on resume and locked atomically at checkout completion (preventing abandoned carts from starving active store inventory).
- **Q5 (`SELF_SERVICE` Terminal Operation)**: Operated via an active device/POS session opened by an assigned supervisor/administrator, enforcing restricted customer-facing checkout (cashless/allowed payment methods only, no manual discounts/returns/cash drawer operations without staff PIN override).

### Decision 7: Server-Authoritative Checkout & Concurrency Safety
- **Decision**: Refactor `PosSalesService.executeCheckout` to:
  1. Enforce full RBAC + ABAC via `PosAuthorizationService.authorizePosAction(...)` (validating active employee, valid `PosTerminalEmployee` assignment, `PosTerminal.status === 'ACTIVE'`, store/branch match, allowed warehouse membership, active `PosSession`, open `PosRegisterSession` when required by cash tender or setting, and approved `PosActionApproval` when thresholds exceeded).
  2. Resolve authoritative unit prices via `PosPricingService` / `PricingResolutionService` on the server—rejecting unauthorized manual price edits unless `pos.checkout.change_price` + approval policy are satisfied.
  3. Lock `StockBalance` rows in deterministic `inventory_item_id` order (`SELECT ... FOR UPDATE`) to eliminate deadlocks, compute `Available = on_hand - reserved - (safety_stock when enabled)`, and apply terminal availability policy (`BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, `BACKORDER`, or `ALLOW_NEGATIVE` if company-enabled).
  4. Lock `PosRegisterSession` (`SELECT ... FOR UPDATE`) when recording cash movements and update expected cash atomically inside the same `prisma.$transaction`.
  5. Record `SalesInvoice`, `InventoryTransaction`, `PaymentTransaction` / `PaymentAllocation`, `PosSessionCashMovement`, `PromotionApplication` / `CouponRedemption`, `SecurityAuditLog`, and `EventOutbox` in one atomic PostgreSQL transaction.

