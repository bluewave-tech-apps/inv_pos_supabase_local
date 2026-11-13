# Feature Specification: Point of Sale (POS) Management Module

**Feature Branch**: `014-pos-management-module`  
**Created**: 2026-11-13  
**Status**: Draft  
**Input**: User description: "Point of Sale (POS) Management Module integrated into the existing Inventory and Sales Management ERP system across organization, branches, stores, warehouses, employees, dynamic RBAC/ABAC, inventory, pricing, promotions, sales transactions, invoices, payments, returns, approvals, notifications, and audit logging."

---

## Clarifications

### Session 2026-11-13

- Q: How should Cash Register entities pair with POS Terminal entities, and can a terminal process non-cash sales without an open register session? → A: Flexible pairing — a store's Cash Register can be assigned to one or more POS terminals (typically 1:1 for counters, shared or optional for mobile/tablet/self-service); non-cash sales may proceed without an open register session unless required by store/terminal Register Settings, while cash sales and cash refunds always require an open Register Session.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - POS Terminal Lifecycle, Store Linkage & Warehouse Policy Management (Priority: P1)

As a POS Administrator, I need to create, configure, activate, maintain, suspend, and decommission logical POS terminals linked to specific stores (inheriting their branch automatically), assign a default warehouse and additional allowed fulfillment warehouses validated against store-warehouse and branch-service rules, and configure terminal-level warehouse and inventory policies, so that every checkout point operates within valid organizational and stock boundaries.

**Why this priority**: POS terminals are the foundational structural anchors for all retail operations. Without valid store-branch linkage, lifecycle states, and authorized warehouse rules, neither cashier access nor stock-safe selling can function.

**Independent Test**: Can be tested by creating a POS terminal under an active retail store in `DRAFT` status, verifying its branch is inherited from the store, assigning a default warehouse and allowed secondary warehouses (while verifying unauthorized warehouses are rejected), transitioning the terminal through `ACTIVE`, `MAINTENANCE`, `SUSPENDED`, and `DECOMMISSIONED`, and viewing the terminal's complete activity history.

**Acceptance Scenarios**:

1. **Given** an authorized POS Administrator, **When** they create a POS terminal with a unique terminal code, name, store, default warehouse, terminal type (`COUNTER`, `MOBILE`, `TABLET`, or `SELF_SERVICE`), sales channel, default price list, default currency, receipt template, and operational flags (cash sales, card sales, returns, discounts, offline sales), **Then** the system creates the terminal in `DRAFT` status, automatically derives its branch from the selected store, and records the creation in the activity and audit history.
2. **Given** a POS terminal linked to a store, **When** the administrator assigns the default warehouse or adds allowed warehouses, **Then** the system validates that each warehouse is authorized for that store and branch according to existing store-warehouse and warehouse-service-branch rules, enforces exactly one default warehouse per terminal, and rejects any warehouse outside the store/branch service scope.
3. **Given** a terminal configured with warehouse selection and stock availability policies (`BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, `BACKORDER`, and optional negative stock only when company-level policy permits), **When** stock is evaluated during operations, **Then** the system enforces the terminal's effective policy and records the actual fulfillment warehouse on every transaction.
4. **Given** a terminal in `ACTIVE` status, **When** an authorized administrator changes its status to `INACTIVE`, `MAINTENANCE`, `SUSPENDED`, or `DECOMMISSIONED` (with confirmation and reason), **Then** new sales on that terminal are blocked immediately while historical transactions remain intact, and unused draft/inactive terminals can be deleted only when no historical sessions or transactions exist.

---

### User Story 2 - Employee POS Assignments, Fast PIN Switching & Dynamic RBAC/ABAC Governance (Priority: P1)

As a POS Manager and Security Administrator, I need to assign active employees to one or more POS terminals with effective dates and primary designations, enforce dynamic database-driven permissions and contextual authorization (branch, store, warehouse, terminal assignment, terminal status, session status, and amount/discount thresholds), and support secure employee PIN authentication for fast cashier switching and sensitive re-authentication, so that every POS action is performed only by an authorized, accountable employee.

**Why this priority**: Retail counters are shared by multiple staff during busy shifts. Separating individual employee identity and granular permissions from terminal assignment—while enabling fast, brute-force-protected PIN switching—is critical for both security and operational speed.

**Independent Test**: Can be tested by assigning an active employee to Terminal A (valid today) and not Terminal B, verifying the employee can access Terminal A and is denied on Terminal B, testing an expired assignment and a suspended terminal (both denied), attempting a manager-level action as a Cashier (denied), switching cashiers at Terminal A using a valid employee PIN, and triggering temporary lockout after consecutive invalid PIN attempts.

**Acceptance Scenarios**:

1. **Given** an active employee within the company structure, **When** an authorized manager assigns the employee to one or more POS terminals with `valid_from`, optional `valid_until`, `is_primary`, and notes, **Then** the assignment is recorded, duplicate active overlapping assignments for the same employee and terminal are prevented, and assignment history is preserved when unassigned or expired.
2. **Given** an employee attempting to access or transact on a POS terminal, **When** authorization is evaluated, **Then** the system enforces deny-by-default rules verifying: authenticated user linked to an active employee, active non-expired POS terminal assignment, matching branch and warehouse scope, active terminal status, required granular permission (including explicit grant/deny overrides), valid session/register state where required, and satisfaction of any amount/discount approval thresholds.
3. **Given** the 7 standard POS business role templates (`POS Administrator`, `POS Manager`, `Senior Cashier`, `Cashier`, `Sales Associate`, `Stock Controller`, `POS Auditor`) and custom roles, **When** permissions are assigned across the complete POS permission catalog (`module.action`), **Then** all UI navigation, visible actions, and backend operations reflect the employee's exact effective permissions without any hardcoded role checks, and permission changes take effect immediately.
4. **Given** an employee configured with a secure PIN (meeting minimum length and complexity rules, stored irreversibly hashed and never exposed to client displays), **When** a cashier switches operators at a terminal or re-authenticates for a sensitive action, **Then** the system verifies the PIN, identifies the acting employee on all subsequent records, logs failed attempts, and enforces temporary account lockout after repeated invalid attempts.

---

### User Story 3 - Cash Registers, Register Sessions, POS Sessions & Independent Employee Shifts (Priority: P1)

As a POS Manager and Cashier, I need to manage cash registers independently from logical POS terminals, open and close financial register sessions with mandatory opening floats and concurrency-safe cash reconciliation, operate application POS sessions on terminals/devices, and track employee shifts independently from register sessions with clean shift handovers, so that cash accountability remains exact even when multiple cashiers work across shift changes on the same register.

**Why this priority**: Conflating employee shifts, device operating sessions, and cash drawer sessions causes broken cash reconciliations whenever a cashier relieves another mid-day. Independent lifecycles ensure clean financial and operational accountability.

**Independent Test**: Can be tested by creating a cash register linked to a store/terminal, opening a register session with a mandatory opening float (confirming a second simultaneous open request on the same register is rejected), starting a POS session and Employee Shift for Cashier 1, handing over the Employee Shift to Cashier 2 while the same register session stays open, recording cash-in/cash-out and cash sales, closing the register session with counted actual cash, verifying expected cash and variance math, and triggering variance approval when variance exceeds the configured threshold.

**Acceptance Scenarios**:

1. **Given** an active cash register assigned to a POS terminal, **When** an authorized employee opens a register session with a mandatory opening cash balance, **Then** the system enforces at most one active session per cash register (even under simultaneous requests) and records the opening movement with actor and timestamp.
2. **Given** an open register session, **When** cash sales, cash refunds, cash-in, cash-out, or authorized adjustments occur, **Then** each cash movement records its exact type, amount, source transaction, reason, and authorizing actor, and cannot be silently modified or deleted once committed.
3. **Given** an open POS terminal and cash register, **When** Cashier 1 ends their employee shift and Cashier 2 starts a shift handover on the same terminal, **Then** each employee's working period is tracked independently without forcing the financial register session to close, while attributing each transaction to the active acting employee.
4. **Given** an authorized employee closing a register session with a counted actual balance, **When** closure executes safely against concurrent operations, **Then** the system calculates `Expected Cash = Opening Cash + Cash Sales + Cash In - Cash Refunds - Cash Out` and `Cash Variance = Actual Cash - Expected Cash`; if variance exceeds the configured tolerance, it triggers a manager discrepancy approval workflow, while unauthorized users cannot close or force-close the register.

---

### User Story 4 - Retail POS Checkout, Barcode Scanning, Pricing, Promotions, Stock Validation & Split Payments (Priority: P1)

As a Cashier or Sales Associate, I need to search or barcode-scan products and variants into a cart, suspend or resume carts, select or create customers, apply authoritative price lists, taxes, promotions, coupons, and authorized discounts, validate warehouse stock availability against terminal policies, accept single, partial, or split payments across multiple payment methods, and complete sales atomically into the existing invoice, payment, and inventory engines, so that checkout is fast, accurate, and resistant to overselling or duplicate charges.

**Why this priority**: Retail checkout is the core revenue-generating workflow of the POS module. It must be fast for front-line staff while guaranteeing server-authoritative pricing, stock integrity, and atomic multi-engine completion.

**Independent Test**: Can be tested by starting an active POS session and open register session, scanning a product barcode to add a variant to the cart, suspending and resuming the cart, selecting a customer, applying an automatic promotion/coupon plus a discount within role limits, validating stock availability (and testing an out-of-stock block vs. alternative warehouse selection), completing a split payment (e.g., partial Cash + partial Card), and confirming exactly one sales invoice, one inventory deduction, payment records, cash drawer movement, printed/electronic receipt, audit log, and post-commit event are created—even if the completion request is retried.

**Acceptance Scenarios**:

1. **Given** an authorized employee in an active POS session on an active terminal (with an open register session if required by settings), **When** they scan a barcode or search products/variants and add items with unit-of-measure conversions to a cart, **Then** the system loads authoritative prices from the applicable price list, evaluates taxes and eligible promotions/coupons on the server, ignores any client-altered monetary values, and updates cart totals immediately.
2. **Given** a Sales Associate vs. a Cashier or Senior Cashier, **When** working on a cart, **Then** a Sales Associate can search products, check stock availability, and build/suspend carts but cannot process payments or complete sales, whereas authorized cashiers can apply item/order discounts within their role threshold and request manager approval when a discount or manual price edit exceeds allowed limits.
3. **Given** a checkout item evaluated against the fulfilling warehouse's stock (`Available = On Hand - Reserved - Safety Stock` when safety stock is enabled), **When** requested quantity exceeds available stock, **Then** the system enforces the terminal's configured availability policy (`BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE` from another authorized terminal warehouse, or `BACKORDER`) and prevents negative stock unless explicitly allowed by company-level policy.
4. **Given** a validated cart ready for payment, **When** the cashier collects single, partial, or split payments across authorized methods (Cash, Card, Bank Transfer, Mobile Wallet, Gift Card, Store Credit) using a unique transaction idempotency reference, **Then** the system atomically validates stock with concurrency protection, completes the sale via the existing sales/invoice engine, posts outbound inventory movements via the existing inventory engine, records payment allocations and cash register movements, generates a receipt/electronic receipt, writes an immutable audit log, and emits business events strictly after transaction commit—returning the original result without duplication on network retries.

---

### User Story 5 - POS Returns, Refunds, Exchanges & Manager Approval Workflows (Priority: P2)

As a Cashier, Senior Cashier, and POS Manager, I need to process full returns, partial returns, and product exchanges directly from POS against original sales invoices, enforce refundable quantity limits and item condition/disposition restocking rules, refund through authorized payment methods, and route sensitive POS actions (overrides, large discounts, refunds, force closures, cash variances) through structured manager approvals, so that post-sale adjustments remain controlled and auditable.

**Why this priority**: Returns, exchanges, and overrides are the primary sources of retail shrinkage and cash leakage. Integrating them cleanly with the existing returns, inventory, and approval engines protects margins without slowing legitimate customer service.

**Independent Test**: Can be tested by looking up a completed POS invoice, initiating a partial return of 1 unit (verifying attempting to return more than remaining purchased quantity is blocked), choosing condition and restock warehouse (or damaged/quarantine disposition), obtaining manager approval where required, executing an even/net-difference exchange, and confirming the return document, inventory restock movement, refund payment, and cash movement (if cash refund) are recorded with full audit history.

**Acceptance Scenarios**:

1. **Given** a completed sales invoice eligible for return, **When** an authorized operator initiates a full return, partial return, or exchange at POS, **Then** the system validates remaining returnable quantities per line, blocks attempts to exceed original purchased quantities, preserves the original invoice unmodified, and creates a separate return (and replacement invoice for exchanges) using the existing returns and sales engines.
2. **Given** returned merchandise with varying physical conditions (sellable, damaged, quarantine, or non-restockable), **When** the return is processed, **Then** the system enforces the terminal's return warehouse policy, posts stock receipts only through the existing inventory engine to the selected authorized warehouse and disposition, or records a no-restock outcome where configured.
3. **Given** a sensitive POS operation requiring supervisor authorization (discount or price override above limit, stock override, refund requiring approval, payment void, register variance approval, or force closure), **When** initiated by an operator without direct authority, **Then** the system creates a tracked approval request tied to the existing approval policy framework, permits authorized managers (excluding self-approval where restricted) to approve or reject with reason, and logs the requester, approver, and outcome in the audit trail.

---

### User Story 6 - POS Device Management, Hierarchical Settings & Receipt Configuration (Priority: P2)

As a POS Administrator, I need to register, assign, configure, and revoke POS physical devices and receipt printers, manage receipt layouts and branding, and configure POS settings hierarchically across Company, Branch, Store, and POS Terminal levels with explicit terminal overrides, so that hardware and operational policies scale cleanly across dozens of stores without repetitive per-terminal setup.

**Why this priority**: Managing settings and hardware per terminal manually does not scale across multi-branch operations. Hierarchical inheritance with selective overrides and centralized device tracking minimizes administrative overhead and misconfiguration.

**Independent Test**: Can be tested by registering a barcode scanner/POS device and thermal printer, assigning them to a terminal, configuring a Company-level and Branch-level Checkout setting (e.g., max discount 10%), overriding it on a single flagship POS terminal to 15%, verifying all other terminals inherit 10% while the flagship terminal enforces 15%, customizing a receipt template with logo/tax info/QR code, and revoking a compromised device.

**Acceptance Scenarios**:

1. **Given** physical POS hardware (counter terminals, tablets, mobile devices, self-service kiosks, receipt printers), **When** an administrator registers a device with unique hardware identifiers and assigns it to a POS terminal, **Then** the device's status, assignment, and heartbeat/activity are tracked, and revoking a device immediately blocks its ability to open or operate POS sessions.
2. **Given** the 7 POS configuration groups (General, Checkout, Payment, Inventory, Register, Receipt, Offline), **When** settings are defined at Company, Branch, Store, and POS Terminal levels, **Then** effective terminal behavior resolves deterministically from the most specific configured override up through Store, Branch, and Company defaults.
3. **Given** receipt and invoice templates configured for a store or terminal (logo, branch details, tax registration details, barcode/QR code, paper size, language, auto-print/electronic receipt behavior), **When** a sale completes or a receipt is reprinted, **Then** the system renders the configured layout and logs every original print and reprint with operator and timestamp.

---

### User Story 7 - POS Dashboards, Operational/Financial Reports, Audit Logs & Offline Queue Readiness (Priority: P3)

As a POS Manager, POS Auditor, and Operations Lead, I need a real-time POS Administration Dashboard, comprehensive operational/financial/cash/employee performance reports, immutable read-only audit log inspection and export, and an offline-capable checkout queue with idempotent synchronization and conflict visibility, so that leadership can monitor store operations, auditors can verify compliance, and temporary connectivity drops do not halt counter sales when offline mode is enabled.

**Why this priority**: Once core configuration, security, cash control, checkout, and returns are operational, management visibility, compliance auditing, and offline resilience ensure enterprise-grade reliability.

**Independent Test**: Can be tested by executing sales, cash movements, returns, and approvals across terminals, inspecting live KPIs on the POS Dashboard, generating terminal, cash, and employee performance reports filtered by authorized branch scope, verifying read-only POS Auditor access across audit logs and exports, and simulating an offline sale on an offline-enabled terminal followed by online reconnection and idempotent sync (plus verifying conflict handling and duplicate replay protection).

**Acceptance Scenarios**:

1. **Given** an authorized manager or auditor, **When** they view the POS Dashboard, POS Reports, Employee Performance, or POS Audit Logs, **Then** all metrics, tables, and exports are strictly filtered to the user's authorized branches, terminals, and warehouses, and read-only roles (such as POS Auditor) are prevented from performing any state-changing actions.
2. **Given** an active POS terminal permitted to operate offline (`allow_offline_sales` enabled) within configured offline transaction/amount limits, **When** network connectivity is lost during checkout, **Then** the terminal queues the checkout locally with a unique local operation identifier and clearly alerts the operator that global real-time stock availability is not guaranteed while offline.
3. **Given** queued offline operations when connectivity is restored, **When** synchronization runs, **Then** each operation is replayed idempotently (preventing duplicate sales/invoices/payments on retry), validates stock/price/coupon conflicts against configured offline conflict policies, records successful syncs or flags failed/conflicted operations in the Offline Queue screen for manager resolution, and emits audit records and post-commit events.

---

### Edge Cases

- **Simultaneous Checkout for Last Available Unit**: When two POS terminals attempt to sell the last available unit from the same shared warehouse at the same moment, transactional stock locking MUST allow only one sale to commit and trigger the second terminal's configured availability policy (`BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, or `BACKORDER`).
- **Simultaneous Register Opening or Closing**: Two concurrent requests to open a session on the same cash register—or two concurrent attempts to close the same open register session—MUST result in exactly one succeeding and the second failing cleanly without corrupting cash balances.
- **Duplicate Checkout or Payment Submission**: Network retries or double-clicks carrying the same idempotency key MUST return the original completed invoice and payment state without creating duplicate sales, duplicate invoices, duplicate payments, duplicate inventory deductions, or duplicate cash drawer movements.
- **Assignment or Permission Expiration Mid-Shift**: If an employee's terminal assignment expires, their employee status becomes inactive, their terminal is suspended, or their permission is revoked while a cart is open, any subsequent sensitive checkout completion, refund, or cash operation MUST be denied on the server.
- **PIN Brute-Force Attempts**: Repeated failed PIN entries for fast cashier switching or sensitive re-authentication MUST be logged, throttled, and trigger temporary PIN lockout according to configured security thresholds, requiring authorized manager unlock or lockout expiry before retry.
- **Cross-Branch or Unauthorized Warehouse Access**: Attempting to view terminals, process sales, or select a fulfillment warehouse outside the employee's branch/warehouse scope or outside the terminal's allowed warehouses MUST be rejected even if supplied directly in a request payload.
- **Client-Side Price, Tax, or Discount Tampering**: Any discrepancy between client-displayed totals and server-recalculated authoritative price list, tax, promotion, or discount values MUST be resolved strictly using server-calculated figures (rejecting or requiring reconfirmation if net payable changed).
- **Over-Return & Duplicate Refund Attempts**: Attempting to return a quantity exceeding `(original_quantity - already_returned_quantity)` or submit a duplicate refund for the same return MUST be rejected at validation and data integrity layers.
- **Cash Drawer Variance Beyond Tolerance**: Closing a register session where `|Actual Cash - Expected Cash|` exceeds the configured maximum variance MUST flag the variance, preserve the exact expected vs. actual figures, and require authorized discrepancy approval.
- **Offline Sync Stock Conflict**: When an offline-queued sale syncs after another channel sold the remaining warehouse stock, the system MUST apply the configured conflict policy (never silently corrupting stock balances or losing the financial audit trail) and surface the conflict in the Offline Queue screen for resolution.

---

## Requirements *(mandatory)*

### Functional Requirements

#### POS Terminal & Organizational Integration
- **FR-001**: System MUST provide full lifecycle management (create, view, edit, status transition, soft-delete/retire unused drafts) for logical POS terminals with unique terminal codes within organizational scope, supporting terminal types (`COUNTER`, `MOBILE`, `TABLET`, `SELF_SERVICE`) and statuses (`DRAFT`, `ACTIVE`, `INACTIVE`, `MAINTENANCE`, `SUSPENDED`, `DECOMMISSIONED`).
- **FR-002**: System MUST link every POS terminal to exactly one Store and enforce organizational consistency with that Store's Branch without allowing branch-store mismatch, while reusing existing Company, Branch, Store, Currency, Price List, Sales Channel, and Invoice/Receipt Template master data without duplication.
- **FR-003**: System MUST assign exactly one default Warehouse to each POS terminal and allow assigning multiple additional allowed Warehouses, validating every warehouse against existing Store-Warehouse and Warehouse-Service-Branch authorization rules.
- **FR-004**: System MUST evaluate stock availability using the existing inventory engine (`Available Quantity = On Hand - Reserved - Safety Stock` when safety stock is enabled by policy), enforce terminal warehouse selection and stock policies (`BLOCK`, `MANAGER_APPROVAL`, `ALTERNATIVE_WAREHOUSE`, `BACKORDER`, plus `ALLOW_NEGATIVE` only when explicitly enabled by authorized company-level settings), never store stock balances at the POS terminal level, and record the actual fulfillment warehouse on every transaction line.

#### Employee Assignment, PIN Authentication & Dynamic RBAC/ABAC
- **FR-005**: System MUST manage many-to-many assignments between active Employees and POS terminals with assigned-by actor, timestamps, `valid_from`, `valid_until`, `is_primary`, `is_active`, and notes, validating branch/store scope, preventing overlapping active duplicates, preserving full assignment history, and automatically denying POS access when expired or deactivated.
- **FR-006**: System MUST integrate with existing primary user-to-employee authentication and additionally provide secure employee PIN authentication for fast operator switching and sensitive-operation re-authentication, storing only irreversible cryptographic PIN hashes (never plaintext or exposed to clients), enforcing minimum length/complexity, recording failed attempts, rate-limiting, and applying temporary account lockout on brute-force attempts.
- **FR-007**: System MUST register the POS module, all POS screens, and the complete granular POS permission catalog (`module.action` covering Terminals, Employees, POS Sessions, Checkout, Payments, Returns, Cash Registers, Warehouses, Reports/Audit, and Devices) into the existing database-driven RBAC system without creating a parallel authorization engine, and provide the 7 configurable role templates (`POS Administrator`, `POS Manager`, `Senior Cashier`, `Cashier`, `Sales Associate`, `Stock Controller`, `POS Auditor`).
- **FR-008**: System MUST enforce ABAC contextual authorization across backend operations and database access policies on every sensitive POS action—evaluating authenticated user, active employee status, effective role permissions and grant/deny overrides, POS terminal assignment, terminal status, store/branch scope, warehouse scope, session/register status, transaction status, approval status, and amount/discount thresholds—following deny-by-default with immediate effect on permission changes.

#### Devices, Cash Registers, Sessions & Independent Shifts
- **FR-009**: System MUST support registering, assigning, monitoring, and revoking physical POS devices and terminal printers with unique hardware identifiers, blocking revoked or unassigned devices from operating POS sessions.
- **FR-010**: System MUST manage Cash Registers as dedicated cash-control entities separate from logical POS terminals and physical devices, supporting flexible pairing within the same Store (typically 1:1 for counter terminals, shared across multiple terminals, or omitted on cashless mobile/tablet/self-service terminals); non-cash sales MAY proceed without an open Register Session unless Register Settings require one, whereas any cash sale, cash refund, or drawer cash movement MUST require an active open Register Session.
- **FR-011**: System MUST manage Register Sessions independently from POS operating sessions and Employee Shifts, enforcing at most one active Register Session per cash register (concurrency-safe), mandatory opening balance, immutable source-and-actor-attributed cash movements (`OPENING_FLOAT`, `CASH_SALE`, `CASH_REFUND`, `CASH_IN`, `CASH_OUT`, `ADJUSTMENT`), expected/actual closing balance calculation (`Expected Cash = Opening Cash + Cash Sales + Cash In - Cash Refunds - Cash Out`; `Cash Variance = Actual Cash - Expected Cash`), variance discrepancy approval workflows, and permission-protected normal and force closures.
- **FR-012**: System MUST track POS operating sessions (application/device session lifecycle: start, end, view, force-close) and Employee Shifts (shift start, shift end, shift handover, and per-employee performance attribution) independently from financial Register Sessions.

#### Checkout, Pricing, Promotions, Payments & Invoices
- **FR-013**: System MUST provide a complete retail POS checkout workflow supporting keyboard and touch operation, product/variant search, barcode scanning, unit-of-measure conversions, cart creation, item add/remove/quantity edits, cart suspension and resumption, and Walk-in or registered Customer selection/creation.
- **FR-014**: System MUST compute and revalidate all prices, price list versions, taxes, automatic promotions, coupon codes, and authorized item/order discounts or manual price overrides exclusively on the server using the existing Pricing, Tax, and Promotion/Coupon engines, preserving historical price/tax/discount/customer snapshots and routing over-threshold overrides through manager approval.
- **FR-015**: System MUST support single, partial, and split payments across enabled payment methods (`CASH`, `CARD`, `BANK_TRANSFER`, `MOBILE_WALLET`, `GIFT_CARD`, `STORE_CREDIT`) using the existing Payment engine, plus payment voiding by authorized roles.
- **FR-016**: System MUST guarantee atomic, idempotent sale completion within a single transactional boundary so that duplicate sales, duplicate invoices, duplicate payments, duplicate inventory movements, stock overselling, and invalid register cash movements are prevented, integrating directly with existing Sales Orders/Invoices, Inventory Transactions/Ledger, Payment Transactions/Allocations, Cash Movements, and Receipt Printing/Electronic Receipts.

#### Returns, Refunds, Exchanges & Manager Approvals
- **FR-017**: System MUST integrate with existing Returns, Exchanges, Refunds, and Inventory engines to process full returns, partial returns, and exchanges from POS against original invoices—validating returnable quantities, preserving the original invoice, creating separate return/exchange records, enforcing item condition/disposition and warehouse restocking (original, selected, damaged/quarantine, or no-restock), and enforcing refund authorization and original payment method policies.
- **FR-018**: System MUST integrate with the existing Approval Policy and Approval Action framework to enforce supervisor/manager approvals (supporting both live terminal supervisor authorization and centralized approval queues, with self-approval restrictions where configured) for sensitive POS actions including above-limit discounts, manual price changes, stock policy overrides, refunds, voided payments, register cash variances, and force closures.

#### Hierarchical Settings, Screens, Reports, Audit, Events & Offline Readiness
- **FR-019**: System MUST support hierarchical POS Settings across Company, Branch, Store, and POS Terminal override levels covering all 7 configuration groups: General, Checkout, Payment, Inventory, Register, Receipt (including templates, logos, tax/branch info, barcode/QR, paper size, language, print/electronic delivery), and Offline settings.
- **FR-020**: System MUST provide all 20 Administration Screens (POS Dashboard, Terminals List, Create Terminal, Edit Terminal, Terminal Details, Employee Assignment, Warehouse Assignment, Device Management, Cash Register Management, Register Sessions, Payment Methods Configuration, General Settings, Checkout Settings, Inventory Settings, Receipt Settings, POS Roles & Permissions, Approval Management, POS Reports, Employee Performance, POS Audit Logs) and all 21 Operational POS Screens (Employee Login, PIN Login, POS Home, Product Search, Barcode Scanner, Shopping Cart, Customer Selection, Discount Management, Payment Selection, Split Payment, Payment Confirmation, Invoice Preview, Receipt Printing, Sales History, Return & Exchange, Suspended Sales, Open Cash Register, Close Cash Register, Cash Movements, Manager Approval, Offline Queue), hiding or disabling unauthorized actions dynamically while enforcing full authorization on the backend.
- **FR-021**: System MUST record immutable audit trails for all terminal, assignment, authentication/PIN, device, session, register, cash movement, checkout, payment, discount, return, approval, and settings actions, and publish transactional post-commit business events (`pos.terminal.*`, `pos.employee.*`, `pos.device.*`, `pos.session.*`, `pos.register.*`, `pos.checkout.completed`, `pos.payment.completed`, `pos.return.*`, `pos.approval.*`, `pos.offline.sync_failed`) through the existing event outbox and notification infrastructure without emitting events for rolled-back transactions.
- **FR-022**: System MUST provide operational, financial, terminal, cash register, and employee performance reports (with filtering, sorting, pagination, and authorized export) scoped by branch/store/warehouse access, and support an offline-ready operation queue with local transaction identifiers, configurable offline limits, idempotent synchronization, duplicate prevention, conflict detection/resolution, and explicit notification that offline mode does not guarantee global stock availability.

### Key Entities *(include if feature involves data)*

#### Existing ERP Entities Reused & Extended
- **Organization & Master Data**: `Company`, `Branch`, `Store`, `Warehouse`, `StoreWarehouse`, `WarehouseServiceBranch`, `Currency`, `Tax`, `PriceList`, `Customer`, `CustomerGroup`, `CustomerCredit`, `Product`, `ProductVariant`, `ProductBarcode`, `UnitOfMeasure`, `ProductUnitConversion`, `InvoiceTemplate`, `DocumentPrintLog`, `DocumentSequence`.
- **People, Authorization & Governance**: `Employee`, `Module`, `Screen`, `Permission`, `Role`, `RolePermission`, `EmployeeRoleAssignment`, `AssignmentScope`, `UserPermissionOverride`, `ApprovalPolicy`, `ApprovalAction`, `SecurityAuditLog`, `EventOutbox`.
- **Inventory, Sales, Promotions & Payments**: `InventoryItem`, `StockBalance`, `StockReservation`, `InventoryTransaction`, `InventoryLedgerEntry`, `Promotion`, `PromotionVersion`, `Coupon`, `CouponReservation`, `CouponRedemption`, `SalesOrder`, `SalesInvoice`, `SalesReturn`, `SalesExchange`, `PaymentTransaction`, `PaymentAllocation`, `RefundTransaction`.
- **Existing POS Baseline (Extended)**: `PosTerminal` (extended with terminal type, lifecycle status, default price list/currency/sales channel/receipt template references, operational capability flags, soft-delete, and creator/audit fields), `PosSession` (evolved/separated cleanly between operating session and financial register session without losing historical transaction links), `PosSessionCashMovement` (aligned with financial register session movements).

#### New & Separated POS Entities
- **POS Terminal Warehouse**: Maps each POS terminal to its authorized warehouses, distinguishing the single default warehouse from allowed secondary warehouses and priority/policy attributes.
- **POS Terminal Employee Assignment**: Many-to-many authorization link between a POS terminal and an Employee with `assigned_by`, `assigned_at`, `valid_from`, `valid_until`, `is_primary`, `is_active`, and notes.
- **Employee POS Credential**: Securely stores each employee's hashed POS PIN, complexity/rotation metadata, failed attempt counter, and temporary lockout timestamp.
- **POS Device**: Represents physical POS hardware (register unit, tablet, handheld, kiosk) linked to a terminal with unique hardware identifier, device status, last seen timestamp, and revocation state.
- **POS Terminal Printer**: Represents receipt/invoice printers associated with a terminal or device with layout/paper-size configuration.
- **Cash Register**: Dedicated cash drawer/management entity linked to a store and flexibly assignable to one or more POS terminals within that store (or omitted for cashless terminals).
- **Register Session**: Financial cash drawer session linked to a Cash Register, tracking opening float, cash sales/refunds/in/out totals, expected cash, actual counted cash, variance, reconciliation/approval status, and concurrency lock (at most one active session per register).
- **Employee Shift**: Tracks an employee's working shift period on a POS terminal independently from financial Register Sessions, supporting shift handovers and performance metrics.
- **POS Terminal Payment Method**: Configures enabled payment methods, rules, and gateway/reference requirements per terminal (inheriting from store/company settings).
- **POS Setting**: Hierarchical configuration record scoped at Company, Branch, Store, or POS Terminal level across General, Checkout, Payment, Inventory, Register, Receipt, and Offline groups.
- **POS Suspended Cart**: Persists parked/suspended POS carts with items, customer, discounts, and operator attribution for authorized resumption.
- **POS Action Approval**: Links POS operational override requests (discounts, price overrides, stock overrides, variances, force closures) to the central Approval Policy and Approval Action audit trail.
- **POS Offline Operation**: Tracks locally queued offline POS sales/events with unique client operation/idempotency keys, sync status, conflict details, and resolution audit.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: POS operational checkout screens load and become ready for barcode scanning within 2 seconds under normal operating conditions, and 95% of barcode lookups and product searches return results in under 500 milliseconds.
- **SC-002**: Local cart item additions, quantity updates, and line removals respond instantaneously (perceived latency under 100 milliseconds), with server total/promotion/tax recalculation completing within 500 milliseconds for 95% of carts.
- **SC-003**: 100% of completed POS sales, split payments, invoices, and inventory deductions execute atomically with zero duplicate sales, zero duplicate invoices, zero duplicate payments, and zero unpermitted negative stock under concurrent multi-terminal stress tests.
- **SC-004**: 100% of unauthorized access attempts (unassigned employee, expired assignment, inactive employee, suspended terminal, cross-branch query, unauthorized warehouse selection, unapproved threshold override, or PIN brute-force beyond lockout limit) are blocked and recorded in the security audit log.
- **SC-005**: Only one active register session can ever exist per cash register under concurrent open requests, and 100% of register reconciliations calculate exact expected cash and variance with zero rounding drift.
- **SC-006**: 100% of POS returns validate remaining refundable quantities accurately against original invoices, preventing any over-return or duplicate refund.
- **SC-007**: A trained cashier can complete a standard 5-item retail sale with barcode scanning, customer lookup, and split payment in under 45 seconds, and complete an end-of-shift register count and closure in under 2 minutes.
- **SC-008**: All 20 Administration Screens and 21 Operational POS Screens pass end-to-end functional, security, and permission-visibility verification without regressions to existing inventory, purchasing, sales, pricing, promotion, or return workflows.

---

## Assumptions

- **Single-Company Scope**: The ERP operates for a single company without multi-tenant schema separation; all POS entities enforce company, branch, store, warehouse, and employee boundaries through existing relational hierarchy and authorization scopes.
- **Preservation & Safe Evolution of Existing Baseline**: Existing POS tables (`PosTerminal`, `PosSession`, `PosSessionCashMovement`) and existing sales/invoice/payment/inventory/promotion/return tables are reused and extended safely via backward-compatible migrations rather than replaced or duplicated; historical POS invoices and sessions remain intact and queryable.
- **Technology Alignment**: The specification describes business capabilities independently of implementation tooling; during technical planning, all requested capabilities will be mapped onto the active repository architecture without introducing unapproved duplicate stacks or contradicting existing data/auth engines.
- **Hardware & External Payment Gateway Boundaries**: Physical peripherals (USB/HID barcode scanners, thermal printers, cash drawers) and external payment card/wallet terminals integrate through clean hardware/gateway adapter interfaces; when live external processors are not connected, card/wallet/bank-transfer methods record validated payment references and completion statuses cleanly.
- **Offline Stock Guarantee Boundary**: Terminals authorized for offline operation (`allow_offline_sales`) buffer transactions locally up to configured offline count/amount caps and synchronize idempotently upon reconnection, with explicit UI warnings and conflict-resolution queues because offline mode cannot guarantee global cross-terminal real-time stock availability.
- **Employee Shift Scope**: Employee Shift tracking covers POS terminal working periods, shift handovers, and POS performance attribution independently from cash register sessions; it does not replace company-wide HR payroll or biometric time-attendance systems.
