# Architecture Discovery & Technical Research: Enterprise Promotion & Coupon Management Module

**Feature Branch**: `013-promotion-coupon-engine`  
**Date**: 2026-11-13  
**Spec**: [spec.md](./spec.md)

---

## 1. Existing System Architecture Discovery Report

Inspection of the repository (`prisma/schema.prisma`, `prisma/migrations/*`, `src/modules/*`, `src/routes/*`, `src/lib/*`) confirmed the following existing architecture and integration points:

| Domain | Existing Implementation & Schema Entities | Integration Strategy for Feature 013 |
| :--- | :--- | :--- |
| **Company & Org Scope** | Single-company ERP (`Company`, `Branch`, `Department`, `Warehouse`, `Store`, `PosTerminal`, `PosSession`) in `prisma/schema.prisma`. Zero `tenant_id` columns; universal `company_id`. | All promotion, coupon, settings, and application tables scope by `company_id` referencing `companies(id)`. Relational scope tables reference `branches(id)`, `stores(id)`, `pos_terminals(id)`, and `warehouses(id)` via explicit FKs. |
| **Catalog & Units** | `Product`, `ProductVariant`, `ProductCategory`, `Brand`, `UnitOfMeasure`, `ProductUnitConversion`, `ProductBarcode`. | Promotion rewards, conditions, exclusions, and scopes reference `products(id)`, `product_variants(id)`, `product_categories(id)`, `brands(id)`, and `units_of_measure(id)` with strict foreign keys. |
| **Customers & Segments** | `Customer`, `CustomerGroup`, `CustomerCredit`. | Conditions, scopes, coupon assignments, and per-customer usage tracking reference `customers(id)` and `customer_groups(id)` directly. |
| **Pricing Engine (012)** | `PriceList`, `PriceListVersion`, `PriceListItem`, `PriceListQuantityTier`, `PriceListAssignment`, `PricingSetting` (`src/modules/pricing/services/pricing-resolution.service.ts`). PriceList `type` already supports `'PROMOTION'`. | `PromotionCalculationService` delegates authoritative base price lookup to `PricingResolutionService`. `FIXED_PROMOTIONAL_PRICE` promotions link to or materialize `PriceList` (`type = 'PROMOTION'`) records rather than duplicating price list tables. |
| **Sales & POS (010)** | `SalesOrder`, `SalesOrderLine`, `SalesInvoice`, `SalesInvoiceLine`, `PaymentTransaction`, `PaymentAllocation`, `PosSalesService` (`src/modules/pos/services/pos-sales.service.ts`), `SalesOrderService`, `SalesInvoiceService`, `pos-cart.store.ts`. | Extend `SalesOrder` / `SalesInvoice` (and their line tables) with `sales_channel`, promo/coupon totals, and gift-line markers, plus dedicated `promotion_applications` and `promotion_application_lines` snapshot tables. Replace ad-hoc POS line discount checks with centralized `PromotionCalculationService` + `PromotionApprovalService`. |
| **Inventory & Stock** | `InventoryItem`, `StockBalance`, `InventoryTransaction`, `InventoryLedgerEntry`, `StockReservation`, `TransactionPostingEngine` (`src/modules/transactions/services/transaction-posting-engine.service.ts`). | Gift lines resolve to `InventoryItem` + `Warehouse`, verify `StockBalance.availableQuantity` during calculation (read-only), and execute real outbound stock deductions/reservations inside the checkout transaction via `TransactionPostingEngine`. |
| **Returns & Refunds** | `SalesReturn`, `SalesReturnLine`, `SalesReturnInspection`, `SalesExchange`, `RefundTransaction`, `SalesReturnService` (`src/modules/returns/services/sales-return.service.ts`). | Extend `SalesReturnService` to read `promotion_applications` and `promotion_application_lines` snapshots, evaluate `RETURN_ALL` / `RECALCULATE_ELIGIBILITY` / `KEEP_GIFT` / `DEDUCT_GIFT_VALUE` policies, handle gift return/deduction lines, and cap refunds at net paid amounts. |
| **RBAC & Security** | `Module`, `Screen`, `Permission`, `Role`, `RolePermission`, `EmployeeRoleAssignment`, `AssignmentScope`, `UserPermissionOverride`, `ApprovalPolicy`, `ApprovalAction`, `SecurityAuditLog`, `authorizeOperation()` (`src/modules/rbac/services/operation-authorizer.server.ts`), Supabase RLS helpers (`current_company_id()`, `has_permission()`, `current_employee_id()`). | Register new modules, screens, `module.action` permissions, and 11 role mappings in existing RBAC tables + `DEFAULT_ROLES`. Enforce `authorizeOperation()` in every API/server fn and PostgreSQL RLS on every new table. |
| **Events & Outbox** | `EventOutbox` table + `stageEventInOutbox()` (`src/lib/events/outbox.ts`) + `AppDomainEvent` (`src/lib/events/domain-events.ts`). | Stage all 14 promotion/coupon domain events in `EventOutbox` inside the same ACID Prisma transaction; publish via `processOutboxQueue()` strictly post-commit. |
| **Math & Precision** | `decimal.js` v10.6.0 (`src/lib/math/decimal.ts`, `src/modules/transactions/utils/currency-math.ts`), `DECIMAL(18, 4)` in Postgres. | Zero JS `number` arithmetic for monetary calculations; all line allocations and percentages computed with `Decimal` and deterministic largest-remainder penny reconciliation. |
| **Frontend & Routing** | TanStack Start v1.112.0, TanStack Router (`src/routes/**`), TanStack Query v5, TanStack Table v8, React Hook Form + Zod, Zustand v5, `shadcn/ui` + Radix + Tailwind v4, Framer Motion, Lucide React, `react-i18next` (`en.json`, `ar.json`), `AppSidebar.tsx`. | Follow exact feature-module structure (`src/modules/promotions/{api,components,schemas,services,stores,types,utils}`) and file-based routes (`src/routes/promotions/**`, `src/routes/api/promotions/**`, `src/routes/api/coupons/**`). |

---

## 2. Key Technical Decisions & Alternatives Considered

### Decision 1: API Surface — Dual TanStack Start `createServerFn` + REST Route Handlers
- **Decision**: Implement all core logic in pure domain services (`src/modules/promotions/services/*`), expose type-safe `createServerFn` RPCs (`src/modules/promotions/api/*.api.ts`) for internal React UI screens, AND expose REST API endpoints under `src/routes/api/promotions/*`, `src/routes/api/coupons/*`, `src/routes/api/coupon-campaigns/*`, and `src/routes/api/promotion-reports/*` using TanStack Router's `createFileRoute(...).server.handlers`.
- **Rationale**: Internal modules (`pricing`, `pos`, `transfers`) use `createServerFn` + TanStack Query, whereas the specification requires multi-channel REST API readiness (`POST /api/promotions/calculate`, `/api/coupons/validate`, etc.) for Online, Mobile App, Marketplace, and B2B integrations. Sharing the exact same Zod schemas and service layer prevents logic divergence.
- **Alternatives Considered**: REST-only (breaks internal `createServerFn` ergonomics) or `createServerFn`-only (blocks external non-TanStack sales channels).

### Decision 2: Fixed Promotional Price Integration with Feature 012 Price Lists
- **Decision**: Support `FIXED_PROMOTIONAL_PRICE` promotions by linking a promotion version to an existing `PriceList` (`type = 'PROMOTION'`) / `PriceListVersion` (or creating/referencing a promotion-managed `PriceList` entry) and letting `PricingResolutionService` resolve promotional base prices during Step 1 of calculation, while still tracking the promotion's lifecycle, scope, and analytics.
- **Rationale**: Requirement explicitly prohibits duplicating price list functionality; `PriceList` already has `type = 'PROMOTION'`, effective dates, variant fallback, and scope assignments (`CHANNEL`, `BRANCH`, `STORE`, `CUSTOMER_GROUP`, `CUSTOMER`).
- **Alternatives Considered**: Storing separate promotional unit price tables (rejected as redundant and prone to Price List conflicts).

### Decision 3: Structured Typed Condition Tree (No Dynamic SQL)
- **Decision**: Store nested condition groups (`ALL` / `ANY` / `NONE`) in `promotion_condition_groups` (self-referencing `parent_group_id`) and atomic leaf rules in `promotion_conditions` (`condition_category`, `field_key`, `operator`, `value_json`, `target_entity_id`), evaluated in-memory by typed TypeScript evaluator functions against the resolved `CalculationContext`.
- **Rationale**: Guarantees 100% SQL-injection safety, schema validation at authoring time (operator compatibility checked via Zod discriminated unions), fast sub-millisecond evaluation once active promotions are loaded, and detailed per-condition rejection reasons for POS and the Simulator.
- **Alternatives Considered**: Storing raw SQL expressions or JSONLogic strings without relational FKs (rejected due to security risks and lack of referential integrity for referenced products/categories/branches).

### Decision 4: Relational Scope Targeting vs. Polymorphic Unconstrained IDs
- **Decision**: Use a unified `promotion_scopes` table with explicit nullable typed foreign keys (`branch_id`, `store_id`, `pos_terminal_id`, `customer_id`, `customer_group_id`, `product_id`, `product_variant_id`, `category_id`, `brand_id`) plus a PostgreSQL `CHECK` constraint ensuring that exactly the column matching `scope_target_type` is non-null (or all null when `scope_target_type = 'COMPANY'`), alongside a dedicated `promotion_channels` table.
- **Rationale**: Enforces genuine PostgreSQL referential integrity (`ON DELETE RESTRICT/CASCADE`) while keeping scope querying to a single indexed join/prefetch rather than 10 separate junction tables.
- **Alternatives Considered**: Polymorphic `(target_type, target_id VARCHAR)` without FKs (explicitly prohibited by spec Section 7) or 11 separate join tables (excessive schema boilerplate for identical `INCLUDE`/`EXCLUDE` semantics).

### Decision 5: Authoritative PostgreSQL Concurrency Control for Coupons (Non-Authoritative Cache Only)
- **Decision**: Enforce all coupon validation, reservation, and redemption limits inside PostgreSQL ACID transactions using `SELECT ... FOR UPDATE` row locks on `coupons` (and `coupon_campaigns` when global campaign limits apply), partial unique indexes on active reservations/redemptions, `CHECK (used_count <= max_uses)` constraints, and `idempotency_key` columns. Any in-memory/Redis caching is strictly limited to read-only active promotion metadata with short TTL or explicit event invalidation—never coupon usage counters.
- **Rationale**: Prevents race conditions across simultaneous POS terminals and online checkouts (`SC-004`). Redis must not be authoritative for coupon usage limits.
- **Alternatives Considered**: Optimistic locking with retries only (higher contention failure rate under flash-sale hot coupons) or Redis atomic counters (violates authoritative PostgreSQL requirement).

### Decision 6: Deterministic Stacking & Exact Decimal Penny Reconciliation
- **Decision**: Implement a 7-stage deterministic pipeline:
  1. Resolve authoritative base prices via `PricingResolutionService`
  2. Product-level & Fixed Promo Price evaluation
  3. Buy X Get Y & Bundle/Combo evaluation
  4. Order-level automatic promotions
  5. Coupon-based promotions
  6. Shipping/Delivery & Payment discounts
  7. Tax calculation (`TaxRate` / existing tax math)
  Stacking policies (`EXCLUSIVE`, `STACKABLE`, `SAME_GROUP_EXCLUSIVE`, `PRODUCT_LEVEL`, `ORDER_LEVEL`, `SHIPPING_LEVEL`) and tie-breakers (`BEST_DISCOUNT`, `HIGHEST_PRIORITY`, `FIRST_ELIGIBLE`, `COMBINE_WHEN_ALLOWED`) run deterministically with `(priority DESC, discount_amount DESC, promotion_id ASC)` as final tie-breaker. Order/coupon discounts allocate proportionally across eligible lines using `Decimal` with largest-remainder cent adjustment (`0.0001` / currency minor unit) so `SUM(line_allocations) === total_discount` to the exact decimal place.
- **Rationale**: Guarantees repeatable results across all channels, eliminates floating-point rounding drift, and ensures accounting reconciliation.

### Decision 7: Immutable Published Versions Enforced at Both Service & PostgreSQL Trigger Layers
- **Decision**: Mirror Feature 012's trigger pattern: attach `BEFORE INSERT OR UPDATE OR DELETE` PostgreSQL triggers on `promotion_versions` (blocking structural edits once `status IN ('PUBLISHED','ARCHIVED')` except controlled status transitions like `ACTIVE -> PAUSED -> ACTIVE -> EXPIRED -> ARCHIVED` on the lifecycle state), and strict full-row immutability triggers on `promotion_condition_groups`, `promotion_conditions`, `promotion_rewards`, `promotion_scopes`, `promotion_channels`, `promotion_exclusions`, and `promotion_stacking_rules` once their parent `promotion_version.is_locked = true`.
- **Rationale**: Prevents accidental mutation via direct SQL, admin scripts, or buggy service code, guaranteeing `SC-006`.

### Decision 8: Coupon Brute-Force Protection & POS Service-Unavailable Fallback
- **Decision**:
  - **Brute-force protection**: Track failed coupon validation attempts per `(company_id, actor_key / session_key / ip_hash)` in a lightweight rate-limit window (configurable in `promotion_settings`, e.g., max 10 invalid attempts per 5 minutes -> temporary cooldown) and log suspicious bursts to `security_audit_logs`.
  - **POS fallback**: If the promotion engine is unreachable during a POS checkout (e.g., offline terminal or transient timeout), `POSCart` switches to `PROMOTION_FALLBACK_NO_DISCOUNT` mode—explicitly alerting the cashier, disabling coupon entry/unverified auto-discounts, allowing checkout completion at authoritative Price List prices, and tagging the invoice metadata with `promotionFallbackUsed: true` for supervisor review.

### Decision 9: Performance Optimization (P95 ≤ 200ms Calculation, ≤ 100ms Coupon Validation)
- **Decision**:
  - Eliminate N+1 queries by loading all active, time-valid `promotion_versions` (with pre-joined condition groups, conditions, rewards, scopes, channels, stacking rules) in a single batched query or short-TTL process/Redis cache keyed by `(company_id, cache_version)` invalidated immediately on `promotion.published`, `promotion.paused`, or `promotion.expired`.
  - Add composite PostgreSQL indexes on `(company_id, status, start_at, end_at)`, `coupons(company_id, normalized_code)`, `coupon_reservations(coupon_id, status, expires_at)`, and `promotion_applications(sales_invoice_id)`.
  - Pre-index active promotions in memory by channel and scope during batch evaluation.

---

## 3. Existing Codebase Risks & Mitigation

1. **Lack of `sales_channel` on `SalesOrder` / `SalesInvoice`**: Existing schema does not record sales channel (`POS`, `ONLINE`, etc.). **Mitigation**: Add `sales_channel` column (`SalesChannel` enum defaulting to `'POS'` on `SalesInvoice` when `posTerminalId` is set, `'INTERNAL_SALES'` on `SalesOrder`) with backward-compatible defaults.
2. **Existing `SalesOrderLine.discountPercent` vs `SalesInvoiceLine.discountAmount`**: Existing `PosSalesService` allows passing client `discountAmount` directly. **Mitigation**: Keep manual discount flow strictly gated by `pos_promotions.manual_discount` / `pos_promotions.override` + `PromotionApprovalService`, while promotional discounts derive solely from `PromotionCalculationService` outputs inside the checkout transaction.
3. **Existing `SalesReturnService` Pro-Rata Refund**: Currently computes pro-rata refund linearly per invoice line (`calculateHistoricalReturnLineRefund`). **Mitigation**: Wrap return valuation with `PromotionReturnEvaluatorService` so returns inspect `promotion_applications` and `promotion_application_lines` first; if no promotion snapshot exists (legacy invoices), preserve exact existing behavior.

