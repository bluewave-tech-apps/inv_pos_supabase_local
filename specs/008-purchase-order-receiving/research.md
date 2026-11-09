# Phase 0: Technical Research & Architectural Decisions

**Feature**: Purchase Order & Purchase Receive Management Module  
**Branch**: `008-purchase-order-receiving`  
**Date**: 2026-11-09  
**Status**: Completed  

---

## 1. Executive Summary

This document records the foundational research, architectural evaluations, and definitive engineering decisions required to deliver a production-grade, enterprise-ready **Purchase Order & Purchase Receive Management Module** within the existing Inventory and POS platform. 

The procurement module seamlessly interfaces with the existing multi-warehouse foundation, product catalog, UOM conversions, approval engine, and the centralized `StockPostingEngine`.

---

## 2. Research Topics & Architectural Decisions

### Topic 1: Inventory Engine Integration & Stock Posting Protocol

#### Context & Problem Statement
Purchase receiving represents the physical arrival of vendor goods into a warehouse. Under no circumstances may client-side code or direct application mutations write to `stock_balances` or `inventory_ledger_entries`. All stock alterations must be routed through the centralized `StockPostingEngine` (`src/modules/stock-balance/services/stock-posting-engine.service.ts`). We must establish the exact contract, transaction classification, and pessimistic locking sequence to execute goods receiving atomically.

#### Decision
- **Service Integration**: The purchasing module will invoke `StockPostingEngine.postTransaction(...)` inside a managed database transaction.
- **Classification Mapping**:
  - `Accepted` units: Posted with `direction: 'IN'`, `stockStatus: 'AVAILABLE'`, routed to the destination warehouse bin location.
  - `Damaged Stock` units: Posted with `direction: 'IN'`, `stockStatus: 'DAMAGED'`, routed to the warehouse damaged/quarantine bin location.
  - `Quarantine` units: Posted with `direction: 'IN'`, `stockStatus: 'QUARANTINED'`, held pending secondary laboratory/QA release.
  - `Damaged Rejected` and `Rejected` (Supplier Rejections): Strictly excluded from stock movements. No entries are sent to `StockPostingEngine`; rejection quantities are persisted in `purchase_receipt_lines` and logged for vendor delivery scorecarding.
- **Transaction Metadata**:
  - `transactionType`: `PURCHASE_RECEIPT` (already supported in `InventoryTransactionType`).
  - `referenceType`: `'PURCHASE_RECEIPT'`.
  - `referenceId`: UUID string of the posted `purchase_receipts` record.
  - `idempotencyKey`: Deterministically generated composite key `PO_RCV_${receiptId}_${idempotencyToken}`.
- **Locking Sequence**:
  1. Lock `purchase_receipts` row `FOR UPDATE`.
  2. Lock `purchase_orders` parent row `FOR UPDATE`.
  3. Lock all related `purchase_order_lines` `FOR UPDATE` sorted ascending by line ID to guarantee deadlock avoidance.
  4. Validate remaining PO line balances: $\text{received\_so\_far} + \text{current\_received} \le \text{ordered\_quantity}$.
  5. Call `StockPostingEngine.postTransaction(...)`.
  6. Update PO lines `received_base_quantity` and `remaining_base_quantity`.
  7. Recalculate and update PO fulfillment status (`PARTIALLY_RECEIVED` or `FULLY_RECEIVED`).
  8. Mark `purchase_receipts` as `POSTED` with `posted_at`, `posted_by_employee_id`, and `inventory_transaction_id`.

#### Rationale
- Completely preserves ledger immutability and the write-once trigger guarantee on `inventory_ledger_entries`.
- Zero divergence between physical warehouse stock balances and purchase order fulfillment states.
- Deterministic locking prevents database deadlocks under high-throughput concurrent loading dock operations.

#### Alternatives Considered
- *Direct Database Triggers on Receipt Table*: Rejected because PostgreSQL triggers obscure application-level business errors, complicate error feedback to UI cashiers/receivers, and bypass application validation layers.
- *Asynchronous Queue/Worker Posting*: Rejected because receiving staff require immediate confirmation that goods are posted and available for sales, reservations, or internal transfers; eventual consistency risks overselling newly arrived stock.

---

### Topic 2: Unit of Measure (UOM) Normalization & Precision Standards

#### Context & Problem Statement
Suppliers often sell in bulk units (e.g., Cartons, Pallets, Cases), while warehouse bins, retail POS terminals, and inventory balances operate in base units (e.g., Pieces, Grams, Milliliters). Furthermore, a receiver may receive an order delivered in an alternative unit (e.g., Box of 12 instead of Carton of 24). Cross-unit quantity comparisons without strict normalization cause inventory corruption and rounding drift.

#### Decision
- **Universal Base UOM Ground Truth**:
  - Every calculation of line fulfillment, remaining balance, and inventory balance update is executed strictly in the product's Base Unit of Measurement (`product.base_unit_id`).
  - `purchase_order_lines` persists both:
    - `ordered_quantity`: Expressed in `purchase_uom_id`.
    - `ordered_base_quantity`: Calculated as $\text{ordered\_quantity} \times \text{conversion\_factor}$.
  - `purchase_receipt_lines` persists both:
    - `received_quantity`: Expressed in `receiving_uom_id`.
    - `received_base_quantity`: Calculated as $\text{received\_quantity} \times \text{conversion\_factor\_snapshot}$.
- **Approved Conversion Enforcement**:
  - The receiving UOM must match either the PO purchase UOM, the product's base UOM, or an active approved entry in `product_unit_conversions`.
  - The conversion factor active at transaction time is permanently snapshotted into the document line (`conversion_factor_snapshot`). Future changes to catalog conversion rates will never alter historical transaction math.
- **Precision & Fractional Control**:
  - All quantities and currency amounts use `DECIMAL(18, 4)` in PostgreSQL and `Decimal` (`decimal.js`) in TypeScript.
  - If `unit_of_measures.allow_fractional = false`, non-integer quantities are strictly rejected before database submission.

#### Rationale
- Mathematical certainty: $\sum \text{received\_base} \le \text{ordered\_base}$ is always unambiguous.
- Historical auditability: Snapshotted conversion factors protect accounting records from retroactive master data modifications.

#### Alternatives Considered
- *Dynamic On-the-Fly Conversion Calculation*: Querying catalog conversion factors at report runtime was rejected because catalog changes would alter historical document totals retroactively.

---

### Topic 3: Supplier Price Variance Tracking vs. Inventory Valuation (WAC)

#### Context & Problem Statement
When vendor goods arrive at the loading dock, the supplier's delivery slip or provisional invoice price may differ from the originally approved Purchase Order price (due to fuel surcharges, sudden market shifts, or revised discounts). We must balance two competing ERP requirements:
1. Recording vendor price discrepancies for procurement analytics and future Accounts Payable (AP) invoice reconciliation.
2. Maintaining inventory balance valuation integrity without destabilizing the existing Weighted Average Cost (WAC) calculation.

#### Decision
- **Confirmed Business Rule Implementation**:
  - The approved Purchase Order unit price (`purchase_order_lines.unit_price`) serves as the official inventory receiving cost passed to `StockPostingEngine`.
  - The actual supplier delivery price is captured on `purchase_receipt_lines.actual_supplier_price`.
  - The system computes normalized price variance:
    $$\text{unit\_variance} = \text{actual\_price\_base} - \text{po\_price\_base}$$
    $$\text{line\_variance\_total} = \text{unit\_variance} \times \text{received\_base\_quantity}$$
    $$\text{variance\_percentage} = \left(\frac{\text{unit\_variance}}{\text{po\_price\_base}}\right) \times 100$$
  - The discrepancy is stored in the dedicated `purchase_price_variances` table and tagged with user and timestamp.
  - The PO price remains strictly unchanged.
  - No inventory cost adjustment is applied at the moment of receipt; landed cost and invoice price adjustments are deferred to the future Accounts Payable 3-way matching module.

#### Rationale
- Preserves the binding commercial agreement represented by the approved PO.
- Prevents loading dock receivers (who may not possess financial authorization) from inadvertently modifying company inventory valuation or general ledger values.
- Delivers 100% transparency through dedicated Price Variance Reports.

#### Alternatives Considered
- *Automatic Inventory Cost Overwrite*: Rejected because it violates the confirmed business rule and enables unauthorized cost adjustments from the warehouse floor.
- *Blocking Receiving on Price Discrepancy*: Rejected because physical stock would remain stranded at the dock awaiting commercial renegotiation.

---

### Topic 4: Supplier Master Data & Schema Architecture

#### Context & Problem Statement
Audit of the existing database revealed that while `InventoryBatch` and `InventoryReorderPolicy` contain foreign keys (`supplier_id`, `preferred_supplier_id`), the concrete `Supplier` table was not yet created in `prisma/schema.prisma` or migration files. A robust, enterprise-grade `Supplier` master entity is required to anchor Purchase Orders.

#### Decision
- **Schema Creation**: Create the complete Supplier domain entities:
  - `suppliers`: Master record (Code, Name, Legal Name, Tax ID, Commercial Register, Currency ID, Payment Terms, Credit Limit, Rating, Active Status, Notes).
  - `supplier_contacts`: Authorized sales and accounting contacts (Name, Email, Phone, Role, Is Primary).
  - `supplier_product_pricing`: Negotiated supplier price lists with effective date ranges, minimum order quantities (MOQ), and lead times.
- **Enterprise Scope**: Suppliers are company-level master data (`company_id`), accessible across all branches and warehouses without branch isolation.

#### Rationale
- Fulfills the prerequisite for `purchase_orders.supplier_id` foreign key integrity.
- Provides automatic supplier price retrieval during Purchase Order drafting.

---

### Topic 5: Document State Machines & Revision Protocol

#### Context & Problem Statement
Purchase Orders and Purchase Receipts represent commercial and legal commitments. Status transitions must follow strict, verifiable state machines with audit trails. Once approved, commercial amendments require formal revision control rather than unversioned edits.

#### Decision
- **Purchase Order State Machine**:
  ```mermaid
  stateDiagram-v2
      [*] --> DRAFT
      DRAFT --> PENDING_APPROVAL: Submit for Approval
      DRAFT --> CANCELLED: Cancel Draft
      PENDING_APPROVAL --> APPROVED: Approve
      PENDING_APPROVAL --> REJECTED: Reject
      PENDING_APPROVAL --> DRAFT: Return for Correction
      APPROVED --> PARTIALLY_RECEIVED: First Receipt Posted
      APPROVED --> FULLY_RECEIVED: All Lines Fulfilled
      APPROVED --> CANCELLED: Cancel (No Receipts)
      PARTIALLY_RECEIVED --> PARTIALLY_RECEIVED: Additional Receipt Posted
      PARTIALLY_RECEIVED --> FULLY_RECEIVED: Final Receipt Posted
      PARTIALLY_RECEIVED --> CLOSED: Manual Close Remainder
      FULLY_RECEIVED --> CLOSED: Archive / Complete
  ```
- **Purchase Receipt State Machine**:
  ```mermaid
  stateDiagram-v2
      [*] --> DRAFT
      DRAFT --> PENDING_APPROVAL: Submit (if policy requires)
      DRAFT --> APPROVED: Auto-Approve (standard policy)
      PENDING_APPROVAL --> APPROVED: Manager Approval
      PENDING_APPROVAL --> REJECTED: Reject Receipt
      APPROVED --> POSTED: Atomic Inventory Post
      POSTED --> REVERSED: Full or Partial Reversal
  ```
- **Revision Control Post-Approval**:
  - If commercial terms (prices, quantities, items) must change after approval and before full receiving, an authorized user triggers a formal Revision.
  - The system creates an immutable copy in `purchase_order_revisions` storing the exact JSON snapshot of the prior state.
  - Increments `revision_number` on `purchase_orders`.
  - Resets status to `PENDING_APPROVAL`, locking new receiving until the revision is approved.
  - Validates that revision line quantities cannot be reduced below quantities already posted across prior receipts.

#### Rationale
- Completely eliminates unrecorded commercial changes.
- Guarantees that receipts can only be posted against currently valid, approved contracts.

---

### Topic 6: Controlled Receipt Reversal & Stock Availability Validation

#### Context & Problem Statement
Receiving errors (miscounted quantities, wrong variant received, wrong destination bin) occur in busy warehouses. In an enterprise ERP, posted documents and ledger entries are immutable. Deleting rows or updating posted receipts is strictly prohibited. We must provide a safe, compensating reversal mechanism.

#### Decision
- **Compensating Reversal Pattern**:
  - Reversals generate a formal `purchase_receipt_reversals` header with `purchase_receipt_reversal_lines`.
  - Reversals can be Full (100% of all posted lines) or Partial (selected lines and specified quantities $\le$ previously posted net quantity).
  - Mandatory audit reason is required for every reversal.
- **Stock Availability Verification (Zero-Negative Stock)**:
  - Prior to posting a reversal, the system queries `stock_balances` for each target line.
  - If $\text{quantity\_available} < \text{reversal\_quantity}$, the reversal is immediately aborted with `INSUFFICIENT_STOCK_FOR_REVERSAL`.
  - If goods have already been dispatched via POS sales, stock transfers, or production orders, physical goods no longer exist in the warehouse to return; the user is instructed to execute a formal Purchase Return or Inventory Adjustment instead.
- **Inventory & Fulfillment Adjustment**:
  - The reversal invokes `StockPostingEngine` with `transactionType: 'INVENTORY_REVERSAL'`, `direction: 'OUT'`, inserting compensating negative ledger records.
  - Decrements `purchase_receipt_lines.reversed_base_quantity`.
  - Decrements `purchase_order_lines.received_base_quantity` and increments `remaining_base_quantity`.
  - Recalculates parent PO status (e.g., reverting `FULLY_RECEIVED` back to `PARTIALLY_RECEIVED`).

#### Rationale
- Guarantees 100% mathematical audit trail: every physical unit received and reversed is recorded in the permanent ledger.
- Enforces the absolute prohibition of negative inventory stock balances.

---

### Topic 7: Concurrency & Idempotency Safeguards

#### Context & Problem Statement
In high-volume distribution centers, multiple receiving staff or barcode scanners may process deliveries simultaneously, or network timeouts may trigger client retries. We must prevent race conditions, duplicate receipts, and over-receiving.

#### Decision
- **Pessimistic Deterministic Locking**:
  - When posting a receipt, database rows are locked in a strict hierarchy:
    1. `purchase_receipts` by ID.
    2. `purchase_orders` by ID.
    3. `purchase_order_lines` sorted ascending by ID.
    4. `stock_balances` sorted ascending by composite key (warehouse, item, location, batch, status).
- **Idempotency Keys**:
  - Every receipt submission carries a unique UUID `idempotencyKey`.
  - `StockPostingEngine` checks `inventory_transactions.idempotency_key`. If already posted, it returns the existing transaction result without duplicating stock deductions or ledger entries.
- **Over-Receiving Policy**:
  - Evaluated inside the locked transaction. By default, $\sum \text{received} > \text{ordered}$ is rejected. If company settings configure a tolerance percentage (e.g., +5%), receipts within tolerance succeed and are tagged; receipts exceeding tolerance are blocked.

#### Rationale
- Eliminates phantom stock, race conditions, and double-receiving.
- Deterministic locking order eliminates database deadlocks.

---

## 3. Technology Alignment Matrix

| Architecture Dimension | Selected Technology / Pattern | Compliance Rationale |
| :--- | :--- | :--- |
| **Framework & SSR** | Next.js / TanStack Start + React 19 | Standard web stack matching existing repository architecture |
| **Database ORM** | Prisma 7 (`@prisma/adapter-pg` + `pg.Pool`) | Type-safe database queries, schema migrations, and relational joins |
| **Row-Level Security** | Supabase PostgreSQL RLS | Defense-in-depth security enforcing company, branch, and warehouse scoping |
| **Inventory Engine** | `StockPostingEngine` (ACID + Pessimistic Locks) | Mandatory central engine enforcing zero negative stock and immutable ledger |
| **Validation** | Zod v3.24 + React Hook Form | Strict schema validation synchronized with database constraints |
| **Precision Math** | `decimal.js` + PostgreSQL `DECIMAL(18, 4)` | Zero floating-point arithmetic errors across financial and stock calculations |
| **Client State** | Zustand v5 | Fast, decoupled state management for multi-line forms and filter bars |
| **Server State** | TanStack Query v5 | Cached server state, optimistic updates, and background refetching |
| **UI Components** | Radix UI primitives + Tailwind CSS 4 + Lucide React | Consistent ERP component system matching existing design tokens |
| **Testing** | Vitest v3 | Fast unit, integration, concurrency, and contract testing suites |

---

## 4. Conclusion & Plan Readiness

All technical context items and architectural unknowns have been thoroughly resolved. The technical approach is fully aligned with the existing codebase and validated against all confirmed business decisions. We are ready to proceed with Phase 1: Data Model, Interface Contracts, and Quickstart Guide.

