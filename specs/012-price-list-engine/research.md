# Research & Architecture Decisions: Price List Management Module & Centralized Pricing Engine

**Branch**: `012-price-list-engine` | **Date**: 2026-11-12 | **Spec**: [spec.md](./spec.md)  
**Status**: Completed  

---

## Executive Architecture Summary

The **Price List Management Module & Centralized Pricing Engine** provides an auditable, high-performance, single-company pricing architecture integrated into the existing Inventory & POS platform. All sales channels (POS, Sales Orders, E-commerce, Invoices) resolve commercial pricing strictly through a single backend service (`PricingResolutionService`), eliminating client-side price trust and disparate channel calculations.

This document records the foundational architectural decisions, evaluation of alternatives, performance optimizations, and mathematical/logical constraints underpinning the implementation.

---

## Architectural Decision Records (ADRs)

### ADR-01: Hierarchical Specificity Resolution & Conflict Interception

#### Context
A customer purchasing a product in a retail store or online channel may be eligible for multiple active Price Lists (e.g., Company Retail List, Branch Holiday Special, VIP Loyalty Group, and a bespoke Customer Contract). The engine must deterministically resolve which Price List assignment governs the transaction line without ambiguity or arbitrary database ordering.

#### Decision
Implement a fixed Specificity Hierarchy Ranking with secondary Priority sorting and hard conflict interception:

| Scope Type | Specificity Rank | Description / Target Entity |
| :--- | :---: | :--- |
| `CUSTOMER` | **700** | Direct individual customer pricing agreement (`target_id = customer_id`) |
| `CUSTOMER_GROUP` | **600** | Customer group membership pricing (`target_id = customer_group_id`) |
| `POS_TERMINAL` | **500** | Terminal-specific checkout counter rate (`target_id = pos_terminal_id`) |
| `STORE` | **400** | Retail store facility (`target_id = store_id`) |
| `BRANCH` | **300** | Operating legal branch / division (`target_id = branch_id`) |
| `SALES_CHANNEL` | **200** | Sales channel (e.g., POS, Web, B2B Portal) (`target_id = channel_id`) |
| `COMPANY` | **100** | Baseline company-wide master price list (`target_id IS NULL`) |

**Algorithm**:
1. Filter active assignments valid at transaction timestamp ($t$): $\text{active} = \text{true} \land \text{valid\_from} \le t \le \text{valid\_to}$.
2. Group eligible assignments by their matching scope against the transaction context.
3. Determine maximum specificity rank: $S_{\max} = \max(S_i)$.
4. Among assignments with $S_i = S_{\max}$, find maximum priority: $P_{\max} = \max(P_k)$.
5. **Conflict Check**: Count eligible assignments where $S_i = S_{\max} \land P_k = P_{\max}$.
   - If $\text{count} == 1$: Exactly one winning assignment is selected.
   - If $\text{count} > 1$: Abort resolution immediately; return structured `CONFLICT` status with candidate IDs. Never pick an arbitrary row, lowest ID, or sort by UUID.

#### Rationale
- **Predictability**: Clear business mental model: individual contract trumps group discount; group discount trumps store pricing; store pricing trumps default retail.
- **Fail-Safe**: If a customer belongs to two Customer Groups with identical priority (e.g., "Wholesale Tier A" and "VIP Loyalty", both at Priority 10), silently picking one creates commercial disputes or margin leakage. A `CONFLICT` forces administrative resolution.

#### Alternatives Considered
- *Weighted Composite Scoring*: Assigning fractional weights to channel, branch, and customer. Rejected as overly complex, opaque to cashiers, and difficult to audit.
- *Best Price (Lowest Price to Customer)*: Automatically picking the cheapest price across all eligible lists. Rejected because enterprise commercial contracts frequently mandate fixed contract prices regardless of temporary retail promotions.

---

### ADR-02: Versioning, Immutable Snapshots, and Historical Query Strategy

#### Context
Prices change over time due to inflation, supplier adjustments, and seasonality. Completed sales transactions, invoices, and accounting audits must permanently reflect the price in effect when the sale occurred. Concurrently, pricing managers must be able to draft and stage future price changes weeks in advance.

#### Decision
Adopt **Append-Only, Effective-Dated Versioning with Explicit State Transitions**:
1. Master `price_lists` record holds permanent identity, code, and type.
2. `price_list_versions` holds version number ($1, 2, 3\dots$), currency, and lifecycle state:
   - `DRAFT`: Fully editable; unpublished; not evaluated by live sales engines.
   - `PENDING_APPROVAL`: Locked for editing; awaiting supervisory sign-off.
   - `APPROVED`: Ready for publication; locked for editing.
   - `PUBLISHED`: Completely immutable; active for pricing resolution.
   - `RETIRED`: Archived; excluded from new resolution; retained for historical reference.
3. **Selection Rule**: The effective version at transaction timestamp $t$ is:
   $$\text{Version}^* = \arg\max_{v \in \text{Versions}} (v.\text{effective\_from}) \quad \text{subject to} \quad v.\text{status} = \text{PUBLISHED} \land v.\text{effective\_from} \le t$$
4. **No `effective_to` Mutation**: Old published versions are NEVER modified to stamp an `effective_to` date. The arrival of a newer published version with a higher `effective_from` logically supersedes it.
5. **Database Enforcement**: PostgreSQL trigger prevents any `UPDATE` or `DELETE` on `price_list_items` and `price_list_quantity_tiers` where the parent version status is `PUBLISHED` or `RETIRED`.

#### Rationale
- Preserves absolute historical auditability.
- Eliminates write locking on historical tables when publishing new versions.
- Ensures zero retroactivity: publishing Version 2 today does not change an unfulfilled order created yesterday.

#### Alternatives Considered
- *Validity Date Windows on Every Item (`start_date`, `end_date` per row)*: Rejected due to severe index bloat, complex overlapping date validation, and high risk of gap errors.
- *Temporal Tables (SQL:2011 system versioning)*: Not natively supported in standard Supabase PostgreSQL without extensions; harder to inspect via standard ORM tools.

---

### ADR-03: Variant Fallback to Base Product Pricing

#### Context
A catalog product (e.g., T-Shirt) may have 20 variants (sizes and colors). Often, 18 variants share the standard $20 base price, while 2 special variants (e.g., 3XL, Embroidered) have a premium $25 price. Requiring pricing managers to duplicate the $20 price 18 times increases draft preparation time and maintenance overhead.

#### Decision
Implement a deterministic two-tier resolution within the selected Price List Version:
1. Search `price_list_items` for exact match on `(version_id, product_id, product_variant_id, uom_id)`.
2. If found $\to$ Price Source = `VARIANT`.
3. If not found:
   - Check system setting `variant_fallback_to_product`.
   - If `TRUE`: Search `price_list_items` for `(version_id, product_id, product_variant_id IS NULL, uom_id)`.
     - If found $\to$ Price Source = `PRODUCT_FALLBACK`.
     - If not found $\to$ `MISSING_PRICE`.
   - If `FALSE` $\to$ `MISSING_PRICE`.
4. **Strict Isolation**: The engine NEVER looks up the base product price in a different Price List or older version. The fallback MUST be satisfied within the exact same resolved Price List Version.

#### Rationale
- Balances operational ergonomics with strict consistency.
- Avoids cross-version or cross-list leakage.

---

### ADR-04: Quantity Tier Evaluation, Boundary Semantics & UOM Normalization

#### Context
Bulk discounts must apply based on sales line volume. For example:
- Tier 1: 1 to 9 units $\to$ $10.00
- Tier 2: 10 to 49 units $\to$ $9.00
- Tier 3: 50+ units $\to$ $8.00

#### Decision
1. **Mathematical Range Semantics**:
   Each tier defines $[\text{min\_quantity}, \text{max\_quantity})$:
   - $\text{min\_quantity}$ is **inclusive** ($Q \ge \text{min\_quantity}$).
   - $\text{max\_quantity}$ is **exclusive** ($Q < \text{max\_quantity}$). If `null`, it represents $+\infty$.
   - A quantity of exactly 10.0000 falls strictly into Tier 2.
2. **UOM Normalization**:
   If a sales line requests 2 "Cartons" (where 1 Carton = 12 Pieces) and the price item is priced in "Pieces":
   $$Q_{\text{normalized}} = 2 \times 12 = 24 \text{ Pieces}$$
   Tier evaluation tests $Q_{\text{normalized}} = 24$, resolving Tier 2 ($9.00/Piece), resulting in:
   $$\text{Line Total} = 24 \times \$9.00 = \$216.00 \quad (\text{or } \$108.00/\text{Carton})$$
3. **Non-Overlapping Constraint**:
   Validated both in Zod schemas and via database check/function to prevent any overlapping tiers within the same price item.

---

### ADR-05: POS Integration & Customer Change Recalculation Workflow

#### Context
In high-throughput POS checkout, cashiers frequently scan items for walk-in customers before scanning a customer loyalty card or selecting a wholesale account. If the selected customer has an entitled price list (e.g., VIP 15% off), prices must be updated, but cashiers must not be surprised by unprompted total changes.

#### Decision
1. **Authoritative Server Resolution**:
   The POS frontend never calculates authoritative line prices. As items are scanned, the POS calls `resolvePricingServerFn`.
2. **Customer Change Event Protocol**:
   When the customer is changed on a non-empty cart:
   - POS calls `recalculateCartServerFn` with the current cart lines and the new customer ID.
   - Backend evaluates pricing for all lines under the new customer context.
   - Backend returns a comparison object:
     ```typescript
     interface CartRecalculationDiff {
       requiresConfirmation: boolean;
       oldGrandTotal: string;
       newGrandTotal: string;
       variance: string;
       lines: Array<{
         lineId: string;
         productName: string;
         oldUnitPrice: string;
         newUnitPrice: string;
         variance: string;
         appliedTier?: string;
       }>;
     }
     ```
   - If `requires_customer_change_confirmation` setting is active:
     - POS displays a modal dialog showing itemized price changes and net impact.
     - Cashier must click **"Confirm Recalculation"** to apply new prices.
     - If cashier clicks **"Cancel"**, the customer selection is reverted, leaving existing cart prices untouched.
3. **Checkout Validation**:
   Upon clicking "Pay", the final checkout payload includes the pricing snapshots. The server validates that no line price was tampered with on the client.

---

### ADR-06: Sales Line Snapshot Schema Strategy

#### Context
Historical transactions must preserve exact pricing snapshots for financial auditing, tax compliance, and accurate return calculations.

#### Decision
Adopt a **Hybrid Column + Structured JSONB Snapshot Strategy** on `sales_order_lines` and `sales_invoice_lines`:
1. **Dedicated Indexed Columns** (for reporting, querying, and referential integrity):
   - `price_list_id` (BigInt, nullable, references `price_lists.id`)
   - `price_list_version_id` (BigInt, nullable, references `price_list_versions.id`)
   - `price_list_item_id` (BigInt, nullable, references `price_list_items.id`)
   - `quantity_tier_id` (BigInt, nullable, references `price_list_quantity_tiers.id`)
   - `original_unit_price` (Decimal(18, 4))
   - `net_unit_price` (Decimal(18, 4))
   - `pricing_resolved_at` (Timestamptz)
2. **Comprehensive Snapshot Column** (`pricing_snapshot` JSONB):
   Contains the complete contextual trace:
   ```json
   {
     "price_list_code": "WHOLESALE-2026",
     "price_list_name": "Standard Wholesale 2026",
     "version_number": 2,
     "specificity_rank": 600,
     "assignment_scope": "CUSTOMER_GROUP",
     "target_entity_id": "14",
     "price_source": "VARIANT",
     "tier_min_quantity": "10.0000",
     "tier_unit_price": "85.0000",
     "tax_inclusive": false,
     "exchange_rate": "1.0000",
     "resolution_timestamp": "2026-11-12T10:00:00Z"
   }
   ```

#### Rationale
- Fast relational joins on IDs for financial reports.
- Complete audit freeze in JSONB ensuring that even if a price list name or code changes in the future, the historical transaction retains the exact text snapshot.

---

### ADR-07: Domain Boundary Segregation: Purchasing & Transfers

#### Context
The prompt mandates strict boundaries: selling price lists must never govern supplier purchase costs or internal stock transfer valuations.

#### Decision
1. **Purchasing Isolation**:
   - `PurchaseOrderLine` and `PurchaseReceiptLine` continue using `SupplierProductPricing` and landed inventory costing.
   - The Selling Pricing Engine is NEVER queried during purchasing workflows.
2. **Transfer Isolation**:
   - `InventoryTransferItem` uses inventory valuation cost (WAC / FIFO layer cost).
   - Selling prices are prohibited from updating destination warehouse inventory valuation.
   - Any retail transfer report is explicitly categorized as an informational estimate and strictly separated from GL accounting entries.
3. **Selling Price Advisor (Advisory Bridge)**:
   - An isolated utility `CostBasedPriceAdvisorService` allows pricing managers to generate draft price suggestions:
     $$\text{Markup Formula: } \text{Price} = \text{Cost} \times (1 + \text{Markup})$$
     $$\text{Margin Formula: } \text{Price} = \frac{\text{Cost}}{1 - \text{Margin}}$$
   - Generated recommendations are written **strictly to an unapproved DRAFT price list version** for human review and approval. Automatic publication is prohibited.

---

### ADR-08: Sub-50ms Performance Strategy for POS Lookups

#### Context
A busy retail cashier scanning items barcode-after-barcode cannot tolerate network or query latency. The pricing resolution for a single line must execute in $< 50\text{ms}$.

#### Decision
1. **Targeted Composite Indexes**:
   - `price_list_assignments`: `(company_id, scope_type, is_active, valid_from, valid_to)` + `(target_id)`.
   - `price_list_versions`: `(price_list_id, status, effective_from DESC)`.
   - `price_list_items`: `(price_list_version_id, product_id, product_variant_id, unit_of_measure_id)` and `(price_list_version_id, product_id, unit_of_measure_id)`.
   - `price_list_quantity_tiers`: `(price_list_item_id, min_quantity)`.
2. **Single-Round-Trip Resolution Query**:
   Rather than performing 5 sequential database calls (fetch assignment $\to$ fetch version $\to$ fetch variant item $\to$ fetch base product fallback $\to$ fetch tiers), execute resolution via a single optimized query or parameterized PostgreSQL stored procedure/function `resolve_pricing(...)`.
3. **In-Memory Version Metadata Cache**:
   Cache published price list metadata and active assignments with Redis / Node in-memory LRU cache with instant cache invalidation upon version publication (`price_list.version.published`).

---

## Technical Feasibility & Constraint Verification

| Constraint | Architectural Response | Verification |
| :--- | :--- | :--- |
| **No Multi-Tenancy** | Single-company ERP; all tables use `company_id BigInt`. No `tenant_id`. | Verified |
| **Immutability of Published Lists** | PostgreSQL trigger blocks UPDATE/DELETE on items of PUBLISHED versions. | Enforced in DB |
| **No Negative Stock Impact** | Pricing Engine calculates monetary values only; physical stock movements remain exclusively with `StockPostingEngine`. | Verified |
| **Deterministic Conflict Detection** | Tied top rank and priority raises `CONFLICT` status. Zero UUID random ordering. | Tested in Unit tests |
| **POS Customer Change Dialog** | Server diffing endpoint returns line comparison; UI prompts cashier confirmation. | Integrated in POSCart |
| **Historical Return Pricing** | Return valuation bound to `SalesInvoiceLine` original price snapshot. | Verified |

---

## Summary of Research Findings

All architectural questions and technical unknowns are resolved. The design maintains strict compliance with the single-company inventory architecture, RBAC catalog, and the approved business decisions.

