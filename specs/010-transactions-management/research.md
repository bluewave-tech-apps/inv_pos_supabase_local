# Technical Research & Architectural Decisions
## Enterprise Transactions Management System (Phase 10)

**Branch**: `010-transactions-management`  
**Date**: 2026-11-09  
**Feature Spec**: [`specs/010-transactions-management/spec.md`](./spec.md)  
**Status**: Completed  

---

## 1. Architectural Decisions & Rationale

### Decision 1: POS Online Real-Time Locking vs. Offline Queuing
- **Selected**: **Option A: Online-Only with Real-Time Pessimistic Locking**
- **Rationale**: 
  - Requirement FR-008 and business rules explicitly forbid negative stock under all circumstances (`quantity_on_hand >= 0`).
  - Allowing offline sales in multi-terminal or retail environments inevitably leads to overselling if two terminals sell the same physical unit while disconnected.
  - The existing `StockPostingEngine` relies on PostgreSQL row-level locks (`SELECT ... FOR UPDATE` on `stock_balances`). By requiring real-time online posting, every transaction is guaranteed atomic, ledger-consistent, and free of inventory drift.
  - POS terminals maintain a local cart state in memory/IndexedDB via Zustand with auto-reconnect listeners; if server communication fails, the transaction is rejected gracefully and held in editable draft mode without creating inconsistent stock or payment states.
- **Alternatives Considered**:
  - *Option B (Offline Queued Mode with Reconciliation)*: Rejected because resolving stock shortfalls after offline synchronization violates the non-negotiable enterprise zero-negative-stock rule.
  - *Option C (Allocated Buffer Quotas)*: Rejected because allocating arbitrary stock quotas to individual POS terminals artificially constrains sellable stock across other terminals and branch channels.

---

### Decision 2: Customer Credit & Advance Balance Integration
- **Selected**: **Option A: Explicit Selection with Balance Notification**
- **Rationale**:
  - Automatic credit deduction can surprise customers who prefer paying cash or card to preserve credit balances for specific future purchases.
  - Cashiers are presented with a clear visual badge showing the customer's available credit balance (from customer advance deposits or approved Credit Notes). The cashier can apply credit with a single click after obtaining customer consent.
  - The payment engine treats `STORE_CREDIT` / `CUSTOMER_ACCOUNT` as a first-class payment method that validates against `customer_credits` within the same atomic payment posting.
- **Alternatives Considered**:
  - *Option B (Automatic Credit Offset)*: Rejected due to customer dissatisfaction when credit is consumed without explicit consent.
  - *Option C (Manager-Authorized Credit Application)*: Rejected because routine store credit redemption should not cause checkout delays unless the customer's account requires special credit hold.

---

### Decision 3: Approval Threshold Workflow Routing
- **Selected**: **Option A: Tiered Single-Role Threshold Routing**
- **Rationale**:
  - In high-throughput retail and commercial operations, multi-stage approval chains (requiring Store Manager then Finance Manager sequentially) cause unacceptable checkout line delays.
  - Single-tier threshold routing evaluates transaction risk directly:
    - Low-value refunds/discounts (e.g., refund <= $200 or discount <= 15%): routed immediately to Store Manager.
    - High-value refunds/discounts (e.g., refund > $200 or discount > 15%): routed immediately to Finance Manager.
    - Write-offs and scrap approvals: routed directly to Warehouse Manager.
  - Enforces strict Separation of Duties: the creator of a transaction is blocked by database/service checks from approving their own submission.
- **Alternatives Considered**:
  - *Option B (Sequential Multi-Level Escalation)*: Rejected for standard retail operations due to latency; can be enabled as an optional policy override for enterprise capital asset disposals.
  - *Option C (Parallel Quorum Approval)*: Rejected due to coordination overhead and lack of clear individual accountability.

---

### Decision 4: Centralized Transaction Engine Integration with Existing Stock Posting Engine
- **Selected**: **Facade Orchestration Layer atop `StockPostingEngine`**
- **Rationale**:
  - `src/modules/stock-balance/services/stock-posting-engine.service.ts` is already robust, implementing ACID transactions, deterministic line sorting, pessimistic row-level locks on `stock_balances`, insertion into `inventory_transactions` and `inventory_transaction_lines`, and immutable write to `inventory_ledger_entries`.
  - The new `TransactionPostingEngine` sits above `StockPostingEngine`. When a sales invoice, sales return, purchase receipt, or stock transfer is posted:
    1. It validates business authorization, document state, and customer/supplier rules.
    2. It constructs a standardized `PostInventoryTransactionRequest`.
    3. It delegates physical stock deduction/addition to `StockPostingEngine`.
    4. In the same atomic database transaction, it records financial payments, updates document status, writes outbox events, and logs audit entries.
- **Alternatives Considered**:
  - *Re-implementing inventory logic inside Sales/POS*: Rejected as a critical duplicate functionality risk that would violate system integrity.

---

### Decision 5: Concurrency-Safe Document Numbering
- **Selected**: **Atomic Sequence Counter with Row Locking in `document_sequences`**
- **Rationale**:
  - High-concurrency POS terminals require non-repeating, non-colliding sequential document numbers (e.g., `INV-BR01-POS01-2026-00042`).
  - Relying on `MAX(invoice_number) + 1` or application-level UUIDs fails statutory tax requirements for sequential numbering.
  - We implement `DocumentSequenceService` with an atomic PostgreSQL statement:
    ```sql
    UPDATE document_sequences
    SET current_val = current_val + 1, updated_at = now()
    WHERE company_id = $1 AND sequence_code = $2
    RETURNING prefix, current_val, padding_length, suffix, yearly_reset;
    ```
  - This executes with implicit row-level lock in microseconds, guaranteeing 100% collision-free numbering even under 100+ concurrent requests.
- **Alternatives Considered**:
  - *PostgreSQL native sequences (`CREATE SEQUENCE`)*: Harder to manage dynamically per branch, terminal, and custom yearly reset formats across multiple document types.

---

### Decision 6: Document Generation, Printing & Reprint Watermarking
- **Selected**: **Decoupled Document Rendering with Immutable `DocumentPrintLog`**
- **Rationale**:
  - Posting and printing must be strictly decoupled: a POS sale is successfully finalized even if the physical printer runs out of paper.
  - The rendering engine supports both Thermal (80mm/58mm ESC/POS compatible text/HTML preview) and Standard A4/A5 PDF documents using CSS paged media standards.
  - The first print is marked as `ORIGINAL`. Any subsequent print operation stamps a prominent `"COPY / REPRINT"` watermark and increments the reprint count in `DocumentPrintLog`.
- **Alternatives Considered**:
  - *Coupled print-on-commit*: Rejected because printer paper jams would erroneously abort posted sales.

---

## 2. Best Practices & Design Patterns

| Pattern | Application in Phase 10 | Benefit |
| :--- | :--- | :--- |
| **Pessimistic Row Locking** | `SELECT ... FOR UPDATE` on `stock_balances` | Guarantees zero negative stock under race conditions. |
| **Deterministic Sorting** | Sort balance locks by `(warehouse_id, item_id, location_id, batch_id, status)` | Completely eliminates database deadlocks during multi-item transactions. |
| **Idempotency Key Pattern** | Client-supplied `idempotency_key` stored on transactions | Safe network retries; repeated requests return identical results without double-posting. |
| **Snapshot Pricing** | Historical unit price, discount, and tax recorded on invoice lines | Sales returns use immutable original prices, preventing price drift fraud. |
| **Transactional Outbox** | Storing business events in `event_outbox` in the same DB transaction | Guarantees at-least-once event delivery to Redis / PubSub without distributed two-phase commits. |
| **Decoupled Returns & Refunds** | Separate `SalesReturn` (inventory) and `RefundTransaction` (cash/credit) | Clear accounting demarcation between physical goods inspection and monetary payout. |
| **Linked Exchange Operations** | `SalesExchange` joins `SalesReturn` + `SalesInvoice` | Exact traceability of customer trade-ins with atomic net differential settlement. |

---

## 3. Technology Integration Mapping

- **Database**: PostgreSQL 15+ via Supabase & Prisma 7 (`@prisma/client`).
- **Numbers & Currencies**: `decimal.js` and PostgreSQL `DECIMAL(18, 4)`.
- **State Management**: Zustand for client-side POS carts, drawer floats, and return wizards.
- **Data Fetching & Cache**: TanStack Query (`useQuery`, `useMutation`) with server actions.
- **Component System**: shadcn/ui primitives, Tailwind CSS 4, Lucide React icons, and Framer Motion.
- **Security & Authorization**: Supabase Auth UUIDs mapped to `Employee` with PostgreSQL RLS policies enforcing branch/warehouse scope and permission overrides.

