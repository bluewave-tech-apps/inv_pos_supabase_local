# Implementation Plan: Fulfillment & Shipment Management Module

**Branch**: `020-fulfillment-shipment-management` | **Date**: 2026-11-19 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/020-fulfillment-shipment-management/spec.md`

---

## Summary

The **Fulfillment & Shipment Management Module** introduces comprehensive multi-warehouse order allocation, concurrency-safe stock reservation, physical picking (with batch/serial capture and shortage/damage handling), quality inspection, multi-package packing, and shipment lifecycle management. The technical approach strictly adheres to domain boundaries: all inventory reservations, balance updates, and Goods Issue movements route exclusively through the central Inventory domain (`StockPostingEngine` and `StockReservationsService`), ensuring zero double inventory deductions and zero parallel stock engines. The module integrates with POS checkout to support customer pickups and deliveries, secures Proof of Delivery (POD) assets in private storage, supports optional manager Delivery Review, and interfaces with Fleetbase for last-mile dispatch and tracking synchronization.

---

## Technical Context

**Language/Version**: TypeScript 5.7+ / Node.js 22 / Vite 6.2  
**Primary Dependencies**: React 19, TanStack Router 1.112, TanStack React Query 5.66, Prisma 7.10, Tailwind CSS 4.0, Radix UI, Zod 3.24, Zustand 5.0, @fleetbase/sdk 2.1, Lucide React, react-hook-form 7.54, decimal.js 10.6, i18next 26.5  
**Storage**: PostgreSQL 15+ (Supabase Local / PGBouncer), Supabase Storage for private Proof of Delivery media assets (`pod-documents`)  
**Testing**: Vitest 3.0 (Unit, integration, and concurrency tests)  
**Target Platform**: Modern web browsers (Desktop & Tablet for warehouse picking/packing/counter operations) + Vite SSR/SPA runtime  
**Project Type**: Full-stack web application (TanStack Router + Vite + Supabase + Prisma 7)  
**Performance Goals**: <200ms API response for reservation/allocation; <100ms for barcode lookups; zero deadlock frequency under concurrent reservations via deterministic line sorting  
**Constraints**:
- Strict domain separation: Fulfillment and Shipment domains MUST NEVER directly alter stock balance rows or insert inventory ledger rows; all stock operations route through `StockPostingEngine` and `StockReservationsService`.
- Exact arithmetic: All quantities, costs, and dimensions use `DECIMAL(18, 4)` and `decimal.js`.
- Active Stock Count locks: Strict freeze (`HARD_FREEZE`) blocks allocation/picking/Goods Issue; soft lock requires authorized supervisor override.
- Single-company multi-branch/warehouse isolation: Scopes enforced at DB, API, and UI levels.
- Immutable shipment destination snapshots: Master address edits/deletions must never mutate historical shipment records.
- Idempotent execution: POS delivery checkout, Goods Issue, and Fleetbase event ingestion use idempotency keys to guarantee zero double deductions.  
**Scale/Scope**: Multi-warehouse allocation across company branches, 16 dedicated UI routes/screens, 9 predefined RBAC roles, bilingual English and Arabic.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked post-Phase 1 design.*

| Gate | Criterion | Status | Evaluation & Justification |
|------|-----------|--------|----------------------------|
| **Gate 1: Domain Boundary** | Zero parallel stock engines; all inventory movements route through Inventory domain | **PASS** | Fulfillment & Shipment strictly invoke `StockReservationsService` and `StockPostingEngine`. Zero direct balance/ledger modifications. |
| **Gate 2: Concurrency & Lock Safety** | Concurrency-safe reservations; deadlock prevention | **PASS** | Uses PostgreSQL `SELECT ... FOR UPDATE` with deterministic key sorting (`warehouseId_itemId_locationId_batchId`). |
| **Gate 3: Idempotency & Single Deduction** | Zero double inventory deductions between POS and warehouse | **PASS** | POS delivery checkout reserves stock without immediate physical deduction; Goods Issue posted exactly once upon shipment release/pickup using unique idempotency keys. |
| **Gate 4: Data Immutability** | Address snapshots & audit trails are immutable | **PASS** | Dedicated `shipment_address_snapshots`, `fulfillment_status_histories`, and `shipment_status_histories` tables decoupled from mutable master data. |
| **Gate 5: Scoped RBAC & Privacy** | Multi-level scoping and private asset storage | **PASS** | Scoped RBAC (`fulfillment_delivery` module, 9 roles); private Supabase bucket for POD media with signed URLs; driver location telemetry restricted to active delivery. |
| **Gate 6: Rules Conformance** | Conforms to ANTIGRAVITY RULES v2.0 | **PASS** | pnpm, Vitest, shadcn/ui + Tailwind 4, Zustand, TanStack Query, TanStack Table, React Hook Form, Zod, Prisma 7, Lucide React, bilingual i18next. |

---

## Project Structure

### Documentation (this feature)

```text
specs/020-fulfillment-shipment-management/
├── plan.md              # Implementation plan (this document)
├── research.md          # Technical research & architectural decisions
├── data-model.md        # Relational schema & Prisma models
├── quickstart.md        # Operational walkthrough & testing guide
├── contracts/           # Zod schemas & TypeScript API contracts
│   ├── fulfillment-allocation.contract.ts
│   ├── warehouse-picking.contract.ts
│   ├── quality-inspection.contract.ts
│   ├── packing-operations.contract.ts
│   ├── shipment-goods-issue.contract.ts
│   ├── delivery-pod-review.contract.ts
│   ├── fleetbase-integration.contract.ts
│   ├── pos-delivery-checkout.contract.ts
│   └── fulfillment-settings.contract.ts
└── tasks.md             # Implementation tasks (generated by /speckit.tasks)
```

### Source Code Architecture

```text
src/
├── modules/
│   └── fulfillment/
│       ├── api/
│       │   ├── fulfillment-allocation.server.ts
│       │   ├── fulfillment-picking.server.ts
│       │   ├── fulfillment-quality.server.ts
│       │   ├── fulfillment-packing.server.ts
│       │   ├── shipment-management.server.ts
│       │   ├── delivery-pod.server.ts
│       │   ├── delivery-review.server.ts
│       │   ├── fleetbase-integration.server.ts
│       │   └── fulfillment-settings.server.ts
│       ├── components/
│       │   ├── dashboard/
│       │   │   ├── FulfillmentKpiCards.tsx
│       │   │   └── FulfillmentStatusChart.tsx
│       │   ├── allocation/
│       │   │   ├── OrdersAwaitingFulfillmentTable.tsx
│       │   │   ├── WarehouseAllocationModal.tsx
│       │   │   └── CrossBranchApprovalDialog.tsx
│       │   ├── picking/
│       │   │   ├── PickingTasksTable.tsx
│       │   │   ├── PickingExecutionModal.tsx
│       │   │   └── BarcodeSerialScanner.tsx
│       │   ├── quality/
│       │   │   ├── QualityInspectionTable.tsx
│       │   │   └── QualityInspectionForm.tsx
│       │   ├── packing/
│       │   │   ├── PackingStation.tsx
│       │   │   ├── PackageItemsList.tsx
│       │   │   └── PackageBarcodeLabel.tsx
│       │   ├── shipments/
│       │   │   ├── ShipmentsTable.tsx
│       │   │   ├── DispatchCenterView.tsx
│       │   │   ├── CustomerPickupVerificationModal.tsx
│       │   │   └── DeliveryTrackingMap.tsx
│       │   ├── exceptions/
│       │   │   └── FulfillmentExceptionsTable.tsx
│       │   ├── review/
│       │   │   └── DeliveryReviewModal.tsx
│       │   └── settings/
│       │       └── FulfillmentSettingsForm.tsx
│       ├── schemas/
│       │   └── fulfillment.schemas.ts
│       ├── services/
│       │   ├── fulfillment-allocation.service.ts
│       │   ├── fulfillment-picking.service.ts
│       │   ├── fulfillment-quality.service.ts
│       │   ├── fulfillment-packing.service.ts
│       │   ├── shipment-orchestration.service.ts
│       │   ├── delivery-pod.service.ts
│       │   ├── delivery-review.service.ts
│       │   ├── fleetbase-adapter.service.ts
│       │   └── fulfillment-settings.service.ts
│       ├── stores/
│       │   ├── fulfillment-filter.store.ts
│       │   └── picking-scanner.store.ts
│       ├── types/
│       │   └── fulfillment.types.ts
│       └── index.ts
├── routes/
│   └── fulfillment/
│       ├── index.tsx                         # Dashboard
│       ├── awaiting-fulfillment.tsx          # Orders Awaiting Allocation
│       ├── orders/
│       │   ├── index.tsx                     # Fulfillment Orders List
│       │   └── $fulfillmentId.tsx            # Fulfillment Details
│       ├── allocation.tsx                    # Warehouse Allocation
│       ├── picking.tsx                       # Picking Tasks
│       ├── quality.tsx                       # Quality Inspection
│       ├── packing.tsx                       # Packing Operations
│       ├── shipments.tsx                     # Shipments List
│       ├── dispatch.tsx                      # Dispatch Center
│       ├── tracking.tsx                      # Live Delivery Tracking
│       ├── pickup.tsx                        # Customer Pickup Verification
│       ├── review.tsx                        # Delivery Review
│       ├── exceptions.tsx                    # Fulfillment Exceptions
│       ├── reports.tsx                       # Operational Reports
│       └── settings.tsx                      # Fulfillment Settings
├── test/
│   └── fulfillment/
│       ├── allocation-precedence.test.ts
│       ├── reservation-concurrency.test.ts
│       ├── picking-lifecycle.test.ts
│       ├── quality-inspection.test.ts
│       ├── packing-operations.test.ts
│       ├── shipment-goods-issue.test.ts
│       ├── customer-pickup.test.ts
│       ├── delivery-review.test.ts
│       └── fleetbase-webhook.test.ts
prisma/
└── schema.prisma                             # Extended with Fulfillment & Shipment models
```

**Structure Decision**: A dedicated `src/modules/fulfillment` domain module following the established atomic architecture (`api/`, `components/`, `schemas/`, `services/`, `stores/`, `types/`), coupled with TanStack Router routes under `/fulfillment` and test suites under `src/test/fulfillment`. Integrates cleanly into existing POS (`src/modules/pos/services/pos-checkout.service.ts`), RBAC catalog (`src/modules/rbac/registry/`), and Notifications (`src/modules/notifications/`).

---

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| *None* | Architecture strictly reuses existing infrastructure (`StockPostingEngine`, `StockReservationsService`, RBAC, Notifications, Document Sequences, Private Supabase Storage). | No parallel stock engines or external queue brokers introduced. |
