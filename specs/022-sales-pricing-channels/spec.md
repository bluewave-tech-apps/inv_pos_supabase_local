# Feature Specification: Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements

**Feature Branch**: `022-sales-pricing-channels`  
**Created**: 2026-12-01  
**Status**: Draft  
**Phase 0 Audit**: [phase-0-audit.md](./phase-0-audit.md)  
**Input**: User description: "Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements — Default Sales Channel per User/Role, Price Override Limits, Customer-Specific Pricing, Minimum Selling Price, Price Change Audit, and Channel-Specific Promotions integrated with Sales, POS, Price Lists, Products, Customers, Promotions, Approvals, RBAC, and Audit Logs."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Default Sales Channel Resolution & Access Enforcement (Priority: P1)

When an employee opens a commercial sales screen or POS terminal, the system automatically determines their default sales channel based on their user assignment, assigned roles (with explicit role priority), and company fallback, while strictly blocking unauthorized channel usage on the backend.

**Why this priority**: Every pricing rule, price list, promotion, and warehouse restriction depends on knowing the active sales channel reliably and securely.

**Independent Test**: Assign distinct default channels to a user, two roles with priorities, and the company; verify deterministic channel resolution across Sales Order creation and POS, and confirm unauthorized channel submissions are rejected server-side.

**Acceptance Scenarios**:

1. **Given** an employee with an explicit User Default Channel that is active and permitted, **When** they open Sales Order creation, **Then** the system pre-selects their User Default Channel and loads its eligible price lists and permitted warehouses.
2. **Given** an employee with no User Default Channel but two active roles assigned different default channels with distinct priorities, **When** they open Sales Order creation, **Then** the system selects the default channel of the higher-priority role.
3. **Given** an employee with two active roles having conflicting default channels and no priority difference, **When** they open Sales Order creation, **Then** the system does not auto-select an arbitrary channel and prompts the user to manually choose from their allowed active channels.
4. **Given** a POS cashier assigned to a POS terminal linked to the POS sales channel, **When** they operate checkout or attempt to submit an unauthorized channel identifier, **Then** the terminal uses its authorized POS channel and rejects unauthorized channel switches.

---

### User Story 2 - Centralized Pricing & Customer-Specific Pricing (Priority: P1)

Sales and POS share a single authoritative pricing decision flow that resolves company base prices, price lists, quantity tiers, customer group pricing, and negotiated customer-specific prices (by customer, group, channel, product/variant, UOM, currency, quantity range, and validity dates) without altering confirmed historical orders.

**Why this priority**: Eliminates price divergence between Sales and POS and enables negotiated B2B/VIP customer pricing without maintaining separate full price lists per customer.

**Independent Test**: Configure a regular price of 1,000 EGP and a customer-specific rule of 850 EGP for Customer X; verify both Sales Order and POS return 850 EGP for Customer X, 1,000 EGP for other customers, and that updating the rule later leaves previously confirmed orders unchanged.

**Acceptance Scenarios**:

1. **Given** Customer X has an active, date-valid customer-specific price of 850 EGP for Product A and the regular channel price is 1,000 EGP, **When** an order line or POS cart is priced for Customer X on an eligible channel, **Then** both Sales and POS resolve 850 EGP and display the customer-specific price source.
2. **Given** a draft order or POS cart has manually overridden line prices and the operator switches the customer, **When** prices are recalculated, **Then** the system warns the user of price changes and asks for confirmation before overwriting existing manual overrides.
3. **Given** a sales order is confirmed and a price list or customer-specific rule is later updated, **When** viewing the confirmed order, **Then** its historical unit prices and pricing snapshot remain untouched.

---

### User Story 3 - Price Override Limits & Approval Workflow (Priority: P1)

Authorized employees can manually adjust selling prices within configured limits (scoped by Product/Variant, User, Role, Channel, and Company), with price decreases and increases evaluated separately against the engine-generated reference price, and out-of-limit overrides gated by approval.

**Why this priority**: Prevents unauthorized margin erosion and closes the gap where client-submitted prices or reusable approvals could bypass discount limits.

**Independent Test**: Configure a 5% override limit for a sales employee; verify a 3% reduction succeeds with a required reason, a 10% reduction triggers an approval request and blocks order finalization until approved by another authorized user, and changing line price/quantity invalidates stale approvals.

**Acceptance Scenarios**:

1. **Given** an employee with a 5% maximum discount override limit and a reference price of 1,000 EGP, **When** they request a manual price of 960 EGP (4% decrease) with a valid reason, **Then** the override is accepted within limit.
2. **Given** the same employee requests 900 EGP (10% decrease), **When** saving or submitting for finalization, **Then** the system creates a line-bound approval request, marks the line as Approval Required / Pending Approval, and blocks finalization until decided.
3. **Given** an approved override for 900 EGP on line 1, **When** the employee changes the requested price to 850 EGP or changes product/quantity/customer/channel, **Then** the prior approval is invalidated and fresh validation runs.
4. **Given** an employee requests a manual price increase above reference price where price increases are allowed, **When** validated, **Then** the increase is not treated as a discount and follows price-increase policy rules.

---

### User Story 4 - Minimum Selling Price Protection (Priority: P2)

Products and variants enforce a minimum selling price floor evaluated on the net effective unit price (after line discounts, allocated order-level discounts, and promotions, before tax), blocking finalization unless an authorized minimum-price exception approval is granted.

**Why this priority**: Ensures employee overrides and promotional stacking cannot accidentally sell inventory below cost or margin floor.

**Independent Test**: Set a minimum selling price of 900 EGP on a product; verify an employee with a 20% override limit attempting to sell at 850 EGP (or a promotion discounting net price below 900 EGP) is blocked and routed for minimum-price exception approval.

**Acceptance Scenarios**:

1. **Given** Product A has an active minimum selling price of 900 EGP and a user has a 20% discount limit on a 1,000 EGP item, **When** the user requests 850 EGP, **Then** the system flags a Minimum Price violation, requires a reason, and blocks finalization until an authorized minimum-price exception approval is granted.
2. **Given** a variant-specific minimum selling price is configured and variant override is enabled, **When** selling that variant, **Then** the variant minimum takes precedence over the product minimum.
3. **Given** a confirmed exception approval for 850 EGP on a specific line, **When** an approver other than the requester approves it, **Then** the order revalidates and can be finalized for that exact line and price.

---

### User Story 5 - Channel-Specific Promotions & Coupon Validation (Priority: P2)

Marketing and sales teams can restrict promotions and coupons to specific sales channels (both channel types and individual sales channels), ensuring promotions only apply on authorized channels and re-evaluate whenever the sales channel changes.

**Why this priority**: Prevents POS-only or Online-only campaigns from leaking into Direct Sales or B2B Wholesale orders.

**Independent Test**: Configure a promotion enabled only for POS and an online-only coupon; verify POS applies the POS promotion, Direct Sales excludes it, and redeeming the online coupon on POS or Direct Sales is rejected server-side.

**Acceptance Scenarios**:

1. **Given** a promotion restricted to the POS channel, **When** calculating promotions for a POS cart vs a Direct Sales order with identical items, **Then** the promotion applies only to the POS cart and shows as ineligible on Direct Sales.
2. **Given** a coupon tied to an Online-only promotion, **When** a user attempts to validate or redeem the coupon on a POS or Direct Sales transaction, **Then** the backend rejects the coupon with a channel restriction reason.
3. **Given** a draft sales order with an active channel promotion, **When** the sales channel is changed to a channel where that promotion is ineligible, **Then** promotions are automatically re-evaluated and the ineligible promotion is removed with an explanation.

---

### User Story 6 - Immutable Price Change Audit & Centralized Sales Settings UI (Priority: P3)

All manual price adjustments, override limit decisions, minimum price violations, customer-specific rule applications, and approval decisions are captured in an immutable server-generated audit trail, alongside a unified Sales Settings hub to configure and preview all policies.

**Why this priority**: Provides full commercial traceability for auditors and gives administrators a single place to govern channels, overrides, minimum prices, customer pricing, and approvals.

**Independent Test**: Perform manual price changes and approvals in Sales and POS; verify append-only audit rows appear on the Order Price History tab and global Audit Log with filters and permission-gated export, and verify Sales Settings tabs save and preview effective policies.

**Acceptance Scenarios**:

1. **Given** an employee changes a unit price and a manager approves it, **When** an authorized user views the Sales Order Price History tab or the global Price Audit Log, **Then** the log displays original reference price, previous price, requested/approved/final prices, discount percentage, reason, actor, approver, channel, and timestamp.
2. **Given** an ordinary sales user or authenticated client attempts to edit or delete a price audit record, **When** submitted, **Then** the system rejects any modification or deletion.
3. **Given** an administrator with `sales.settings.view` and management permissions opens Sales Settings, **When** they configure defaults, override policies, minimum price policies, customer pricing, promotions, and approval rules, **Then** effective policy previews reflect the deterministic precedence immediately.

---

### Edge Cases

- **Conflicting Customer-Specific Rules**: Two active rules with equal specificity and priority for the same customer, product, and UOM must fail closed as an unresolved conflict rather than picking an arbitrary price.
- **Concurrent Approval Decisions**: Two approvers deciding the same override or minimum-price request simultaneously must allow only one valid state transition and reject the stale second decision.
- **Currency & UOM Mismatches**: Pricing rules, minimum prices, and fixed-amount promotions in a different currency or sales UOM must convert via approved exchange rates and product UOM conversion factors, or fail closed if no valid rate/conversion exists.
- **Zero or Negative Prices**: Requested prices at or below zero must be rejected unless an explicitly authorized free-item/gift workflow applies.
- **Offline POS Pricing**: Cached POS pricing snapshots must respect TTL and flag fallback usage without silently bypassing minimum price or override policies upon sync.
- **Missing Minimum Price**: When a product has no minimum selling price configured, behavior must follow the company's explicit missing-minimum-price policy (allow, warn, or block).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST resolve a user's default sales channel deterministically in priority order: (1) Explicit User Default Channel, (2) Explicit Role Default Channel ordered by configured role priority, (3) Company Default Channel, (4) Manual selection if no valid default exists.
- **FR-002**: System MUST reject transactions on inactive or unauthorized sales channels on the backend regardless of client-submitted channel IDs, and enforce branch and warehouse access alongside channel permissions.
- **FR-003**: System MUST route all Sales Order and POS pricing resolutions, recalculations, and pre-finalization validations through a single centralized backend Pricing Engine returning reference price, applied price list/rule, customer rule, promotions, discounts, override details, minimum selling price, tax reference, final unit/line amounts, warnings, approval requirements, and calculation version.
- **FR-004**: System MUST treat client-submitted unit prices on Sales Orders and POS carts strictly as requested manual overrides evaluated against the engine-generated reference price—never skipping server price resolution.
- **FR-005**: System MUST support customer-specific pricing rules scoped by customer, customer group, sales channel, price list, product/variant, UOM, currency, quantity bounds, validity window, priority, and active/approval status via an additive direct rule model integrated into the existing Price List Engine, with `CustomerGroup.discountPercent` applied only as a fallback when no higher-specificity customer or group rule matches.
- **FR-006**: System MUST preserve historical pricing snapshots on all confirmed Sales Orders and posted POS Invoices so subsequent Price List or customer pricing updates never alter historical transactions.
- **FR-007**: System MUST support Price Override Policies configurable at Product/Variant, User, Role, Sales Channel, and Company levels with deterministic precedence that prevents a higher-specificity rule from silently weakening a stricter security restriction, tracking max discount %, optional max absolute reduction, separate price-increase vs price-decrease flags, reason requirement, and approval threshold.
- **FR-008**: System MUST compute manual discount percentage against the engine-generated reference price (`((Reference - Requested) / Reference) × 100`), avoid treating price increases as discounts, and bind override approvals strictly to the exact order line, item, context, and requested price.
- **FR-009**: System MUST enforce Minimum Selling Prices configurable at Company, Product, Variant (when override allowed), and Channel levels, validated against the net unit selling price after line discounts and allocated order-level/promotional discounts and before tax.
- **FR-010**: When a requested price or promotional discount results in a net unit price below the effective Minimum Selling Price, system MUST block finalization for manual overrides until an exception approval is granted, and for automatic promotions MUST enforce the company's configured Minimum Price vs. Promotion policy (`CAP_AT_MINIMUM`, `BLOCK_REQUIRE_APPROVAL`, or `EXCLUDE_PROMO`).
- **FR-011**: System MUST enforce dual-control separation of duties (forbidding self-approval) by default for Price Overrides and Minimum Price Exceptions, permitting self-approval only when explicitly enabled in company Sales Settings AND permitted by the matching Approval Policy.
- **FR-012**: System MUST record immutable, append-only backend audit entries for manual price increases/decreases, discount overrides, minimum price violations, approval requests/decisions, price recalculations, customer-specific pricing applications, promotion changes, and pricing rule edits—with server-generated actor identity and timestamps.
- **FR-013**: System MUST restrict promotions and coupons by sales channel (supporting both channel categories and specific sales channel assignments), reject ineligible coupons server-side, and re-evaluate promotions whenever the sales channel changes.
- **FR-014**: System MUST protect all new settings, channels, pricing rules, override policies, minimum prices, approvals, and audit exports using the existing RBAC permission catalog, screen registry, and Row-Level Security policies without resetting or overwriting existing role permissions.
- **FR-015**: System MUST preserve existing inventory reservation, Goods Issue stock deduction timing, payment allocation, and invoice lifecycle rules without deducting stock on invoice issuance.

### Key Entities

- **Sales Channel Assignment**: Maps default and allowed sales channels to companies, roles (with priority), and employees, governing channel eligibility and resolution.
- **Price Override Policy**: Defines allowed manual price adjustment bounds (max discount %, max amount reduction, increase/decrease permissions, reason & approval rules) across company, channel, role, user, and product/variant scopes.
- **Customer Pricing Rule**: Represents negotiated pricing for a specific customer or customer group with optional channel, quantity range, UOM, currency, priority, and effective dates.
- **Minimum Selling Price**: Defines the lowest permitted net pre-tax unit selling price for a product, variant, or channel with effective dates and exception approval rules.
- **Price Change Audit Entry**: Append-only historical record linking actor, role, channel, order/POS transaction, reference/previous/requested/approved/final prices, discount %, minimum price, rule/promotion references, reason, and approval decision.
- **Promotion Channel Eligibility**: Associates promotion versions and coupons with allowed or excluded sales channels.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of Sales Orders and POS checkouts for identical customer, product/variant, quantity, UOM, currency, channel, and date produce identical unit prices and net line totals from the shared pricing flow.
- **SC-002**: Users with assigned default channels land on their expected channel automatically on 100% of Sales screen opens, and 100% of unauthorized channel requests are rejected before saving or finalizing an order.
- **SC-003**: 100% of manual price overrides exceeding configured limits or falling below configured Minimum Selling Prices are blocked from finalization until an authorized, non-stale approval decision is recorded.
- **SC-004**: 100% of manual price adjustments and exception approvals generate an immutable audit entry traceable from the order or POS transaction detail view within the same transaction.
- **SC-005**: Channel-restricted promotions and coupons apply with 0% leakage onto non-eligible sales channels, and updating Price Lists after order confirmation results in 0% alteration to historical confirmed orders.
- **SC-006**: Bulk cart pricing preview for up to 50 order lines completes within normal interactive response expectations (< 500 ms under standard load) with zero regressions across existing Sales, POS, Price List, Promotion, Inventory, and RBAC test suites.

## Assumptions

- Existing RBAC (`modules`, `screens`, `permissions`, `roles`, `employee_role_assignments`, `user_permission_overrides`) and PostgreSQL RLS helpers (`current_company_id`, `current_employee_id`, `has_permission`, `has_branch_scope`, `has_warehouse_scope`) remain the sole authorization mechanism.
- Existing `SalesOrder` and `SalesInvoice` tables and Goods Issue (`SalesGoodsIssueService`) stock deduction workflows remain the source of truth for commercial execution and inventory custody.
- `PosTerminal.salesChannelId` remains authoritative for physical POS terminals so ordinary cashiers cannot switch channels at the register unless explicitly authorized.
- All monetary and percentage fields continue to use exact decimal arithmetic (`DECIMAL(18,4)` / `DECIMAL(7,4)`) with zero floating-point math.
- Existing `sales.settings` screen registry entry (`id: 259`, `/sales/settings`) will be realized as the unified Sales Settings hub rather than creating duplicate settings screens.
