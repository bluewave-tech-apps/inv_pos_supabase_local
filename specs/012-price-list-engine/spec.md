# Feature Specification: Price List Management Module & Centralized Pricing Engine

**Feature Branch**: `012-price-list-engine`  
**Created**: 2026-11-12  
**Status**: Draft  
**Input**: User description: "Price List Management Module and Centralized Pricing Engine: Centralized, configurable, auditable, secure, and high-performance pricing system integrated with product catalog, variants, units of measure, customer groups, branches, stores, POS terminals, POS checkout, sales orders, invoices, returns, sales channels, discount/tax calculations, and RBAC."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Price List Master Definition, Versioning & Immutable Publishing Lifecycle (Priority: P1)

As a Pricing Manager or Commercial Director, I need to create and manage commercial Price Lists (Retail, Wholesale, VIP Customer, Channel-specific, Promotional, Branch-specific, Store-specific), manage multiple versions over time, work on editable drafts, submit drafts for review, and publish versions that become historically immutable and effective from a specific timestamp, so that commercial selling prices can be planned in advance without corrupting past transactions or active sales.

**Why this priority**: Foundational core of the pricing domain. Without master price lists, version lifecycle states (`DRAFT`, `PUBLISHED`, `RETIRED`), and immutability guarantees, pricing changes cannot be audited, verified, or scheduled reliably.

**Independent Test**: Can be tested by creating a new Price List ("Wholesale 2026"), creating Version 1 as a Draft, adding price items, publishing it with an effective date, verifying it transitions to `PUBLISHED`, creating a Version 2 Draft by cloning Version 1, verifying that Version 1 remains completely unmodifiable, and retiring an obsolete version so it is excluded from future pricing lookups while remaining historically readable.

**Acceptance Scenarios**:

1. **Given** an authorized Pricing Manager, **When** they create a new Price List with a unique code, descriptive name, commercial type (e.g., `WHOLESALE`), currency, and manual override policy, **Then** the system creates the Price List in active status with an initial Draft version (Version 1).
2. **Given** a Draft price list version, **When** the Pricing Manager edits price items, adds quantity tiers, or updates effective dates, **Then** all modifications are persisted in draft state without affecting active sales or live POS terminals.
3. **Given** a Draft price list version ready for deployment, **When** an authorized user triggers the publication action and the draft passes all validation checks (valid currency, non-negative prices, no duplicate items), **Then** the version status transitions atomically to `PUBLISHED`, records the publisher identity and publication timestamp, becomes immediately effective for transactions matching its `effective_from` date, and locks all its price items and tiers against any further modification or deletion.
4. **Given** a Published price list version, **When** any user attempts to directly edit, add, or delete price items or quantity tiers on that published version, **Then** the system rejects the operation and requires creating a new Draft version (e.g., Version 2) to introduce price revisions.
5. **Given** an active Price List with a Published Version 1 (`effective_from: 2026-01-01`) and a newly Published Version 2 (`effective_from: 2026-06-01`), **When** pricing is evaluated for a sales transaction dated 2026-05-15, **Then** the system resolves against Version 1; **When** evaluated for a sales transaction dated 2026-06-15, **Then** the system resolves against Version 2 without modifying Version 1.
6. **Given** a Published price list version referenced by historical transactions, **When** an administrator attempts to delete the version, **Then** the system strictly forbids physical deletion and allows only transitioning the version or master list to retired/archived status.

---

### User Story 2 - Product & Variant Price Management with UOM Compatibility & Quantity Tiers (Priority: P1)

As a Pricing Specialist, I need to define base selling prices for Products, specify override selling prices for specific Product Variants, enforce valid Units of Measure (UOM), and configure volume-based quantity tiers (e.g., 1–9 units @ $100, 10–49 units @ $95, 50+ units @ $90) with non-overlapping ranges, so that tiered and wholesale pricing agreements are systematically enforced.

**Why this priority**: Core pricing accuracy. Ensures sales agents and cashiers automatically sell at the correct tier and UOM price without manual calculation errors.

**Independent Test**: Can be tested on a draft price list version by defining a Product base price of $100 (UOM: Piece), adding a Variant price of $120 for "Size XL", configuring quantity tiers for the base product, and verifying: (1) duplicate entries for the same Product/Variant/UOM are rejected; (2) invalid UOMs not associated with the product conversion rules are rejected; (3) overlapping quantity tiers are blocked; and (4) prices cannot be negative.

**Acceptance Scenarios**:

1. **Given** a Draft price list version, **When** a user adds a price for Product P1 in UOM "Piece" at $50.00, **Then** the system records the base product item price and validates that "Piece" is a valid UOM for Product P1.
2. **Given** a Product P1 with Variant V1 ("Red") and Variant V2 ("Blue"), **When** a user specifies an explicit price for Variant V1 at $55.00 but specifies no explicit price for Variant V2, **Then** the draft records the variant price for V1 while V2 relies on the base Product price if fallback is enabled.
3. **Given** an item price in a Draft version, **When** a user configures quantity tiers (Tier 1: Min 1, Max 10, Price $50; Tier 2: Min 10, Max 50, Price $45; Tier 3: Min 50, Max Unlimited, Price $40), **Then** the system validates that: minimum quantities are strictly positive, maximum quantities strictly exceed minimums, tier boundaries are contiguous and non-overlapping, and prices are non-negative.
4. **Given** a user attempting to add a second price definition for the same Product, Variant, and UOM in the same version, **When** they submit the form, **Then** the system rejects the duplicate item and prompts the user to edit the existing line instead.
5. **Given** a user attempting to set a unit price of -$5.00 or $0.00, **When** submitted, **Then** the system rejects negative prices unconditionally, and rejects $0.00 unless the system-level "allow zero price" policy is explicitly enabled with authorized supervisor approval.

---

### User Story 3 - Multi-Level Scope Assignments & Hierarchical Specificity Resolution (Priority: P1)

As a Commercial Operations Manager, I need to assign Price Lists to specific commercial scopes (Customer, Customer Group, POS Terminal, Retail Store, Operating Branch, Sales Channel, or Entire Company) with configurable priority levels and validity date ranges, so that targeted pricing agreements automatically apply to the right transactions without cross-channel ambiguity.

**Why this priority**: Enables multi-tier distribution and channel pricing. Directs high-priority agreements (e.g., specific customer contract) to supersede broader policies (e.g., general retail price list).

**Independent Test**: Can be tested by setting up: (1) Company Retail List (Specificity: 100); (2) Branch North List (Specificity: 300); (3) VIP Customer Group List (Specificity: 600); (4) Gold Customer C1 List (Specificity: 700). Verifying that transactions for Customer C1 receive List 4, other VIP members receive List 3, branch walk-ins receive List 2, and all other channels receive List 1.

**Acceptance Scenarios**:

1. **Given** an authorized user configuring assignments, **When** they assign a Price List to a target entity, **Then** the system requires selecting exactly one scope from: `COMPANY`, `SALES_CHANNEL`, `BRANCH`, `STORE`, `POS_TERMINAL`, `CUSTOMER_GROUP`, or `CUSTOMER`.
2. **Given** a non-company assignment, **When** submitted, **Then** the system validates that the target entity exists, is active, and matches the chosen scope (e.g., POS terminal belongs to the designated store and branch).
3. **Given** a company-wide assignment, **When** submitted, **Then** the system ensures no target entity ID is required and applies it as the baseline fallback scope.
4. **Given** two active assignments applicable to the same transaction context, **When** the pricing engine evaluates the context, **Then** it selects the assignment with the highest Specificity Rank:
   - `CUSTOMER` (Rank: 700)
   - `CUSTOMER_GROUP` (Rank: 600)
   - `POS_TERMINAL` (Rank: 500)
   - `STORE` (Rank: 400)
   - `BRANCH` (Rank: 300)
   - `SALES_CHANNEL` (Rank: 200)
   - `COMPANY` (Rank: 100)
5. **Given** multiple assignments within the same specificity rank (e.g., two Customer Group assignments for a customer belonging to multiple groups), **When** evaluated, **Then** the engine selects the assignment with the higher Priority number.
6. **Given** two active assignments with the identical highest specificity rank and identical priority (e.g., two Customer Groups with priority 10), **When** evaluated, **Then** the engine refuses to guess or pick an arbitrary record, flags a pricing conflict (`CONFLICT`), and returns a structured diagnostic error.

---

### User Story 4 - Centralized Real-Time Pricing Engine with Deterministic Fallbacks & Snapshot Generation (Priority: P1)

As a Sales System (POS terminal, B2B order portal, Internal Sales clerk), I need to request authoritative pricing for any product, variant, UOM, and quantity within a verified business context (customer, branch, store, channel, terminal, timestamp) through a single centralized engine, receiving a deterministic price, source metadata, and complete pricing snapshot, so that client applications never calculate or manipulate authoritative sales prices.

**Why this priority**: The single source of truth for all selling prices across the enterprise. Eliminates discrepancies between POS counters, mobile apps, web storefronts, and accounting back-offices.

**Independent Test**: Can be tested by invoking the pricing engine with a sample context, verifying that: (1) the correct price list assignment is identified; (2) the latest published version effective at the transaction timestamp is selected; (3) exact variant price is applied if present; (4) base product price is applied as fallback if variant price is missing and fallback is enabled; (5) quantity tiers are evaluated; and (6) the response contains an immutable snapshot structure.

**Acceptance Scenarios**:

1. **Given** a sales line request with Product P1, Variant V1, Quantity 15, and Store S1 context, **When** the pricing engine resolves the request, **Then** it returns the resolved unit price, the selected Price List ID, Version ID, Item ID, applied Quantity Tier ID, Price Source (`VARIANT`, `PRODUCT_FALLBACK`, `DEFAULT_FALLBACK`), and currency.
2. **Given** a requested Product Variant that does NOT have an explicit price in the resolved Price List version, **When** `variant_fallback_to_product` is set to `TRUE`, **Then** the engine resolves the base Product price in that same version and marks the price source as `PRODUCT_FALLBACK`.
3. **Given** a requested Product Variant that does NOT have an explicit price, **When** `variant_fallback_to_product` is set to `FALSE`, **Then** the engine returns a `MISSING_PRICE` error and prevents price resolution.
4. **Given** a missing price on the primary resolved Price List, **When** the engine operates under default policy (`BLOCK_SALE`), **Then** the line resolution fails with `MISSING_PRICE` and does NOT search arbitrary random lists.
5. **Given** an enterprise policy configured with `FALLBACK_TO_DEFAULT`, **When** the specific assigned list lacks a price for the item, **Then** the engine falls back strictly to the designated Company Default Price List, logs a transparent warning in the pricing snapshot, and marks the source as `DEFAULT_FALLBACK`.
6. **Given** any resolved sales price, **When** returned to the calling client, **Then** the engine returns a complete pricing snapshot including base price, tier discount, tax-inclusive flag, exchange rate, and calculation timestamp for immediate storage on the transaction line.

---

### User Story 5 - POS Integration with Customer-Change Price Recalculation & Cashier Confirmation (Priority: P1)

As a POS Cashier, I need the POS sales screen to automatically fetch authoritative prices as products are scanned, dynamically adjust unit prices when quantities cross volume tiers, and display a clear confirmation dialog with line-by-line price comparisons whenever the customer is changed after items are already in the cart, so that customers always receive their entitled pricing without accidental price overwrites.

**Why this priority**: Essential checkout point. Cashiers frequently scan items for walk-in customers before scanning a loyalty card or VIP customer code; the system must seamlessly recalculate prices while ensuring full transparency and cashier awareness.

**Independent Test**: Can be tested by: (1) opening POS cart; (2) scanning Item A (Retail: $100); (3) selecting VIP Customer C1 (VIP Price: $85); (4) verifying that a confirmation modal appears displaying old price $100 vs new price $85; (5) confirming the dialog and verifying that cart lines and totals update; (6) testing the cancel action to verify prices remain unchanged; and (7) verifying checkout saves the pricing snapshot.

**Acceptance Scenarios**:

1. **Given** an active POS session, **When** a cashier scans a product barcode or adds an item to the cart, **Then** the POS client sends the terminal context to the centralized pricing engine, receives the authoritative price and tier details, and renders the line price.
2. **Given** an item with quantity tiers (1–4 units @ $20, 5+ units @ $16), **When** the cashier increases the cart quantity from 3 to 5, **Then** the POS cart automatically triggers tier re-evaluation, updates the unit price to $16, recalculates line taxes, and alerts the cashier to the applied volume tier.
3. **Given** a cart with existing items scanned under default walk-in customer pricing, **When** the cashier selects or scans a registered VIP Customer who has a higher-specificity Price List assignment, **Then** the POS system calculates the price difference for each line, presents a comparison dialog showing old prices, new prices, and net variance, and prompts the cashier for confirmation.
4. **Given** the customer change confirmation dialog, **When** the cashier clicks "Confirm Recalculation", **Then** all cart lines update to the new customer prices, snapshots are refreshed, and an audit event is registered; **When** the cashier clicks "Cancel", **Then** the customer assignment is aborted or existing cart prices are preserved according to store policy.
5. **Given** a cashier attempting to manually edit an item price, **When** the employee lacks the `products.pricing.override` permission or the active Price List forbids overrides, **Then** the price field is disabled and manual entry is blocked.
6. **Given** an authorized cashier with override permission, **When** they enter a manual price, **Then** the system requires a mandatory override reason, caps the price within authorized discount boundaries, marks the price source as `MANUAL`, and flags the line for supervisor audit.
7. **Given** a completed POS checkout, **When** the transaction is committed, **Then** the sales invoice and lines persist the exact price list ID, version ID, unit price snapshot, and pricing timestamp permanently.

---

### User Story 6 - Sales Orders, Invoicing & Historical Return Valuation Protection (Priority: P2)

As an Internal Sales Representative and Billing Specialist, I need Sales Quotations, Sales Orders, and Sales Invoices to capture and lock commercial pricing snapshots at confirmation time, and ensure that customer returns reference original historical sales prices rather than current prices, so that financial statements and customer refund amounts remain exact regardless of future price list revisions.

**Why this priority**: Commercial contracts and customer returns span weeks or months. Changing a price list tomorrow must never alter yesterday’s signed sales order, pending invoice, or refund calculation.

**Independent Test**: Can be tested by: (1) creating a Sales Order with Item A at $100 on Price List Version 1; (2) publishing Price List Version 2 with Item A increased to $130; (3) generating the Sales Invoice from the original order and verifying it bills at $100; (4) processing a sales return for the invoiced item and verifying the refund credit is calculated strictly at the original $100 snapshot.

**Acceptance Scenarios**:

1. **Given** an Internal Sales Representative drafting a Sales Order, **When** customer, channel, and order lines are added, **Then** the centralized pricing engine resolves prices and stores complete snapshot attributes on each sales order line.
2. **Given** a confirmed Sales Order, **When** a newer Price List version is published with updated prices, **Then** the confirmed Sales Order lines remain completely untouched at their original confirmed prices.
3. **Given** a Sales Invoice generated from a confirmed Sales Order, **When** the invoice is created, **Then** it inherits the commercial price snapshots from the order lines by default; recalculation is permitted only via an explicit, authorized repricing action.
4. **Given** a customer returning items previously purchased at $100 (from a historical transaction where current retail price is now $120), **When** the return clerk processes the sales return, **Then** the system references the original invoice line snapshot, evaluates refund valuation at $100, and prevents using current price lists for refund calculations.
5. **Given** an order or invoice return, **When** the clerk enters the return quantity, **Then** the system verifies that the returned quantity does not exceed the remaining un-returned quantity from the original transaction.

---

### User Story 7 - Pricing Simulation, Diagnostics & What-If Preview Tool (Priority: P2)

As a Pricing Analyst or Sales Manager, I need an interactive "What-If" pricing preview tool where I can simulate any combination of Product, Variant, Quantity, UOM, Customer, Customer Group, Branch, Store, POS Terminal, and Date/Time, and see a step-by-step diagnostic breakdown of how the engine selects the price list, evaluates versions, resolves fallbacks, and calculates taxes, so that pricing configurations can be thoroughly verified before deployment.

**Why this priority**: Prevents configuration errors and reduces customer disputes. Empowers pricing managers to verify complex multi-tier rules before publishing.

**Independent Test**: Can be tested by navigating to the Pricing Preview screen, entering test parameters, clicking "Simulate Resolution", and verifying that: (1) the selected Price List and Version are displayed with specificity rank and priority; (2) candidate assignments evaluated and rejected are detailed; (3) exact tier calculations are displayed; and (4) the preview runs the exact same production resolution service used by live transactions.

**Acceptance Scenarios**:

1. **Given** an authorized user on the Pricing Preview screen, **When** they select a product, quantity, customer, and branch context, **Then** the simulator displays: resolved unit price, selected price list code and name, specificity rank (e.g., 600 for Customer Group), priority number, effective version number, applied quantity tier, tax rate, and final line total.
2. **Given** a simulation where an assignment conflict exists (two candidate lists with identical top specificity and priority), **When** simulated, **Then** the tool displays a prominent Conflict Warning, lists the competing assignments, and explains how to resolve the tie.
3. **Given** a simulation where a Variant price is resolved via base Product fallback, **When** simulated, **Then** the tool explicitly highlights `Price Source: PRODUCT_FALLBACK` and displays the base product price rule.
4. **Given** a simulation testing future or past dates, **When** the user changes the simulation timestamp, **Then** the tool correctly identifies which version would have been effective at that specific moment in time.

---

### User Story 8 - Controlled Bulk Import, Validation & Export for Price Lists (Priority: P2)

As a Pricing Specialist, I need to export Price List items to standardized CSV/XLSX spreadsheets and import bulk price updates into Draft versions with pre-flight dry-run validation and row-level error reporting, so that large catalogs with thousands of items can be updated efficiently without corrupting database integrity.

**Why this priority**: Enterprise operational efficiency. Retailers and distributors manage thousands of SKUs and cannot afford to enter prices line-by-line.

**Independent Test**: Can be tested by exporting a Draft version with 500 items to CSV, modifying 50 prices, introducing 2 deliberate errors (invalid SKU, negative price), running import in dry-run mode, verifying: (1) the 2 errors are identified with line numbers and reasons; (2) no database changes occur; and (3) fixing the errors allows 100% clean atomic import into the draft version.

**Acceptance Scenarios**:

1. **Given** a Draft price list version, **When** a user clicks "Export Price List", **Then** the system generates a spreadsheet containing Product Code, Variant Code, SKU, Barcode, Product Name, UOM Code, Current Price, and Quantity Tier columns.
2. **Given** an uploaded spreadsheet for a Draft version, **When** the import workflow runs, **Then** it validates every row for: existing product/variant codes, UOM validity, non-negative price values, and absence of duplicate rows within the file.
3. **Given** an import file containing any invalid rows, **When** dry-run validation completes, **Then** the system displays a clear error table detailing the row number, product identifier, and error reason, and keeps the database draft version unchanged.
4. **Given** an import file where 100% of rows pass validation, **When** the user confirms the import, **Then** the system atomically updates the draft items in a single transaction and logs the import batch summary.
5. **Given** a Published or Retired price list version, **When** a user attempts to import prices, **Then** the system blocks the import action completely.

---

### User Story 9 - Separation of Duties, Price Change Approvals & Multi-Level Override Governance (Priority: P3)

As a Compliance Officer and System Administrator, I need a strict separation of duties between users who draft prices, users who approve draft price changes, and users who publish versions, coupled with auditable override approval thresholds for POS and Sales orders, so that unauthorized price modifications, fraudulent discounts, and margin erosion are systematically prevented.

**Why this priority**: Financial governance and internal controls. Prevents rogue price reductions and ensures compliance with enterprise commercial authority matrices.

**Independent Test**: Can be tested by: (1) having User A (Pricing Manager) submit a draft version for approval; (2) verifying User A cannot approve their own draft when approval policy is active; (3) having User B (Pricing Approver) review changes, view price diffs, and approve; (4) verifying User C (Authorized Publisher) publishes the version; and (5) verifying an unauthorized cashier override is rejected.

**Acceptance Scenarios**:

1. **Given** an enterprise policy requiring price change approval, **When** a Pricing Manager completes draft item edits, **Then** they can submit the version to `PENDING_APPROVAL` status with mandatory submission notes.
2. **Given** a version pending approval, **When** the user who submitted the draft attempts to approve it, **Then** the system enforces separation of duties and blocks self-approval.
3. **Given** an authorized Pricing Approver, **When** they review the draft, **Then** the system displays a side-by-side diff highlighting all price increases, price decreases, new products, and deleted items with percentage variations.
4. **Given** a draft version rejected by the approver, **When** rejected, **Then** the approver must provide a rejection reason, and the version reverts to `DRAFT` status for corrections.
5. **Given** a sales line in POS or Sales Order where the price is manually overridden, **When** the override exceeds the cashier’s authorized discount percentage (e.g., > 10%), **Then** the system requires a supervisor authorization code and records both the requesting cashier, the approving supervisor, the reason, and the old vs new price in the security audit log.

---

### User Story 10 - Purchasing & Stock Transfer Boundary Isolation with Cost-Based Selling Price Recommendations (Priority: P3)

As an Inventory Controller and Purchasing Officer, I need the system to strictly isolate selling Price Lists from supplier purchasing costs and internal stock transfer valuations, while providing an optional advisory tool that calculates suggested selling prices based on latest purchase cost or weighted average cost and target margins for draft review, so that warehouse stock valuations remain strictly cost-based and purchasing costs never distort retail selling lists automatically.

**Why this priority**: Accounting and inventory integrity. Purchasing and transfers operate strictly under cost principles (FIFO/WAC); treating a transfer or purchase order with selling prices creates false revenue and violates inventory valuation standards.

**Independent Test**: Can be tested by: (1) creating a Purchase Order and verifying it uses supplier purchasing pricing and costing, completely isolated from selling price lists; (2) creating an internal stock transfer between warehouses and verifying transfer value uses inventory unit cost, not retail selling price; and (3) running the Selling Price Advisor on a product with a $50 purchase cost and 40% margin, verifying it calculates a suggested $83.33 selling price into a Draft version without altering published prices.

**Acceptance Scenarios**:

1. **Given** a Purchase Order or Goods Receipt, **When** line costs are recorded, **Then** the system strictly reads from supplier pricing contracts and inventory costing tables, and never queries the selling Price List Engine.
2. **Given** an Internal Stock Transfer between branches or warehouses, **When** goods are picked, dispatched, and received, **Then** the system records stock movements using inventory valuation cost, strictly prohibits applying selling prices, and produces no sales revenue.
3. **Given** an optional transfer summary report displaying "Estimated Retail Value", **When** generated, **Then** the report explicitly labels the figure as an informational estimate and keeps ledger accounting balances strictly at inventory cost.
4. **Given** an authorized user generating cost-based price suggestions, **When** they select target products and specify a desired profit margin (e.g., Target Margin: $M = 30\%$, where $\text{Selling Price} = \frac{\text{Cost}}{1 - M}$), **Then** the system populates suggested prices into an editable Draft price list version for human review and never auto-publishes them to live channels.

---

## Edge Cases

- **Tied Assignment Conflicts**: When two or more active assignments share the highest specificity rank and the exact same priority (e.g., two Customer Groups with priority 10), the engine MUST return a structured `CONFLICT` status, log an audit event, and block resolution rather than picking an arbitrary database row or sorting by UUID.
- **Missing Variant Price with Fallback Disabled**: When a product variant is queried and has no specific price, and `variant_fallback_to_product` is `FALSE`, the engine MUST return `MISSING_PRICE` and block the line rather than checking other price lists.
- **Missing Product Price on All Lists**: When an item has no price on any applicable or default list and default policy is `BLOCK_SALE`, the POS and Sales Order systems must prohibit line confirmation and alert the user.
- **Offline POS Expiration (TTL)**: When a POS terminal operates offline, it may use locally cached published pricing snapshots only up to a configurable Time-To-Live (TTL); if the cache is older than the TTL, the POS must warn the cashier and restrict checkout of uncached items according to offline security policy.
- **Customer Change with Price Increase/Decrease**: When switching a POS cart customer results in mixed changes (some items increase, some decrease), the confirmation dialog must display itemized line variances, total old amount, total new amount, and net difference before the cashier commits.
- **Retroactive vs Future Effective Dates**: When a version is published with an `effective_from` date in the past, it applies to transactions occurring from that timestamp forward, but CANNOT retroactively alter already-confirmed historical transactions, closed invoices, or archived orders.
- **Quantity Tier Boundary Precision**: When quantity tier thresholds are configured with floating decimals (e.g., Min 1.0000, Max 10.0000), a quantity of exactly 10.0000 falls into the next tier (exclusive upper bound $[1.0000, 10.0000)$ and $[10.0000, \infty)$).
- **Unit of Measure Conversions in Tiers**: When quantity tiers are defined in base UOM (e.g., "Pieces") and a sale is made in "Box of 12", the engine MUST normalize the sales quantity to the pricing UOM before evaluating the tier boundary.
- **Currency Mismatch**: When a Price List version is defined in EUR and the sales order/POS terminal is operating in USD, the engine must validate currency compatibility; cross-currency auto-conversion must only occur if an explicit exchange-rate conversion policy is active, otherwise returning an `INVALID_CURRENCY` error.
- **Archiving a Price List with Active Assignments**: When an administrator attempts to archive a Price List that has active assignments currently in effect, the system must warn the user, list all active assignments, and require reassigning or deactivating the assignments first.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Price List Master & Version Management
- **FR-001**: System MUST provide unique code, name, description, commercial type, and manual override policy attributes for Price Lists.
- **FR-002**: System MUST support Price List Types including `RETAIL`, `WHOLESALE`, `CUSTOMER`, `CHANNEL`, `PROMOTION`, `BRANCH`, and `STORE`.
- **FR-003**: System MUST support versioning for Price Lists, with distinct statuses: `DRAFT`, `PUBLISHED`, and `RETIRED`.
- **FR-004**: System MUST allow cloning any existing version (Draft, Published, or Retired) into a new editable Draft version.
- **FR-005**: System MUST enforce that published versions are completely immutable; no price item, tier, or effective date can be updated or deleted post-publication.
- **FR-006**: System MUST enforce that published versions referenced by sales transactions can never be deleted from the database.
- **FR-007**: System MUST validate all draft items, UOMs, currencies, and tiers before allowing a draft version to be published.
- **FR-008**: System MUST support an atomic publication workflow that sets status to `PUBLISHED`, records publisher identity, and stamps `published_at`.

#### Price Items & Quantity Tiers
- **FR-009**: System MUST allow defining base prices at the Product level and override prices at the Product Variant level within the same version.
- **FR-010**: System MUST enforce that every price item references a valid Unit of Measure (UOM) applicable to the product or variant.
- **FR-011**: System MUST prevent duplicate active price items for the same Product, Variant, and UOM combination within the same version.
- **FR-012**: System MUST reject negative prices across all products, variants, and quantity tiers.
- **FR-013**: System MUST reject zero-price items unless explicitly permitted by an authorized system-level setting.
- **FR-014**: System MUST support defining volume-based quantity tiers per price item with non-overlapping ranges and exclusive upper bounds.
- **FR-015**: System MUST normalize transaction quantities to the pricing item UOM before evaluating quantity tiers.
- **FR-016**: System MUST use the base item price when a transaction quantity does not match any quantity tier.

#### Assignments & Hierarchical Specificity
- **FR-017**: System MUST support Price List assignments to scopes: `COMPANY`, `SALES_CHANNEL`, `BRANCH`, `STORE`, `POS_TERMINAL`, `CUSTOMER_GROUP`, and `CUSTOMER`.
- **FR-018**: System MUST enforce that company-level assignments have no target entity, while non-company assignments have exactly one valid target entity.
- **FR-019**: System MUST validate hierarchical relationships among context entities (e.g., POS terminal belongs to assigned store and branch).
- **FR-020**: System MUST support assignment validity date ranges (`valid_from`, `valid_to`), active status flags, and integer priorities.
- **FR-021**: System MUST resolve candidate assignments using strict Specificity Ranking: `CUSTOMER` (700) > `CUSTOMER_GROUP` (600) > `POS_TERMINAL` (500) > `STORE` (400) > `BRANCH` (300) > `SALES_CHANNEL` (200) > `COMPANY` (100).
- **FR-022**: System MUST break specificity ties using assignment priority (higher priority number wins).
- **FR-023**: System MUST detect and report a `CONFLICT` status when two or more top-ranked assignments share identical specificity and priority.

#### Centralized Pricing Engine & Fallbacks
- **FR-024**: System MUST provide a centralized backend pricing resolution service utilized by all sales channels (POS, Sales Orders, E-commerce, Invoices).
- **FR-025**: Centralized engine MUST validate transaction context (terminal, store, branch, channel, customer) server-side against database records.
- **FR-026**: Centralized engine MUST select the latest eligible published version where `effective_from <= transaction_timestamp`.
- **FR-027**: Centralized engine MUST prioritize exact Variant prices over base Product prices within the selected version.
- **FR-028**: Centralized engine MUST evaluate `variant_fallback_to_product` setting: if `TRUE`, fall back to the Product price in the same version; if `FALSE`, return `MISSING_PRICE`.
- **FR-029**: Centralized engine MUST never blend prices from multiple price lists within a single sales line.
- **FR-030**: Centralized engine MUST support configurable missing-price behavior: `BLOCK_SALE` (default), `FALLBACK_TO_DEFAULT`, or `ALLOW_MANUAL_PRICE`.
- **FR-031**: Centralized engine MUST return a structured pricing response containing: status, price list ID, version ID, item ID, base price, tier price, tier ID, tax-inclusive flag, currency, price source, and explanation.

#### Channel & Workflow Integrations
- **FR-032**: POS system MUST resolve item prices authoritative server-side as items are added or quantities are modified.
- **FR-033**: POS system MUST trigger a full cart price recalculation and require employee confirmation whenever the customer is changed after items are in the cart.
- **FR-034**: POS system MUST preserve confirmed prices and update line pricing snapshots upon cashier confirmation.
- **FR-035**: POS system MUST block checkout if any sales line contains unresolved pricing or unauthorized manual overrides.
- **FR-036**: Sales Orders and Invoices MUST capture immutable pricing snapshots (unit price, price list ID, version ID, tier ID, taxes, discounts, exchange rate) upon confirmation.
- **FR-037**: Invoices created from confirmed Sales Orders MUST inherit order line pricing snapshots by default.
- **FR-038**: Sales Returns MUST evaluate refund valuations and customer credits strictly using the original transaction line price snapshot.
- **FR-039**: Purchasing workflows (Purchase Orders, Receipts, Supplier Invoices) MUST NOT query or be affected by selling Price Lists.
- **FR-040**: Stock Transfers MUST NOT apply selling Price Lists to inventory movements or alter destination warehouse inventory cost valuations.
- **FR-041**: System MUST provide an advisory cost-based price recommendation calculator that saves suggested prices strictly into Draft versions.

#### Governance, RBAC & Audit
- **FR-042**: System MUST enforce granular RBAC permissions matching the established `products.price_list.*` and `products.pricing.*` catalog.
- **FR-043**: System MUST enforce separation of duties between draft price creators, draft approvers, and version publishers.
- **FR-044**: System MUST record immutable audit log entries for all Price List creations, draft modifications, submissions, approvals, rejections, publications, overrides, and recalculations.
- **FR-045**: System MUST provide an interactive Pricing Preview simulation screen using the production pricing resolution service.
- **FR-046**: System MUST support bulk CSV/XLSX export of price list items and atomic import into Draft versions with dry-run validation.

---

### Key Entities *(include if feature involves data)*

- **Price List (`price_lists`)**: Represents the permanent commercial identity of a pricing agreement. Key attributes: code, name, description, type (`RETAIL`, `WHOLESALE`, `CUSTOMER`, `CHANNEL`, `PROMOTION`, `BRANCH`, `STORE`), status (`ACTIVE`, `INACTIVE`, `ARCHIVED`), override policy, audit timestamps.
- **Price List Version (`price_list_versions`)**: An effective-dated snapshot of pricing data. Key attributes: price list ID, version number, currency ID, status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PUBLISHED`, `RETIRED`), effective from, tax inclusive flag, publisher ID, published timestamp, notes.
- **Price List Item (`price_list_items`)**: Specific price assigned to a product or variant. Key attributes: price list version ID, product ID, optional product variant ID, unit of measure ID, unit price (decimal), active flag.
- **Price List Quantity Tier (`price_list_quantity_tiers`)**: Volume-based price breaks for a price list item. Key attributes: price list item ID, minimum quantity, optional maximum quantity (exclusive upper bound), unit price (decimal), tier sequence.
- **Price List Assignment (`price_list_assignments`)**: Rules governing where and to whom a Price List applies. Key attributes: price list ID, scope type (`COMPANY`, `SALES_CHANNEL`, `BRANCH`, `STORE`, `POS_TERMINAL`, `CUSTOMER_GROUP`, `CUSTOMER`), target entity ID (null for company), priority (integer), valid from, valid to, active flag.
- **Price List Version History / Audit (`price_list_version_history`)**: Immutable log of lifecycle transitions and price modifications. Key attributes: price list ID, version ID, action (`CREATED`, `UPDATED`, `SUBMITTED`, `APPROVED`, `REJECTED`, `PUBLISHED`, `RETIRED`), actor employee ID, previous state snapshot, new state snapshot, reason/notes, timestamp.
- **Pricing Settings (`pricing_settings`)**: System-wide configuration parameters. Key attributes: `variant_fallback_to_product`, `missing_price_behavior`, `customer_group_pricing_enabled`, `quantity_tiers_enabled`, `require_customer_change_confirmation`, `allow_price_override`, `allow_zero_price`, `offline_pricing_enabled`, `offline_pricing_ttl_hours`.
- **Sales Line Pricing Snapshot (`sales_line_pricing_snapshots` or extended line columns)**: Point-in-time commercial record stored on SalesOrderLine and SalesInvoiceLine. Key attributes: price list ID, version ID, item ID, base unit price, quantity tier ID, tier unit price, net unit price, tax rate snapshot, tax amount snapshot, exchange rate, resolved timestamp.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Pricing resolution for a standard POS sales line (including hierarchy lookup, version selection, variant fallback, and quantity tier check) completes in under 50 milliseconds under standard load.
- **SC-002**: Bulk pricing resolution for a full POS cart or sales order with 50 lines completes in under 200 milliseconds.
- **SC-003**: 100% of published price list versions remain immutable; zero instances of in-place modification or physical deletion of published pricing data.
- **SC-004**: Zero price discrepancy between POS sales lines, Sales Orders, and Invoices for identical customer and branch contexts at the same transaction timestamp.
- **SC-005**: 100% of customer changes in POS carts with existing items trigger the mandatory recalculation comparison dialog, preventing accidental mispricing.
- **SC-006**: 100% of sales return credit calculations retain and utilize the original transaction unit price snapshot, regardless of intervening price list updates.
- **SC-007**: Bulk import of 5,000 price list items executes with complete atomicity; dry-run mode detects 100% of invalid rows prior to database commit.
- **SC-008**: 100% of assignment conflicts (identical top specificity rank and priority) are intercepted with structured diagnostic warnings, eliminating non-deterministic pricing.
- **SC-009**: Cashier task completion rate for customer-switch confirmation exceeds 98% on first attempt without system hesitation or cart abandonment.
- **SC-010**: Complete separation of inventory valuation from selling prices; 0% of purchase costs or stock transfer movements altered by selling price lists.

---

## Assumptions

- **Single-Company Architecture**: The system operates as a single-company ERP/POS platform; all price lists belong to the company organization, with scoping handled through branches, stores, terminals, channels, and customer groups.
- **Existing Entity Availability**: Core master tables (`Product`, `ProductVariant`, `UnitOfMeasure`, `Customer`, `CustomerGroup`, `Branch`, `Store`, `PosTerminal`, `Currency`, `Tax`) already exist in the database and will be referenced directly without duplication.
- **Default Variant Concept**: Products without explicit multi-attribute variants have a primary/default variant record in the existing catalog structure, allowing unified inventory item tracking.
- **Offline POS Capability**: POS terminals maintain a local cache of published pricing snapshots synchronized during online sessions, governed by a configurable TTL (e.g., 24 hours), after which a re-sync warning is enforced.
- **Tax and Discount Separation**: The Price List engine determines the authoritative base selling price and quantity tier price; subsequent tax calculations and promotional discounts are layered deterministically according to existing tax jurisdiction and discount engine rules.
- **Separation of Duties Configuration**: Organizations with small teams can configure approval thresholds or delegate approval roles so that the workflow does not cause operational bottlenecks while preserving audit logging.
- **Immutable Financial Records**: Existing transaction tables (`sales_order_lines`, `sales_invoice_lines`) will be extended with snapshot columns or linked snapshot records to maintain backward compatibility with existing reporting pipelines.
