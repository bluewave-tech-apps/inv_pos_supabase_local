# Stock Balance & Centralized Inventory Stock Engine

**Module**: `007-stock-balance-engine`  
**Architecture**: Single-Company Multi-Facility Enterprise Inventory Engine  
**Runtime**: TanStack Start + React 19 + Prisma 7 + PostgreSQL 15+ (Supabase Local)  
**Precision**: `DECIMAL(18, 4)` via `decimal.js`  

---

## 1. Architecture & Design Principles

The Stock Balance Engine is the central, authoritative subsystem responsible for tracking physical and available inventory across all physical warehouses, retail store assignment channels, storage bins, batch lots, and serial numbers.

### Core Architectural Pillars
1. **Zero Stock Balances in Catalog**: `Product`, `ProductVariant`, and `Store` tables store zero physical quantity columns. All inventory is maintained in `public.stock_balances` and recorded in `public.inventory_ledger_entries`.
2. **Pessimistic Row-Level Locking (`SELECT ... FOR UPDATE`)**: All concurrent inventory modifications acquire pessimistic row-level locks sorted deterministically by `(warehouse_id, inventory_item_id, location_id, batch_id, stock_status)` to strictly prevent PostgreSQL deadlocks and race-condition overselling.
3. **Database-Enforced Immutability**: Native PostgreSQL trigger `trg_inventory_ledger_immutability` immediately aborts any `UPDATE` or `DELETE` attempt against `public.inventory_ledger_entries` with `DATABASE SECURITY VIOLATION`.
4. **Point-in-Time Mathematical Reconstruction**: Historical on-hand stock can be mathematically reconstructed for any historical cutoff via $\sum (\text{quantity\_in}) - \sum (\text{quantity\_out})$.
5. **Two-Step In-Transit Tracking**: Inter-warehouse transfers deduct origin available stock and stage inventory into destination `IN_TRANSIT` status until receipt confirmation, preventing phantom inventory or carrier loss.

---

## 2. Core Subsystem Services

### 2.1 `StockPostingEngine` (`src/modules/inventory/services/stock-posting-engine.service.ts`)
- **Primary Method**: `postTransaction(request: PostInventoryTransactionRequest, actorEmployeeId?: string)`
- **Capabilities**:
  - Validates input schemas using Zod.
  - Enforces idempotency key deduplication (replaying cached results for duplicates).
  - Deterministically sorts lines to eliminate database lock deadlocks.
  - Executes `INSERT ... ON CONFLICT DO NOTHING` followed by `SELECT ... FOR UPDATE`.
  - Enforces `quantityOnHand >= 0` check constraints (unless explicit authorized override).
  - Writes sequential immutable ledger entries satisfying `quantity_after = quantity_before + quantity_in - quantity_out`.
  - Serial number tracking (`IN_STOCK`, `ISSUED`).
  - Security audit logging for negative overrides, reconciliations, and reversals.
- **Specialized Workflows**:
  - `postTransferDispatch`: Origins $\to$ `OUT` (Available), Destination $\to$ `IN` (In-Transit).
  - `postTransferReceipt`: Destination $\to$ `OUT` (In-Transit), Destination $\to$ `IN` (Available / Damaged).
  - `postRelocation`: Bin-to-bin internal relocation within a single warehouse facility.
  - `reverseTransaction`: Idempotent compensatory inverse document generation.

### 2.2 `StoreAvailabilityService` (`src/modules/inventory/services/store-availability.service.ts`)
- **Primary Method**: `calculateStoreAvailability(storeId: string, itemIds?: string[])`
- **Capabilities**:
  - Queries active assigned warehouses (`store_warehouses`) ranked by routing priority (`priority ASC`).
  - Aggregates sellable on-hand (`AVAILABLE` status only, excluding in-transit, quarantine, damaged).
  - Deducts time-bounded reservations (`quantity_reserved`).
  - Calculates multi-warehouse fulfillment allocation plans with partial/full allocation options.

### 2.3 `StockReservationsService` (`src/modules/inventory/services/stock-reservations.service.ts`)
- **Capabilities**:
  - `createReservation`: Allocates stock for orders by incrementing `quantity_reserved` without premature physical deduction.
  - `fulfillReservation`: Dispatches physical stock via `StockPostingEngine`, deducts `quantity_reserved`, and marks lines fulfilled.
  - `releaseReservation`: Restores reserved stock back to sellable availability upon cancellation.
  - `expireOverdueReservations`: Automated background/cron sweep identifying expired reservations and releasing orphaned allocations.

### 2.4 `InventoryLedgerService` (`src/modules/inventory/services/inventory-ledger.service.ts`)
- **Capabilities**:
  - `getLedgerEntries`: Keyset-paginated chronological movement queries with delta indicators.
  - `reconstructHistoricalBalance`: Computes historical on-hand balance as of any timestamp.

### 2.5 `StockReconciliationsService` (`src/modules/inventory/services/stock-reconciliations.service.ts`)
- **Capabilities**:
  - `startReconciliation`: Non-locking mathematical audit comparing cached `stock_balances` against `SUM(inventory_ledger_entries)`.
  - `submitPhysicalCounts`: Records cycle count findings and computes physical variance.
  - `approveAndPostAdjustment`: Formally posts an authorized `STOCK_RECONCILIATION` transaction to adjust balances with complete audit traceability (prohibiting silent patching).

### 2.6 `StockBalancesService` (`src/modules/inventory/services/stock-balances.service.ts`)
- **Capabilities**:
  - `resolveEmployeeFacilityScope`: Enforces multi-branch scoping boundaries.
  - `getStockBalances`: Filterable, paginated query of multi-dimensional stock balances.
  - `getStockKPISummary`: Real-time aggregated KPI counters (< 1 second execution).
  - `exportStockBalancesCsv`: Streams RFC 4180 compliant CSV exports.

---

## 3. UI Route Navigation Map

| Route URL | Component / Purpose | Key Features |
|---|---|---|
| `/inventory/stock` | `StockBalancesDashboardPage` | Real-time KPI cards, filter drawer, TanStack Table v8, CSV export, dimension inspector modal |
| `/inventory/stock/store-availability` | `StoreAvailabilityPage` | Retail store sellable availability matrix & prioritized warehouse breakdown |
| `/inventory/stock/reservations` | `StockReservationsPage` | Active reservations table, create reservation wizard, fulfill/release dialogs, auto-expire sweep |
| `/inventory/stock/transactions` | `InventoryTransactionsPage` | Chronological document history, opening stock modal, transfer dispatch/receipt modals, reversal dialog |
| `/inventory/stock/ledger` | `InventoryLedgerPage` | Perpetual immutable movement ledger, delta highlights, point-in-time historical reconstruction dialog |
| `/inventory/stock/reconciliation` | `StockReconciliationPage` | Continuous cycle count audits, discrepancy detection highlights, variance adjustment approvals |

---

## 4. Database Schema Reference

- `public.stock_balances`: Authoritative balance cache per item, warehouse, location, batch, status.
- `public.inventory_transactions`: Business header document for inventory movements.
- `public.inventory_transaction_lines`: Item movement lines.
- `public.inventory_ledger_entries`: Permanent, write-once financial book of record.
- `public.stock_reservations` & `public.stock_reservation_lines`: Time-bounded allocations.
- `public.stock_reconciliations` & `public.stock_reconciliation_lines`: Discrepancy audits and cycle counts.
- `public.security_audit_logs`: Audit trail for negative overrides, reconciliations, and reversals.

