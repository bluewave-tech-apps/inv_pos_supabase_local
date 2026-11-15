# Research & Technical Decisions: Sales Management Module

**Feature**: `016-sales-management`  
**Date**: 2026-11-14  
**Author**: Antigravity Principal Architecture Team  

---

## 1. Overview & Research Scope

The Sales Management Module serves as the centralized commercial authority within the single-company ERP ecosystem. It orchestrates orders, fulfillment, invoicing, customer credit, and channel integrations while respecting strict module boundaries:
- **Inventory** is the single source of truth for physical stock balances and ledger movements.
- **Payments** is the single source of truth for monetary collections, gateways, and financial reversals.
- **Returns** is the single source of truth for return inspection and return authorization.
- **POS** is an operational sales channel, executing immediate in-store checkouts without maintaining a competing sales engine.

---

## 2. Technical Decisions & Rationales

### Decision 1: Dedicated Multi-Stage Fulfillment Entities

- **Context**: In previous iterations, `SalesOrderLine` tracked `fulfilledQuantity`, and `SalesInvoice` held an optional `inventoryTransactionId`. However, multi-warehouse split fulfillment, staged warehouse operations (picking, packing verification, batch/lot/serial assignment), and multi-dispatch shipments cannot be modeled cleanly on order lines or invoices.
- **Decision**: Introduce explicit fulfillment tables:
  - `sales_fulfillments`: fulfillment header tracking `fulfillment_number`, `sales_order_id`, `warehouse_id`, `branch_id`, `status` (`PENDING`, `PICKING`, `PACKED`, `DISPATCHED`, `DELIVERED`, `CANCELLED`), `inventory_transaction_id`, carrier/tracking fields, and dispatch timestamps.
  - `sales_fulfillment_lines`: line-level tracking of `requested_quantity`, `picked_quantity`, `packed_quantity`, and `dispatched_quantity`.
  - `sales_fulfillment_serials` & `sales_fulfillment_batches`: capturing tracking data prior to Goods Issue dispatch.
- **Rationale**:
  - Clean separation of concerns: Commercial orders govern *what was agreed*, fulfillments govern *what physical warehouse steps occur*, and invoices govern *what is billed*.
  - Enables true split fulfillment: Order #1001 can spawn Fulfillment #1 (Warehouse A) and Fulfillment #2 (Warehouse B).
  - Enforces the physical invariant: $\text{Dispatched} \le \text{Picked} \le \text{Requested} \le \text{Ordered}$.
- **Alternatives Considered**:
  - *Storing fulfillment directly on `SalesInvoice`*: Rejected because invoices are financial/legal billing documents, whereas fulfillment is physical warehouse logistics. Invoicing may occur before dispatch (prepaid) or after dispatch (COD/credit).

---

### Decision 2: Decoupled Atomic Goods Issue Posting

- **Context**: Physical inventory deduction must happen strictly through official Inventory Goods Issue movements (`inventory_transactions` with `type: GOODS_ISSUE`).
- **Decision**:
  - When warehouse staff complete packing and authorize dispatch (`sales.fulfillment.dispatch`), the backend executes an atomic PostgreSQL transaction:
    1. Validates `sales_fulfillment` is in `PACKED` status and quantities match.
    2. Validates warehouse scope and locks stock balance rows (`SELECT ... FOR UPDATE`).
    3. Creates `inventory_transactions` row with `transaction_type = 'GOODS_ISSUE'`, `status = 'POSTED'`, `reference_type = 'SALES_FULFILLMENT'`, `reference_id = fulfillment_number`.
    4. Creates `inventory_transaction_lines` and `inventory_ledger_entries`.
    5. Deducts `quantity_on_hand` and releases `quantity_reserved` in `stock_balances`.
    6. Updates `stock_reservation_lines.quantity_fulfilled`.
    7. Updates `sales_fulfillment.status = 'DISPATCHED'` and links `inventory_transaction_id`.
    8. Updates `sales_order_lines.fulfilled_quantity` and rolls up `sales_orders.status` (`PARTIALLY_FULFILLED` or `FULFILLED`).
- **Rationale**:
  - Zero chance of ghost stock reservations.
  - Guarantees `Available = On Hand - Reserved` is always accurate.
  - Sales never writes directly to `stock_balances`; it invokes the inventory domain engine.
- **Alternatives Considered**:
  - *Deducting stock during picking*: Rejected. Picking is an internal warehouse movement; stock remains legally within company custody until dispatch.

---

### Decision 3: Customer Credit Exposure Calculation & Over-Limit Prevention

- **Context**: B2B credit sales require validating that customer credit limits are not breached. A critical trap in ERP design is "double-counting" when an order has been partially or fully invoiced.
- **Decision**:
  - Implement a dedicated credit exposure formula:
    $$\text{Credit Exposure} = \sum(\text{Open Invoice Balances}) + \sum(\text{Committed Uninvoiced Order Values})$$
  - Where committed uninvoiced order values are computed for all confirmed, unfulfilled, or partially fulfilled orders:
    $$\text{Uninvoiced Line Value} = \text{Line Total} \times \frac{\max(0, \text{Ordered Qty} - \text{Invoiced Qty})}{\text{Ordered Qty}}$$
  - Maintain `customer_credit_profiles` (`credit_limit`, `payment_terms_days`, `overdue_days_limit`, `is_credit_hold`, `credit_hold_reason`).
  - When an order exceeds $\text{Available Credit} = \text{Credit Limit} - \text{Exposure}$, the order transitions to `PENDING_APPROVAL` with `HOLD_REASON = 'CREDIT_LIMIT_EXCEEDED'`.
  - Override requires explicit approval via `sales_order_approvals` by an employee with `sales.credit.approve_override`.
- **Rationale**:
  - Mathematically eliminates double-counting.
  - Prevents race conditions by locking `customer_credit_profiles` `FOR UPDATE` during confirmation.
- **Alternatives Considered**:
  - *Counting only open invoices*: Rejected because a customer could submit 10 massive orders simultaneously before invoices are issued, massively over-extending credit.

---

### Decision 4: Policy Resolution Precedence

- **Context**: Sales operational behavior (invoice timing, reservation triggers, backorders, payment policies) varies across sales channels and sales types.
- **Decision**:
  - Establish a strict 3-tier hierarchy:
    $$\text{Effective Policy} = \text{Channel Policy} \succ \text{Sales Type Policy} \succ \text{Company Default Policy}$$
  - Specific precedence rules:
    1. If `SalesChannelOrderSettings` specifies a parameter (e.g. `reservationExpiryMinutes = 120`), it takes priority.
    2. If unspecified on channel, query `SalesType` policy.
    3. If unspecified on type, fallback to `Company` system policy.
    4. If any rule is missing or ambiguous, fail-closed to the most secure default (no negative stock, full payment required, reject order on insufficient stock).
- **Rationale**: Allows retail POS (immediate checkout, invoice on payment) and wholesale B2B (invoice on dispatch, credit terms) to coexist cleanly without hardcoded conditionals in business services.

---

### Decision 5: Coordinated Atomic POS Checkout

- **Context**: POS is an operational retail intake channel. Creating separate sales records for POS leads to synchronization nightmares.
- **Decision**:
  - POS checkout invokes a coordinated application service (`posCheckoutService.checkout`) in a single database transaction:
    1. Creates `SalesOrder` (`status = 'COMPLETED'`, `salesChannel = 'POS'`, `posSessionId`, `posTerminalId`).
    2. Captures payment via `PaymentTransaction` linked to the active `PosSession`.
    3. Posts immediate `InventoryTransaction` (`type: GOODS_ISSUE`) from the POS terminal's `assigned_warehouse_id`.
    4. Creates `SalesInvoice` (`status = 'POSTED'`, `paymentStatus = 'PAID'`).
    5. Creates `PaymentAllocation` binding payment to invoice.
    6. Returns fiscal receipt data to the client.
- **Rationale**: POS transactions achieve sub-second execution while maintaining full commercial, inventory, and accounting compliance.

---

### Decision 6: Approval Workflows Decoupled from RBAC

- **Context**: RBAC grants users the *authority* to approve, but does not manage the stateful approval lifecycle.
- **Decision**:
  - Introduce `sales_order_approvals` table:
    - `id`, `company_id`, `sales_order_id`, `approval_type` (`DISCOUNT_OVERRIDE`, `PRICE_OVERRIDE`, `CREDIT_LIMIT_OVERRIDE`, `ORDER_CANCELLATION`, `WAREHOUSE_OVERRIDE`).
    - `requested_by_employee_id`, `approved_by_employee_id`, `status` (`PENDING`, `APPROVED`, `REJECTED`).
    - `threshold_values` (JSONB storing original and requested prices/discounts/limits).
    - `reason`, `decision_notes`, `decided_at`.
  - Self-approval is blocked by default (`requested_by_employee_id != approved_by_employee_id`).
- **Rationale**: Fulfills enterprise audit requirements and dual-control security guidelines.

---

### Decision 7: Domain Events & Transactional Outbox

- **Context**: Cross-module integrations (Accounting GL postings, Delivery/Fleetbase shipments, Customer notifications) must be completely reliable without distributed transaction deadlocks.
- **Decision**:
  - Implement standard transactional outbox pattern using `sales_outbox_events` (or centralized `event_outbox`).
  - Events emitted:
    - `sales.order.created`, `sales.order.confirmed`, `sales.order.cancelled`
    - `sales.fulfillment.dispatched`
    - `sales.invoice.issued`, `sales.invoice.voided`
    - `sales.payment.allocated`
    - `sales.credit.limit_exceeded`, `sales.credit.hold_placed`
  - Idempotent consumers guarantee exactly-once processing semantics.

---

## 3. Technology Stack Alignment

| Component | Standard / Library | Alignment Details |
|---|---|---|
| **Runtime & Language** | Node.js 20+, TypeScript 5.7+ | Strict type casting, Zod schemas, zero `any`. |
| **Database & ORM** | PostgreSQL 15+ via Supabase, Prisma 7 | Raw SQL for high-concurrency locking (`SELECT FOR UPDATE`), Prisma 7 for strongly typed repository operations. |
| **Math Precision** | `decimal.js` | All calculations use `Decimal(18, 4)`. Zero floating-point rounding. |
| **Security & RLS** | Supabase RLS + Security Definer helpers | Fail-closed RLS policies utilizing `has_permission`, `has_branch_scope`, and `has_warehouse_scope`. |
| **Frontend Stack** | TanStack Start, TanStack Table, shadcn/ui, Tailwind CSS 4 | Server functions (`createServerFn`), client-side state in Zustand, data fetching in TanStack Query. |
| **Testing** | Vitest 3+ | Comprehensive unit, integration, RLS, and concurrency suites. |
