# Tasks: Fulfillment & Shipment Management Module

**Input**: Design documents from `specs/020-fulfillment-shipment-management/` (`spec.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md`, `contracts/`)  
**Prerequisites**: Features 001–019 applied, `pnpm` installed, Vitest test suite ready, local Supabase PostgreSQL running.  
**Tests**: Automated tests with Vitest included for multi-warehouse allocation precedence, deterministic row locking (`SELECT ... FOR UPDATE`), zero double inventory deductions between POS and warehouse dispatch, multi-package packing, private POD storage, and idempotent Fleetbase event ingestion.  
**Organization**: Tasks are strictly grouped by user story (US1 through US9) to enable independent implementation, testing, and incremental delivery.

---

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: Can run in parallel (different files, no blocking dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]` - `[US9]`). Omitted for Setup, Foundational, and Polish phases.
- Exact file paths included in every task description.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Module structure initialization, barrel exports, shared utilities, and domain types.

- [X] T001 Initialize Fulfillment module directories (`src/modules/fulfillment/api/`, `src/modules/fulfillment/components/`, `src/modules/fulfillment/schemas/`, `src/modules/fulfillment/services/`, `src/modules/fulfillment/stores/`, `src/modules/fulfillment/types/`, `src/modules/fulfillment/utils/`) and barrel export in `src/modules/fulfillment/index.ts`
- [X] T002 [P] Create comprehensive Fulfillment domain TypeScript interfaces, enumerations, and DTOs matching contracts in `src/modules/fulfillment/types/fulfillment.types.ts`
- [X] T003 [P] Implement numeric calculation helpers for unit conversions between order and base inventory UOM using `decimal.js` in `src/modules/fulfillment/utils/fulfillment-math.ts`
- [X] T004 [P] Implement Fulfillment security and operational audit logging helper in `src/modules/fulfillment/services/fulfillment-audit.service.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, additive migrations, PostgreSQL constraints, Supabase RLS policies, RBAC catalog registrations, and screens registry that MUST be complete before ANY user story can execute.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and verified against PostgreSQL.

- [X] T005 Define extended Prisma schema models (`Fulfillment`, `FulfillmentLineItem`, `PickingTask`, `PickingTaskItem`, `PickingItemSerial`, `QualityInspectionRecord`, `QualityInspectionItem`, `Package`, `PackageItem`, `Shipment`, `ShipmentAddressSnapshot`, `ShipmentItem`, `ShipmentHandover`, `ProofOfDelivery`, `DeliveryReview`, `FulfillmentStatusHistory`, `ShipmentStatusHistory`, `FulfillmentException`, `ExternalDeliveryMapping`, `ExternalDeliveryEvent`, `FulfillmentConfiguration`) and enums in `prisma/schema.prisma`
- [X] T006 Create SQL migration for fulfillment and shipment tables, foreign keys, unique constraints, and composite indexes in `prisma/migrations/20261119000001_fulfillment_shipment_foundation/migration.sql`
- [X] T007 Implement Supabase Row-Level Security (RLS) policies and warehouse/branch scoping functions in `prisma/migrations/20261119000002_fulfillment_shipment_rls/migration.sql`
- [X] T008 [P] Register `fulfillment_delivery` module and all 16 operational screens in `src/modules/rbac/registry/modules.registry.ts` and `src/modules/rbac/registry/screens.registry.ts`
- [X] T009 [P] Register granular `fulfillment.*` and `shipment.*` permissions catalog entries in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T010 [P] Implement DocumentSequence generation support for `FULFILLMENT` (`FUL-XXXX`), `PICKING_TASK` (`PCK-XXXX`), `PACKAGE` (`PKG-XXXX`), and `SHIPMENT` (`SHP-XXXX`) in `src/modules/documents/services/document-sequence.service.ts`
- [X] T011 [P] Setup private Supabase Storage bucket configuration and policies for Proof of Delivery media (`pod-documents`) in `scripts/setup-fulfillment-storage-bucket.ts`

**Checkpoint**: Foundation ready — database schema, constraints, RLS policies, permissions, sequence generators, and storage bucket validated. User story implementation can now begin.

---

## Phase 3: User Story 1 - Fulfillment Creation, Multi-Warehouse Allocation & Concurrency-Safe Stock Reservation (Priority: P1) 🎯 MVP

**Goal**: Fulfillment managers create fulfillments from eligible sales orders across POS and sales channels, allocate quantities across warehouses using strict precedence (explicit approved → POS default → branch-eligible → store-warehouse mapping → central warehouse), reserve stock safely under concurrency via `StockReservationsService` with row locking (`SELECT ... FOR UPDATE`), handle partial fulfillments/backorders without altering sales order quantities, enforce Stock Count locks, and support cross-branch approvals.

**Independent Test**: Create a confirmed sales order for two items where Warehouse A has partial stock for Item 1 and Warehouse B has stock for Item 2; run allocation; verify two distinct fulfillments are created with stock reserved via the Inventory domain; verify unreserved quantities remain on backorder without modifying the sales order requested quantities; verify concurrent attempts to reserve the last available unit result in exactly one successful reservation; verify operations are blocked under `HARD_FREEZE` stock counts.

### Tests for User Story 1
- [X] T012 [P] [US1] Create Vitest tests for multi-warehouse allocation precedence, deterministic row locking (`SELECT ... FOR UPDATE`), partial allocation, backorder retention, and stock count lock enforcement in `src/test/fulfillment/allocation-precedence.test.ts`

### Implementation for User Story 1
- [X] T013 [P] [US1] Implement Zod schemas for fulfillment creation, multi-warehouse allocation, cross-branch approval, and cancellation in `src/modules/fulfillment/schemas/fulfillment-allocation.schema.ts`
- [X] T014 [US1] Implement Fulfillment Allocation Service (`createFulfillmentFromOrder`, `allocateFulfillment`, `splitAllocationAcrossWarehouses`, `approveCrossBranchFulfillment`, `cancelFulfillment`) in `src/modules/fulfillment/services/fulfillment-allocation.service.ts`
- [X] T015 [US1] Integrate `CountLockService.evaluateLock()` to block allocation under `HARD_FREEZE` and require supervisor override under `SOFT_LOCK` in `src/modules/fulfillment/services/fulfillment-allocation.service.ts`
- [X] T016 [US1] Integrate `StockReservationsService.createReservation()` and `releaseReservation()` within the ACID allocation transaction in `src/modules/fulfillment/services/fulfillment-allocation.service.ts`
- [X] T017 [US1] Implement server functions for fulfillment creation, allocation, and cross-branch approvals in `src/modules/fulfillment/api/fulfillment-allocation.server.ts`
- [X] T018 [P] [US1] Implement Orders Awaiting Fulfillment Table component with warehouse suggestions in `src/modules/fulfillment/components/allocation/OrdersAwaitingFulfillmentTable.tsx`
- [X] T019 [P] [US1] Implement Warehouse Allocation Modal and Cross-Branch Approval Dialog in `src/modules/fulfillment/components/allocation/WarehouseAllocationModal.tsx` and `src/modules/fulfillment/components/allocation/CrossBranchApprovalDialog.tsx`
- [X] T020 [US1] Implement Awaiting Fulfillment and Warehouse Allocation route views in `src/routes/fulfillment/awaiting-fulfillment.tsx` and `src/routes/fulfillment/allocation.tsx`

**Checkpoint**: User Story 1 functional (MVP). Orders can be allocated across warehouses, stock is safely reserved, partial quantities and backorders are handled cleanly, and Stock Count locks are enforced.

---

## Phase 4: User Story 2 - Warehouse Picking Operations, Batch/Serial Capture & Shortage/Damage Handling (Priority: P1)

**Goal**: Warehouse supervisors assign and pickers execute warehouse-scoped picking tasks, scanning bin locations, capturing batch numbers and unique serial numbers, validating unit conversions, and reporting shortages and damaged items—routing damaged stock condition reclassifications strictly through the Inventory domain while maintaining zero physical stock balance deductions during picking.

**Independent Test**: Assign a picking task for a reserved fulfillment containing a batch-tracked and a serial-tracked product; start picking; confirm picked quantities alongside 1 shortage and 2 damaged units; verify picked quantities cannot exceed reserved quantities; verify shortage exception is recorded; verify damaged stock is reclassified to `DAMAGED` via the Inventory domain; verify on-hand stock balances remain untouched during picking.

### Tests for User Story 2
- [X] T021 [P] [US2] Create Vitest tests for picking task creation, picker assignment, batch/serial scanning, shortage exception generation, and damaged item condition reclassification without stock deduction in `src/test/fulfillment/picking-lifecycle.test.ts`

### Implementation for User Story 2
- [X] T022 [P] [US2] Implement Zod schemas for picking task assignment, item scanning, batch/serial validation, and shortages in `src/modules/fulfillment/schemas/warehouse-picking.schema.ts`
- [X] T023 [US2] Implement Warehouse Picking Service (`createPickingTask`, `assignTask`, `startPicking`, `confirmPickedItems`, `recordShortage`, `recordDamagedItems`) in `src/modules/fulfillment/services/fulfillment-picking.service.ts`
- [X] T024 [US2] Integrate `StockPostingEngine.postTransaction({ transactionType: 'STATUS_TRANSFER' })` to route damaged stock reclassification to `DAMAGED` status while releasing or reallocating reservations in `src/modules/fulfillment/services/fulfillment-picking.service.ts`
- [X] T025 [US2] Implement server functions for picking operations in `src/modules/fulfillment/api/fulfillment-picking.server.ts`
- [X] T026 [P] [US2] Implement Picking Tasks Table with warehouse scope filtering in `src/modules/fulfillment/components/picking/PickingTasksTable.tsx`
- [X] T027 [P] [US2] Implement Barcode & Serial Scanner execution modal in `src/modules/fulfillment/components/picking/PickingExecutionModal.tsx` and `src/modules/fulfillment/components/picking/BarcodeSerialScanner.tsx`
- [X] T028 [US2] Implement Picking Tasks route view in `src/routes/fulfillment/picking.tsx`

**Checkpoint**: User Story 2 functional. Pickers can pick items, capture batches and serials, and record shortages and damaged stock with zero inventory deduction.

---

## Phase 5: User Story 3 - Configurable Quality Inspection & Multi-Package Packing Operations (Priority: P1)

**Goal**: Quality controllers execute policy-driven inspections on picked items (tracking `Passed`, `Partially Passed`, `Failed`, and reinspection rounds with audited supervisor overrides), and packers pack accepted units into one or more packages with barcodes, weights, and dimensions, locking package contents once dispatched.

**Independent Test**: Complete picking of 10 units; perform quality inspection with 8 passed and 2 failed; verify packing is capped at 8 units; pack 8 units across 2 barcoded packages with tare/gross weights and dimensions; verify empty packages are rejected; verify package contents lock after dispatch.

### Tests for User Story 3
- [X] T029 [P] [US3] Create Vitest tests for multi-round quality inspection, manager overrides, package weight/dimension calculation, empty package blocking, and post-dispatch locking in `src/test/fulfillment/quality-packing.test.ts`

### Implementation for User Story 3
- [X] T030 [P] [US3] Implement Zod schemas for quality inspections, manager overrides, package creation, and packing completion in `src/modules/fulfillment/schemas/quality-inspection.schema.ts` and `src/modules/fulfillment/schemas/packing-operations.schema.ts`
- [X] T031 [US3] Implement Quality Inspection Service (`recordInspection`, `reinspectItems`, `approveQualityOverride`) enforcing `Checked = Passed + Failed <= Picked` in `src/modules/fulfillment/services/fulfillment-quality.service.ts`
- [X] T032 [US3] Implement Multi-Package Packing Service (`createPackage`, `addItemToPackage`, `updateDimensions`, `completePacking`, `lockPackagesPostDispatch`) in `src/modules/fulfillment/services/fulfillment-packing.service.ts`
- [X] T033 [US3] Implement server functions for quality and packing operations in `src/modules/fulfillment/api/fulfillment-quality.server.ts` and `src/modules/fulfillment/api/fulfillment-packing.server.ts`
- [X] T034 [P] [US3] Implement Quality Inspection Table and Inspection Form modal in `src/modules/fulfillment/components/quality/QualityInspectionTable.tsx` and `src/modules/fulfillment/components/quality/QualityInspectionForm.tsx`
- [X] T035 [P] [US3] Implement Packing Station UI with multi-package item allocation, weight/dimension inputs, and barcode label generation in `src/modules/fulfillment/components/packing/PackingStation.tsx` and `src/modules/fulfillment/components/packing/PackageBarcodeLabel.tsx`
- [X] T036 [US3] Implement Quality Inspection and Packing Operations route views in `src/routes/fulfillment/quality.tsx` and `src/routes/fulfillment/packing.tsx`

**Checkpoint**: User Story 3 functional. Defective items are blocked, multi-package packing is recorded with physical dimensions, and packages lock upon shipment.

---

## Phase 6: User Story 4 - Shipment Management, Immutable Address Snapshots, Goods Issue Orchestration & Customer Pickup (Priority: P1)

**Goal**: Create shipments linked 1:1 to fulfillments with an immutable point-in-time delivery address snapshot, post Goods Issue strictly through the Inventory domain upon release, record courier/driver handovers, and verify customer pickup identity and verification codes before releasing stock.

**Independent Test**: Create a shipment for a packed fulfillment with a destination address snapshot; update the customer's master address; verify shipment retains the original snapshot; post Goods Issue; verify on-hand stock balances reduce and ledger entries record atomically; verify retrying Goods Issue is idempotent; verify Customer Pickup remains `READY_FOR_PICKUP` until customer verification code is validated.

### Tests for User Story 4
- [x] T037 [P] [US4] Create Vitest tests for shipment creation, address snapshot immutability, Goods Issue posting via `StockPostingEngine`, idempotent retry safety, and customer pickup verification in `src/test/fulfillment/shipment-goods-issue.test.ts`

### Implementation for User Story 4
- [x] T038 [P] [US4] Implement Zod schemas for shipment creation, address snapshots, courier handover, customer pickup verification, and Goods Issue trigger in `src/modules/fulfillment/schemas/shipment-goods-issue.schema.ts`
- [x] T039 [US4] Implement Shipment Orchestration Service (`createShipmentForFulfillment`, `snapshotDeliveryAddress`, `postGoodsIssueForShipment`, `recordCourierHandover`, `verifyCustomerPickupAndHandover`) in `src/modules/fulfillment/services/shipment-orchestration.service.ts`
- [x] T040 [US4] Orchestrate atomic Goods Issue strictly through `StockPostingEngine.postTransaction({ transactionType: 'SALES_ISSUE' })` with unique idempotency keys in `src/modules/fulfillment/services/shipment-orchestration.service.ts`
- [x] T041 [US4] Implement server functions for shipment management and Goods Issue orchestration in `src/modules/fulfillment/api/shipment-management.server.ts`
- [x] T042 [P] [US4] Implement Shipments List Table and Dispatch Center view in `src/modules/fulfillment/components/shipments/ShipmentsTable.tsx` and `src/modules/fulfillment/components/shipments/DispatchCenterView.tsx`
- [x] T043 [P] [US4] Implement Customer Pickup Verification Dialog with verification code checking and identity capture in `src/modules/fulfillment/components/shipments/CustomerPickupVerificationModal.tsx`
- [x] T044 [US4] Implement Shipments, Dispatch Center, and Customer Pickup route views in `src/routes/fulfillment/shipments.tsx`, `src/routes/fulfillment/dispatch.tsx`, and `src/routes/fulfillment/pickup.tsx`

**Checkpoint**: User Story 4 functional. Shipments preserve address snapshots, Goods Issue is posted once through the central Inventory Engine, and customer pickups are securely verified.

---

## Phase 7: User Story 5 - POS Shipping, Pickup & Delivery Integration Without Double Inventory Deduction (Priority: P1)

**Goal**: Cashiers select delivery or pickup methods inside the POS checkout workflow (`IMMEDIATE_SALE`, `CUSTOMER_PICKUP`, `STORE_DELIVERY`, `COMPANY_DELIVERY`, `EXTERNAL_COURIER`, `PREPARE_LATER`), validate customer addresses (with inline creation), commit the order, reserve stock without immediate deduction, and ensure physical stock is deducted exactly once when fulfillment posts Goods Issue.

**Independent Test**: Execute two POS sales: (1) Immediate Sale, verifying immediate stock deduction and no preparation fulfillment; (2) Store Delivery, verifying address validation, order commit, reservation without immediate deduction, fulfillment creation, and single physical deduction later upon dispatch.

### Tests for User Story 5
- [x] T045 [P] [US5] Create Vitest tests for POS delivery checkout, customer address validation, inline address creation, reservation without immediate deduction, single Goods Issue on dispatch, and retry idempotency in `src/test/pos/pos-delivery-checkout.test.ts`

### Implementation for User Story 5
- [x] T046 [P] [US5] Implement Zod schemas for POS delivery/pickup selection, customer delivery details, and fee calculations in `src/modules/pos/schemas/pos-delivery.schema.ts`
- [x] T047 [US5] Extend `posCheckoutService.checkout()` in `src/modules/pos/services/pos-checkout.service.ts` to support delivery methods (`CUSTOMER_PICKUP`, `STORE_DELIVERY`, `COMPANY_DELIVERY`, `EXTERNAL_COURIER`, `PREPARE_LATER`), deferring physical Goods Issue and delegating stock reservation to `StockReservationsService`
- [x] T048 [US5] Implement POS fulfillment link generator creating `Fulfillment` and `Shipment` records atomically post-order commit in `src/modules/pos/services/pos-fulfillment-link.service.ts`
- [x] T049 [P] [US5] Implement POS Delivery Options Modal with address selection and inline address creation in `src/modules/pos/components/checkout/PosDeliveryOptionsModal.tsx`
- [x] T050 [P] [US5] Extend POS Checkout Order Summary and Receipt to display delivery method, address snapshot, and live fulfillment tracking status in `src/modules/pos/components/checkout/PosOrderSummary.tsx` and `src/modules/pos/components/checkout/PosReceipt.tsx`
- [x] T051 [US5] Implement live fulfillment status view in POS Order History without exposing warehouse preparation actions to cashiers in `src/modules/pos/components/orders/PosOrderFulfillmentStatus.tsx`

**Checkpoint**: User Story 5 functional. POS checkout handles pickups and deliveries seamlessly without double inventory deductions.

---

## Phase 8: User Story 6 - Delivery Confirmation, Configurable Proof of Delivery, Optional Delivery Review & Exception Resolution (Priority: P1)

**Goal**: Delivery drivers or dispatch officers record delivery confirmations or failures, capturing only enabled Proof of Delivery methods (recipient name, signature, photo, OTP) in access-controlled private storage, routing delivered shipments to optional manager Delivery Review, and resolving operational exceptions.

**Independent Test**: Configure POD to require recipient name and photo; deliver shipment with name and photo; verify signature/OTP are not required; verify private signed URL access; verify shipment enters `AWAITING_REVIEW`; reviewer approves delivery; verify direct cancellation of dispatched shipment is blocked.

### Tests for User Story 6
- [x] T052 [P] [US6] Create Vitest tests for Proof of Delivery submission, private storage signed URL access, Delivery Review approval/rejection, and post-dispatch cancellation blocking in `src/test/fulfillment/delivery-pod-review.test.ts`

### Implementation for User Story 6
- [x] T053 [P] [US6] Implement Zod schemas for POD capture (signature, photo, OTP, manual confirmation), delivery failure reporting, and delivery review in `src/modules/fulfillment/schemas/delivery-pod-review.schema.ts`
- [x] T054 [US6] Implement Delivery Proof & Review Service (`submitProofOfDelivery`, `recordDeliveryFailure`, `reviewDeliveryOutcome`, `generateSignedMediaUrl`) in `src/modules/fulfillment/services/delivery-pod.service.ts` and `src/modules/fulfillment/services/delivery-review.service.ts`
- [x] T055 [US6] Implement Fulfillment Exception Service (`createException`, `resolveException`, `listExceptions`) in `src/modules/fulfillment/services/fulfillment-exception.service.ts`
- [x] T056 [US6] Implement server actions for POD submission, delivery review, and exception handling in `src/modules/fulfillment/api/delivery-pod.server.ts`, `src/modules/fulfillment/api/delivery-review.server.ts`, and `src/modules/fulfillment/api/fulfillment-exceptions.server.ts`
- [x] T057 [P] [US6] Implement Proof of Delivery Upload/View Modal with signature pad and camera/photo capture in `src/modules/fulfillment/components/review/ProofOfDeliveryModal.tsx`
- [x] T058 [P] [US6] Implement Delivery Review Queue and Approval/Rejection Dialog with mandatory rejection reasons in `src/modules/fulfillment/components/review/DeliveryReviewModal.tsx`
- [x] T059 [P] [US6] Implement Fulfillment Exceptions Table with severity badges and resolution workflows in `src/modules/fulfillment/components/exceptions/FulfillmentExceptionsTable.tsx`
- [x] T060 [US6] Implement Delivery Review and Exceptions route views in `src/routes/fulfillment/review.tsx` and `src/routes/fulfillment/exceptions.tsx`

**Checkpoint**: User Story 6 functional. Proof of Delivery is securely captured, Delivery Review enforces manager governance, and exceptions are auditable.

---

## Phase 9: User Story 7 - Fleet Platform (Fleetbase) Dispatch, Driver Assignment & Delivery Tracking Synchronization (Priority: P2)

**Goal**: Synchronize shipments with Fleetbase only when operationally `READY_FOR_DISPATCH`, reusing contacts and places from address snapshots via `external_delivery_mappings`, assigning internal or fleet drivers with active-delivery-only location tracking, and processing signature-verified webhooks idempotently with zero stock balance side effects.

**Independent Test**: Advance an order to `READY_FOR_DISPATCH`; verify Fleetbase order is created with customer and destination mapping reuse; send duplicate HMAC-signed webhook events; verify shipment transitions status once with zero duplicate Goods Issue; verify driver coordinates are masked outside active delivery.

### Tests for User Story 7
- [x] T061 [P] [US7] Create Vitest tests for Fleetbase dispatch synchronization upon `READY_FOR_DISPATCH`, customer/address entity deduplication, HMAC webhook verification, and idempotent event ingestion in `src/test/fulfillment/fleetbase-integration.test.ts`

### Implementation for User Story 7
- [x] T062 [P] [US7] Implement Zod schemas for Fleetbase webhook payloads, dispatch requests, and driver telemetry in `src/modules/fulfillment/schemas/fleetbase-integration.schema.ts`
- [x] T063 [US7] Implement Fleetbase Adapter Service (`syncShipmentToFleetbase`, `resolveOrCreateContactAndPlace`, `assignDriver`, `getDriverTelemetry`) using `@fleetbase/sdk` in `src/modules/fulfillment/services/fleetbase-adapter.service.ts`
- [x] T064 [US7] Implement Inbound Fleetbase Webhook Ingestion Service with HMAC signature validation, event deduplication in `external_delivery_events`, and state mapping in `src/modules/fulfillment/services/fleetbase-webhook.service.ts`
- [x] T065 [US7] Implement public webhook ingestion route in `src/routes/api/webhooks/fleetbase.ts`
- [x] T066 [US7] Implement server actions for Fleetbase dispatch and live telemetry polling in `src/modules/fulfillment/api/fleetbase-integration.server.ts`
- [x] T067 [P] [US7] Implement Live Delivery Tracking Map component with active driver telemetry display in `src/modules/fulfillment/components/shipments/DeliveryTrackingMap.tsx`
- [x] T068 [US7] Implement Delivery Tracking route view in `src/routes/fulfillment/tracking.tsx`

**Checkpoint**: User Story 7 functional. Last-mile dispatch synchronizes with Fleetbase, drivers are assigned with privacy controls, and webhooks update delivery states idempotently.

---

## Phase 10: User Story 8 - Fulfillment Settings, Scoped Role-Based Access Control & Operational Dashboards/Reports (Priority: P2)

**Goal**: System administrators configure settings across General, Warehouse, Picking, Quality, Packing, POD, and Fleetbase rules; assign 9 scoped preconfigured business roles; and monitor operations via scoped dashboards and KPI reports.

**Independent Test**: Update fulfillment settings; verify changes take effect dynamically; log in as Picker scoped to Warehouse W1; verify access to Warehouse W2 or Goods Issue actions is blocked; open Dashboard as Store Manager; verify KPI summaries filter strictly by authorized branch and warehouse.

### Tests for User Story 8
- [x] T069 [P] [US8] Create Vitest tests for Fulfillment Settings persistence, validation, scoped RBAC enforcement across 9 business roles, and KPI dashboard calculations in `src/test/fulfillment/settings-rbac-dashboard.test.ts`

### Implementation for User Story 8
- [x] T070 [P] [US8] Implement Zod schemas for Fulfillment configuration settings in `src/modules/fulfillment/schemas/fulfillment-settings.schema.ts`
- [x] T071 [US8] Implement Fulfillment Settings Service (`getSettings`, `updateSettings`, `resolveEffectiveSettings`) in `src/modules/fulfillment/services/fulfillment-settings.service.ts`
- [x] T072 [US8] Implement Fulfillment Dashboard & Analytics Service calculating scoped KPI counts in `src/modules/fulfillment/services/fulfillment-analytics.service.ts`
- [x] T073 [US8] Seed predefined business roles (`Fulfillment Manager`, `Warehouse Supervisor`, `Picker`, `Quality Controller`, `Packer`, `Dispatch Officer`, `Store Manager`, `Inventory Manager`, `Delivery Reviewer`) non-destructively in `scripts/seed-fulfillment-roles.ts`
- [x] T074 [US8] Implement server actions for settings and dashboard queries in `src/modules/fulfillment/api/fulfillment-settings.server.ts` and `src/modules/fulfillment/api/fulfillment-dashboard.server.ts`
- [x] T075 [P] [US8] Implement Fulfillment Settings Form component covering General, Warehouse, Picking, Quality, Packing, POD, and Fleetbase rules in `src/modules/fulfillment/components/settings/FulfillmentSettingsForm.tsx`
- [x] T076 [P] [US8] Implement Executive Fulfillment KPI Cards and Status Distribution Charts in `src/modules/fulfillment/components/dashboard/FulfillmentKpiCards.tsx` and `src/modules/fulfillment/components/dashboard/FulfillmentStatusChart.tsx`
- [x] T077 [P] [US8] Implement Fulfillment Details view with line items, picking/packing history, and status timeline in `src/routes/fulfillment/orders/$fulfillmentId.tsx`
- [x] T078 [US8] Implement Fulfillment Dashboard, Orders List, Reports, and Settings route views in `src/routes/fulfillment/index.tsx`, `src/routes/fulfillment/orders/index.tsx`, `src/routes/fulfillment/reports.tsx`, and `src/routes/fulfillment/settings.tsx`

**Checkpoint**: User Story 8 functional. Settings are configurable, scoped RBAC prevents unauthorized warehouse/branch operations, and KPI dashboards provide real-time operational visibility.

---

## Phase 11: User Story 9 - Operational Notifications & Reliable Event Processing (Priority: P2)

**Goal**: Deliver real-time Notification Center alerts for picking shortages, quality inspection failures, customer pickup readiness, delivery failures, and review requirements—with driver telemetry and customer address masking for unauthorized staff, atomic event staging, and idempotent background retry mechanisms.

**Independent Test**: Trigger a picking shortage and a failed delivery attempt; verify authorized scoped supervisors receive alerts in the Notification Center; verify unauthorized pickers cannot see sensitive customer addresses; verify simulated transient notification errors retry cleanly with dead-letter visibility.

### Tests for User Story 9
- [x] T079 [P] [US9] Create Vitest tests for operational notifications dispatch, address/telemetry privacy masking for unauthorized staff, and reliable event retry processing in `src/test/fulfillment/notifications-reliability.test.ts`

### Implementation for User Story 9
- [x] T080 [US9] Implement Fulfillment Event Processor Service orchestrating Notification Center alerts on shortages, QC failures, pickup readiness, and delivery failures in `src/modules/fulfillment/services/fulfillment-notifications.service.ts`
- [x] T081 [US9] Integrate reliable background event staging and retry handling for asynchronous webhook sync and notification delivery in `src/modules/fulfillment/services/fulfillment-event-staging.service.ts`
- [x] T082 [P] [US9] Implement Operational Discrepancy & Dead-Letter Event Monitoring table component in `src/modules/fulfillment/components/exceptions/DeadLetterQueueTable.tsx`

**Checkpoint**: User Story 9 functional. Critical events trigger timely scoped notifications, sensitive data is masked, and asynchronous events are processed reliably.

---

## Phase 12: Polish & Cross-Cutting Concerns

**Purpose**: System-wide bilingual parity, layout integration, navigation badges, and end-to-end verification.

- [x] T083 [P] Add complete English and Arabic translations for all fulfillment, shipment, and POD strings in `src/locales/en/fulfillment.json` and `src/locales/ar/fulfillment.json`
- [x] T084 [P] Register sidebar navigation item with dynamic badges for pending allocations and open exceptions in `src/components/layout/Sidebar.tsx`
- [x] T085 Implement global error boundary handling and empty states for fulfillment screens in `src/routes/fulfillment/__error.tsx`
- [x] T086 Execute end-to-end operational flow verification following `specs/020-fulfillment-shipment-management/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    Phase1[Phase 1: Setup] --> Phase2[Phase 2: Foundational]
    Phase2 --> Phase3[Phase 3: US1 - Allocation & Reservation 🎯 MVP]
    Phase3 --> Phase4[Phase 4: US2 - Picking & Exceptions]
    Phase4 --> Phase5[Phase 5: US3 - Quality & Packing]
    Phase5 --> Phase6[Phase 6: US4 - Shipments & Goods Issue]
    Phase3 --> Phase7[Phase 7: US5 - POS Shipping & Pickup]
    Phase6 --> Phase8[Phase 8: US6 - POD & Delivery Review]
    Phase6 --> Phase9[Phase 9: US7 - Fleetbase Integration]
    Phase2 --> Phase10[Phase 10: US8 - Settings & Scoped RBAC]
    Phase6 --> Phase11[Phase 11: US9 - Notifications & Reliability]
    Phase8 & Phase9 & Phase10 & Phase11 --> Phase12[Phase 12: Polish & Cross-Cutting]
```

### User Story Dependencies

- **US1 (Allocation & Reservation)**: Depends only on Foundational (Phase 2). Forms the core MVP.
- **US2 (Picking & Exceptions)**: Depends on US1 (requires allocated fulfillment and reservation).
- **US3 (Quality & Packing)**: Depends on US2 (requires picked items).
- **US4 (Shipments & Goods Issue)**: Depends on US3 (requires packed items).
- **US5 (POS Delivery Integration)**: Depends on US1 (routes orders to fulfillment reservation). Can be worked on in parallel with US2/US3.
- **US6 (POD & Review)**: Depends on US4 (requires dispatched shipment).
- **US7 (Fleetbase Dispatch)**: Depends on US4 (triggers when shipment is `READY_FOR_DISPATCH`).
- **US8 (Settings & Scoped RBAC)**: Foundational settings; can start in parallel with US1.
- **US9 (Notifications & Reliability)**: Integrates events from US1, US2, US4, US6, US7.

---

## Parallel Execution Examples

### Parallel Example: User Story 1 (Phase 3)
```bash
# Launch test and schema in parallel:
Task T012: Vitest tests in src/test/fulfillment/allocation-precedence.test.ts
Task T013: Zod schemas in src/modules/fulfillment/schemas/fulfillment-allocation.schema.ts

# Launch UI components in parallel:
Task T018: Orders Awaiting Fulfillment Table in src/modules/fulfillment/components/allocation/OrdersAwaitingFulfillmentTable.tsx
Task T019: Warehouse Allocation Modal in src/modules/fulfillment/components/allocation/WarehouseAllocationModal.tsx
```

### Parallel Example: User Story 2 (Phase 4)
```bash
# Launch test and schema in parallel:
Task T021: Vitest tests in src/test/fulfillment/picking-lifecycle.test.ts
Task T022: Zod schemas in src/modules/fulfillment/schemas/warehouse-picking.schema.ts

# Launch UI components in parallel:
Task T026: Picking Tasks Table in src/modules/fulfillment/components/picking/PickingTasksTable.tsx
Task T027: Barcode & Serial Scanner in src/modules/fulfillment/components/picking/PickingExecutionModal.tsx
```

### Parallel Example: User Story 4 (Phase 6)
```bash
# Launch test and schema in parallel:
Task T037: Vitest tests in src/test/fulfillment/shipment-goods-issue.test.ts
Task T038: Zod schemas in src/modules/fulfillment/schemas/shipment-goods-issue.schema.ts

# Launch UI components in parallel:
Task T042: Shipments Table in src/modules/fulfillment/components/shipments/ShipmentsTable.tsx
Task T043: Customer Pickup Dialog in src/modules/fulfillment/components/shipments/CustomerPickupVerificationModal.tsx
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)
1. Complete Phase 1: Setup (`src/modules/fulfillment/` base, types, math helpers, audit service).
2. Complete Phase 2: Foundational (Prisma schema extension, migrations, RLS, RBAC screen/permission catalogs, sequence generators, storage bucket).
3. Complete Phase 3: User Story 1 (Allocation precedence, deterministic row locking, reservation integration, awaiting fulfillment table, allocation modal).
4. **STOP and VALIDATE**: Verify User Story 1 independently with `pnpm test src/test/fulfillment/allocation-precedence.test.ts`.

### Incremental Delivery Flow
1. **Increment 1 (MVP)**: Setup + Foundation + US1 → Orders can be allocated across multiple warehouses with concurrency-safe stock reservations.
2. **Increment 2**: US2 + US3 → Warehouse staff can pick items with batch/serial tracking, handle shortages/damaged stock, inspect quality, and pack into weighed/barcoded packages.
3. **Increment 3**: US4 + US5 → Shipments are generated with immutable address snapshots, Goods Issue is executed atomically through the Inventory domain, customer pickups are verified, and POS checkout allows in-workflow delivery/pickup selection without double stock deduction.
4. **Increment 4**: US6 + US7 → Configurable Proof of Delivery is uploaded to private storage, manager Delivery Review is enforced, and last-mile dispatch synchronizes with Fleetbase via verified webhooks.
5. **Increment 5**: US8 + US9 + Polish → Scoped RBAC across 9 roles, fulfillment settings, executive dashboard, real-time notifications, bilingual Arabic/English translations, and sidebar integration.
