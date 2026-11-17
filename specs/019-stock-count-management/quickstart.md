# Developer & Operational Quickstart Guide: Stock Count & Stocktaking Management Module

**Feature Branch**: `019-stock-count-management`  
**Date**: 2026-11-17  
**Spec Reference**: [spec.md](./spec.md)  
**Status**: Completed  

---

## 1. Overview

This guide provides operational walkthroughs, API testing recipes, and integration verification procedures for the **Stock Count & Stocktaking Management Module**.

The module coordinates stocktaking with active POS sessions, mobile barcode scanning, snapshot variance calculation, multi-round recounts, segregation of duties, and atomic adjustment posting into `StockPostingEngine`.

---

## 2. Environment & Prerequisites

1. **Database**: PostgreSQL 15+ running locally (or Supabase local stack).
2. **Dependencies**: `pnpm install`.
3. **Database Migration**: Ensure the Prisma schema is synchronized:
   ```powershell
   pnpm prisma generate
   ```
4. **Seed Master Data**: Master company, warehouses, products, employees, and price lists must be seeded.

---

## 3. End-to-End Operational Lifecycle Walkthrough

```mermaid
sequenceDiagram
    autonumber
    actor Mgr as Inventory Manager
    actor Cnt as Warehouse Counter
    actor Cashier as POS Cashier
    participant Sys as Stock Count Engine
    participant Lock as Operational Lock Engine
    participant Post as StockPostingEngine

    Mgr->>Sys: 1. Create Count Plan (Full / Cycle / Blind)
    Mgr->>Sys: 2. Release Count Session (Warehouse W1, HARD_FREEZE)
    Sys->>Lock: 3. Activate Operational Lock on W1
    Lock-->>Cashier: 4. Real-time POS Banner: Count Active on W1
    Cashier->>Lock: 5. Attempt Sale from W1 -> BLOCKED (STOCK_COUNT_LOCK_ACTIVE)
    Sys->>Sys: 6. Capture Baseline Snapshot of W1 On-Hand Balances
    Mgr->>Cnt: 7. Assign Counting Tasks
    Cnt->>Sys: 8. Scan Barcodes & Submit Quantities (Blind: Zero Expected Qty Shown)
    Sys->>Sys: 9. Calculate Variances (Snapshot + Net Ledger Movements)
    alt High Variance (> Threshold)
        Sys->>Mgr: 10. Flag RECOUNT_REQUIRED
        Mgr->>Sys: 11. Dispatch Round 2 Recount to Independent Counter
    end
    Mgr->>Sys: 12. Review Investigation & Formally Approve
    Mgr->>Post: 13. Post Adjustment (Idempotent STOCK_ADJUSTMENT)
    Post->>Post: 14. Update stock_balances & write inventory_ledger_entries
    Post->>Lock: 15. Release Operational Lock on W1
    Lock-->>Cashier: 16. POS Banner Removed -> Normal Selling Resumes
```

---

## 4. Key Testing Recipes (Vitest)

### 4.1 Running Stock Count & POS Integration Tests
```powershell
pnpm test src/test/inventory/stock-count-lifecycle.test.ts
pnpm test src/test/pos/pos-stock-count-locking.test.ts
```

### 4.2 Scenario Verification Checklist
- [x] **Full Count with HARD_FREEZE**: Sales from target warehouse are strictly blocked; cash register reconciliation and shift handover remain available.
- [x] **Store Isolation**: Store B (using Warehouse B) continues checkout without interruption while Store A (using Warehouse A) is restricted.
- [x] **Blind Count Security**: Counter API response excludes `expectedQuantity`, `varianceQuantity`, and `stockBalances`.
- [x] **Snapshot Cutoff Reconciliation**: Sales and receipts posted after snapshot capture are dynamically factored into the expected quantity calculation.
- [x] **Recount Immutability**: Round 1 entries remain intact when Round 2 entries are recorded.
- [x] **Atomic Posting**: Duplicate adjustment posting requests return idempotent replay without creating double ledger entries.
