# Technical Research & Architecture Decisions: Stock Balance & Centralized Inventory Stock Engine

**Feature**: Stock Balance & Centralized Inventory Stock Engine Module  
**Branch**: `007-stock-balance-engine`  
**Date**: 2026-11-05  
**Domain Expert**: `@backend-specialist` (Systems Architect & Database Specialist)  
**Status**: Completed & Approved

---

## Executive Summary

The Stock Balance Management Module serves as the definitive physical and operational source of truth for inventory quantities across all warehouses in the enterprise. In accordance with enterprise ERP architecture (SAP S/4HANA, NetSuite, Oracle Fusion) and our constitutional decoupling principles, physical inventory quantities are strictly isolated from master catalog definitions (`inventory_items`) and retail store commercial entities (`stores`).

This document resolves all technical unknowns, defines core architectural patterns, establishes pessimistic concurrency safeguards, details the mathematical immutability of the perpetual inventory ledger, and provides concrete decision rationale for high-throughput, ACID-compliant stock postings.

---

## 1. Core Architecture Decisions

### Decision 1: Centralized Stock Posting Service (`StockPostingEngine`) vs Distributed Updates

- **Decision**: All inventory-altering events across POS sales, warehouse receipts, adjustments, returns, transfers, and reversals MUST route through a single, monolithic domain service: `StockPostingEngine`. Direct database updates or ad-hoc table mutations on `stock_balances` are strictly forbidden and blocked by database RLS and triggers.
- **Rationale**:
  - Distributing stock updates across individual business handlers (e.g. POS handler updating stock directly, PO receipt updating stock directly) leads to fractured business rule enforcement, inconsistent ledger stamping, and concurrency race conditions.
  - A centralized posting service guarantees that every single movement satisfies the perpetual inventory equation:
    $$\text{quantity\_after} = \text{quantity\_before} + \text{quantity\_in} - \text{quantity\_out}$$
  - Enforces atomic document lifecycle management: A document only transitions to `POSTED` when all line balances and ledger records have committed within the same database transaction.
- **Alternatives Considered**:
  - *Direct ORM Updates in Route Handlers*: Rejected because it bypasses centralized locking, permits negative stock leaks, and violates separation of concerns.
  - *Asynchronous Event-Driven Ledger (Message Queue / Kafka)*: Rejected because inventory balance checks for POS checkout and outbound shipping require immediate strong ACID consistency. Eventual consistency would allow double-spending and overselling of stock during concurrent spikes.

---

### Decision 2: Pessimistic Row-Level Locking & Deadlock Prevention Strategy

- **Decision**: Inbound and outbound stock posting operations must acquire pessimistic row-level locks via PostgreSQL `SELECT ... FOR UPDATE` on all affected `stock_balances` rows. To eliminate deadlocks across multi-line transactions, affected balance targets MUST be sorted deterministically before acquiring locks:
  $$\text{Sort Order: } (\text{warehouse\_id ASC}, \text{location\_id ASC NULLS FIRST}, \text{inventory\_item\_id ASC}, \text{batch\_id ASC NULLS FIRST}, \text{stock\_status ASC})$$
  For new balances where no row exists yet in `stock_balances`, the engine acquires a transactional lock on the parent `inventory_item_warehouse_settings` record (`SELECT id FROM inventory_item_warehouse_settings WHERE inventory_item_id = $1 AND warehouse_id = $2 FOR UPDATE`) before executing an atomic UPSERT.
- **Rationale**:
  - Optimistic concurrency (`version` column checking) causes high retry failure rates and user frustration under POS flash sales and Black Friday peak workloads.
  - Pessimistic locking guarantees serialized execution for conflicting SKUs at the database row level without bottlenecking unrelated items.
  - Lock duration is minimized (p99 < 5ms) by performing all validation, document parsing, and authorization checks in memory before initiating the transactional lock block.
- **Alternatives Considered**:
  - *Optimistic Concurrency Control (OCC)*: Rejected because under high concurrent demand for the same SKU (e.g., last 5 units sold simultaneously across 10 POS lanes), 90% of requests abort and require complex client retry loops.
  - *Redis Distributed Lock (Redlock)*: Rejected because introducing an external lock manager adds network latency, split-brain failure modes, and breaks transactional atomicity with PostgreSQL.

---

### Decision 3: Retail Store Sellable Availability Dynamic Aggregation

- **Decision**: Retail stores (`stores`) NEVER store physical inventory quantities or stock balance rows. A store's sellable stock availability is computed dynamically from active, approved store-to-warehouse mappings (`store_warehouses`):
  $$\text{Store Available}(I, S) = \sum_{W \in \text{AssignedWarehouses}(S)} \text{AvailableStock}(I, W)$$
  where $\text{AssignedWarehouses}(S)$ satisfies:
  - `store_id = S`
  - `can_sell = true`
  - `is_active = true`
  - `approval_status = APPROVED`
  - `effective_from <= CURRENT_TIMESTAMP` AND `(effective_to IS NULL OR effective_to >= CURRENT_TIMESTAMP)`
  And $\text{AvailableStock}(I, W) = \text{quantity\_on\_hand} - \text{quantity\_reserved}$ strictly for balances with `stock_status = 'AVAILABLE'`.
- **Performance Optimization**: Sub-50ms resolution (`SC-004`) is achieved through a dedicated composite index on `store_warehouses(store_id, is_active, approval_status, can_sell, warehouse_id)` combined with an index on `stock_balances(company_id, inventory_item_id, warehouse_id, stock_status)`.
- **Order Routing & Split Allocation**: When an order is placed at Store $S$, fulfillment allocation proceeds sequentially according to `store_warehouses.priority ASC` (Priority 1 first, Priority 2 for remaining balance), generating explicit reservation lines per warehouse.
- **Alternatives Considered**:
  - *Maintaining Store Stock Balances in addition to Warehouses*: Strictly rejected by constitutional mandate (`FR-003`). Stores are physical retail outlets served by warehouses (which may be co-located or regional). Storing dual balances creates balance synchronization lag and phantom stock discrepancies.

---

### Decision 4: Zero-Tolerance Negative Stock & Emergency Policy Override

- **Decision**: Physical stock on hand (`quantity_on_hand`) and reserved stock (`quantity_reserved`) MUST NEVER be negative. This rule is enforced at three defense layers:
  1. **Database Constraint Layer**: PostgreSQL table-level constraints on `stock_balances`:
     ```sql
     CONSTRAINT chk_stock_balance_positive_on_hand 
       CHECK (quantity_on_hand >= 0 OR is_negative_override = TRUE),
     CONSTRAINT chk_stock_balance_positive_reserved 
       CHECK (quantity_reserved >= 0)
     ```
  2. **Service Domain Layer**: `StockPostingEngine` performs strict available quantity checks prior to committing deductions:
     $$\text{available} = \text{on\_hand} - \text{reserved}$$
     $$\text{if } (\text{requested\_qty} > \text{available}) \rightarrow \text{throw InsufficientStockException}$$
  3. **Emergency Override Protocol**: Negative stock can only occur if the inventory item's warehouse setting has `allow_negative_stock = true`, the acting user possesses `inventory.stock.override_negative`, and an active emergency override token is supplied. Every override emits a `CRITICAL` severity audit log in `security_audit_logs`.
- **Alternatives Considered**:
  - *Permitting Unconstrained Negative Stock*: Rejected. Negative stock conceals inventory shrink, breaks average cost calculations, and corrupts replenishment algorithms.

---

### Decision 5: Two-Step Inter-Warehouse Transfers & In-Transit Control

- **Decision**: Inter-warehouse transfers use a two-step document workflow (`TRANSFER_DISPATCH` $\rightarrow$ `TRANSFER_RECEIPT`) with in-transit stock accounted for via the `IN_TRANSIT` stock status in `stock_balances`:
  - **Step 1: Transfer Dispatch**:
    - Deducts from Origin Warehouse: `stock_status = AVAILABLE`, `direction = OUT`.
    - Increments In-Transit under Destination Warehouse: `stock_status = IN_TRANSIT`, `direction = IN`.
    - Result: Origin on-hand drops; Destination physical available on-hand is unchanged, but incoming transit stock is visible.
  - **Step 2: Transfer Receipt**:
    - Deducts from In-Transit at Destination: `stock_status = IN_TRANSIT`, `direction = OUT`.
    - Increments Available at Destination: `stock_status = AVAILABLE`, `direction = IN` (for intact received quantity).
    - If shortage or damage occurs: The damaged quantity is written off via a linked `STOCK_ADJUSTMENT` line (`stock_status = DAMAGED` or write-off expense), ensuring that transit stock resolves to exactly 0.
- **Rationale**:
  - Destination-scoped in-transit tracking allows the destination warehouse team to monitor incoming shipments on their inbound dock dashboard without needing cross-facility permissions to the sending warehouse.
  - Uses existing `stock_balances` and `inventory_ledger_entries` schema structures without creating artificial "dummy" transit warehouses.
- **Alternatives Considered**:
  - *One-Step Direct Transfer*: Rejected because trucks take hours or days to travel between warehouses. If stock instantly appears at the destination, cashiers can sell goods that are still on the highway.
  - *Dedicated Transit Warehouse Entity per Company*: Rejected as unnecessary operational clutter; managing transit stock status within the destination facility provides cleaner reporting and permissions scoping.

---

### Decision 6: Stock Reservation Lifecycle & Automated Expiration Engine

- **Decision**: Order reservations are tracked in `stock_reservations` and `stock_reservation_lines` with a formal 8-state lifecycle:
  $$\text{DRAFT} \longrightarrow \text{ACTIVE} \substack{\nearrow \text{PARTIALLY\_FULFILLED} \longrightarrow \text{FULFILLED} \\ \searrow \text{PARTIALLY\_RELEASED} \longrightarrow \text{RELEASED}} \quad | \quad \text{ACTIVE} \xrightarrow{t > \text{expires\_at}} \text{EXPIRED}$$
  - **Atomic Balance Updates**:
    - **Reserve**: Increments `quantity_reserved` by $Q$. (Decreases dynamic `quantity_available`; leaves `quantity_on_hand` unchanged).
    - **Fulfill**: Decrements `quantity_on_hand` by $q$ AND decrements `quantity_reserved` by $q$. (Leaves `quantity_available` unchanged).
    - **Release / Expire**: Decrements `quantity_reserved` by $q$. (Increases dynamic `quantity_available`; leaves `quantity_on_hand` unchanged).
  - **Expiration Architecture**: Dual safety model:
    1. **Active Background Sweeper**: A scheduled cron worker runs every 60 seconds (`SC-009`) executing `expire_overdue_reservations()` stored procedure.
    2. **Lazy Reactive Check**: Any stock availability or reservation read checks `expires_at < CURRENT_TIMESTAMP` and treats unfulfilled reservations as expired in real-time, eliminating stale reservations even if the cron experiences micro-delays.
- **Alternatives Considered**:
  - *Hard Decrement on Order Creation*: Decrementing `quantity_on_hand` immediately upon order placement is physically inaccurate. The goods are still on the shelf; decrementing on-hand before shipping causes inventory cycle counts to fail.

---

### Decision 7: Permanent Immutability of the Inventory Ledger

- **Decision**: `inventory_ledger_entries` is an append-only, immutable financial and operational ledger.
  - Enforced via a native PostgreSQL trigger `trg_prevent_ledger_tampering`:
    ```sql
    CREATE OR REPLACE FUNCTION fn_prevent_ledger_tampering()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'PERMISSION DENIED: inventory_ledger_entries is append-only. UPDATE and DELETE operations are strictly prohibited.';
    END;
    $$ LANGUAGE plpgsql;
    ```
  - Corrections are conducted exclusively through compensating reversal transactions (`INVENTORY_REVERSAL`) referencing the original document ID (`reversed_transaction_id`).
- **Mathematical Invariant**:
  $$\text{quantity\_after} \equiv \text{quantity\_before} + \text{quantity\_in} - \text{quantity\_out}$$
  Enforced by both application validation and database check constraint.
- **Alternatives Considered**:
  - *Allowing Admin Edits on Ledger*: Strictly rejected. Violates GAAP, IFRS, and SOX regulatory compliance. Any accounting audit immediately flags mutable inventory ledgers as critical security failures.

---

### Decision 8: Automated Reconciliation & Controlled Adjustment Protocol

- **Decision**: The automated reconciliation engine compares cached `stock_balances.quantity_on_hand` with $\sum(\text{quantity\_in} - \text{quantity\_out})$ from `inventory_ledger_entries`.
  - Reconciliation runs read-only queries with `READ COMMITTED` isolation, avoiding table locks on active operations (`SC-007`).
  - Prohibits silent background data patching (`FR-021`).
  - If variance $\Delta = \text{Balance} - \text{LedgerSum} \neq 0$, the engine inserts a `stock_reconciliations` record with status `DISCREPANCY_DETECTED`.
  - Correction requires an explicit, authorized user with `inventory.stock.reconcile.approve` to generate and post a formal `STOCK_RECONCILIATION` transaction document with notes and audit trail.
- **Alternatives Considered**:
  - *Auto-Healing Background Daemon*: Automatically rewriting `stock_balances` to match ledger totals hides software bugs, silent database corruption, or fraudulent activity from management.

---

### Decision 9: PostgreSQL Multi-Dimensional Uniqueness & Optional Dimensions

- **Decision**: Stock balances are uniquely identified by the tuple:
  $$(company\_id, inventory\_item\_id, warehouse\_id, location\_id, batch\_id, stock\_status)$$
  Because `location_id` and `batch_id` are optional (nullable), standard SQL treats two rows with `NULL` as distinct.
  In PostgreSQL 15+, we enforce uniqueness using `UNIQUE NULLS NOT DISTINCT`:
  ```sql
  ALTER TABLE stock_balances ADD CONSTRAINT uq_stock_balances_dimensions
    UNIQUE NULLS NOT DISTINCT (company_id, inventory_item_id, warehouse_id, location_id, batch_id, stock_status);
  ```
  For indexing and Prisma query compatibility, we also support the coalesced functional index:
  ```sql
  CREATE UNIQUE INDEX idx_stock_balances_coalesce_uq ON stock_balances (
    company_id, 
    inventory_item_id, 
    warehouse_id, 
    COALESCE(location_id, 0), 
    COALESCE(batch_id, 0), 
    stock_status
  );
  ```
- **Alternatives Considered**:
  - *Using Sentinel ID 0 for NULLs*: Rejected because foreign keys to `warehouse_locations` and `inventory_batches` would fail referential integrity unless a dummy record 0 was created for every company.

---

### Decision 10: Role-Based Access Control, Facility Scoping & Supabase RLS

- **Decision**: All inventory queries, postings, and reports enforce multi-tiered authorization:
  1. **Permission Guard**: Verifies specific permissions (`inventory.stock.view`, `inventory.stock.adjust.create`, `inventory.stock.adjust.post`, `inventory.stock.reservation.create`, etc.) via `has_permission()`.
  2. **Facility Scope Guard**: Scopes queries to authorized facilities (`Company`, `Branch`, `Warehouse`) via `has_warehouse_scope(warehouse_id)` and `has_branch_scope(branch_id)`.
  3. **Zero-Trust PostgreSQL RLS**: RLS policies on all inventory balance, ledger, transaction, and reservation tables verify JWT claims and employee assignments. Direct writes via Supabase Client are blocked; all mutations execute via trusted server functions using `@prisma/client`.
- **Alternatives Considered**:
  - *Application-Only Authorization*: Rejected. Direct API or client access could bypass application authorization filters without database-level RLS.

---

## 2. Technology & Library Selections

| Requirement | Selected Technology / Library | Rationale |
| :--- | :--- | :--- |
| **Language & Runtime** | TypeScript 5.7.3, Node.js v26.1 | Unified type safety across frontend and server functions. |
| **Fullstack Framework** | `@tanstack/react-start` & `@tanstack/react-router` v1.112 | Type-safe Server Functions (`createServerFn`), SSR, and robust routing. |
| **Database & ORM** | Prisma 7 (`@prisma/client` 7.10.1, `@prisma/adapter-pg`) + Supabase Postgres 15+ | Enterprise schema modeling, migration management, and native RLS support. |
| **Numeric Precision** | `decimal.js` v10.6.0 & PostgreSQL `DECIMAL(18, 4)` | Complete elimination of floating-point inaccuracies for fractional inventory UOMs. |
| **Validation** | `zod` v3.24.2 + `react-hook-form` v7.54.2 | End-to-end schema validation strictly synchronized with database constraints. |
| **UI Components** | Tailwind CSS 4, Radix UI Primitives, Lucide React, Framer Motion | Accessible, enterprise-grade, atomic UI components. |
| **Client State** | Zustand v5.0.3 | High-performance client-side filtering, drawer states, and modal coordination. |
| **Server State** | `@tanstack/react-query` v5.66.9 | Reactive caching, query invalidation on posting, and optimistic UI transitions. |
| **Testing** | Vitest v3.0.7 | Fast unit, integration, concurrency, and schema contract testing. |

---

## 3. Concurrency & Performance Benchmarks

- **Target Throughput**: 500+ concurrent posting requests/second across multiple POS checkout lanes.
- **Row Lock Hold Duration**: Target p99 < 5ms per transaction under load.
- **Store Availability Resolution**: Target p99 < 50ms across 10+ assigned warehouses and 10,000 SKUs.
- **Reconciliation Sweep**: Target < 3 seconds for 10,000 inventory items without locking operational tables.
- **Ledger Query Pagination**: Sub-500ms response time on 1,000,000+ ledger entries using keyset pagination (`WHERE id < :cursor ORDER BY id DESC LIMIT 50`).

---

## 4. Verification & Validation Plan

1. **Unit Tests**:
   - Perpetual ledger equation verification: `quantity_after === quantity_before + quantity_in - quantity_out`.
   - Dynamic store availability calculations across multiple warehouse assignments and capability toggles.
   - Reservation math (reserve, partial fulfillment, partial release, expiration).
2. **Concurrency Integration Tests (Vitest)**:
   - Simultaneous POS checkout test: Launch 10 parallel threads attempting to deduct 1 unit from a stock balance of 3 units. Exactly 3 transactions must succeed; 7 must receive `INSUFFICIENT_STOCK`. Balance on hand must equal 0. Zero negative stock.
3. **Immutability Contract Tests**:
   - Direct SQL `UPDATE` and `DELETE` on `inventory_ledger_entries` must throw PostgreSQL trigger exception.
4. **Idempotency & Reversal Tests**:
   - Submitting the same `idempotency_key` twice returns the identical posted result without double deduction or duplicate ledger entries.
   - Reversal generates exact inverse ledger entries and stamps `status = REVERSED`. Duplicate reversal attempts are blocked.
5. **Security & RLS Isolation Tests**:
   - Users scoped to Warehouse W1 cannot query or post transactions against Warehouse W2.
   - Direct client mutations to `stock_balances` are rejected by RLS.

