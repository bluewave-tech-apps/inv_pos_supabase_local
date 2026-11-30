# Feature Specification: Company-Wide Inventory & POS Operations Dashboard

**Feature Branch**: `021-company-dashboard-api`  
**Created**: 2026-11-30  
**Status**: Draft  
**Input**: User description: "Company-Wide Inventory & POS Operations Dashboard providing unified, role-authorized, live operational visibility across Products, Inventory, Purchasing, Receiving, POS Terminals & Register Sessions, Employee Shifts, Stock Counts, Warehouse Transfers, Notifications, Business Analytics, and Permitted Data Exports, strictly reusing the existing single-company operational system as the sole source of truth."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Unified Executive Overview, KPIs & Operational Attention Center (Priority: P1)

As a Company Executive or Operations Director, I need a unified company-wide Dashboard Overview tab that brings together key performance indicators, prioritized operational alerts, recent activities, and trend metrics across Products, Inventory, Purchasing, Point of Sale (POS), and Stock Counts—with authorized filtering by branch, warehouse, and date range—so that management can monitor the health of the entire operation from a single workspace without consulting separate modules or risking conflicting numbers.

**Why this priority**: Delivers the core executive entry point and immediate operational situational awareness across all business areas while establishing unified filtering and consistent operational totals from the existing single-company system.

**Independent Test**: Can be fully tested by opening the Overview tab as an authorized manager with company-wide access, toggling branch, warehouse, and date-range filters, and verifying that:
1. KPI cards display exact product, inventory, purchasing, POS, and stock count metrics matching each authoritative operational module.
2. Critical operational alerts list actionable issues with severity, context, creation timestamp, navigation target, and required access permission.
3. Recent operational activity and trend summaries update accurately for the selected filters.
4. Alerts pointing to resources the current user is not permitted to open are withheld.

**Acceptance Scenarios**:

1. **Given** an authenticated manager with Overview and KPI permissions across multiple branches and warehouses, **When** they load the Overview summary and KPIs without specific branch or warehouse filters, **Then** the system returns unified company-wide totals covering: Products (total, active, inactive, draft, awaiting approval), Inventory (total on-hand, available, reserved, low-stock count, out-of-stock count, stock valuation if permitted, incoming stock), Purchasing (total orders, pending approval, approved awaiting delivery, partially received, overdue), POS (open terminals, active register sessions, active employee shifts, sessions awaiting closure, cash reconciliation discrepancies if permitted), and Stock Count (active counts, pending review, awaiting approval, items with variances, recounts required).
2. **Given** an authorized user viewing the Attention section, **When** operational exceptions exist (such as critical low stock, out-of-stock products, overdue purchase orders, receiving discrepancies, POS sessions awaiting closure, cash reconciliation discrepancies, overdue stock counts, stock count variances requiring approval, and warehouse transfer exceptions), **Then** each alert includes an alert identifier, alert type, severity level, title, description, related entity type and reference identifier, branch and warehouse context when applicable, creation timestamp, navigation target, and required permission to open the related resource.
3. **Given** a user who lacks permission to view a specific operational domain (such as cash reconciliation discrepancies or inventory valuation), **When** they load the Overview or Attention view, **Then** alerts and restricted KPI metrics for that domain are omitted rather than exposed.
4. **Given** an authorized user applying branch, warehouse, date-range, search, or status filters on the Overview tab, **When** the view refreshes, **Then** KPI summaries, attention alerts, recent activity feeds, and trend series reflect only records matching the authorized filter scope.

---

### User Story 2 - Granular Role-Based Access Control, Data Scope Enforcement & Financial Data Protection (Priority: P1)

As a Security Administrator and Compliance Officer, I need authentication, granular role-based permissions, and organizational data-scope enforcement (company-wide, branch-specific, warehouse-specific, and recipient-scoped) applied authoritatively on every dashboard data request—not just in screen navigation—so that users can only inspect metrics, alerts, columns, and records they are explicitly authorized to access.

**Why this priority**: Financial figures, employee shift details, cash variances, and multi-branch inventory data are commercially and operationally sensitive; without strict enforcement at the data retrieval layer, users could inspect restricted metrics or bypass branch/warehouse boundaries by manipulating filters.

**Independent Test**: Can be tested by executing dashboard data requests across distinct user personas (unauthenticated visitor, employee without dashboard access, general dashboard viewer without financial/metric permissions, branch-restricted manager, warehouse-restricted clerk, and company-wide executive) and verifying that:
1. Unauthenticated requests are rejected.
2. Users with only general dashboard access cannot retrieve inventory valuation, POS sales totals, cash discrepancies, or financial analytics.
3. Branch-restricted and warehouse-restricted users receive forbidden responses or strictly scoped data and cannot widen visibility by submitting another branch or warehouse identifier in filter parameters.
4. Authorization metadata returned for screen presentation accurately reflects what tabs, KPI cards, columns, drill-downs, and export controls the user is allowed to use.

**Acceptance Scenarios**:

1. **Given** an unauthenticated requester or an authenticated employee who lacks dashboard access permission, **When** they attempt to open any dashboard view, **Then** the system denies access with a safe authorization error that reveals no internal error details, credentials, or operational records.
2. **Given** an employee granted general dashboard overview access without inventory valuation, POS sales, cash discrepancy, or financial analytics permissions, **When** they request those restricted metrics directly, **Then** the system rejects or omits the unauthorized financial data while still serving permitted non-financial summaries.
3. **Given** a branch manager assigned exclusively to Branch A, **When** they request dashboard data while supplying Branch B or a warehouse belonging to Branch B as a filter, **Then** the system rejects the out-of-scope filter request and never returns Branch B records.
4. **Given** a warehouse employee assigned exclusively to Warehouse W1, **When** they view inventory balances or transfer views, **Then** they only see data for Warehouse W1 and cannot view unrelated warehouse balances.
5. **Given** an authorized user loading the dashboard, **When** the system provides authorization metadata for user interface rendering, **Then** unauthorized tabs, KPI cards, list columns, drill-down links, and export controls are hidden, while the underlying access controls continue to verify every permission independently on every request regardless of screen state.

---

### User Story 3 - Inventory Balances, Availability, Valuation & Integrity Monitoring (Priority: P1)

As an Inventory Manager and Cost Accountant, I need dedicated Inventory Dashboard views covering stock balances, low-stock and out-of-stock items, stock valuation, expected incoming stock, reserved quantities, damaged/quarantined stock, movement history, warehouse and storage location distributions, slow-moving stock, and integrity alerts—calculated strictly using existing inventory rules—so that I can prevent stockouts, protect committed orders, and detect balance anomalies without altering stock figures.

**Why this priority**: Accurate real-time visibility into sellable versus committed, restricted, incoming, and valued inventory is essential to avoid overselling, maintain accurate financial valuation, and detect negative stock anomalies immediately.

**Independent Test**: Can be tested against a known inventory dataset containing available stock, reserved quantities, damaged/quarantined stock, item-level and company-level reorder rules, approved and cancelled purchase orders, and a negative balance anomaly, verifying that:
1. Available quantity subtracts reserved and restricted quantities according to existing stock rules without double-subtracting damaged or quarantined balances.
2. Low-stock detection honors item-level reorder threshold overrides before falling back to company-level defaults.
3. Stock valuation uses the existing inventory costing method and never retail selling price.
4. Incoming stock includes only unreceived quantities from eligible approved purchase orders and excludes cancelled orders and already received quantities.
5. Negative stock anomalies are flagged in the integrity view without modifying operational balances.

**Acceptance Scenarios**:

1. **Given** an inventory item with 100 units on hand (including 10 units already segregated in a damaged/quarantined status) and 15 units reserved for open orders, **When** viewing Inventory Balances, **Then** available quantity reflects the authoritative inventory availability rules without subtracting the 10 damaged/quarantined units twice, and reserved and damaged/quarantined quantities are clearly shown in their respective views.
2. **Given** a product configured with a company-level reorder threshold of 20 units and a specific item/warehouse override threshold of 5 units, **When** available quantity is 12 units, **Then** the Low-Stock view evaluates against the effective 5-unit override and does not falsely classify the item as low stock.
3. **Given** an item with zero available quantity after accounting for reservations and restrictions, **When** viewing Out-of-Stock items, **Then** the item appears accurately in the out-of-stock list even if physical damaged or reserved units remain on site.
4. **Given** an authorized user with inventory valuation permission, **When** they view Stock Valuation, **Then** totals are calculated strictly using the existing inventory costing method and never using selling price.
5. **Given** an approved purchase order for 50 units (with 20 already received) and a cancelled purchase order for 30 units, **When** viewing Expected Incoming Inventory, **Then** incoming stock reports 30 units remaining from the approved order, excludes the cancelled order and the 20 already received units, and never adds those 30 units to on-hand stock.
6. **Given** an item whose balance recorded a negative quantity anomaly, **When** viewing Inventory Integrity Alerts, **Then** the system flags the negative balance as an integrity issue for investigation through the existing correction workflow without silently accepting or automatically modifying stock balances.

---

### User Story 4 - Product Catalog Status, Pending Approvals & Movement Health (Priority: P2)

As a Merchandising Manager and Catalog Administrator, I need a Products Dashboard tab displaying product counts by lifecycle status, products awaiting approval, catalog completeness health, missing required product data, top-moving, slow-moving, and non-moving products, and product-level operational details, so that I can clear approval bottlenecks, maintain accurate master data without false missing-field warnings, and optimize assortment performance.

**Why this priority**: High-quality catalog governance and movement visibility directly affect purchasing, POS checkout accuracy, and working capital efficiency, while building cleanly atop the existing product lifecycle rules.

**Independent Test**: Can be tested using a catalog containing active, inactive, draft, and pending-approval products—including products with intentionally omitted optional attributes (such as optional barcode, image, or secondary tax metadata)—and products with varied movement histories, verifying that:
1. Product status counts and pending approvals match existing product status and approval workflows.
2. Catalog health flags only genuinely required missing attributes per existing business rules and never penalizes optional fields.
3. Top-moving, slow-moving, and non-moving views accurately classify products over the chosen period.

**Acceptance Scenarios**:

1. **Given** a product catalog containing active, inactive, draft, and pending-approval items, **When** an authorized user views Product Summary, Status Distribution, and Pending Approval lists, **Then** the counts and product records match the authoritative product lifecycle and approval workflow.
2. **Given** a valid active product whose optional SKU, barcode, image, price, or tax fields are not required by existing catalog rules, **When** viewing Catalog Health and Missing Data, **Then** the product is not flagged as incomplete for those optional fields, whereas products missing mandatory attributes per existing rules are flagged accurately.
3. **Given** a defined reporting period and authorized branch or warehouse filters, **When** viewing Top-Moving, Slow-Moving, and Non-Moving products, **Then** products are ranked and filtered accurately by posted movement/sales activity, and selecting a product opens its detailed operational summary.

---

### User Story 5 - Purchasing Pipeline, Receiving Operations & Supplier Variance Visibility (Priority: P2)

As a Purchasing Manager and Warehouse Receiving Supervisor, I need Purchasing and Receiving Dashboard tabs covering order lifecycles, pending approvals, awaiting deliveries, partial receipts, overdue orders, pending and historical receipts, inspection statuses, quantity and price discrepancies, supplier performance, and delivery lead times—strictly in read-only mode—so that I can track inbound supply chain execution and resolve vendor discrepancies without modifying operational records.

**Why this priority**: Procurement delays, partial deliveries, damaged receipts, and supplier price variances directly affect stock availability and cost control across branches and warehouses.

**Independent Test**: Can be tested with purchase orders across draft/pending approval, approved awaiting delivery, partially received, overdue, and cancelled states, alongside receipts containing accepted, rejected, damaged, unit-converted, and price-variance lines, verifying that:
1. Remaining quantities (`Ordered - Received`) and financial totals with currency are accurate.
2. Receiving views distinctly present ordered, received, accepted, rejected, damaged, and remaining quantities and honor existing unit conversions and variance rules.
3. No dashboard view triggers stock posting or alters purchasing or receiving records.

**Acceptance Scenarios**:

1. **Given** purchase orders across pending approval, approved awaiting delivery, partially received, and overdue states, **When** an authorized user views the Purchasing Dashboard, **Then** each order includes its PO number, supplier, destination warehouse, order date, expected delivery date, approval status, receiving status, ordered quantity, received quantity, remaining quantity, financial totals, currency, and last activity timestamp.
2. **Given** a partially received purchase order of 100 units where 60 units have been received, **When** viewing Partially Received Orders, **Then** ordered quantity is 100, received quantity is 60, and remaining quantity is 40, respecting the existing purchase order lifecycle.
3. **Given** a purchase receipt processed in an alternate approved purchasing unit and inspected with accepted, rejected, and damaged sub-quantities, **When** viewing Receiving Summary, Inspection Status, or Discrepancies, **Then** quantities reflect the approved existing unit conversion and clearly separate ordered, received, accepted, rejected, damaged, and remaining quantities alongside any purchase price variances.
4. **Given** any Purchasing or Receiving dashboard view, **When** a user inspects pending receipts, discrepancies, or supplier variances, **Then** the dashboard operates strictly read-only and never posts inventory movements or modifies purchasing records.

---

### User Story 6 - POS Operations, Register Sessions & Independent Employee Shift Monitoring (Priority: P2)

As a Retail Operations Manager and POS Supervisor, I need POS and Employee Shifts Dashboard tabs that monitor terminal status, register sessions, active and awaiting-closure sessions, sales, payment method distributions, refunds, cash reconciliation discrepancies, and employee shift schedules, attendance, and exceptions—strictly keeping POS Terminals, Register Sessions, and Employee Shifts as separate operational concepts—so that store oversight reflects real floor operations and accurate cash accountability.

**Why this priority**: Conflating devices, cash drawers, and staff shifts causes operational blind spots and cash reconciliation errors; separating them mirrors how retail stores actually operate.

**Independent Test**: Can be tested with scenarios where (a) a terminal is active while no register session is open, (b) a register session spans multiple employee shifts via handover, and (c) a closed register session includes opening float, cash sales, cash refunds, cash paid in, cash paid out, and adjustments, verifying that:
1. Terminal status, register session status, and employee shift status are reported independently without inferring one from another.
2. Cash variance equals `Actual Closing Cash - Expected Closing Cash`, accounting for all cash drawer movements rather than sales totals alone.
3. Terminal online/offline status is shown only when reliable connectivity tracking exists.

**Acceptance Scenarios**:

1. **Given** an active POS terminal that currently has no open register session, **When** an authorized supervisor views POS Terminals and Active Sessions, **Then** the terminal appears with its active terminal status while not appearing as an active register session.
2. **Given** an employee shift that begins or hands over independently of when the cash register session opened or closed, **When** viewing POS Register Sessions and Employee Shifts, **Then** each entity preserves its own independent lifecycle, status, timestamps, terminal, branch, assigned warehouse, and assigned employee.
3. **Given** a register session with opening float of 500, cash sales of 1,200, cash refunds of 100, cash paid in of 50, cash paid out of 150, and actual counted closing cash of 1,480, **When** viewing Cash Variances or Shift Reconciliation, **Then** expected closing cash is 1,500 and cash variance is -20 (shortage), reflecting all configured cash drawer movements rather than sales totals alone.
4. **Given** a terminal without recorded heartbeat or connection-status telemetry in the operational system, **When** viewing POS Terminals, **Then** the dashboard does not fabricate an online/offline connectivity indicator.
5. **Given** a user with POS session visibility who lacks cash-variance or sales-value permissions, **When** viewing POS summaries, **Then** sensitive sales totals, refund amounts, and cash discrepancies are withheld.

---

### User Story 7 - Stock Count Progress, Discrepancies, Operational Restrictions & Warehouse Transfer Pipeline (Priority: P2)

As an Inventory Controller and Logistics Coordinator, I need Stock Count and Warehouse Transfers Dashboard tabs showing active, planned, awaiting-review, and awaiting-approval counts, count progress, variances, recounts, active operational restrictions, and the full warehouse transfer pipeline from request to receipt and exceptions—so that physical inventory audits and inter-warehouse stock movements are tracked accurately without distorting official stock balances.

**Why this priority**: In-progress stock counts, unapproved count adjustments, and in-transit warehouse transfers are the primary causes of phantom stock and blocked store operations if calculated or scoped incorrectly.

**Independent Test**: Can be tested with (a) an active count session on Warehouse W1 featuring multi-round recounts and active operational locks while Warehouse W2 in Branch B2 remains unlocked, and (b) a dispatched in-transit transfer of 40 units from Warehouse W1 to Warehouse W2 with partial receipt of 15 units, verifying that:
1. Count progress is computed from distinct eligible items using the latest valid recount result, not total entry attempts.
2. Unapproved stock count variances do not alter official stock balances.
3. Operational restriction visibility indicates only the affected warehouse/branch scope and never implies unrelated branches are locked.
4. Dispatched and unreceived transfer quantities are not counted as received inventory at the destination warehouse.

**Acceptance Scenarios**:

1. **Given** a stock count session covering 100 distinct eligible items where 25 items underwent a Round 2 recount (resulting in 125 raw entry submissions across Round 1 and Round 2, with 80 distinct items completed), **When** viewing Count Progress and Details, **Then** progress reports 80 of 100 eligible items completed using the latest valid recount results per item, alongside shortage, surplus, variance, approval, and recount statuses.
2. **Given** a stock count session with variances in awaiting-review or awaiting-approval status, **When** inspecting official inventory balances, **Then** unapproved count discrepancies are visible only in Stock Count views and do not alter official on-hand or available inventory figures.
3. **Given** an active stock count lock scoped to Warehouse W1 in Branch B1, **When** viewing operational restrictions across the company, **Then** the dashboard reports restrictions only for Warehouse W1 and its associated POS/warehouse scope, keeping Branch B2 and other unaffected warehouses shown as unrestricted.
4. **Given** a warehouse transfer of 40 units dispatched from Warehouse W1 to Warehouse W2 where 15 units have been received and 25 remain in transit, **When** viewing Transfer Pipeline and Destination Inventory, **Then** the transfer reports 40 requested, 40 dispatched, 15 received, and 25 remaining, and the 25 in-transit units are not counted as received stock in Warehouse W2.

---

### User Story 8 - Actionable Notifications & Live Dashboard Refresh (Priority: P3)

As a Store Manager, Warehouse Supervisor, or Operations Lead, I need a Dashboard Notifications center backed by the existing notification system—allowing me to view unread and critical alerts, mark notifications as read, and acknowledge alerts I am authorized to handle—along with automatic live dashboard refreshes when relevant operational events occur, so that I stay informed in real time without manual page reloads or exposure to other employees' private notifications.

**Why this priority**: Real-time awareness and closed-loop notification handling accelerate response to stockouts, overdue orders, and cash variances once core dashboard views are established.

**Independent Test**: Can be tested by triggering operational events (such as a stock balance change, purchase order approval, register session close, or new targeted notification) while two users with different scopes and tabs open observe the dashboard, verifying that:
1. Only users whose visible tab and authorization scope match the event trigger a debounced, targeted refresh of the affected data view.
2. Irrelevant events do not refresh unrelated tabs or reload the entire dashboard.
3. Users can only view, mark as read, or acknowledge notifications belonging to their recipient identity, authorized group/permission target, and accessible scope.

**Acceptance Scenarios**:

1. **Given** an authenticated user viewing the Notifications tab, **When** they list all, unread, or critical notifications, **Then** the system returns only notifications addressed to that employee or targeted to their authorized permissions and accessible branch scope.
2. **Given** Notification N1 belonging exclusively to Employee A, **When** Employee B (without elevated cross-user notification permission) attempts to read, mark as read, or acknowledge Notification N1, **Then** the system denies the action with a forbidden response.
3. **Given** an authorized user viewing the Inventory tab while a stock balance changes in an accessible warehouse, **When** the live change signal arrives, **Then** the dashboard debounces rapid bursts, refreshes only the affected Inventory views, and fetches authoritative updated figures without reloading the entire dashboard or exposing sensitive record details to unauthorized users.
4. **Given** a temporary network interruption or expired authentication session during live monitoring, **When** connectivity restores or the session expires, **Then** active subscriptions are either cleanly re-established for authenticated sessions or terminated/cleaned up when unauthenticated or when switching away from tabs.

---

### User Story 9 - Cross-Functional Business Analytics & Audited Data Exports (Priority: P3)

As a Financial Controller, Executive, or Category Analyst, I need a Business Analytics tab delivering inventory, purchasing, sales, cash variance, stock count, and transfer performance trends, plus the ability to export permitted dashboard reports and lists to CSV, Excel, or supported PDF formats, so that I can perform historical trend analysis and share compliant reports while respecting currency rules, financial permissions, and audit trails.

**Why this priority**: Historical trend analytics and compliant self-service exports unlock strategic decision-making and external reporting after real-time operational views and security boundaries are in place.

**Independent Test**: Can be tested by querying analytics across multi-currency or multi-branch histories and initiating CSV/Excel/PDF exports under both full-access and restricted-permission accounts, verifying that:
1. Multi-currency analytics never sum distinct currencies without applying the existing currency conversion policy.
2. Financial analytics are denied unless the user holds explicit financial analytics permission.
3. Exports respect active filters, omit columns the user cannot view, include generation timestamp and currency metadata, and create an audit record.

**Acceptance Scenarios**:

1. **Given** an authorized analyst with financial analytics permission querying historical inventory valuation trends, inventory turnover, days of inventory coverage, dead stock, stock accuracy, supplier reliability, receiving lead time, purchase price variance, sales by branch/terminal/employee, refund rate, payment mix, cash variance trends, stock count trends, or transfer lead time, **When** the analytics view loads, **Then** historical metrics adhere to existing accounting, timezone, and currency conversion rules and are clearly distinguished from live operational snapshots.
2. **Given** transactions recorded in two different currencies, **When** generating company-wide financial analytics or export summaries, **Then** the system applies the existing currency conversion policy or reports separate per-currency totals rather than adding raw numbers from different currencies together.
3. **Given** an authorized user with export permission and inventory balances permission (but without valuation permission) requesting an Inventory Balances export in CSV or Excel, **When** the export is generated, **Then** it applies the exact active branch/warehouse/date filters, excludes valuation and unauthorized sensitive fields, includes the generation timestamp and currency context, provides a secure short-lived download (and status check if processed asynchronously), and logs the export request (and download where supported) in the audit trail.
4. **Given** a user who lacks export permission or lacks permission for the target dataset, **When** they attempt to generate or download an export, **Then** the system denies the request and records no unauthorized data release.

---

### Edge Cases

- **Filter Scope Tampering**: What happens when a branch-restricted or warehouse-restricted user manually passes an unauthorized branch or warehouse identifier, or selects a warehouse that does not belong to the chosen branch? The system validates assignments and branch-warehouse relationships and rejects the out-of-scope or mismatched request with an authorization or validation error.
- **Double-Subtraction Prevention on Available Stock**: What happens when damaged or quarantined units are stored in separate restricted balance rows versus included in total physical stock? The system uses the existing stock balance structure so restricted/quarantined stock is never subtracted twice when computing freely available stock.
- **Negative Stock Anomalies**: What happens when an item has a negative balance due to historical overrides or operational errors? The system never coerces negative stock to zero or auto-adjusts balances; it reports the exact anomaly in Inventory Integrity Alerts for resolution via the existing correction workflow.
- **Mixed Currencies Without Valid Conversion**: What happens when purchase orders, sales, or valuations span multiple currencies and no valid conversion rate is configured for a period? The system never sums amounts across currencies blindly; it enforces the existing currency conversion policy or reports an explicit unconvertible/per-currency breakdown per policy.
- **Cancelled and Partially Received Purchase Orders**: What happens when a purchase order is cancelled or partially received? Cancelled orders contribute zero incoming stock; partially received orders contribute only `Ordered - Received` remaining quantity while preserving accurate status.
- **In-Transit Dispatched Transfers**: What happens when stock is dispatched from Source Warehouse W1 to Destination Warehouse W2 but not yet received? The dispatched quantity is reported in Transfers In-Transit and never counted as available or on-hand inventory at Destination Warehouse W2.
- **Unapproved Stock Count Variances and Multi-Round Recounts**: What happens when a count session has completed Round 1 and Round 2 entries but is not yet approved? Count progress counts distinct eligible items using the latest valid recount result, while official inventory balances exclude unapproved adjustments.
- **Single-Warehouse Stock Count Locks**: What happens when only Warehouse W1 is under an active stock count operational lock? Only Warehouse W1 and its mapped terminals/operations show active restrictions; unaffected warehouses and other branches remain unrestricted.
- **POS Terminal vs. Register Session vs. Employee Shift Divergence**: What happens when a terminal is configured/open without an active register session, or when multiple employee shifts occur within one register session, or when device heartbeat data is absent? Each entity reports its own status independently, and connectivity state is omitted or marked unavailable rather than guessed.
- **Optional Product Fields in Catalog Health**: What happens when existing catalog rules do not mandate a barcode, image, secondary SKU, or optional price/tax attribute for certain product types? Catalog health does not classify those permitted optional fields as missing data.
- **Cross-Employee Notification Access**: What happens when an employee attempts to view, mark as read, or acknowledge another employee's personal notification? The system enforces recipient ownership, group/permission targeting, and scope checks, rejecting unauthorized access.
- **Invalid Inputs, Empty Datasets, and Session Expiry**: What happens when a user submits malformed identifiers, inverted date ranges (`date_from > date_to`), unsupported sort fields, excessive page sizes, views an empty dataset, or loses authentication while live updates are active? Invalid inputs are rejected cleanly, empty datasets return valid empty summaries/lists without division-by-zero errors, and expired sessions terminate live updates and require re-authentication.
- **Partial Permissions During Export**: What happens when a user holds general export permission and tab access permission, but lacks permission for specific sensitive columns (such as unit cost, valuation, or employee cash variance)? Those restricted columns are excluded from the exported file or the restricted export scope is rejected cleanly.

## Requirements *(mandatory)*

### Functional Requirements

#### Scope, Filtering, Validation & Read-Only Integrity

- **FR-001**: System MUST operate in a single-company operational scope resolved exclusively from the authenticated user's authorized context, never accepting a user-supplied company identifier as proof of access.
- **FR-002**: System MUST support consistent filtering across applicable dashboard views—including `branch`, `warehouse`, `date_from`, `date_to`, `search`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`—while enforcing maximum date-range and pagination limits.
- **FR-003**: System MUST validate all filter and route inputs, rejecting malformed identifiers, invalid or inverted date ranges, unsupported status values, and unsupported sort fields with clear validation errors.
- **FR-004**: System MUST validate that any selected warehouse belongs to an accessible branch and conforms to the existing branch-warehouse relationship model before returning filtered data.
- **FR-005**: System MUST support a tabbed single-dashboard experience covering Overview, Products, Inventory, Purchasing, Receiving, POS, Employee Shifts, Stock Count, Warehouse Transfers, Notifications, and Analytics, plus compliant data exports.
- **FR-006**: System MUST reuse the existing operational data structures, views, calculations, and business rules as the sole source of truth, without creating duplicate operational records or duplicate business calculation logic.
- **FR-007**: Read-only dashboard views MUST NOT modify operational stock balances, purchase orders, receipts, POS sessions, employee shifts, stock counts, or warehouse transfers.

#### Authentication, Granular Role Permissions, Scope Isolation & UI Permission Metadata

- **FR-008**: Every dashboard capability MUST require an authenticated user session; unauthenticated requests MUST be rejected.
- **FR-009**: System MUST inspect existing permissions before adding any missing dashboard permissions, reusing matching existing permissions without creating duplicates and assigning new permissions to roles only in alignment with the existing authorization model and audit trail.
- **FR-010**: System MUST enforce granular permission checks across all dashboard modules and sensitive metrics—covering core dashboard access (general access, overview, KPIs, attention alerts, activity, filters, export, layout customization) as well as domain and sensitive metric permissions across Products, Inventory (including valuation and integrity), Purchasing (including approvals, supplier performance, and price variance), Receiving, POS (including terminals, sessions, sales, payments, refunds, and cash variance), Shifts (including schedules, attendance, exceptions, and reconciliation), Stock Count (including progress, variances, recounts, and approvals), Transfers, Notifications (view, read, acknowledge), and Analytics (including financial analytics).
- **FR-011**: System MUST NOT grant access to sensitive operational or financial metrics (such as inventory valuation, POS sales totals, cash reconciliation discrepancies, or financial analytics) solely because a user holds general dashboard view access.
- **FR-012**: System MUST enforce the user's authorized organizational data scope (company-wide, branch-specific, or warehouse-specific) on every request, preventing users from expanding their data scope via filter parameters.
- **FR-013**: System MUST supply effective permission metadata for the user interface so unauthorized tabs, KPI cards, list columns, drill-down links, and export controls can be hidden, while independently re-validating every permission on every data request regardless of screen state.
- **FR-014**: Error responses MUST NOT expose internal system errors, technical diagnostics, credentials, sensitive employee personal data, or unauthorized business records.
- **FR-015**: Every dashboard capability MUST have an explicit permission rule, authorized data-scope rule, and data-access policy mapping before release.

#### Executive Overview, KPIs & Operational Attention Alerts

- **FR-016**: Overview Summary and KPI views MUST deliver unified company-wide (and filter-scoped) metrics across Products (total, active, inactive, draft, awaiting approval), Inventory (total on-hand, available, reserved, low-stock count, out-of-stock count, stock valuation, incoming stock), Purchasing (total orders, pending approval, approved awaiting delivery, partially received, overdue), POS (open terminals, active register sessions, active employee shifts, sessions awaiting closure, cash reconciliation discrepancies), and Stock Counts (active counts, pending review, awaiting approval, items with variances, recounts required).
- **FR-017**: Overview Attention MUST surface prioritized actionable operational alerts—covering critical low stock, out-of-stock products, overdue purchase orders, receiving discrepancies, POS sessions awaiting closure, cash reconciliation discrepancies, overdue stock counts, count variances requiring approval, and transfer exceptions—each containing alert identifier, type, severity, title, description, related entity type and identifier, branch/warehouse context where applicable, creation timestamp, navigation target, and required permission.
- **FR-018**: Overview Attention MUST withhold any alert whose underlying related resource or metric the current user is not authorized to view.
- **FR-019**: Overview Activity and Trends views MUST present recent operational activities and comparative trend metrics filtered by the user's authorized scope and selected parameters.

#### Products Dashboard

- **FR-020**: Products Dashboard MUST provide summary metrics, status distributions, pending product approvals, and per-product operational detail views aligned with existing product approval and status rules.
- **FR-021**: Products Catalog Health and Missing Data views MUST evaluate completeness strictly against mandatory business rules and MUST NOT classify optional SKU, barcode, image, price, or tax attributes as missing when existing rules treat them as optional.
- **FR-022**: Products Movement views MUST surface top-moving, slow-moving, and non-moving products over a defined reporting period within the user's authorized branch and warehouse scope.

#### Inventory Dashboard & Stock Calculation Integrity

- **FR-023**: Inventory Dashboard MUST provide summary metrics, per-product stock balances, low-stock items, out-of-stock items, stock valuation, expected incoming stock, reserved quantities, damaged/quarantined stock, movement history, warehouse distribution, storage-location distribution, slow-moving stock, and integrity alerts.
- **FR-024**: Available quantity MUST follow the existing stock balance, reservation, and restriction rules (`Available = On Hand - Reserved - Restricted` conceptually) without subtracting damaged, quarantined, or otherwise restricted balances twice.
- **FR-025**: Low-stock identification MUST evaluate available quantity against the effective reorder threshold, applying item-level or warehouse-level overrides when configured and falling back to company-level defaults otherwise.
- **FR-026**: Out-of-stock identification MUST return items whose available quantity equals zero according to the authoritative stock calculation.
- **FR-027**: Expected incoming inventory MUST include only unreceived quantities from eligible approved purchase orders, excluding cancelled purchase orders, already received quantities, and ineligible states, and MUST NOT be counted as on-hand stock.
- **FR-028**: Stock valuation MUST use the existing inventory costing method and MUST NEVER calculate inventory value using selling price; Inventory Integrity MUST detect and report negative stock or balance inconsistencies for investigation without silently accepting or automatically altering stock balances.

#### Purchasing & Receiving Dashboards

- **FR-029**: Purchasing Dashboard MUST provide summary metrics, full purchase order lists, pending-approval orders, approved awaiting-delivery orders, partially received orders, overdue orders, supplier performance, purchase price variances, and delivery lead times.
- **FR-030**: Purchase order views MUST display PO number, supplier, destination warehouse, order date, expected delivery date, approval status, receiving status, ordered quantity, received quantity, remaining quantity, financial totals, currency, and last activity, adhering to existing lifecycle and approval rules.
- **FR-031**: Receiving Dashboard MUST provide summary metrics, expected/pending receipts, completed receiving history, quantity and price discrepancies, inspection status, and supplier receiving variances.
- **FR-032**: Receiving views MUST clearly distinguish ordered, received, accepted, rejected, damaged, and remaining quantities, apply approved existing unit conversions when receipts occur in alternate units, and apply existing purchase price variance rules.

#### POS Operations & Employee Shifts Dashboards

- **FR-033**: POS Dashboard MUST provide operational summary, terminal statuses, register session statuses, active open sessions, sessions awaiting closure, sales summary, payment method distribution, refund summary, and cash reconciliation discrepancies.
- **FR-034**: Employee Shifts Dashboard MUST provide shift KPIs, active shifts, upcoming scheduled shifts, completed shifts, shift exceptions, attendance summaries, and shift reconciliation summaries.
- **FR-035**: System MUST strictly separate POS Terminals, Register Sessions, and Employee Shifts as independent entities—never assuming an open terminal has an active register session or equating shift and register session lifecycles—and MUST report terminal online/offline connectivity only when reliable heartbeat or connection telemetry is recorded by the existing system.
- **FR-036**: Cash variance calculations MUST use the existing reconciliation model (`Actual Closing Cash - Expected Closing Cash`), accounting for opening cash, cash sales, cash refunds, cash paid in, cash paid out, and all other configured cash drawer movements rather than sales totals alone.

#### Stock Count & Warehouse Transfers Dashboards

- **FR-037**: Stock Count Dashboard MUST provide summary metrics, active counts, planned counts, counts awaiting review, counts awaiting approval, count variances, items requiring recount, and individual count details (reference, scope, branch, warehouse, status, start/end times, assigned employees, total/completed/pending eligible items, variance count, shortage/surplus quantities, approval status, recount status, and related operational restrictions).
- **FR-038**: Stock count progress MUST be calculated using distinct eligible items and the latest valid recount result per item rather than raw entry attempts, and unapproved stock count adjustments MUST NOT affect official inventory figures.
- **FR-039**: Stock count operational restriction visibility MUST reuse existing count restriction logic and accurately reflect only affected warehouses, branches, POS sessions, or inventory operations without falsely marking unrelated company branches as locked.
- **FR-040**: Warehouse Transfers Dashboard MUST provide summary metrics, pending requests, awaiting-approval transfers, transfers being prepared, in-transit dispatched transfers, partially received transfers, transfer exceptions, and transfer history (including reference, source/destination warehouses, request/expected arrival dates, status, requested/dispatched/received/remaining quantities, approval info, and last activity), ensuring dispatched transfers are never counted as received destination inventory.

#### Notifications & Live Automatic Updates

- **FR-041**: Notifications Dashboard MUST use the existing notification system as source of truth to provide summary counts, accessible notifications, unread notifications, critical notifications, notification details, mark-as-read, acknowledge, and mark-all-accessible-as-read capabilities—reusing existing notification actions where already implemented.
- **FR-042**: Notification access and actions MUST validate recipient ownership, group or role targeting, notification permissions, and related resource access so no user can read, acknowledge, or modify another employee's notification without explicit permission.
- **FR-043**: Live dashboard updates MUST observe operational change events for visible dashboard tabs only, enforce access policies before exposing updates, debounce repeated events, prevent duplicate subscriptions, clean up inactive subscriptions, handle reconnects and expired sessions safely, and refresh authoritative data through targeted invalidation without reloading the entire dashboard or creating a separate caching/messaging store.

#### Analytics, Exports & Audit Logging

- **FR-044**: Analytics Dashboard MUST provide historical reporting for inventory valuation trends, inventory turnover, days of inventory coverage, dead stock analysis, stock accuracy, supplier reliability, receiving lead time, purchase price variance, sales by branch, sales by terminal, sales by employee, refund rate, payment mix, cash variance trends, stock count trends, and transfer lead time.
- **FR-045**: Analytics calculations MUST follow existing accounting and business definitions, respect project timezone conventions and date ranges, distinguish historical reports from real-time operational figures, apply the existing currency conversion policy when combining multi-currency figures, and gate financial metrics behind explicit financial analytics permission.
- **FR-046**: Data Export capabilities MUST support CSV, Excel, and PDF (where supported by existing infrastructure), require both export permission and underlying resource permissions, enforce branch/warehouse scope and active filters, exclude unauthorized columns or sensitive employee/financial fields, include generation timestamp and currency metadata, and provide secure short-lived downloads (with status checks if asynchronous) without introducing unnecessary export tracking records when existing mechanisms suffice.
- **FR-047**: System MUST record security and sensitive dashboard operations—including export requests, export downloads where supported, notification acknowledgements, permission changes, and administrative dashboard configuration changes—using the existing audit log without logging credentials, access tokens, or unnecessary personal data, and without generating excessive audit noise on routine read-only views.
- **FR-048**: All dashboard data summaries and detailed lists MUST return paginated results efficiently using authoritative data sources without loading unbounded raw datasets into user sessions.

### Key Entities

- **Company**: Single authoritative organization context resolved from the authenticated user's profile and assignments; root boundary for all operational data.
- **Branch & Store**: Organizational locations within the company used for branch-level filtering, POS operations, and data-scope boundaries; branches map to one or more stores and warehouses according to existing assignment rules.
- **Warehouse & Storage Location**: Physical inventory facilities (`Warehouse`), internal zones, and bin/shelf locations (`Storage Location`) linked to branches and used for stock balances, transfers, receiving, and count scoping.
- **Product & Product Variant**: Master catalog entries and sellable/stockable variants carrying lifecycle status, approval state, category/brand attributes, and mandatory versus optional catalog completeness rules.
- **Inventory Item & Reorder Policy**: Trackable stock item linked to product/variant with costing metadata and effective reorder thresholds (company-level defaults and item/warehouse-level overrides).
- **Stock Balance & Stock Movement**: Authoritative per-warehouse/location/batch/status quantities (`on-hand`, `reserved`, `available`, `damaged`/`quarantined`) and immutable ledger movements explaining historical stock changes.
- **Stock Reservation**: Committed inventory allocations held against open orders or fulfillment workflows, excluded from freely available stock.
- **Supplier**: Vendor master record associated with purchase orders, receipts, delivery lead times, price variances, and reliability metrics.
- **Purchase Order & Purchase Receipt**: Inbound procurement orders (approval state, receiving state, ordered/received/remaining quantities, expected delivery date, currency, totals) and physical receiving records (inspection outcomes, accepted/rejected/damaged/unit-converted quantities, price variances).
- **POS Terminal**: Physical or logical point-of-sale device assigned to a branch/store and warehouse, with its own terminal lifecycle status independent of register sessions.
- **Register Session & Cash Movement**: Cash drawer operating session tracking opening float, cash sales, cash refunds, cash paid in/out, adjustments, expected closing cash, actual closing cash, closure state, and cash reconciliation variance.
- **Employee Shift**: Employee working period on a store/terminal with its own schedule, attendance, handover, sales/returns counters, and lifecycle independent of register sessions.
- **Sales & Refund Records**: Completed POS/sales transactions, payment method breakdowns, and processed refunds feeding POS summaries, product movement, and analytics.
- **Stock Count Session, Variance, Recount & Operational Lock**: Physical counting cycle tracking scope, eligible items, multi-round recount entries, discrepancies (shortage/surplus/value), approval tiers, and active warehouse/POS operational locks.
- **Warehouse Transfer & Transfer Exception**: Inter-warehouse movement lifecycle (`pending`, `awaiting approval`, `preparing`, `in-transit`, `partially received`, `completed`, `exception`) tracking requested, dispatched, received, and remaining quantities.
- **Notification**: Existing operational/user alert record carrying bilingual content, recipient or permission target, severity/event type, related entity reference, read status, and acknowledgement capability.
- **Role, Permission & Assignment Scope**: Existing role-based access definitions mapping granular dashboard capabilities to roles, user overrides, and organizational data scopes (company, branch, warehouse).
- **Audit Record**: Existing security and operational audit trail capturing sensitive actions (exports, acknowledgements, permission updates) with actor, action, resource, scope, correlation identifier, timestamp, and outcome.
- **Data Export**: Authorized export output in CSV, Excel, or supported PDF format bound to user scope, active filters, generation timestamp, and currency metadata.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 95% of Overview summary requests return complete authorized metrics in under 1 second under normal company workloads.
- **SC-002**: 95% of standard filtered operational dashboard requests return results in under 1.5 seconds.
- **SC-003**: 95% of paginated detailed operational lists return results in under 2 seconds.
- **SC-004**: 100% of dashboard views, attention alerts, live updates, and data exports enforce authentication, granular permissions, and organizational scope with zero unauthorized data exposure across test scenarios.
- **SC-005**: 100% of reported inventory availability, stock valuation, incoming stock, purchasing remaining quantities, receiving variances, cash variances, stock count progress, and in-transit transfer quantities match their authoritative operational sources with zero duplicate-calculation discrepancies.
- **SC-006**: 100% of POS and Shift views preserve strict separation between terminals, register sessions, and employee shifts, accurately reflecting independent lifecycles and full cash drawer movements.
- **SC-007**: Active dashboard tabs automatically reflect relevant operational changes via live updates without full-dashboard reloads, duplicate update requests, or cross-scope leakage, while ignoring unrelated events.
- **SC-008**: 100% of export requests, export downloads (where supported), notification acknowledgements, and permission changes are recorded in the audit log without exposing credentials or unnecessary personal data.
- **SC-009**: Zero functional regressions across all existing operational modules (products, inventory, reservations, purchasing, receiving, POS, shifts, stock counts, transfers, notifications, and existing access controls).
- **SC-010**: Existing-system audit, source-to-metric mapping, and permission matrix are completed and approved before any permission or schema changes are applied.

## Assumptions

- **Single-Company Architecture**: The application serves a single company with multiple branches, stores, and warehouses; multi-tenant isolation across separate companies is explicitly out of scope, and company context is derived from the authenticated user's organization profile.
- **Authoritative Existing Modules**: All underlying operational records, costing policies, stock reservation rules, currency conversion rules, unit conversion rules, stock count lock rules, notification rules, and audit logging mechanisms already exist in the current system and remain the sole source of truth.
- **Incremental Permission Governance**: Existing matching permissions (such as general dashboard analytics access) will be reused, and only missing granular dashboard permissions will be introduced via an approved, idempotent, audited migration without granting all dashboard permissions to all employees by default.
- **Configurable Lookback Defaults**: Where slow-moving, non-moving, or dead-stock periods are not explicitly provided by existing settings or user date filters, standard operational lookback windows (such as 30, 60, or 90 days) will be used and documented alongside the analytics definitions.
- **Export Format Support**: CSV and Excel exports will be supported across permitted tabular and summary views, while PDF export will be supported wherever the existing document/export infrastructure supports it.
- **POS Device Connectivity**: Terminal online/offline connectivity indicators will be displayed only for terminals where the existing system reliably records heartbeat or connection status; otherwise connectivity status will not be fabricated.
- **Timezone & Currency Conventions**: All date filters, day boundaries, and reporting timestamps adhere to the project's established company timezone and currency conversion policies.
- **Phased Governance**: No schema or permission changes will occur until the existing-system audit, data-source mapping, and permission matrix are reviewed and approved during planning.
