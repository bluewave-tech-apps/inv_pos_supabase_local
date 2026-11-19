# Technical Research & Architecture Decisions: Fulfillment & Shipment Management Module

**Feature Branch**: `020-fulfillment-shipment-management`  
**Date**: 2026-11-19  
**Spec Reference**: [spec.md](./spec.md)  
**Status**: Completed  

---

## 1. Executive Summary & Architectural Tenets

The **Fulfillment & Shipment Management Module** introduces end-to-end warehouse preparation, parcel packing, shipment lifecycle management, and fleet dispatch to the Inventory & POS platform. To ensure zero regressions, financial accuracy, and strict audit compliance, the architecture adheres to these foundational tenets:

1. **Strict Domain Boundary (Zero Parallel Stock Systems)**:
   - Fulfillment, Shipment, and Fleetbase domains **NEVER** directly modify `stock_balances`, `quantity_on_hand`, `quantity_reserved`, or insert `inventory_ledger_entries`.
   - All physical inventory movements execute strictly through the Inventory domain:
     - Stock reservation: `StockReservationsService` with pessimistic row locking.
     - Goods Issue: `StockPostingEngine.postTransaction({ transactionType: 'SALES_ISSUE' })`.
     - Damaged item reclassification: `StockPostingEngine.postTransaction({ transactionType: 'STATUS_TRANSFER' })` (`AVAILABLE` -> `DAMAGED`).
2. **Single-Company Multi-Branch/Warehouse Governance**:
   - All models strictly partition by `companyId`, `branchId`, and `warehouseId`.
   - Cross-branch fulfillment requires explicit approval governance.
3. **Immutable Shipment Destination Snapshots**:
   - Master customer address updates or deletions must never rewrite historical delivery records. Destination, recipient, coordinates, and instructions are snapshotted immutably upon shipment creation.
4. **Idempotency & Concurrency Safety**:
   - Concurrent reservation of scarce inventory uses PostgreSQL `SELECT ... FOR UPDATE` with deterministic key sorting.
   - POS checkout retries, Goods Issue posting, and Fleetbase webhook processing are strictly idempotent.
5. **Least-Privilege Scoped RBAC**:
   - Granular permissions with preconfigured business roles (`Fulfillment Manager`, `Warehouse Supervisor`, `Picker`, `Quality Controller`, `Packer`, `Dispatch Officer`, `Store Manager`, `Inventory Manager`, `Delivery Reviewer`).
   - Scopes enforced at database, service, and UI levels.

---

## 2. Research Area 1: Multi-Warehouse Allocation & Concurrency-Safe Stock Reservation

### Context & Problem
Sales orders can arrive from POS, online stores, phone orders, or direct sales channels. Orders may require supply from one or more warehouses. Under heavy traffic, multiple channels may simultaneously attempt to allocate the last remaining stock unit. Furthermore, stock counts may be in progress on specific warehouses.

### Precedence Algorithm
When allocating stock without an explicit manual warehouse override, the engine evaluates eligible warehouses in strict deterministic order:
1. **Explicitly Approved Selection**: User-selected warehouse if pre-approved.
2. **POS / Store Default Warehouse**: Direct association from store configuration (`pos_terminals.warehouse_id` or `branches.default_warehouse_id`).
3. **Branch-Eligible Warehouse**: Warehouses belonging to the sales order's owning branch.
4. **Store-Warehouse Mapping**: Configured active relationship in `store_warehouse_assignments`.
5. **Central / Distribution Warehouse**: Regional central warehouse flag (`is_central = true`), requiring cross-branch approval if crossing branch boundaries.

### Concurrency & Mathematical Model
- **Available Stock Formula**:
  $$\text{Available Stock} = \max(0, \text{Quantity On Hand} - \text{Quantity Reserved})$$
- Only stock in `AVAILABLE` status is sellable.
- Under partial fulfillment, if requested quantity $Q_{req} > Q_{avail}$, the system reserves $Q_{avail}$, marks the line as `WAITING_STOCK`, and leaves the remainder on backorder without altering the original sales order line quantity.
- To prevent deadlocks, balance records are locked using deterministic sorting:
  $$\text{Key} = \text{warehouseId} \parallel \text{inventoryItemId} \parallel \text{locationId} \parallel \text{batchId}$$
  followed by `SELECT ... FOR UPDATE` within the ACID transaction.

### Integration with Stock Count Operational Locks
Before allocation or reservation, the engine calls `CountLockService.evaluateLock({ companyId, warehouseId, locationId, inventoryItemId })`:
- `HARD_FREEZE`: Blocks allocation and reservation immediately with `StockCountLockActiveError`.
- `SOFT_LOCK`: Requires supervisor override permission and logs an operational audit entry.
- `SNAPSHOT_COUNT`: Permits reservation without restriction.

### Decision & Rationale
- **Decision**: Integrate directly with `StockReservationsService.createReservation()`. Create one `Fulfillment` record per warehouse.
- **Rationale**: Reuses tested reservation mechanics, guarantees database-level atomicity, and avoids duplicate reservation tracking.
- **Alternatives Rejected**:
  - *In-memory reservation caching*: Vulnerable to server crashes, not ACID compliant with PostgreSQL.
  - *Directly decrementing on-hand stock during allocation*: Premature stock deduction before physical picking violates physical inventory truth and creates accounting errors if orders are cancelled.

---

## 3. Research Area 2: Warehouse Operations & Zero Stock Deduction Boundary

### Context & Problem
Warehouse picking, quality inspection, and packing represent physical preparatory stages. If inventory balances were deducted during picking or packing, cancelled shipments would require complex accounting reversals, and unpicked stock would be invisible. Conversely, discovered damaged units must be quarantined without silently vanishing.

### Operational Lifecycle
```mermaid
flowchart TD
    Draft[Draft / Pending Allocation] --> Allocated[Allocated & Reserved]
    Allocated --> Picking[Picking In Progress]
    Picking --> Picked[Picked]
    Picked --> QC{QC Required?}
    QC -- Yes --> QualityCheck[Quality Inspection]
    QualityCheck -- Passed / Override --> QCSuccess[Quality Accepted]
    QualityCheck -- Failed --> QCFailed[Fulfillment Exception]
    QC -- No --> QCSuccess
    QCSuccess --> Packing[Packing In Progress]
    Packing --> Packed[Packed & Weighed]
    Packed --> ReadyDispatch[Ready for Dispatch / Pickup]
    ReadyDispatch --> GoodsIssue[Inventory Domain: Goods Issue]
    GoodsIssue --> Dispatched[Dispatched / Customer Pickup]
    Dispatched --> Completed[Delivered & Completed]
```

### Quantities & Invariants
For each line item:
$$\text{Cancelled} + \text{Remaining} \le \text{Requested}$$
$$\text{Picked} \le \text{Reserved}$$
$$\text{Accepted} \le \text{Picked}$$
$$\text{Packed} \le \text{Accepted}$$
$$\text{Issued} \le \text{Packed} \quad (\text{or } \le \text{Accepted when packing disabled})$$

### Handling Damaged Stock & Shortages During Picking
When a picker reports 2 damaged units and 1 missing unit:
1. **Shortage (1 unit)**:
   - Picked quantity set to authorized minus shortage.
   - Creates a `FulfillmentException` record (`severity: HIGH`, `type: PICKING_SHORTAGE`).
   - Releases the reservation for the missing unit back to available pool.
2. **Damaged Stock (2 units)**:
   - Excluded from `acceptedQuantity`.
   - Transferred to `DAMAGED` stock status via `StockPostingEngine.postTransaction({ transactionType: 'STATUS_TRANSFER' })`.
   - Reservation for damaged units is released; goods are moved to damaged/quarantine bin.
   - Physical on-hand balance remains constant; only condition status changes.

---

## 4. Research Area 3: Shipment Lifecycle, Immutable Address Snapshots & Goods Issue

### Context & Problem
The exact point in time when physical stock leaves company custody must trigger financial and inventory balance deductions. In addition, customer addresses are mutable master data. If an address is updated after shipment creation, the physical delivery label and driver instructions must not change retroactively.

### Architectural Decisions
1. **Immutable Address Snapshot**:
   - `shipment_address_snapshots` stores:
     - `recipient_name`, `recipient_phone`, `secondary_phone`
     - `country`, `region`, `city`, `district`, `street`, `building`, `floor`, `apartment`, `postal_code`
     - `latitude`, `longitude`, `delivery_instructions`
   - Populated at shipment creation from the customer's selected address.
   - Decoupled from `addresses` table FK updates.
2. **Goods Issue Orchestration**:
   - Executed **strictly** when:
     - Courier / Store Delivery: Shipment transitions to `READY_FOR_DISPATCH` (or courier handover).
     - Customer Pickup: Customer arrives at store, presents pickup verification code, verified by store associate, and handover is confirmed.
   - Calls `StockPostingEngine.postTransaction()` with:
     - `transactionType: 'SALES_ISSUE'`
     - `idempotencyKey: fulfillment_${fulfillmentId}_issue_${shipmentId}`
     - Atomically reduces `quantity_on_hand` and `quantity_reserved`.
     - Writes `inventory_ledger_entries`.
   - Zero double deductions: POS and warehouse share the same idempotency framework.

---

## 5. Research Area 4: POS Shipping, Pickup & Delivery Integration

### Context & Problem
POS cashiers need to handle delivery and pickup orders directly from the POS register. If POS directly issues goods while Fulfillment also issues goods later, inventory is double deducted.

### Architectural Decision
Inside POS checkout (`pos-checkout.service.ts` / `pos-sales.service.ts`):
- When cashier selects `IMMEDIATE_SALE`:
  - Retains existing flow: immediate `GOODS_ISSUE`, `status: COMPLETED`, `fulfillmentStatus: FULFILLED`.
  - No warehouse fulfillment created.
- When cashier selects `CUSTOMER_PICKUP`, `STORE_DELIVERY`, `COMPANY_DELIVERY`, `EXTERNAL_COURIER`, or `PREPARE_LATER`:
  1. POS validates customer selection and delivery address (supports inline address creation).
  2. Commits the `SalesOrder` and `SalesInvoice` atomically.
  3. Sets order `fulfillmentStatus: PENDING_ALLOCATION` (or `ALLOCATED`).
  4. Creates `StockReservation` through `StockReservationsService` (does **not** post direct `GOODS_ISSUE`).
  5. Creates a `Fulfillment` and `Shipment` record linked to the POS order.
  6. Physical inventory is deducted **only once** later when the fulfillment or pickup completes via `StockPostingEngine`.
  7. If network retry occurs with the same idempotency key, the existing order and fulfillment are returned safely.

---

## 6. Research Area 5: Configurable Proof of Delivery (POD) & Delivery Review

### Context & Problem
Different companies and delivery tiers require different proof mechanisms (e.g. signature for high-value items, photo for doorstep drop-off, OTP for cash-on-delivery). Media files contain sensitive recipient details that must not be publicly accessible.

### Architectural Decision
1. **Configurable POD Policy**:
   - Company/Branch settings define enabled/required proof methods:
     - `require_recipient_name` (boolean)
     - `require_signature` (boolean)
     - `require_photo` (boolean)
     - `require_otp` (boolean)
     - `allow_manual_confirmation` (boolean)
2. **Storage Architecture**:
   - Images and signatures uploaded to private Supabase Storage bucket (`pod-documents`).
   - Stored path: `company_{companyId}/shipment_{shipmentId}/{uuid}.{jpg|png}`.
   - Access via time-bounded signed URLs (max 15 minutes) restricted to users with `fulfillment.delivery.view_pod` permission.
3. **Delivery Review Governance**:
   - If `require_delivery_review` is enabled in settings:
     - Dispatched shipment upon delivery confirmation transitions to `AWAITING_REVIEW`.
     - An authorized `Delivery Reviewer` reviews POD evidence and either:
       - **Approves**: Shipment transitions to `DELIVERED`, fulfillment marks `COMPLETED`.
       - **Rejects**: Mandatory rejection reason code + notes; transitions to `DELIVERY_FAILED` or creates `FulfillmentException` for supervisor handling.

---

## 7. Research Area 6: Fleetbase Integration Architecture

### Context & Problem
Fleetbase is an external last-mile dispatch and tracking platform. Sending orders to Fleetbase too early (e.g. before picking or packing) creates phantom dispatch jobs and confuses drivers. Webhook callbacks can be duplicated or arrive out of order.

### Architectural Decision
1. **Timing of External Order Creation**:
   - Fleetbase order creation is triggered **ONLY** when a shipment reaches `READY_FOR_DISPATCH`.
   - Never created upon initial order receipt or picking.
2. **Customer & Destination Entity Mapping**:
   - Table `external_delivery_mappings` maintains:
     `[company_id, internal_entity_type, internal_entity_id, external_system, external_entity_id]`
   - Before calling Fleetbase API, the adapter checks if the customer or address snapshot coordinates already exist in Fleetbase. If yes, reuses the existing `contact_id` and `place_id`. If not, creates them and caches the mapping.
3. **Dispatch Mode Configuration**:
   - Defaults to `dispatch: false` (manual dispatch in Fleetbase dashboard).
   - Configurable to `auto_dispatch: true` in `fulfillment_settings`.
4. **Inbound Webhook Verification & Status Mapping**:
   - Validates webhook HMAC signature using secret stored in environment/settings.
   - Deduplicates incoming events using `external_delivery_events` table indexed on `[external_system, external_event_id]`.
   - Controlled status mapping:
     - `order:dispatched` -> `DISPATCHED`
     - `order:driver_assigned` -> Updates driver metadata, status `PENDING_PROVIDER` / `DISPATCHED`
     - `order:in_transit` -> `IN_TRANSIT`
     - `order:completed` -> Verifies POD, updates to `DELIVERED` (or `AWAITING_REVIEW` if review enabled)
     - `order:cancelled` -> Transitions to `CANCELLED` or generates exception
   - **Zero Stock Movement**: Inbound webhooks **never** touch stock balances.
5. **Driver Privacy & Telemetry Scope**:
   - Drivers receive only the shipment address snapshot and recipient name/phone.
   - Driver location coordinates are stored and displayed strictly while delivery is `IN_TRANSIT`.
   - Driver coordinates are not broadcast to unauthenticated clients.

---

## 8. Research Area 7: Role-Based Access Control (RBAC) & Multi-Screen Architecture

### Standard Module Registration
- Module Key: `fulfillment_delivery`
- Display Name: `Fulfillment & Shipment Management`
- Route Prefix: `/fulfillment`
- Display Order: 49 (adjacent to Sales, Refunds, and Stock Count)
- Parent Module: `sales` (with dedicated sidebar group or top-level navigation)

### Predefined Roles Matrix
1. **Fulfillment Manager**: Full access across all fulfillment, warehouse allocation, exceptions, reports, and settings.
2. **Warehouse Supervisor**: Manages picking tasks, quality overrides, packing, and warehouse exceptions scoped to assigned warehouse.
3. **Picker**: Scoped to assigned warehouse; view assigned pick tasks, start/confirm picking, record batch/serial numbers and shortages.
4. **Quality Controller**: Scoped to assigned warehouse; execute quality inspections, record pass/fail counts and defect reasons.
5. **Packer**: Scoped to assigned warehouse; pack accepted goods into packages, record barcodes, weight, dimensions.
6. **Dispatch Officer**: Scoped to warehouse/branch; manage shipments, print shipping labels, post Goods Issue, hand over to drivers/couriers.
7. **Store Manager**: Monitor store fulfillments, approve cross-branch fulfillments, view exceptions and dashboard.
8. **Inventory Manager**: Oversee reservations, stock count lock impacts, inventory condition adjustments for damaged stock.
9. **Delivery Reviewer**: Review submitted Proof of Delivery evidence, approve or reject delivery completions.

---

## 9. Technology Stack & Rules Conformance Summary

| Requirement | Implementation Choice | Conformance Rule |
|-------------|----------------------|------------------|
| Package Manager | `pnpm` | Rule 1 |
| Testing Engine | `Vitest 3.0` | Rule 2 |
| UI Framework | `React 19 + shadcn/ui + Tailwind 4` | Rule 3 |
| State Management | `Zustand 5.0` for client state | Rule 4 |
| Data Fetching & Mutations | `TanStack Query 5.66` | Rule 7 |
| Operational Tables | `TanStack Table 8.21` | Rule 8 |
| Forms & Validation | `React Hook Form 7.54` + `Zod 3.24` | Rules 9, 10 |
| Animations | `Framer Motion 12.4` | Rule 11 |
| Database & ORM | `Prisma 7.10` with PostgreSQL 15+ | Rules 13, 17 |
| Icons | `lucide-react` | Rule 23 |
| Localization | `i18next` complete English & Arabic | Rule 15 / FR-045 |
| Number / Currency Math | `decimal.js` exact DECIMAL(18, 4) | Invariant |
