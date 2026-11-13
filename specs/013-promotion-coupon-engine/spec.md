# Feature Specification: Enterprise Promotion & Coupon Management Module

**Feature Branch**: `013-promotion-coupon-engine`  
**Created**: 2026-11-13  
**Status**: Draft  
**Input**: User description: "Enterprise Promotion and Coupon Management Module integrated with Inventory, POS, Price Lists, Sales, Returns, and RBAC."

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Promotion Lifecycle, Approval Governance & Immutable Versioning (Priority: P1)

As a Marketing Manager and Promotion Approver, I need to create promotional campaigns in an editable draft state, submit them through configurable approval workflows, schedule or publish them to active sales channels, pause/resume or archive them, and manage future revisions through new draft versions without altering published history, so that commercial promotions are governed safely and past transactions always reflect the exact rules in effect at the time of sale.

**Why this priority**: Lifecycle governance and immutable versioning are the foundation of financial accuracy and audit compliance. Without controlled state transitions and version immutability, live discounts could be altered mid-flight or retroactively corrupt historical sales and refunds.

**Independent Test**: Can be tested by creating a promotion in `DRAFT` status, submitting it to `PENDING_APPROVAL`, having a separate authorized approver transition it to `APPROVED` and `SCHEDULED`/`ACTIVE`, pausing and resuming it, attempting an invalid state transition (which is blocked), creating a revision draft from the published version, and confirming the original published version remains locked and historically readable.

**Acceptance Scenarios**:

1. **Given** an authorized Marketing Manager, **When** they create a promotion with a unique code, name, type, validity window, timezone, currency, priority, and automatic or coupon-based mode, **Then** the system creates the promotion in `DRAFT` status with an initial Version 1.
2. **Given** a promotion in `DRAFT` status requiring approval, **When** the creator submits it for review, **Then** the status transitions to `PENDING_APPROVAL` and only authorized approvers (excluding the creator when self-approval is restricted) can approve or reject it.
3. **Given** a promotion in `PENDING_APPROVAL` status, **When** a Promotion Approver rejects it with a mandatory reason, **Then** the promotion transitions to `REJECTED` (and can be revised back into a draft) and records the decision in the approval history; **When** approved, it transitions to `APPROVED` and then to `SCHEDULED` (if the start date is in the future) or `ACTIVE` (if within the validity window upon publication).
4. **Given** an active promotion, **When** an authorized user pauses it, **Then** its status becomes `PAUSED` and it stops applying to new carts immediately; **When** resumed within its validity window, it returns to `ACTIVE`; **When** its end date passes, it transitions to `EXPIRED`, which may subsequently move to `ARCHIVED`.
5. **Given** a promotion that has already been published, **When** an employee needs to change its conditions, rewards, or caps, **Then** the system keeps the published version completely immutable and creates a new editable draft version that must pass validation and required approvals before replacing the active version upon publication.
6. **Given** any user attempting an unauthorized or invalid lifecycle transition (such as `DRAFT` directly to `ACTIVE` when approval is required, or `EXPIRED` back to `DRAFT`), **When** submitted, **Then** the system rejects the transition with a clear validation error.

---

### User Story 2 - Multi-Strategy Promotion Types, Dynamic Conditions & Scope Targeting (Priority: P1)

As a Marketing Specialist, I need to configure diverse promotional strategies—including Percentage Discounts, Fixed Amount Discounts, Fixed Promotional Prices (coordinated with the existing Price List system), Buy X Get Y, Quantity/Volume Tiers, Spend X Get Y, Bundle/Combo deals, and extensible customer/shipping/payment/time/loyalty rewards—paired with nested logical eligibility conditions (`ALL`, `ANY`, `NONE`) and explicit include/exclude scope rules across branches, stores, terminals, sales channels, customer segments, and catalog items, so that targeted offers behave predictably across the enterprise.

**Why this priority**: Commercial teams require flexible rule combinations without engineering changes or channel-specific workarounds. Structured conditions and relational scope targeting prevent misapplied discounts and cross-channel leakage.

**Independent Test**: Can be tested by configuring each core promotion type with nested `ALL`/`ANY`/`NONE` conditions (e.g., `ALL`: Channel = Online AND Subtotal >= 1,000; `ANY`: Category = Electronics OR Accessories) and scope exclusions (e.g., all branches except Branch C), then verifying that matching carts qualify, non-matching carts fail with explicit rejection reasons, and invalid condition/reward definitions (such as >100% discount or ambiguous overlapping quantity tiers) are rejected at save time.

**Acceptance Scenarios**:

1. **Given** a Percentage Discount promotion, **When** configured with a percentage between >0% and 100%, applicable/excluded products, categories, or brands, minimum purchase amount, maximum discount cap, and inclusion/exclusion of already-discounted items, **Then** the system validates the boundaries and caps the resulting discount so it never exceeds the eligible item value.
2. **Given** a Fixed Amount Discount promotion, **When** configured per item, per unit quantity, or per order with eligible products and optional minimum spend and maximum discount caps, **Then** the discount applies strictly to the configured target and respects the monetary cap.
3. **Given** a Fixed Promotional Price promotion, **When** configured for specific products, variants, date ranges, channels, or branches, **Then** it integrates with the existing Price List mechanism rather than duplicating price list structures.
4. **Given** a Buy X Get Y promotion (e.g., Buy 2 of Product A, Get 1 of Product B free or at 50% off), **When** configured with qualifying items/categories, required quantities, reward items/categories, reward discount value, repeatability, per-order/per-customer caps, and cheapest/highest-priced selection policy, **Then** qualifying carts add or discount the exact reward line rather than applying an untraceable lump-sum deduction.
5. **Given** a Quantity/Volume Discount promotion or Spend X Get Y promotion, **When** configured with tiered thresholds across same product, product group, category, or total cart quantity (or spend thresholds evaluated consistently against configured pre/post-discount rules), **Then** the system blocks overlapping or ambiguous tiers during configuration and awards the exact qualifying tier or repeatable threshold up to configured limits.
6. **Given** a Bundle/Combo promotion (fixed bundle price, percentage discount, or fixed discount across required and optional components with minimum component quantities), **When** all required bundle components are present in the cart, **Then** the bundle reward applies to the matched component quantities.
7. **Given** nested condition groups (`ALL`, `ANY`, `NONE`) evaluating product, quantity, cart value, customer/segment, channel, organizational unit, date/time/happy-hour, payment method, delivery method/zone, or coupon conditions, **When** a user configures an unsupported operator or invalid value for a condition type, **Then** the system rejects the invalid rule before publication.
8. **Given** a promotion scoped to `ALL`, `INCLUDE`, or `EXCLUDE` for Company, Branches, Stores, POS Terminals, Sales Channels, Customers, Customer Groups, Products, Variants, Categories, or Brands, **When** evaluated against a transaction outside the allowed scope (e.g., an Online-only promotion tested at POS, or an excluded branch), **Then** the system rejects eligibility regardless of client request inputs.

---

### User Story 3 - Coupon Campaigns, Code Generation, Atomic Reservation & Redemption (Priority: P1)

As a Marketing Manager and Sales Operator, I need to create Coupon Campaigns supporting public, private, unique, single-use, multi-use, first-order, referral, gift, employee, and campaign coupon types, generate or import unique codes in bulk, assign codes to specific customers when required, and atomically validate, reserve, redeem, release, or expire coupons, so that usage limits are strictly enforced even under simultaneous checkouts across multiple terminals and digital channels.

**Why this priority**: Coupons are high-risk financial instruments vulnerable to race conditions, double-redemption, and unauthorized sharing. Atomic reservation and redemption guarantees protect revenue and prevent customer disputes.

**Independent Test**: Can be tested by creating a Coupon Campaign linked to an active promotion, bulk-generating 100 unique single-use codes, validating a code (confirming usage count remains 0), simulating two concurrent checkout attempts for the same single-use code (confirming exactly one succeeds and the second is rejected), reserving and cancelling a checkout (confirming reservation release), and letting an abandoned reservation expire.

**Acceptance Scenarios**:

1. **Given** an authorized Marketing Manager creating a Coupon Campaign, **When** they specify the linked promotion, coupon type, generation strategy (manual, automatic, or bulk), code prefix, code length, quantity, validity dates, global usage limit, per-customer limit, and eligible customers/groups/channels/branches, **Then** the system generates unique coupon codes enforced at the data layer and tracks campaign counts (total, assigned, used, available, expired).
2. **Given** a customer or cashier submitting a coupon code for validation, **When** the system runs validation, **Then** it verifies existence, active status, validity dates, active linked promotion, customer eligibility, channel eligibility, branch eligibility, minimum order amount, global and per-customer limits, absence of prior redemption, absence of active competing reservations, and dynamic promotion conditions—without consuming any usage count.
3. **Given** an active checkout initiating payment or order confirmation with a valid coupon, **When** the system reserves the coupon, **Then** it creates an atomic time-bounded reservation under concurrency controls; if a concurrent checkout attempts to reserve or redeem the last available use of the same coupon, the competing request is deterministically rejected.
4. **Given** a reserved coupon whose checkout fails, is cancelled, or whose reservation expires before confirmation, **When** the failure/cancellation occurs or the expiration window elapses, **Then** the reservation is released and the coupon capacity becomes available again.
5. **Given** a confirmed sale completing successfully, **When** the transaction commits, **Then** the coupon reservation transitions atomically to a permanent redemption linked to the sales transaction and customer, preventing any duplicate redemption via idempotency controls.
6. **Given** an unauthorized user attempting to view, export, or reassign private or customer-assigned coupon codes, or repeated invalid coupon guesses from a terminal or session, **When** detected, **Then** the system blocks unauthorized access and enforces brute-force rate limiting.

---

### User Story 4 - Centralized Multi-Channel Calculation, Stacking & Discount Allocation (Priority: P1)

As a Commercial Operations Director, I need all sales channels (POS, Online Store, Mobile App, Internal Sales, Phone Order, Marketplace, B2B, Social Commerce) to call one centralized server-authoritative calculation engine that loads authoritative prices, filters eligible promotions, resolves stacking and priority policies deterministically, computes free gifts, allocates order-level discounts proportionally across sales lines with exact monetary reconciliation, and applies taxes accurately, so that every channel produces identical, tamper-proof totals.

**Why this priority**: Independent discount logic per channel causes pricing discrepancies, security vulnerabilities from client-supplied amounts, and broken financial reconciliation. One shared engine guarantees consistency and auditability.

**Independent Test**: Can be tested by submitting identical cart items, customer, branch, and coupon inputs across multiple channel contexts, verifying that: (1) client-supplied prices or discounts are ignored in favor of authoritative prices; (2) stacking policies (`EXCLUSIVE`, `STACKABLE`, `SAME_GROUP_EXCLUSIVE`, `PRODUCT_LEVEL`, `ORDER_LEVEL`, `SHIPPING_LEVEL`) and tie-breakers (`Best Discount`, `Highest Priority`, `First Eligible`, `Combine When Allowed`) execute deterministically; (3) an order discount of 100 across lines of 600 and 400 allocates exactly 60.00 and 40.00; and (4) the response includes applied offers, gift lines, version references, and rejection reasons.

**Acceptance Scenarios**:

1. **Given** a calculation request from any sales channel containing channel, branch, store, terminal, customer, currency, price list context, cart items, coupons, and optional payment/delivery context, **When** the engine processes the request, **Then** it ignores any client-submitted prices or discount totals, resolves authoritative prices from the Price List engine, and evaluates active promotions matching scope and conditions.
2. **Given** multiple eligible promotions for a single cart, **When** the stacking engine evaluates them according to configured policies (`EXCLUSIVE`, `STACKABLE`, `SAME_GROUP_EXCLUSIVE`, `PRODUCT_LEVEL`, `ORDER_LEVEL`, `SHIPPING_LEVEL`), stacking groups, priority, maximum promotions per line/order, and default evaluation order (Price List -> Product Discounts -> Buy X Get Y & Bundles -> Order Discounts -> Coupon Discounts -> Shipping Discounts -> Taxes), **Then** it produces a deterministic result without double-discounting the same qualifying quantity or applying secondary discounts to free gifts unless explicitly permitted.
3. **Given** an order-level or coupon-level discount distributed across multiple eligible lines (e.g., 100.00 across 600.00 and 400.00, or uneven amounts causing fractional cents), **When** the Discount Allocation service runs, **Then** it allocates amounts proportionally using exact decimal arithmetic and deterministic rounding so the sum of line allocations reconciles to the exact penny with the original discount and never exceeds eligible monetary value.
4. **Given** a calculation evaluation where some active promotions or submitted coupons do not apply, **When** the breakdown is returned, **Then** it lists each applied promotion (with exact promotion version reference), applied coupons, gift lines, line-by-line discount allocations, tax summary, grand total, calculation reference, and each rejected promotion/coupon with a human-readable rejection reason.

---

### User Story 5 - POS Checkout Promotion, Coupon & Manual Discount Integration (Priority: P1)

As a POS Cashier and POS Supervisor, I need the POS checkout screen to automatically detect and display eligible promotions, allow entering, validating, applying, and removing coupon codes, show itemized discounts and free gift lines with explanations of why offers applied or were rejected, recalculate automatically whenever cart items, customer, channel, branch, or payment context changes, support authorized manual discounts with separate approval limits, and handle temporary promotion service unavailability safely, so that checkout is fast, transparent, and financially controlled.

**Why this priority**: POS is the primary live revenue touchpoint. Cashiers need immediate visibility into automatic and coupon offers while being prevented from altering calculated promotions or bypassing manual discount controls.

**Independent Test**: Can be tested on a POS checkout screen by scanning items that trigger an automatic promotion, entering and removing a coupon code, changing the customer to a VIP customer (observing automatic recalculation), attempting an unauthorized manual discount (blocked), having a supervisor authorize a manual discount within threshold, and verifying final checkout revalidates and commits the promotion snapshot.

**Acceptance Scenarios**:

1. **Given** an active POS checkout session, **When** items are added, removed, or have quantities adjusted, or when the customer, branch, channel, or payment method changes, **Then** the POS automatically triggers server-side recalculation and updates line discounts, order discounts, gift items, and totals.
2. **Given** a customer presenting a coupon code at POS, **When** the cashier enters and applies the code, **Then** the system validates eligibility, shows clear error messages if invalid, or applies the discount/gift in the breakdown and permits removing the coupon before sale confirmation.
3. **Given** a cashier inspecting the POS promotion panel, **When** viewing available and evaluated offers, **Then** they can see applied promotions, gift products, itemized allocations, promotion details, and rejection reasons for non-qualifying offers, while calculated promotion amounts remain locked against direct cashier editing.
4. **Given** a cashier requesting a manual discount exceeding their role threshold (or lacking manual discount permission), **When** submitted, **Then** the system requires supervisor authorization (or blocks the action), validates against manual discount limits, and records the requester, approver, and reason in the audit trail.
5. **Given** a POS checkout attempting to finalize a sale, **When** the sale is confirmed, **Then** the backend revalidates active promotion versions, prices, stock, and coupon reservations atomically before posting the invoice.
6. **Given** temporary unavailability of the centralized promotion evaluation service during a live POS sale, **When** the fallback policy activates, **Then** the POS explicitly notifies the cashier, prevents unverified coupon redemptions or speculative discounts, and allows completing confirmed sales at authoritative base prices without losing transactions.

---

### User Story 6 - Free Gift Inventory Verification, Fulfillment & Stock Protection (Priority: P2)

As an Inventory Manager and POS Cashier, I need free gift items earned through Buy X Get Y or Spend X Get Y promotions to be checked against real warehouse stock availability, added as real gift sales lines linked to the source promotion, reserved/deducted upon confirmed sale, prevented from driving negative inventory, and included in inventory and sales reports, while never altering stock during cart previews or simulations, so that inventory balances remain accurate.

**Why this priority**: Treating gifts as real inventory lines prevents phantom stock shrinkage, overselling out-of-stock promotional items, and broken cost-of-goods reporting.

**Independent Test**: Can be tested by running a cart calculation/simulation with a Buy 1 Get 1 Free promotion (verifying zero stock movement occurs), completing a sale when gift stock is available (verifying a real gift sales line with 100% reward discount and an outbound stock movement are created), and attempting the sale when gift stock is zero (verifying negative inventory is blocked and the configured gift-shortage rule applies).

**Acceptance Scenarios**:

1. **Given** a cart qualifying for a free gift promotion in preview or simulation mode, **When** the engine evaluates the gift reward, **Then** it checks live stock availability for the fulfilling warehouse without creating any stock reservations or inventory ledger movements.
2. **Given** a confirmed sale that includes a free gift reward, **When** the sales transaction commits, **Then** the system records the gift as an explicit sales line flagged as a gift, links it to the source promotion and promotion version, applies the 100% (or configured) reward discount, and posts the corresponding inventory movement from the assigned warehouse.
3. **Given** a qualifying order where the designated gift item has insufficient available stock, **When** evaluated, **Then** the system strictly prevents negative inventory and applies the configured gift policy (withholding the unavailable gift with a diagnostic message or offering an authorized substitution if configured).
4. **Given** completed sales containing gift lines, **When** Inventory Managers or Accountants run inventory movement and gift fulfillment reports, **Then** all gifted units, stock deductions, and promotional cost impacts are accurately reported.

---

### User Story 7 - Returns, Refunds & Historical Promotion Snapshot Preservation (Priority: P2)

As an Accountant and Sales Return Clerk, I need every sales transaction to preserve an immutable snapshot of the exact promotion versions, coupon redemptions, allocated line discounts, and gift lines applied at purchase time, and I need customer returns to evaluate refund amounts strictly against that historical snapshot according to the configured return policy (`RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, `DEDUCT_GIFT_VALUE`), so that partial returns or expired promotions never produce incorrect refunds or allow promotion abuse.

**Why this priority**: Refunds calculated using today's active promotions or ignoring bundled/conditional discounts cause direct financial loss. Preserving historical snapshots and enforcing return policies protects margin and financial integrity.

**Independent Test**: Can be tested by completing a sale with a Spend 1,000 Get 100 discount or Buy 2 Get 1 Free gift, updating or expiring the promotion the next day, processing a partial return under each return policy (`RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, `DEDUCT_GIFT_VALUE`), and verifying that refund amounts match the historical snapshot, gift return/deduction rules execute accurately, and duplicate or excessive refunds are blocked.

**Acceptance Scenarios**:

1. **Given** a completed sales invoice with applied promotions and allocated line discounts, **When** a customer initiates a full or partial return, **Then** the system retrieves the original transaction's promotion application snapshot and allocated line discounts rather than evaluating current promotion rules.
2. **Given** a partial return under `RECALCULATE_ELIGIBILITY` policy where the remaining kept items no longer meet the original promotion's minimum quantity or spend threshold, **When** the return is calculated, **Then** the system determines the remaining qualifying quantities, adjusts the refundable amount to claw back the unearned discount according to the policy, and preserves a complete audit trail.
3. **Given** a return on an order that included a free gift item, **When** processed under `RETURN_ALL` (gift must be returned), `KEEP_GIFT` (customer keeps gift without deduction), or `DEDUCT_GIFT_VALUE` (gift value deducted from refund if unreturned), **Then** the system enforces the required gift return line or monetary deduction, records inventory return movements for returned gifts, and posts the exact financial reversal.
4. **Given** any return request, **When** the requested refund exceeds the net amount originally paid for the un-returned items or attempts to duplicate an already-processed refund, **Then** the system blocks the over-refund and logs an exception.

---

### User Story 8 - Promotion Simulator, Analytics Dashboard, Reporting & Audit Trails (Priority: P2)

As a Marketing Analyst, Branch Manager, Accountant, and Auditor, I need a zero-side-effect Promotion Simulator ("What-If" tool), a live Promotion Dashboard, comprehensive operational/financial/coupon/gift reports with CSV/Excel/print export, immutable audit logs for all configuration, approval, coupon, manual discount, and application changes, and reliable domain event notifications, so that campaigns can be tested safely before launch and monitored with full financial transparency.

**Why this priority**: Pre-launch simulation prevents costly pricing mistakes, while real-time reporting and immutable audit logs satisfy accounting, branch management, and compliance requirements.

**Independent Test**: Can be tested by running a multi-item, coupon-backed simulation on `/promotions/simulator` (confirming zero coupons consumed and zero stock changed), inspecting KPIs on `/promotions/dashboard`, generating and exporting reports on `/promotions/reports`, and verifying every lifecycle action and settings edit appears in `/promotions/audit-logs` with before/after values.

**Acceptance Scenarios**:

1. **Given** an authorized user on the Promotion Simulator screen, **When** they configure channel, branch, store, POS terminal, customer, customer group, products/variants/quantities, price list, coupon codes, payment method, and delivery method and run simulation, **Then** the simulator uses the exact production calculation engine to show eligible promotions, rejected promotions with reasons, discount allocations, free gifts, coupon validation status, and final total—without reserving/redeeming coupons or affecting stock.
2. **Given** a Marketing Manager or Branch Manager viewing the Promotion Dashboard, **When** filtering by date range, branch, or sales channel, **Then** the dashboard displays real-time totals for total/active/scheduled/paused/expired promotions, total discount amount, coupon redemptions, promotion-attributed revenue, top-performing promotions, channel performance, and branch performance.
3. **Given** an authorized user on Promotion Reports, **When** selecting any of the 10 standard reports (Promotion Performance, Discount by Branch, Discount by Channel, Coupon Redemption, Product Promotion Performance, Gift Movement, Employee Discount, Promotion ROI, Expiring Promotions, Unused Coupons), **Then** the report queries real transaction records scoped to the user's authorized branches and supports filtering, search, CSV/Excel export, and printing.
4. **Given** any creation, edit, approval, rejection, publication, pause, coupon generation/assignment/disablement, manual discount, or settings update, **When** committed, **Then** the system writes an immutable audit log entry (user, action, entity, previous value, new value, timestamp, and request metadata) and records a transactional domain event after database commit so downstream notifications and reporting never emit phantom events for rolled-back transactions.

---

### User Story 9 - Role-Based Access Control, Scoped Data Isolation & Settings Governance (Priority: P3)

As a System Owner and Compliance Auditor, I need all promotion, coupon, POS override, reporting, audit, and configuration capabilities governed through the existing Employee RBAC, Module/Screen Registry, Approval Policy, Branch/Warehouse data scope, and database-level row access controls across the 11 enterprise business roles, so that employees can perform only their authorized duties within their assigned branches.

**Why this priority**: Preventing privilege escalation, cross-branch data exposure, and unauthorized discount abuse is mandatory for enterprise deployment.

**Independent Test**: Can be tested by logging in as each role (Cashier, Marketing Specialist, Marketing Manager, Promotion Approver, Branch Manager, Inventory Manager, Accountant, Auditor, System Owner) and verifying both positive access and negative authorization failures (e.g., Cashier attempting to create a promotion, Marketing Specialist attempting to self-approve, Branch Manager querying another branch's data, Auditor attempting any mutation).

**Acceptance Scenarios**:

1. **Given** the existing RBAC and Module/Screen Registry, **When** the Promotion & Coupon module is installed, **Then** all promotion permissions (`module.action`), screens, and mappings for the 11 business roles (System Owner, Marketing Manager, Marketing Specialist, Promotion Approver, Sales Manager, Branch Manager, POS Cashier, POS Supervisor, Inventory Manager, Accountant, Auditor) are registered without creating a separate authorization system.
2. **Given** a Branch Manager assigned exclusively to Branch A, **When** they view promotions, coupon usage, or reports, **Then** centralized authorization and data access isolation restrict visibility to Branch A and company-wide promotions, blocking access to Branch B's private data.
3. **Given** an Auditor, **When** they access promotion history, coupon usage, approval logs, manual discount logs, or audit trails, **Then** they can inspect and export authorized records, while any attempt to create, update, approve, publish, or delete business records is denied.
4. **Given** a System Owner modifying Promotion Settings (General, Discount Policies, Approval Policies, Coupon Policies, Gift Policies, Return Policies), **When** saved, **Then** the previous and new configurations are validated and recorded in the immutable audit log, and unauthorized users cannot view or alter restricted policies.

---

### Edge Cases

- **Expired & Future Promotions**: A promotion whose start timestamp is in the future or whose end timestamp has passed MUST NOT apply to live transactions (though future/past timestamps may be tested in the Simulator).
- **Overlapping Promotions & Tie-Breaking**: When two promotions in the same stacking group or exclusive boundary qualify for the same cart or line, the engine MUST resolve them deterministically using configured priority and tie-breaking policy (`Best Discount`, `Highest Priority`, `First Eligible`, `Combine When Allowed`) without non-deterministic ordering.
- **Duplicate Coupon Codes**: Attempting to manually create, bulk-generate, or import a coupon code that already exists (case-normalized according to company code policy) MUST fail cleanly with a uniqueness error.
- **Concurrent Coupon Usage**: When two POS terminals or online checkouts attempt to redeem the final remaining use of a coupon simultaneously, atomic reservation/redemption locking MUST allow only one to succeed and return a clear limit-reached error to the other.
- **Cancelled Checkout or Failed Payment**: When a customer cancels checkout or payment authorization fails after a coupon was reserved, the system MUST immediately release the coupon reservation so it is not stranded.
- **Reservation Expiration**: When a checkout session is abandoned without explicit cancellation, the coupon reservation MUST automatically expire after its configured TTL and release capacity.
- **Partial Returns & Threshold Clawback**: Returning 1 of 3 items from a "Buy 3 Get 20% Off" or "Spend 500 Get 50" order under `RECALCULATE_ELIGIBILITY` MUST accurately recalculate earned eligibility on the remaining 2 items and adjust the refund accordingly without exceeding original paid value.
- **Gift Product Out of Stock**: When a qualifying cart earns a free gift whose fulfilling warehouse has zero available stock, the system MUST NOT create negative inventory and MUST handle the shortage according to the Gift Policy (block gift line with notification or authorized substitution).
- **Mid-Checkout Context Changes**: If product prices change, the customer is switched, or a promotion version is updated between cart preview and final checkout confirmation, final checkout MUST revalidate against authoritative current state (and warn/reconfirm if net totals changed).
- **Repeated / Retried Checkout Requests**: Network retries carrying the same transaction request identifier MUST return the original checkout and redemption result without applying duplicate discounts or consuming a second coupon use.
- **Promotion Service Unavailability at POS**: When the centralized promotion service is temporarily unreachable, POS MUST follow the explicit fallback policy—never silently inventing or applying unverified discounts, blocking unverified coupon redemptions, and allowing confirmed sales at authoritative base prices with an audit flag.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Promotion Master, Lifecycle & Versioning
- **FR-001**: System MUST manage promotions with unique promotion codes, name, description, internal notes, promotion type, lifecycle status, integer priority, start and end timestamps, timezone, automatic vs. coupon-based flag, approval requirement flag, global usage limit, per-customer usage limit, maximum discount cap, currency, and full creator/approver/publication audit fields.
- **FR-002**: System MUST enforce the promotion lifecycle across statuses `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `SCHEDULED`, `ACTIVE`, `PAUSED`, `EXPIRED`, `REJECTED`, and `ARCHIVED`, rejecting any unauthorized or invalid state transition.
- **FR-003**: System MUST maintain immutable published promotion versions; modifying an already published promotion MUST create a new editable draft version (requiring validation and approval if configured) while preserving historical versions for past sales transactions and returns.
- **FR-004**: System MUST store the exact promotion version reference on every applied promotion record for a sales transaction.

#### Promotion Types & Extensible Reward Engine
- **FR-005**: System MUST support **Percentage Discount** promotions (product, variant, category, brand, or order level) validating percentage `> 0` and `<= 100`, minimum purchase amount, maximum discount cap, included/excluded items/categories, and an option to include or exclude already-discounted items, ensuring final discount never exceeds eligible item value.
- **FR-006**: System MUST support **Fixed Amount Discount** promotions applied per item, per unit quantity, or per order with eligible item targeting, minimum purchase amount, and maximum discount cap.
- **FR-007**: System MUST support **Fixed Promotional Price** promotions (product, variant, date, channel, and branch specific) by integrating with the existing Price List engine rather than duplicating price list structures.
- **FR-008**: System MUST support **Buy X Get Y** promotions (same product or different product, free or percentage/fixed discounted reward, qualifying products/categories, reward products/categories, repeatability, max rewards per order and per customer, and cheapest/highest-priced selection policy), adding reward gifts as real sales lines linked to the source promotion.
- **FR-009**: System MUST support **Quantity / Volume Discount** promotions across same product, product group, category, or total cart quantity while preventing ambiguous or overlapping quantity tiers at configuration time.
- **FR-010**: System MUST support **Spend X Get Y** promotions (discount or free gift rewards, repeatable thresholds, maximum reward count) with an explicit, configurable evaluation basis (pre- or post-other-discounts).
- **FR-011**: System MUST support **Bundle / Combo** promotions with required components, minimum component quantities, optional components, and fixed bundle price, percentage discount, or fixed discount.
- **FR-012**: System MUST provide an extensible promotion type and reward model accommodating Free Shipping, Delivery Discount, Payment Method Discount, New Customer Discount, First Order Discount, VIP Discount, Customer Group Discount, Employee Discount, Happy Hour, Seasonal Promotions, Cashback, and Loyalty Points Multipliers without hardcoded one-off logic.

#### Dynamic Conditions & Scope Targeting
- **FR-013**: System MUST provide a dynamic conditions engine supporting arbitrarily nested logical groups (`ALL` / `AND`, `ANY` / `OR`, `NONE` / `NOT`) across Product, Quantity, Cart, Customer, Channel, Organizational (Branch, Store, POS Terminal, Warehouse), Date/Time, Payment, Delivery, and Coupon condition categories.
- **FR-014**: System MUST validate condition types, permitted operators per condition type, and condition value schemas at save/publish time, rejecting unsupported or malformed conditions and executing all evaluations solely through structured typed evaluators without executing dynamic query strings.
- **FR-015**: System MUST return structured condition evaluation diagnostics including specific rejection reasons for failed conditions.
- **FR-016**: System MUST support promotion scope rules (`ALL`, `INCLUDE`, `EXCLUDE`) with referential integrity across Company, Branches, Stores, POS Terminals, Sales Channels (`POS`, `ONLINE`, `MOBILE_APP`, `INTERNAL_SALES`, `PHONE_ORDER`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`), Customers, Customer Groups, Products, Variants, Categories, and Brands, and MUST enforce channel and branch restrictions authoritatively regardless of client behavior.

#### Coupon Management Engine
- **FR-017**: System MUST support Coupon Campaigns linked to promotions with coupon types (`PUBLIC_COUPON`, `PRIVATE_COUPON`, `UNIQUE_COUPON`, `SINGLE_USE`, `MULTI_USE`, `FIRST_ORDER`, `REFERRAL`, `GIFT_COUPON`, `EMPLOYEE_COUPON`, `CAMPAIGN_COUPON`), generation strategy (manual, automatic, bulk), code prefix/length, quantity, validity period, global and per-customer usage limits, and customer/channel/branch/group eligibility.
- **FR-018**: System MUST enforce coupon code uniqueness as an authoritative system constraint and support manual creation, automatic generation, bulk generation, customer assignment, controlled reassignment (when permitted), disabling, expiring, exporting, and redemption history tracking.
- **FR-019**: System MUST separate coupon operations into `VALIDATE` (non-consuming), `RESERVE` (atomic time-bounded lock), `REDEEM` (atomic consumption linked to finalized sale), `RELEASE` (on checkout cancel/payment failure/expiry), and `EXPIRE`.
- **FR-020**: System MUST enforce global and per-customer coupon usage limits atomically using authoritative transactional locking and duplicate-request protection so concurrent requests never exceed configured limits, and MUST enforce brute-force rate limiting on repeated invalid coupon validation attempts.

#### Stacking, Calculation & Discount Allocation Engine
- **FR-021**: System MUST provide one centralized, channel-independent calculation engine that resolves authoritative product prices from the central pricing source (never trusting client-submitted prices or discounts), evaluates active scoped promotions, resolves stacking, calculates rewards and taxes, and returns a complete breakdown.
- **FR-022**: System MUST support configurable stacking policies (`EXCLUSIVE`, `STACKABLE`, `SAME_GROUP_EXCLUSIVE`, `PRODUCT_LEVEL`, `ORDER_LEVEL`, `SHIPPING_LEVEL`), priority ordering, stacking groups, maximum promotions per order and per line, tie-breaking modes (`Best Discount`, `Highest Priority`, `First Eligible`, `Combine When Allowed`), and a deterministic evaluation order (Price List -> Product Discounts -> Buy X Get Y & Bundles -> Order Discounts -> Coupon Discounts -> Shipping Discounts -> Taxes) modifiable only via validated calculation policies.
- **FR-023**: System MUST prevent duplicate discount application to the same eligible quantity, prevent free gifts from receiving additional discounts unless explicitly permitted, and cap combined discounts at eligible monetary value.
- **FR-024**: System MUST allocate order-level and coupon-level discounts proportionally across eligible sales lines using exact decimal arithmetic and deterministic rounding so line allocations always reconcile exactly to the total discount.

#### POS, Multi-Channel, Inventory & Returns Integration
- **FR-025**: POS checkout MUST integrate with the centralized engine to display available offers, apply automatic promotions, enter/validate/apply/remove coupons, show discount breakdowns and free gift lines with application/rejection reasons, recalculate on cart/customer/channel/branch/payment changes, revalidate atomically at checkout, restrict manual discounts behind separate permissions and approval thresholds, and follow an explicit safe fallback policy if the promotion service is temporarily unavailable.
- **FR-026**: Online, Mobile App, Internal Sales, Phone Order, Marketplace, B2B, and Social Commerce flows MUST receive identical calculation outputs and authoritative validation through the centralized engine.
- **FR-027**: Free gift items MUST verify real warehouse stock availability, appear as identified gift lines linked to their source promotion, reserve/deduct stock upon confirmed sale without ever creating negative inventory or executing stock movements during previews/simulations, and support gift returns and inventory/sales reporting.
- **FR-028**: Sales transactions MUST persist immutable promotion application snapshots (applied promotions, version references, coupon redemptions, line discount allocations, and gift links); customer returns MUST evaluate refunds against the original snapshot under configurable return policies (`RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, `DEDUCT_GIFT_VALUE`) and prevent duplicate or over-paid refunds.

#### Screens, RBAC, Audit, Events & Governance
- **FR-029**: System MUST implement all 13 authorized screens with loading, empty, error, success, validation, and permission-denied states backed by live operational data:
  1. Promotion Dashboard (`/promotions/dashboard`)
  2. Promotions List (`/promotions`)
  3. Create / Edit Promotion Wizard (`/promotions/create`) — 7 steps (Basic Info, Type Config, Conditions Builder, Rewards Builder, Scope & Channels, Usage & Stacking, Review & Publish)
  4. Promotion Details (`/promotions/:id`) — 10 tabs (Overview, Conditions, Rewards, Scope, Channels, Usage, Performance, Versions, Approval History, Audit Logs)
  5. Promotion Simulator (`/promotions/simulator`)
  6. Coupon Campaigns (`/promotions/coupon-campaigns`)
  7. Create Coupon Campaign (`/promotions/coupon-campaigns/create`)
  8. Coupon Codes (`/promotions/coupons`)
  9. Coupon Details (`/promotions/coupons/:id`)
  10. Promotion Approvals (`/promotions/approvals`)
  11. Promotion Reports (`/promotions/reports`)
  12. Promotion Settings (`/promotions/settings`)
  13. Promotion Audit Logs (`/promotions/audit-logs`)
  Plus the required POS Checkout promotion, coupon, breakdown, gift, and manual-discount actions.
- **FR-030**: System MUST register all promotion, condition, reward, coupon, campaign, POS, reporting, settings, and audit permissions (`module.action`), screens, and role mappings for the 11 business roles into the existing RBAC, Approval Policy, Branch/Warehouse data scope, and row-level data access isolation infrastructure, enforcing authenticated identity, permission, branch/warehouse scope, record access, approval authority (including self-approval restrictions), and override limits on every protected operation.
- **FR-031**: System MUST record immutable audit logs for all promotion, coupon, approval, manual discount, application, return adjustment, and settings actions, and emit duplicate-safe domain events (`promotion.created`, `promotion.submitted`, `promotion.approved`, `promotion.rejected`, `promotion.published`, `promotion.paused`, `promotion.expired`, `coupon.generated`, `coupon.assigned`, `coupon.reserved`, `coupon.redeemed`, `coupon.released`, `promotion.applied`, `promotion.returned`) strictly after transaction confirmation so no events fire for rolled-back actions.

### Key Entities *(include if feature involves data)*

- **Promotion (`promotions`) & Promotion Version (`promotion_versions`)**: Master promotional identity (unique code, type, status, priority, timezone, currency, usage caps) paired with effective-dated immutable published snapshots (`DRAFT` -> `PENDING_APPROVAL` -> `APPROVED` -> `SCHEDULED`/`ACTIVE` -> `PAUSED`/`EXPIRED` -> `ARCHIVED`), referencing existing `Company` and `Employee` records.
- **Promotion Condition Group & Condition (`promotion_condition_groups`, `promotion_conditions`)**: Recursive logical groupings (`ALL`, `ANY`, `NONE`) and typed, validated condition rules linked to a promotion version.
- **Promotion Reward (`promotion_rewards`)**: Structured reward definitions (percentage, fixed amount, Buy X Get Y, volume tiers, spend thresholds, bundle components, and extensible reward configurations) linked to a promotion version and catalog entities (`Product`, `ProductVariant`, `ProductCategory`, `Brand`).
- **Promotion Scope, Channel & Stacking Rule (`promotion_scopes`, `promotion_channels`, `promotion_exclusions`, `promotion_stacking_rules`, `promotion_schedules`)**: Relational include/exclude targeting referencing existing `Branch`, `Store`, `PosTerminal`, `Warehouse`, `Customer`, `CustomerGroup`, `Product`, `ProductVariant`, `ProductCategory`, `Brand`, and sales channel eligibility, plus stacking group and schedule rules.
- **Coupon Campaign, Coupon & Usage (`coupon_campaigns`, `coupons`, `coupon_assignments`, `coupon_reservations`, `coupon_redemptions`)**: Campaign definitions, unique coupon codes, customer assignments, time-bounded atomic reservations, and finalized redemptions linked to `Promotion`, `Customer`, and `SalesInvoice`/`SalesOrder`.
- **Promotion Application & Line Allocation (`promotion_applications`, `promotion_application_lines`, `promotion_usage`)**: Immutable snapshot of applied promotion versions, coupons, gift lines, and penny-reconciled line-level discount allocations attached to `SalesOrder`, `SalesInvoice`, and their lines, referenced by `SalesReturn` for historical refund calculations.
- **Promotion Settings, Audit Log & Calculation Log (`promotion_settings`, `promotion_audit_logs`, `promotion_calculation_logs`)**: Company-wide promotion/coupon/gift/approval/return policies, append-only audit records, and structured calculation diagnostics integrated with existing `SecurityAuditLog` and `EventOutbox`.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 95% of promotion and discount calculations for a standard sales cart complete within 200 milliseconds under expected concurrent POS and online load.
- **SC-002**: 95% of standalone coupon code validation requests return eligibility feedback within 100 milliseconds, and 95% of atomic coupon redemptions complete within 250 milliseconds.
- **SC-003**: 95% of filtered promotion list queries load within 300 milliseconds across paginated datasets.
- **SC-004**: Zero instances of coupon usage limits (global or per-customer) being exceeded under concurrent multi-terminal or multi-channel checkout stress testing.
- **SC-005**: 100% of completed sales transactions preserve exact promotion version references and penny-exact line discount allocations (`sum(line_allocations) == total_discount`) using fixed-precision decimal arithmetic.
- **SC-006**: 100% of published promotion versions remain immutable; zero historical transactions or return refund calculations are altered when promotions are subsequently revised, paused, or expired.
- **SC-007**: Zero unauthorized promotion modifications, self-approvals (when restricted), cross-branch data reads, or unapproved manual discount overrides succeed during negative authorization and data access isolation verification.
- **SC-008**: Zero inventory stock movements or coupon usage consumptions occur during cart previews or Promotion Simulator runs, and zero negative inventory balances result from free gift fulfillment.
- **SC-009**: 100% of POS sales can still be confirmed without data loss when the promotion evaluation service is temporarily unavailable, with zero unverified discounts applied.

---

## Assumptions

- **Single-Company Architecture**: The platform operates for a single company (`Company`) scoped operationally by branches, stores, warehouses, POS terminals, and sales channels, reusing all existing master data, sales, inventory, price list, and employee RBAC entities without duplication.
- **Sales Channel Context**: Because existing sales tables do not yet store a standardized sales channel column, sales and calculation requests will standardize the 8 supported channel values (`POS`, `ONLINE`, `MOBILE_APP`, `INTERNAL_SALES`, `PHONE_ORDER`, `MARKETPLACE`, `B2B`, `SOCIAL_COMMERCE`) with `POS` and `INTERNAL_SALES` mapped from existing POS/Sales Order workflows and the remaining channels ready for external storefront/marketplace integration.
- **Spend X Get Y Evaluation Basis**: By default, Spend X Get Y thresholds evaluate against eligible net line totals after product-level and bundle discounts (and before order-level/coupon discounts), configurable per company or promotion via Promotion Settings.
- **POS Service-Unavailable Fallback Policy**: If the centralized promotion engine is unreachable during a live POS sale, the POS notifies the cashier, disables unverified coupon codes and speculative discounts, and allows completing the sale using authoritative Price List prices (recording an audit marker) so confirmed sales are never lost.
- **Extensible Future Reward Types (Shipping, Loyalty, Cashback)**: The promotion type, condition, and reward models will natively support shipping, payment, customer-segment, time-window, cashback, and loyalty multiplier configurations; where dedicated external Delivery Zone or Loyalty Points ledger modules are not yet active in the system, the engine evaluates eligibility/disclosures cleanly and records structured reward entitlements for downstream fulfillment.
- **Single-Currency per Promotion & Company Base Alignment**: Each promotion specifies an explicit currency (defaulting to the company's base currency) and evaluates transactions matching that currency unless an active currency-rate conversion policy is configured.
- **Simulation Isolation**: Promotion Simulator invocations run against the exact production evaluation rules in read-only dry-run mode, explicitly bypassing coupon reservation/redemption writes, inventory mutations, and financial posting.
