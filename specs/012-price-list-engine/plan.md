# Implementation Plan: Price List Management Module & Centralized Pricing Engine

**Branch**: `012-price-list-engine` | **Date**: 2026-11-12 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/012-price-list-engine/spec.md`  

---

## Summary

Implement a production-grade, enterprise **Price List Management Module and Centralized Pricing Engine (Feature 012)** within the existing single-company Inventory & POS ERP system.

The module provides an auditable, deterministic, high-performance pricing architecture that replaces all distributed/client-side pricing logic. All sales channels (POS counters, commercial sales orders, e-commerce, sales invoices) resolve prices via a single centralized backend service (`PricingResolutionService`). The engine enforces strict Specificity Hierarchy Ranking (`CUSTOMER` 700 $\to$ `COMPANY` 100), secondary priority resolution, deterministic conflict interception, effective-dated immutable versions, base product fallback, normalized quantity break tiers, and point-in-time pricing snapshot preservation on transaction lines (`sales_order_lines`, `sales_invoice_lines`).

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js v26.1  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg.Pool`)
- `zod` v3.24.2, `react-hook-form` v7.54.2
- `tailwindcss` v4.0.9, `lucide-react` v1.16.0, `framer-motion` v12.4.7
- `zustand` v5.0.3, `@tanstack/react-query` v5.66.9, `@tanstack/react-table` v8.21.2
- `decimal.js` v10.6.0  
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled) with RLS; `DECIMAL(18, 4)` for all prices and quantities; zero floating-point arithmetic.  
**Testing**: Vitest v3.0.7 (unit, integration, resolution benchmarks, and concurrency tests).  
**Target Platform**: Web (modern desktop and tablet browsers), Node.js server runtime.  
**Project Type**: Full-stack enterprise web application (SSR + React 19).  
**Performance Goals**:
- Single-line pricing resolution: $< 50\text{ms}$ (SC-001).
- 50-line bulk cart resolution: $< 200\text{ms}$ (SC-002).
- Zero non-deterministic assignment ties or UUID ordering fallbacks (SC-008).  
**Constraints**:
- Single-company enterprise scope (zero `tenant_id` columns, universal `company_id`).
- Immutability of published price list versions (no in-place modification or physical deletion) (SC-003).
- Prohibition of selling price contamination into inventory costing or stock transfers (SC-010).
- Mandatory customer-change comparison and confirmation dialog in POS (SC-005).
- Historical return credit calculation strictly locked to original transaction price snapshots (SC-006).  
**Scale/Scope**: Support 50,000+ catalog items, 1,000+ price lists/versions, 500+ active stores and POS terminals, and 100+ concurrent cashier transactions.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
| :--- | :--- | :--- |
| **I. Package Manager: pnpm** | Strictly uses `pnpm` (`pnpm-lock.yaml`, scripts). | **PASS** |
| **II. Testing: Vitest** | Vitest v3.0.7 covering pricing specificity, tiers, fallback, conflicts, and POS recalculations. | **PASS** |
| **III. UI: shadcn/ui + Tailwind 4** | Radix UI primitives, shadcn/ui, Tailwind CSS 4, Lucide React icons, Framer Motion. | **PASS** |
| **IV. Client State: Zustand** | Zustand manages POS cart price snapshots and customer recalculation comparison state. | **PASS** |
| **V. Server State: TanStack Query & Start** | Server functions (`createServerFn`) with TanStack Query caching for price list queries. | **PASS** |
| **VI. Validation: React Hook Form + Zod** | All mutations validated with Zod schemas matching database constraints. | **PASS** |
| **VII. Database: Prisma 7 + PostgreSQL RLS** | Prisma 7 schema definitions with native PostgreSQL RLS policies and immutability triggers. | **PASS** |
| **VIII. Decoupled Stock & Costing** | Selling prices strictly isolated from inventory valuation and purchase costing. | **PASS** |
| **IX. Separation of Duties** | Enforced between draft price creators, draft approvers, and version publishers. | **PASS** |
| **X. Concurrency Safety** | Atomic version publication transactions and pessimistic locking on overrides. | **PASS** |
| **XI. Immutable Audit Logs** | Write-once `price_list_version_history` and `pricing_snapshot` on transaction lines. | **PASS** |
| **XII. Numeric Precision** | `DECIMAL(18, 4)` and `decimal.js` used universally; zero floating-point arithmetic. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/012-price-list-engine/
├── spec.md              # Feature specification (completed & clarified)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical research & architecture decisions (completed)
├── data-model.md        # Phase 1 complete relational entities & schema architecture (completed)
├── quickstart.md        # Phase 1 developer & operational quickstart guide (completed)
├── contracts/           # Phase 1 interface contracts & DTO schemas (completed)
│   ├── pricing-engine.contract.ts
│   ├── price-lists.contract.ts
│   ├── price-items.contract.ts
│   ├── assignments.contract.ts
│   ├── pos-pricing.contract.ts
│   └── sales-pricing.contract.ts
└── checklists/          # Feature checklists & validation gates (completed)
    └── requirements.md
```

### Source Code Architecture

```text
src/
├── modules/
│   ├── pricing/                                # Centralized Pricing Domain
│   │   ├── api/                                # Server Functions (RPC / Mutations)
│   │   │   ├── price-lists.api.ts
│   │   │   ├── price-versions.api.ts
│   │   │   ├── price-items.api.ts
│   │   │   ├── assignments.api.ts
│   │   │   ├── pricing-resolution.api.ts
│   │   │   └── pricing-settings.api.ts
│   │   ├── components/                         # UI Components
│   │   │   ├── PriceListDashboard.tsx
│   │   │   ├── PriceListDetailsTabs.tsx
│   │   │   ├── VersionManagerDrawer.tsx
│   │   │   ├── PriceItemsTable.tsx
│   │   │   ├── QuantityTiersModal.tsx
│   │   │   ├── AssignmentsManager.tsx
│   │   │   ├── PricingPreviewSimulator.tsx
│   │   │   ├── PriceChangeDiffView.tsx
│   │   │   ├── BulkImportDialog.tsx
│   │   │   └── CustomerChangeConfirmationModal.tsx
│   │   ├── schemas/                            # Zod Schemas
│   │   │   ├── price-list.schema.ts
│   │   │   ├── price-item.schema.ts
│   │   │   ├── assignment.schema.ts
│   │   │   └── pricing-engine.schema.ts
│   │   ├── services/                           # Business Domain Services
│   │   │   ├── price-list.service.ts
│   │   │   ├── price-list-version.service.ts
│   │   │   ├── price-list-item.service.ts
│   │   │   ├── price-list-assignment.service.ts
│   │   │   ├── pricing-resolution.service.ts
│   │   │   ├── pricing-snapshot.service.ts
│   │   │   ├── cost-price-advisor.service.ts
│   │   │   └── pricing-audit.service.ts
│   │   ├── stores/                             # Client Stores
│   │   │   └── pricing-filter.store.ts
│   │   └── types/                              # TypeScript Domain Types
│   │       └── pricing.types.ts
│   ├── pos/                                    # Existing POS Module (Enhanced)
│   │   ├── components/
│   │   │   └── POSCart.tsx                     # Integrated with customer change diff & tier badge
│   │   ├── stores/
│   │   │   └── pos-cart.store.ts               # Enhanced with pricing snapshots & diff confirmation
│   │   └── services/
│   │       └── pos-sales.service.ts            # Validates pricing snapshots at checkout
│   ├── sales/                                  # Existing Sales Module (Enhanced)
│   │   └── services/
│   │       ├── sales-order.service.ts          # Attaches immutable price snapshots to order lines
│   │       └── sales-invoice.service.ts        # Inherits order price snapshots
│   ├── returns/                                # Existing Returns Module (Enhanced)
│   │   └── services/
│   │       └── sales-return.service.ts         # Enforces refund valuation via original price snapshots
│   └── rbac/                                   # Existing RBAC Module (Enhanced)
│       └── registry/
│           ├── modules.registry.ts             # Registered Module 20: Price Lists
│           ├── screens.registry.ts             # Screen entries for Price Lists & Preview
│           └── permissions.catalog.ts          # 31 granular products.price_list.* permissions
└── routes/
    └── products/
        └── price-lists/
            ├── index.tsx                       # Dashboard
            ├── $priceListId/
            │   ├── index.tsx                   # Details & Tabs
            │   ├── versions.tsx                # Version Management & Diffs
            │   └── items.tsx                   # Price Items & Tiers
            ├── assignments.tsx                 # Scope Assignment Manager
            ├── preview.tsx                     # Pricing Preview Simulator
            └── settings.tsx                    # System Pricing Configuration
```

---

## Implementation Phases & Strategy

### Phase 1: Database Schema & Migrations
1. Update `prisma/schema.prisma` with:
   - `PriceList`, `PriceListVersion`, `PriceListItem`, `PriceListQuantityTier`, `PriceListAssignment`, `PriceListVersionHistory`, `PricingSetting`.
   - Add snapshot fields to `SalesOrderLine` and `SalesInvoiceLine`.
2. Generate and apply Supabase SQL migration:
   - Create tables, foreign keys, unique constraints, and check constraints.
   - Install PostgreSQL trigger `trg_price_list_items_immutability` to prevent modifying items of published versions.
   - Install PostgreSQL RLS policies for multi-scope isolation.
3. Verify Prisma client generation: `pnpm prisma generate`.

### Phase 2: RBAC Registry & Permissions Integration
1. Register Module in `src/modules/rbac/registry/modules.registry.ts`:
   - Key: `price_lists`, Name: "Price Lists & Pricing Engine", Icon: "BadgePercent", Route: `/products/price-lists`.
2. Register Screens in `src/modules/rbac/registry/screens.registry.ts`:
   - Price Lists Dashboard, Version Manager, Items Grid, Assignments, Pricing Preview, Settings.
3. Register 31 Granular Permissions in `src/modules/rbac/registry/permissions.catalog.ts`:
   - `products.price_list.view`, `create`, `update`, `archive`, `activate`.
   - `products.price_list.version.*` (`view`, `create`, `clone`, `update`, `validate`, `publish`, `retire`).
   - `products.price_list.items.*` (`view`, `create`, `update`, `delete`, `import`, `export`).
   - `products.price_list.tiers.manage`.
   - `products.price_list.assign`, `assignment.view`, `customer_groups.manage`.
   - `products.pricing.*` (`preview`, `resolve`, `history.view`, `override`, `override.approve`, `settings.view`, `settings.manage`, `audit.view`, `cost_suggestion.view`, `cost_suggestion.create`).

### Phase 3: Centralized Pricing Resolution Service
1. Implement `PricingResolutionService`:
   - Step 1: Query active assignments matching transaction context.
   - Step 2: Specificity rank ordering (`CUSTOMER` 700 $\to$ `COMPANY` 100).
   - Step 3: Priority tie-breaking & `CONFLICT` detection.
   - Step 4: Version selection (`effective_from <= timestamp`, `status = PUBLISHED`).
   - Step 5: Exact Variant price lookup with base Product fallback.
   - Step 6: UOM normalization and quantity tier evaluation.
   - Step 7: Missing price policy handling (`BLOCK_SALE`, `FALLBACK_TO_DEFAULT`, `ALLOW_MANUAL_PRICE`).
2. Implement Bulk Resolution (`resolveCartBulk`) and What-If Simulator (`previewPricing`).
3. Add Vitest unit test suite covering all 10 business resolution scenarios.

### Phase 4: Master Price Lists & Version Lifecycle Services
1. Implement `PriceListService`:
   - CRUD for master lists, activation, archiving, status verification.
2. Implement `PriceListVersionService`:
   - Version creation, cloning previous versions with items & tiers.
   - Draft editing, pre-flight validation.
   - Submission for approval, approval sign-off, rejection with reason.
   - Atomic publication with `published_at` timestamp lock.
   - Version retirement.
3. Implement `PriceListItemService`:
   - CRUD for price items and quantity tiers in DRAFT versions.
   - Non-overlapping tier validation.
   - CSV/XLSX export and atomic dry-run import.

### Phase 5: Assignment Management & Scope Resolution
1. Implement `PriceListAssignmentService`:
   - Assignment creation across all 7 scopes.
   - Foreign key validation against branches, stores, terminals, customer groups, and customers.
   - Conflict detection endpoint before activation.
   - Active validity window filtering.

### Phase 6: POS Real-Time Pricing Integration
1. Enhance `src/modules/pos/stores/pos-cart.store.ts`:
   - As items are added or quantities incremented, call `resolvePricingServerFn`.
   - Store immutable snapshot fields on each cart line.
   - Intercept customer selection change: calculate price differences across all cart lines.
2. Implement `CustomerChangeConfirmationModal.tsx`:
   - Render itemized table showing old vs new prices and net variance.
   - Provide "Confirm Recalculation" (applies new prices) vs "Cancel" (reverts customer).
3. Update `POSCart.tsx` with tier badge indicators and price source tooltips.
4. Update `pos-sales.service.ts`:
   - Server-side validation of pricing snapshots at checkout commit.

### Phase 7: Commercial Sales, Invoicing & Return Snapshot Protection
1. Update `sales-order.service.ts`:
   - Calculate lines via `PricingResolutionService`.
   - Stamp `price_list_id`, `price_list_version_id`, `price_list_item_id`, `quantity_tier_id`, and `pricing_snapshot` on `SalesOrderLine`.
2. Update `sales-invoice.service.ts`:
   - Invoices inherit price snapshots from order lines.
3. Update `sales-return.service.ts`:
   - Enforce that return line credit valuation references original `SalesInvoiceLine` price snapshot.

### Phase 8: Frontend Management Screens & Settings UI
1. Implement TanStack Router routes under `/products/price-lists/`:
   - Dashboard: Search, filter by type/status, assignment counts, active version.
   - Details & Tabs: Overview, Versions, Items & Tiers, Assignments, Audit History.
   - Version Editor: Items table with inline tier drawer, bulk price adjustments.
   - Pricing Preview Simulator: Interactive what-if sandbox with full diagnostic explanation.
   - Pricing Settings Screen: System toggles for fallbacks, missing price behavior, override rules.

### Phase 9: Separation of Duties & Override Governance
1. Enforce separation of duties: draft creator cannot self-approve when approval policy is active.
2. Implement supervisor override approval dialog in POS and Sales Orders when manual pricing is triggered.
3. Record all override events and version publication transitions in `price_list_version_history` and `security_audit_logs`.

### Phase 10: Testing, Verification & Benchmarking
1. Run Unit tests: Specificity ranking, tier ranges, variant fallback, conflict detection.
2. Run Integration tests: Draft cloning, publication immutability, RLS verification.
3. Run POS E2E tests: Item scan, tier price change, customer change modal, checkout snapshot persistence.
4. Run Benchmark tests: Single-line resolution ($< 50\text{ms}$), 50-line cart resolution ($< 200\text{ms}$).

---

## Risk Analysis & Mitigation Strategies

| Risk | Impact | Probability | Mitigation Strategy |
| :--- | :---: | :---: | :--- |
| **Non-Deterministic Assignment Ties** | High | Low | Enforce strict `CONFLICT` status whenever top-ranked assignments tie in specificity and priority. Never sort arbitrarily. |
| **Accidental In-Place Edit of Published Version** | Critical | Low | PostgreSQL database trigger `trg_price_list_items_immutability` blocks any `UPDATE`/`DELETE` at the database engine level. |
| **POS Performance Lag on High-Volume Scans** | Medium | Medium | Composite indexes on `(version_id, product_id, variant_id, uom_id)` and caching active version metadata in memory. |
| **Cashier Confusion on Customer Change** | Medium | Medium | Mandatory itemized diff comparison dialog with line variances and confirmation prompt before prices change. |
| **Historical Invoices Altered by New Version** | Critical | Low | Transaction lines persist static numeric prices and full JSONB snapshots; queries never join dynamically to current price lists. |
| **Negative Stock or Costing Contamination** | Critical | Low | Pricing Engine strictly calculates sales prices; physical stock balance updates remain 100% delegated to `StockPostingEngine`. |
