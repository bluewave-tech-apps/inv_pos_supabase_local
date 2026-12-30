# Feature Specification: Centralized Tax Management Module – Inventory & POS

**Feature Branch**: `023-tax-management-module`  
**Created**: 2026-12-07  
**Status**: Draft  
**Phase 0 Audit**: [phase-0-audit.md](./phase-0-audit.md)  
**Input**: User description: "Centralized Tax Management Module – Inventory & POS supporting inclusive and exclusive product pricing, product-level tax assignments, explicit variant inheritance and override (including zero-tax override), multiple/compound/fixed/effective-dated taxes, company tax configuration, conditional tax rules, customer tax exemptions, centralized authoritative tax calculation, POS/Sales/Invoice/Refund snapshot integration, reporting, immutable audit history, and role-based access control."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Company Tax Configuration, Effective-Dated Rates & Tax Groups (Priority: P1)

A finance or tax administrator configures company-isolated taxes (supporting percentage-based and fixed-amount taxes, compound and non-compound behavior, and calculation order), maintains non-overlapping effective-dated tax rate schedules, combines multiple taxes into reusable tax groups, and sets company-wide tax defaults such as default pricing mode and rounding policy.

**Why this priority**: Every downstream product assignment, POS cart calculation, sales order, invoice, and tax report depends on accurate, company-isolated tax definitions and date-valid rates.

**Independent Test**: Create a company VAT (14% percentage, non-compound, sequence 1), an excise levy (fixed amount or compound percentage, sequence 2), and a tax group combining both; assign scheduled rate changes with non-overlapping effective dates; verify overlapping dates are rejected, historical rate lookup returns the rate active on a past date, and deleting a tax referenced by a finalized transaction is blocked.

**Acceptance Scenarios**:

1. **Given** an administrator in Company A creates a percentage tax with an effective-from date of `2026-01-01`, **When** they attempt to add a second rate period for the same tax whose dates overlap `2026-01-01` onward, **Then** the system rejects the overlapping rate period with a clear validation message.
2. **Given** a tax has a historical rate of `10%` (`2025-01-01` to `2025-12-31`) and a current rate of `14%` (`2026-01-01` onward), **When** tax is evaluated for a transaction dated `2025-06-15`, **Then** the system resolves the `10%` rate rather than the `14%` rate.
3. **Given** a company configures a tax group containing two active taxes (one non-compound and one compound), **When** the tax group is updated or deactivated, **Then** only records owned by that company are accessible, and any tax already referenced on a finalized transaction cannot be deleted (only deactivated).
4. **Given** an administrator configures company tax settings (default inclusive/exclusive pricing mode, rounding precision, rounding method, and rounding level), **When** saved, **Then** new calculations without a more specific price list pricing mode inherit those company defaults immediately.

---

### User Story 2 - Product Tax Assignment & Explicit Variant Tax Override (Priority: P1)

A catalog manager assigns one or more taxes or tax groups to a product with explicit priority and active status, and explicitly configures each product variant to either inherit the product's taxes or override them—including overriding with zero taxes—while clearly seeing inherited, overridden, and effective taxes with their active rates and effective dates.

**Why this priority**: Commercial catalogs frequently sell tax-exempt or differently taxed variants (such as medical/children's items or gift packaging) under a standard taxed product, and multi-tax products require clean inheritance without ambiguity.

**Independent Test**: Assign two taxes to a product; verify Variant A set to **Inherit** resolves both product taxes, Variant B set to **Override** with a different single tax resolves only its override tax, and Variant C set to **Override** with an empty tax list resolves zero tax—while the UI clearly distinguishes inherited vs. overridden vs. effective taxes.

**Acceptance Scenarios**:

1. **Given** Product P has VAT (14%) and Municipal Fee (2%) assigned and Variant V1 is set to **Inherit** product taxes, **When** viewing Variant V1 or resolving its taxes, **Then** Variant V1 displays both inherited taxes with their current rates and effective dates.
2. **Given** Variant V2 of Product P is switched to **Override** mode with a single 5% Reduced Tax assigned, **When** viewing Variant V2 or resolving its taxes, **Then** Variant V2 ignores Product P's taxes and resolves only the 5% Reduced Tax.
3. **Given** Variant V3 of Product P is switched to **Override** mode with zero assigned taxes, **When** viewing Variant V3 or resolving its taxes, **Then** Variant V3 explicitly resolves as tax-free (0% / 0.00 tax) rather than falling back to Product P's taxes.
4. **Given** a catalog manager attempts to assign a tax or tax group belonging to another company or marked inactive, **When** saving the product or variant tax configuration, **Then** the system rejects the invalid assignment before persistence.

---

### User Story 3 - Centralized Authoritative Tax Calculation (Priority: P1)

Sales, POS, and pricing workflows rely on a single centralized calculation process that resolves applicable taxes, expands tax groups, evaluates rules and customer exemptions, supports both tax-inclusive and tax-exclusive pricing, processes compound and fixed taxes in sequence, allocates line and order-level discounts proportionally, applies configured rounding, and produces deterministic line and document breakdowns without trusting client-submitted tax amounts or rates.

**Why this priority**: Eliminating divergent tax math across POS, Sales Orders, and Invoices prevents financial discrepancies, penny drift, and client-side tampering.

**Independent Test**: Submit identical cart/order inputs (mixing tax-inclusive/exclusive prices, line discounts, order-level discounts, compound taxes, and fixed per-unit taxes) from POS and Sales Order flows and verify both produce identical, deterministic line taxable amounts, per-tax amounts, total tax, and grand total—and verify that altered client-submitted tax values are ignored.

**Acceptance Scenarios**:

1. **Given** a tax-exclusive item priced at 100.00 with a 10% line discount, a 14% primary tax, and a 5% compound tax (calculated on price + primary tax), **When** calculated for quantity 1, **Then** the taxable base is 90.00, the primary tax is 12.60, the compound tax is 5.13 (`5%` of `102.60`), total tax is 17.73, and the line grand total is 107.73.
2. **Given** a tax-inclusive item priced at 114.00 with a 14% VAT and no discounts, **When** calculated for quantity 1, **Then** the system extracts a taxable base of 100.00, tax of 14.00, and keeps the grand total at 114.00.
3. **Given** an order has two taxable lines totaling 200.00 and 100.00 before tax and an order-level discount of 30.00, **When** calculated, **Then** the order-level discount is allocated proportionally (20.00 and 10.00) before computing taxable amounts and taxes.
4. **Given** a client request submits tampered tax rates or zeroed tax amounts during checkout or order submission, **When** processed by the centralized calculation flow, **Then** the system ignores client-supplied tax numbers and uses only server-resolved authoritative amounts.

---

### User Story 4 - POS Live Tax Recalculation & Immutable Checkout Snapshots (Priority: P1)

A cashier operating the POS sees live, accurate Subtotal, Discount, Taxable Amount, Individual Tax Breakdown, Total Tax, and Grand Total updates whenever items, variants, quantities, customer, sales channel, branch, price list, or discounts change—or when a suspended order is resumed—and upon checkout completion the system revalidates all inputs, prevents duplicate finalization, preserves register/shift/payment/inventory behavior, and stores immutable tax snapshots.

**Why this priority**: POS is the highest-volume transaction point; cashiers and receipts require instant accurate breakdowns while finance requires tamper-proof, non-duplicable checkout snapshots.

**Independent Test**: Add multiple taxed items to a POS cart, change customer to an exempt customer, apply a discount, suspend and resume the order, and finalize payment; verify live breakdown updates at every step, verify duplicate checkout submission replays safely without double-charging or duplicating tax snapshots, and verify subsequent tax rate changes leave the posted receipt untouched.

**Acceptance Scenarios**:

1. **Given** an active POS cart with taxed items, **When** the cashier adds a product, switches a variant, updates quantity, changes customer/channel/branch/price list, modifies discounts, or resumes a suspended order, **Then** the POS automatically recalculates and displays Subtotal, Discount, Taxable Amount, Individual Tax Breakdown, Total Tax, and Grand Total.
2. **Given** a cashier initiates checkout on a POS terminal, **When** checkout is finalized, **Then** the system revalidates pricing, tax assignments, and customer exemptions, persists immutable transaction tax snapshots, updates inventory and payment/shift counters normally, and blocks duplicate finalization for the same checkout request.
3. **Given** a POS receipt is finalized under a 14% VAT rate and the tax rate is later updated to 15%, **When** the finalized invoice or receipt is reopened or reprinted, **Then** it displays the exact historical 14% tax breakdown captured at checkout.

---

### User Story 5 - Sales Orders, Invoices & Snapshot-Based Refund Tax Reversals (Priority: P2)

Commercial sales orders and invoices capture complete, immutable per-tax snapshots on every line, and when a full or partial return/refund occurs, the system reverses taxes proportionally from the original invoice's saved tax snapshots (rather than current tax rates) while publishing standard financial/accounting events.

**Why this priority**: Commercial orders span days or weeks across rate changes, and partial refunds across tax-inclusive, multi-tax, or fixed-tax invoices must reverse the exact tax originally collected.

**Independent Test**: Finalize an invoice containing a 14% VAT line and a fixed-fee line, then change the product's tax rate to 15%; process a 50% partial return on the original invoice and verify the refund reverses exactly 50% of the historical 14% VAT and fixed tax without over- or under-refunding on tax-inclusive lines.

**Acceptance Scenarios**:

1. **Given** a sales order or invoice is finalized, **When** inspecting any transaction line, **Then** it preserves the applied tax name, code, rate, tax type, taxable amount, tax amount, calculation method, compound setting, calculation sequence, pricing mode, currency, and calculation version, and prevents edits to completed snapshots.
2. **Given** an invoice originally charged 14% VAT and was later followed by a rate increase to 15%, **When** a user creates a partial or full refund against that invoice, **Then** the refund calculates reversed tax strictly from the original invoice's tax snapshot (pro-rated by returned quantity) and emits the standard refund accounting event.
3. **Given** an invoice was created using Tax-Inclusive pricing (e.g., 114.00 total = 100.00 net + 14.00 VAT), **When** the item is returned in full, **Then** the total refund equals 114.00 (100.00 net + 14.00 reversed VAT), never double-counting tax.

---

### User Story 6 - Conditional Tax Rules, Customer Exemptions & Authorized Overrides (Priority: P2)

Tax administrators define structured, prioritized conditional tax rules (scoped by product, variant, category, customer, customer group, sales channel, branch, transaction type, and effective date) with strict validation and deterministic conflict resolution; manage customer tax exemption certificates with approval workflows; and govern sensitive manual tax overrides through authorized request and approval controls.

**Why this priority**: B2B, wholesale, export, and multi-branch operations require channel/branch/customer-specific tax treatment and strict audit control over exemptions and overrides.

**Independent Test**: Configure a channel-specific tax rule and a date-bounded customer exemption certificate requiring approval; verify unapproved or expired exemptions do not reduce tax, approved valid exemptions zero out covered taxes with recorded justification, conflicting equal-priority rules resolve deterministically or fail safely per policy, and unauthorized tax overrides are blocked.

**Acceptance Scenarios**:

1. **Given** a tax rule applies a special tax rate for the Wholesale channel at Branch B effective `2026-06-01`, **When** a transaction occurs on Wholesale at Branch B on `2026-06-15`, **Then** the rule is evaluated according to configured priority and conflict-resolution rules without allowing arbitrary executable scripts in rule conditions.
2. **Given** Customer C holds an approved, date-valid exemption certificate for VAT, **When** Customer C purchases an eligible item on a date within the certificate validity window, **Then** the covered VAT is exempted and recorded in the transaction tax breakdown; if the certificate is expired, revoked, or pending approval, normal tax applies.
3. **Given** an operator requests a manual tax override during a sale without direct approval authority, **When** submitted, **Then** the system enforces override authorization, routes to an authorized approver (preventing self-approval under dual control), and logs the request, decision, and actor in the audit trail.

---

### User Story 7 - Tax Management Screens, Reporting, Reconciliation & Immutable Audit Trail (Priority: P3)

Authorized users access dedicated screens for managing taxes, rate histories, tax groups, conditional rules, customer exemptions, product/variant assignments, company tax settings, tax reports, and tax audit history—all gated by granular role permissions, dynamic navigation visibility, and company isolation—with comprehensive reporting and permission-controlled export.

**Why this priority**: Operational teams, compliance officers, and accountants need self-service visibility, reconciliation, and exportable audit evidence across all tax activity.

**Independent Test**: Log in with a restricted role (view-only vs. full tax manager vs. auditor vs. unauthorized user); verify navigation items, screen states (loading, empty, error, validation, unauthorized), all 10 tax reports with filters, permission-gated exports, and immutable audit entries showing every configuration and transaction tax change.

**Acceptance Scenarios**:

1. **Given** a user lacks permission for a specific tax screen or action (e.g., updating tax settings or approving exemptions), **When** they attempt to open the screen or trigger the action, **Then** navigation hides unauthorized screens and direct access returns a clear unauthorized state and rejects the request authoritatively.
2. **Given** an authorized finance user opens Tax Reports, **When** they filter by date range, branch, sales channel, tax, product, category, or customer, **Then** they can view Tax Summary, Tax by Rate, Tax by Product, Tax by Category, Tax by Branch, Tax by Sales Channel, Tax Exemptions, Tax Adjustments, Tax Reconciliation, and Tax Audit History, and export only if granted export permission.
3. **Given** any tax definition, rate, group, rule, exemption, product/variant assignment, setting, or manual tax override is created, updated, approved, or deactivated, **When** viewing Tax Audit History, **Then** an immutable chronological record shows actor, timestamp, entity, before/after state, and reason, and cannot be modified or deleted by any application user.

---

### Edge Cases

- **Overlapping or Missing Effective Tax Rates**: Attempting to save overlapping effective periods for the same tax is blocked. If a transaction date falls outside any active rate schedule for an assigned active tax, calculation fails explicitly with a clear configuration error rather than silently applying `0%`.
- **Zero-Tax Variant Override vs. Inherit**: A variant in `override` mode with an empty tax list must yield zero tax (`0.00`), whereas a variant in `inherit` mode must yield the parent product's taxes.
- **Tax-Inclusive Calculation with Multiple, Compound, and Fixed Taxes**: When pricing is tax-inclusive and a line has fixed per-unit taxes plus percentage/compound taxes, fixed taxes are deducted from the gross discounted line amount first (where applicable per calculation sequence), and the remaining net-plus-percentage portion is mathematically decomposed by the combined compound factor so that `taxableAmount + sum(taxes)` reconciles exactly to the discounted inclusive total.
- **Proportional Order-Level Discount & Rounding Residuals**: When an order-level discount is allocated proportionally across lines with differing tax treatments (e.g., 14% VAT line + 0% exempt line), any rounding penny residual on the discount allocation is assigned deterministically (e.g., to the largest eligible line) so line discounts always sum exactly to the order-level discount.
- **Partial & Multi-Step Refunds**: Multiple partial returns against the same invoice must never refund more tax than originally collected per line and per tax component, tracking remaining refundable tax alongside remaining refundable quantity.
- **Historical Tax Deletion Attempt**: Deleting any tax or tax rate that appears in a finalized order, invoice, return, or tax snapshot is strictly blocked; users are guided to deactivate the tax or end-date the rate instead.
- **Conflicting Equal-Priority Tax Rules**: If two active rules match the exact same context with identical priority and conflict policy requires deterministic ordering or strict conflict rejection, the engine resolves or rejects predictably—never choosing randomly.
- **Exemption Expiry Between Draft and Finalization**: If a customer exemption expires or is revoked after a draft order/suspended cart was created but before checkout finalization, finalization revalidation catches the change, recalculates taxes accurately, and notifies the user before completing payment.
- **Cross-Company Isolation**: Attempting to link a Company A product, variant, customer, branch, or sales channel to a Company B tax, tax group, rule, or exemption is rejected at validation and access-control boundaries.
- **Zero or Negative Line Amounts**: When discounts reduce a line's net amount to zero, percentage taxes evaluate to `0.00`; fixed per-unit taxes follow explicit company policy (e.g., waived on 100%-discounted/gift lines or applied per unit) consistently across preview and finalization.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST isolate all tax definitions, tax rates, tax groups, tax settings, conditional tax rules, customer exemptions, product/variant assignments, transaction tax snapshots, and tax audit records by company, preventing any cross-company visibility or cross-company assignment.
- **FR-002**: System MUST support multiple tax calculation methods (**Percentage** and **Fixed Amount**), **Compound** vs. **Non-Compound** tax behavior, explicit calculation sequence/order, and active/inactive lifecycle states.
- **FR-003**: System MUST maintain effective-dated tax rate schedules (`effectiveFrom` and optional `effectiveTo`), resolve the active rate using the transaction date, validate that `effectiveTo` is after `effectiveFrom`, and enforce non-overlapping effective date intervals for the same tax.
- **FR-004**: System MUST prevent deletion of any tax or tax rate referenced by historical transactions, snapshots, or orders, supporting safe deactivation or rate end-dating instead.
- **FR-005**: System MUST support reusable **Tax Groups** containing multiple ordered taxes per company and allow assigning both individual taxes and tax groups to products and variants.
- **FR-006**: System MUST provide **Company Tax Settings** governing default pricing mode (Tax Inclusive vs. Tax Exclusive), rounding method, rounding precision, rounding level (per-line vs. document tax summary), fixed-tax treatment on zero-value/gift lines, and tax rule conflict-resolution behavior.
- **FR-007**: System MUST support assigning multiple taxes and/or tax groups at the **Product** level with assignment priority and active/inactive status, validating company ownership and active tax configuration.
- **FR-008**: System MUST add an explicit **Tax Assignment Mode** (`inherit` or `override`) on **Product Variants**, where `inherit` resolves taxes from the parent product and `override` resolves exclusively from the variant's assigned taxes—explicitly supporting an `override` with zero assigned taxes (tax-free variant).
- **FR-009**: Product and Variant management screens MUST display Inherited Taxes, Variant Override mode and assignments, Effective Resolved Taxes, Active Rates, and Effective Dates.
- **FR-010**: System MUST provide a single **Centralized Authoritative Tax Engine** encompassing tax resolution, rule evaluation, calculation, rounding, snapshot generation, and assignment/input validation—used identically by POS, Sales Orders, Invoices, and Pricing previews.
- **FR-011**: System MUST execute all financial and tax arithmetic using exact fixed-decimal precision (zero binary floating-point arithmetic) to guarantee deterministic, reproducible results matching stored precision.
- **FR-012**: The Tax Calculation Engine MUST support both **Tax Inclusive** and **Tax Exclusive** pricing, **multiple taxes** per line, **compound** (tax-on-tax) and **non-compound** sequencing, **percentage** and **fixed** taxes, line-level discounts, proportionally allocated order-level discounts, and configurable rounding—returning both line-level and document-level breakdowns.
- **FR-013**: Authoritative transaction processing (POS checkout, Sales Order creation/update/confirmation, Invoice issuance) MUST treat server-calculated taxes as authoritative and MUST NOT trust tax amounts or tax rates submitted by the client.
- **FR-014**: POS MUST automatically recalculate and display Subtotal, Discount, Taxable Amount, Individual Tax Breakdown, Total Tax, and Grand Total whenever a product is added, variant changes, quantity changes, customer changes, sales channel changes, branch changes, price list changes, discounts change, or a suspended order is resumed.
- **FR-015**: At POS checkout and Sales Order/Invoice finalization, the system MUST revalidate pricing, tax assignments, conditional rules, and customer exemptions, recalculate authoritative totals, enforce idempotency to prevent duplicate finalization, persist immutable transaction tax snapshots, and preserve existing POS sessions, shifts, cash drawers, payment processing, and inventory stock deduction workflows.
- **FR-016**: Sales Order Lines and Sales Invoice Lines MUST store complete, immutable per-tax snapshots preserving applied tax name and code, applied rate, tax type, taxable amount, tax amount, calculation method, compound configuration, calculation sequence, pricing mode (inclusive/exclusive), currency, and calculation version; completed snapshots MUST NOT be editable through normal application operations.
- **FR-017**: Full and partial Returns/Refunds MUST reverse tax allocations strictly from the original transaction's preserved tax snapshots (pro-rated accurately for both inclusive and exclusive original pricing without double-counting tax) and integrate with existing accounting/financial event publishing without introducing duplicate event infrastructure.
- **FR-018**: System MUST support extensible, prioritized **Conditional Tax Rules** evaluated against Product, Variant, Product Category, Customer, Customer Group, Sales Channel, Branch, Transaction Type, Effective Date, and Exemption Certificate, validating rule conditions against a strict structured schema with zero support for user-supplied executable code.
- **FR-019**: System MUST support date-bounded **Customer Tax Exemptions** (scoped by customer or customer group, certificate reference, covered taxes/categories, validity dates, and approval status) and enforce authorized approval workflows for sensitive tax exemptions, tax rules, and manual tax overrides (with dual-control separation of duties by default).
- **FR-020**: System MUST integrate into the existing Modules & Screens Registry and RBAC framework, idempotently seeding and enforcing the 26 permission capabilities: `taxes.view`, `taxes.create`, `taxes.update`, `taxes.deactivate`, `tax_rates.view`, `tax_rates.create`, `tax_rates.update`, `tax_groups.view`, `tax_groups.manage`, `tax_rules.view`, `tax_rules.create`, `tax_rules.update`, `tax_rules.approve`, `tax_assignments.view`, `tax_assignments.manage`, `tax_exemptions.view`, `tax_exemptions.manage`, `tax_exemptions.approve`, `tax_settings.view`, `tax_settings.update`, `taxes.calculate`, `tax_override.request`, `tax_override.approve`, `tax_reports.view`, `tax_reports.export`, and `tax_audit.view`, supporting role assignments, user grant/deny overrides, and dynamic navigation filtering.
- **FR-021**: System MUST enforce strict company-level data isolation, user assignment checks, permission checks, cross-company relationship prevention, restricted snapshot writes, and audit log immutability across all tax data without introducing circular access checks or unsafe privilege elevation.
- **FR-022**: System MUST provide 11 integrated user screens: (1) Tax List, (2) Tax Create/Edit, (3) Tax Rate History, (4) Tax Groups, (5) Tax Rules, (6) Tax Exemptions, (7) Product Tax Assignment, (8) Variant Tax Override, (9) Tax Settings, (10) Tax Reports, and (11) Tax Audit History—each implementing loading, empty, error, validation, and unauthorized states.
- **FR-023**: System MUST provide 10 permission- and company-filtered tax reports: Tax Summary, Tax by Rate, Tax by Product, Tax by Category, Tax by Branch, Tax by Sales Channel, Tax Exemptions, Tax Adjustments, Tax Reconciliation, and Tax Audit History, with export gated by `tax_reports.export`.
- **FR-024**: System MUST record an immutable, append-only **Tax Audit Log** for all tax definitions, rate changes, group updates, rule creations/edits/approvals, exemption creations/approvals, product/variant assignment changes, tax setting updates, and tax override requests/approvals.
- **FR-025**: System MUST maintain backward compatibility with existing products, price lists, POS terminals, historical orders, historical invoices, and financial lookups so existing workflows continue functioning seamlessly during and after rollout.

### Key Entities

- **Tax**: Company-owned statutory or commercial tax definition including unique code within company, name, tax type/category, calculation method (percentage or fixed), compound flag, calculation sequence, active status, and audit metadata.
- **Tax Rate**: Effective-dated rate record linked to a Tax, storing percentage rate or fixed amount, non-overlapping `effectiveFrom` / `effectiveTo` date range, active status, and audit metadata.
- **Tax Group & Tax Group Item**: Reusable company-owned collection of multiple ordered Taxes that can be assigned collectively to products, variants, or rules.
- **Company Tax Settings**: One-per-company configuration defining default pricing mode (inclusive/exclusive), rounding method, rounding precision, rounding scope (line vs. summary), rule conflict strategy, and override/exemption governance defaults.
- **Tax Rule**: Prioritized, date-bounded conditional rule matching structured criteria (product, variant, category, customer, customer group, sales channel, branch, transaction type) to add, replace, or exempt taxes, with approval status.
- **Tax Exemption**: Date-bounded customer or customer-group exemption record with certificate number, scope (all taxes or specific taxes/categories), approval status, approver, and justification.
- **Product Tax Assignment & Variant Tax Assignment**: Explicit tax or tax-group links on Products (with priority and active status) and on Product Variants governed by the variant's `tax_assignment_mode` (`inherit` or `override`).
- **Transaction Line Tax Snapshot**: Immutable per-tax calculation record attached to finalized Sales Order Lines, Sales Invoice Lines, and Refund/Return reversals preserving tax name, code, rate, tax type, taxable amount, tax amount, calculation method, compound flag, sequence, pricing mode, currency, and calculation version.
- **Tax Audit Log**: Immutable append-only historical record capturing actor, timestamp, action type, target entity, before/after snapshots, and reason across all tax configuration, assignment, exemption, and override actions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of identical transaction inputs across POS checkout, Sales Orders, and Invoices produce identical line taxable amounts, per-tax breakdowns, total tax, and grand totals matching exact fixed-decimal reference calculations to 4 decimal places.
- **SC-002**: 100% of product variants configured in `override` mode with zero taxes resolve to zero tax, and 100% of variants in `inherit` mode resolve their parent product's effective taxes on the transaction date.
- **SC-003**: 100% of finalized POS receipts, Sales Orders, and Invoices retain their exact original tax amounts and tax breakdowns after any subsequent tax rate, tax group, rule, or product assignment updates.
- **SC-004**: 100% of full and partial refunds against finalized invoices reverse tax proportionally from the original transaction's tax snapshot without under-refunding or double-counting tax on inclusive or exclusive invoices.
- **SC-005**: Live POS cart tax recalculation completes in under 1 second for carts up to 50 line items under standard operating conditions.
- **SC-006**: 100% of attempts to view, modify, or link tax records across different companies, or to perform tax operations without the required role/override permission, are rejected.
- **SC-007**: 100% of attempts to create overlapping effective tax rate periods or delete historically referenced tax definitions are prevented with actionable validation messages.
- **SC-008**: All 10 Tax Reports accurately reconcile collected, exempted, and refunded tax totals against finalized invoices and refund records within the selected company and filter scope.
- **SC-009**: 100% of tax configuration, rule, exemption, assignment, and override mutations generate an immutable audit trail entry without gaps.
- **SC-010**: 100% of existing Inventory, POS session/shift/cash-drawer, Payment, Sales Order, and Refund regression workflows continue to pass without functional regression.

## Assumptions

- **Pricing Mode Precedence**: When a Price List version explicitly specifies Tax Inclusive or Tax Exclusive pricing, that setting governs the price input mode for lines priced from that Price List; otherwise, Company Tax Settings' default pricing mode applies.
- **Rounding Defaults**: New companies initialize with standard Half-Up rounding to the transaction currency's standard decimal precision (2 decimal places for display/settlement, 4 decimal places for internal line/snapshot storage), configurable per company.
- **Fixed Tax Behavior**: Fixed-amount taxes apply per line quantity unit in the transaction currency, evaluate to zero on zero-quantity lines, and reverse proportionally to returned quantity during snapshot-based refunds.
- **Approval Separation of Duties**: By default, users who submit tax exemption requests, tax rule approvals, or manual tax overrides cannot approve their own requests (dual control), aligning with existing approval governance unless explicitly configured otherwise at company level.
- **Reuse of Platform Infrastructure**: Existing authentication, company/branch/warehouse scoping, role and user-override RBAC, approval workflows, POS register/shift/payment/inventory deduction flows, and outbox-based accounting event publishing are extended rather than duplicated.
