# Architecture & Design Research: Centralized Tax Management Module – Inventory & POS

**Feature**: `023-tax-management-module`  
**Date**: 2026-12-07  
**Input**: [phase-0-audit.md](./phase-0-audit.md), [spec.md](./spec.md)

---

## Decision 1: Extending `taxes` and `tax_rates` vs. Creating Duplicate Tables

- **Decision**: Extend the existing `taxes` and `tax_rates` tables (and `tax_types`, `tax_categories`, `tax_jurisdictions`) in place rather than creating duplicate tax master tables, while creating the 9 net-new normalized tables (`tax_groups`, `tax_group_items`, `tax_settings`, `tax_rules`, `tax_exemptions`, `product_taxes`, `variant_taxes`, `transaction_line_taxes`, `tax_audit_logs`) with `UUID` primary keys.
  - On `taxes` (`BIGINT` PK): add `public_id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid()`, `company_id BIGINT NULL -> NOT NULL` (backfilled safely for existing rows or cloned per active company), `description TEXT`, `calculation_method TaxCalculationMethod NOT NULL DEFAULT 'PERCENTAGE'`, `calculation_sequence INT NOT NULL DEFAULT 100`, `created_by_employee_id BIGINT NULL`, `updated_by_employee_id BIGINT NULL`, `deleted_at TIMESTAMPTZ(6) NULL`. Make `jurisdiction_id` nullable so companies can create local commercial taxes without mandatory statutory jurisdiction setup when optional, and change uniqueness from `(jurisdiction_id, code)` to `(company_id, code) WHERE deleted_at IS NULL`.
  - On `tax_rates` (`BIGINT` PK): add `public_id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid()`, `company_id BIGINT NOT NULL` (backfilled from parent `taxes.company_id`), `fixed_amount NUMERIC(18,4) NULL`, `currency_id SMALLINT NULL REFERENCES currencies(id)`, `is_active BOOLEAN NOT NULL DEFAULT true`, `notes TEXT NULL`, `created_by_employee_id BIGINT NULL`. Relax `chk_tax_rates_percentage` to allow `rate >= 0 AND rate <= 100` for `PERCENTAGE` and require `fixed_amount >= 0` for `FIXED`. Retain the PostgreSQL GiST exclusion constraint `uq_tax_rate_period_exclude` filtered `WHERE (is_active = true)` so deactivated rates do not block replacement periods.
  - Enforce **historical deletion prevention** via `ON DELETE RESTRICT` on `transaction_line_taxes`, `sales_order_lines`, `sales_invoice_lines`, plus a `BEFORE DELETE` database trigger on `taxes` and `tax_rates` and pre-checks in `TaxValidationService`.
  - Enforce **cross-company relationship prevention** at 3 layers: `BEFORE INSERT OR UPDATE` PostgreSQL company-consistency triggers, RLS `WITH CHECK` policies, and `TaxValidationService`.
- **Rationale**: Preserves 100% compatibility with existing foreign keys (`products.default_tax_id`, `product_variants.tax_id`) and lookup modules while providing full UUID external identifiers, multi-company isolation, fixed-amount taxes, and zero duplicate tax master tables.
- **Alternatives Considered**:
  - *Dropping/recreating `taxes` and `tax_rates` with UUID PKs*: Rejected because it risks breaking existing `BigInt` foreign keys and requires destructive table rewrites.
  - *Creating `company_taxes` alongside `taxes`*: Explicitly prohibited by the specification's anti-duplication rule.

---

## Decision 2: Product Multi-Tax Assignments & Explicit Variant `tax_assignment_mode`

- **Decision**:
  - Add `tax_assignment_mode TaxAssignmentMode NOT NULL DEFAULT 'INHERIT'` (`INHERIT` | `OVERRIDE`) to `product_variants`.
  - Introduce `product_taxes` (`product_id`, `tax_id?`, `tax_group_id?`, `priority`, `is_active`) and `variant_taxes` (`product_variant_id`, `tax_id?`, `tax_group_id?`, `priority`, `is_active`), each enforcing `CHECK ((tax_id IS NOT NULL AND tax_group_id IS NULL) OR (tax_id IS NULL AND tax_group_id IS NOT NULL))`.
  - During migration, backfill existing `products.default_tax_id` rows into `product_taxes` (`priority = 1`, `is_active = true`) and backfill existing `product_variants.tax_id IS NOT NULL` rows into `variant_taxes` while setting `product_variants.tax_assignment_mode = 'OVERRIDE'`. Keep `products.default_tax_id` and `product_variants.tax_id` synchronized on single-tax edits for legacy callers, while marking `TaxStorageService.resolveEffectiveTax` as a thin delegate to `TaxResolutionService`.
  - When `variant.tax_assignment_mode === 'OVERRIDE'` and `variant_taxes` has zero active rows, `TaxResolutionService` returns an empty tax list (`[]`, explicit zero-tax override) and never falls back to `product_taxes`.
- **Rationale**: Cleanly separates "inherit from product" from "explicitly override with zero taxes", supports multiple taxes and tax groups at both product and variant levels, and maintains full backward compatibility.
- **Alternatives Considered**:
  - *Keeping a single `variant.tax_id` nullable column*: Rejected because `NULL` cannot distinguish "inherit product taxes" from "explicit zero-tax override", and cannot express multiple taxes or tax groups.

---

## Decision 3: Centralized Deterministic Tax Math & Configurable Rounding (`decimal.js` + PostgreSQL `NUMERIC`)

- **Decision**: Build the centralized calculation engine in `src/modules/taxes/services/` using `decimal.js` (`precision: 28`) and PostgreSQL `NUMERIC(18,4)` / `NUMERIC(9,6)` (zero native JavaScript floating-point math for financial totals):
  1. **Pricing Mode Precedence**: `PriceListVersion.taxInclusive` (when resolved from a Price List) -> `TaxSetting.defaultPricingMode` (`EXCLUSIVE` | `INCLUSIVE`).
  2. **Order-Level Discount Allocation**: Allocate order-level discounts proportionally across eligible lines by pre-tax or gross-line weight; assign any penny rounding residual (`targetTotal - sum(allocated)`) deterministically to the largest eligible line (tie-broken by first line index) so line discounts sum exactly to the order discount.
  3. **Sequence & Compound Ordering**: Sort resolved applicable taxes deterministically by `(calculationSequence ASC, taxCode ASC, taxId ASC)`.
     - **Non-compound Percentage Tax**: applied to the line's taxable base (`netTaxableAmount * rate / 100`).
     - **Compound Percentage Tax**: applied to `(netTaxableAmount + sum(preceding non-fixed/non-compound-excluded taxes)) * rate / 100`.
     - **Fixed Tax**: `fixedAmount * quantity` in the transaction currency (or converted via `CurrencyService` when tax rate currency differs from transaction currency). For 100%-discounted/gift lines (`netAmount == 0`), follow `TaxSetting.zeroValueFixedTaxPolicy` (`WAIVE` default | `APPLY`).
  4. **Exact Tax-Inclusive Decomposition**:
     - Given discounted inclusive line amount $G$:
       - First subtract applicable fixed tax totals $F$ (`max(0, G - F)` if `G > 0` and not waived) to obtain the percentage-taxed inclusive subtotal $G_p$.
       - Compute the cumulative compound multiplier $M = \prod_{\text{seq}} (1 + \sum_{t \in \text{seq}} r_t / 100)$ across grouped sequences where non-compound taxes share the base and compound taxes multiply the running factor (`M_total = (1 + R_non_compound) * \prod (1 + R_compound_k)`).
       - Derive exact net taxable base $B = G_p / M$, compute each tax component sequentially from $B$ (or running compound base), apply `TaxRoundingService`, and reconcile any 0.0001 rounding residual on the final tax / taxable component so `taxableAmount + sum(taxAmounts) === G` exactly.
  5. **Configurable Rounding (`TaxRoundingService`)**: Supports `HALF_UP` (`Decimal.ROUND_HALF_UP`), `HALF_EVEN` (`Decimal.ROUND_HALF_EVEN`), `UP` (`Decimal.ROUND_CEIL`), `DOWN` (`Decimal.ROUND_FLOOR`), configurable `roundingPrecision` (`0..4`, default `2` for currency display / `4` for ledger precision), and `roundingLevel` (`LINE` | `DOCUMENT_TAX_SUMMARY`). In `DOCUMENT_TAX_SUMMARY` mode, sum unrounded per-tax amounts per tax code across lines, round per tax summary, and deterministically allocate any residual back to lines so line snapshots always reconcile with document totals.
- **Rationale**: Eliminates penny drift, guarantees identical results between POS, Sales Orders, and Invoices (`calculationVersion = '1.0'`), and ensures inclusive totals reconcile down to the last decimal.
- **Alternatives Considered**:
  - *Approximating inclusive multi-tax by summing rates linearly*: Rejected because it produces wrong results whenever compound taxes or fixed taxes are present.

---

## Decision 4: Conditional Tax Rules & Strict JSONB Validation

- **Decision**: Implement `tax_rules` with:
  - Structured `conditions` JSONB validated by a strict Zod `.strict()` schema (rejecting unknown keys and prohibiting any script/eval/expression strings): allowed fields are `productIds`, `variantIds`, `categoryIds`, `customerIds`, `customerGroupIds`, `salesChannelIds`, `branchIds`, `transactionTypes` (`POS_SALE`, `SALES_ORDER`, `SALES_INVOICE`, `RETURN`), `minLineAmount`, `maxLineAmount`, `requiresExemptionCertificate`.
  - Controlled `action_type`: `ADD_TAX`, `REPLACE_TAXES`, `EXEMPT_TAX`, `EXEMPT_ALL`, `OVERRIDE_RATE`.
  - Explicit `priority INT` (higher wins) + `TaxSetting.ruleConflictPolicy` (`USE_HIGHEST_PRIORITY` | `COMBINE` | `STOP_ON_FIRST_MATCH` | `FAIL_ON_CONFLICT`).
  - Approval workflow (`DRAFT` -> `PENDING_APPROVAL` -> `APPROVED` / `REJECTED`) gated by `tax_rules.approve` with `approved_by_employee_id <> created_by_employee_id` when dual control is enabled.
- **Rationale**: Flexible enough for branch/channel/customer/category tax exceptions while completely safe against arbitrary code execution and unpredictable rule collisions.
- **Alternatives Considered**:
  - *Free-form expression strings evaluated at runtime*: Explicitly forbidden by Section 8 ("Do not allow general-purpose user-supplied code execution inside tax rules").

---

## Decision 5: Customer Tax Exemptions & Manual Tax Overrides

- **Decision**:
  - Implement `tax_exemptions` scoped by `company_id`, `customer_id?` or `customer_group_id?` (check constraint ensuring at least one target), `certificate_number`, `exemption_scope` (`ALL_TAXES` | `SPECIFIC_TAX` | `TAX_CATEGORY`), `tax_id?`, `tax_category_id?`, `valid_from`, `valid_to?`, `approval_status` (`PENDING_APPROVAL` | `APPROVED` | `REJECTED` | `REVOKED`), `requested_by_employee_id`, `approved_by_employee_id?`, `reason`. Only `APPROVED` exemptions within `[valid_from, valid_to]` reduce tax.
  - Reuse existing `sales_order_approvals` (`approval_type = 'TAX_OVERRIDE'`) and `pos_action_approvals` (additive enum `TAX_OVERRIDE` on `PosApprovalOperationType`) with `approval_context_hash` binding for manual tax override requests (`tax_override.request` / `tax_override.approve`) — zero duplicate approval tables.
- **Rationale**: Aligns directly with existing approval & dual-control architecture (`ApprovalPolicy` / `SalesOrderApproval` / `PosActionApproval`) and guarantees unapproved or expired exemptions never reduce tax at finalization.

---

## Decision 6: Immutable Transaction Tax Snapshots, POS Authority & Snapshot-Based Refund Reversals

- **Decision**:
  - Create `transaction_line_taxes` storing immutable per-tax calculation snapshots linked to one parent line (`sales_order_line_id`, `sales_invoice_line_id`, `sales_return_line_id`, or `refund_item_id`) plus optional `source_transaction_line_tax_id` for reversals:
    - Captures `tax_id`, `tax_rate_id`, `tax_group_id`, `tax_rule_id`, `tax_exemption_id`, `tax_name`, `tax_code`, `tax_type_code`, `applied_rate`, `fixed_amount`, `calculation_method`, `is_compound`, `calculation_sequence`, `pricing_mode`, `currency_code`, `taxable_amount`, `tax_amount` (signed: positive on orders/invoices, negative on reversals), `exempted_amount`, `is_exempt`, `is_reversal`, `calculation_version`, `is_locked`.
    - Enforce `BEFORE UPDATE OR DELETE` immutability trigger on `transaction_line_taxes` whenever `is_locked = true`.
  - **POS Checkout (`PosSalesService.executeCheckout`)**:
    - Remove trust in client-supplied `itemInput.taxRatePercent` / `itemInput.taxAmount`. Invoke `TaxCalculationService.calculateDocument(...)` server-side inside the checkout flow using resolved prices, branch, sales channel, customer, transaction date, and `idempotencyKey`.
    - Persist `transaction_line_taxes` with `is_locked = true` on the posted `SalesInvoiceLine`s inside the same ACID Prisma transaction while preserving `PosSession`, `PosRegisterSession`, `PosEmployeeShift`, payment allocations, stock deduction (`transactionPostingEngine`), and ZATCA TLV QR.
  - **Sales Orders & Invoices**:
    - Extend `sales_order_lines` & `sales_invoice_lines` with additive `taxable_amount`, `tax_amount` (on `sales_order_lines`), `tax_inclusive`, `tax_calculation_version`, `tax_snapshot JSONB`, and persist `transaction_line_taxes` on order creation/confirmation and invoice issuance (locking on confirmed/posted state).
  - **Snapshot-Based Refund Reversals (`RefundCalculationService`, `SalesReturnService`)**:
    - Replace raw `gross - discount + proRatedTax` addition in `RefundCalculationService` & `calculateHistoricalReturnLineRefund` with snapshot-aware reversal via `TaxSnapshotService.calculateRefundTaxReversal(...)`:
      - Reads original `transaction_line_taxes` for the `salesInvoiceLineId` and previously reversed `transaction_line_taxes` (`is_reversal = true`).
      - Pro-rates each tax component by `returnQuantity / originalSoldQuantity` (using exact residual `remainingTaxable` / `remainingTax` when `returnQuantity === remainingQuantity` so multi-step partial returns sum to 100% of original tax).
      - Handles `INCLUSIVE` vs `EXCLUSIVE` accurately: if original line `pricing_mode === 'INCLUSIVE'`, `refundLineTotal = proRatedTaxable + proRatedReversedTax` (which equals the inclusive paid amount minus any promo clawback, never adding tax twice).
      - Persists negative reversal `transaction_line_taxes` rows linked to `refund_item_id` / `sales_return_line_id` and emits tax reversal breakdowns inside existing `EventOutbox` (`event_outbox`) events via `stageEventInOutbox`.
- **Rationale**: Guarantees historical invoices never shift after rate changes, eliminates client-side tax tampering in POS, fixes inclusive refund double-counting, and avoids duplicating accounting/outbox infrastructure.

---

## Decision 7: RBAC Integration & Non-Recursive RLS

- **Decision**:
  - Update existing module `taxes` (`id: 17` in `modules.registry.ts`) to `isNavVisible: true`, `routePrefix: '/taxes'`, register screens in `screens.registry.ts`, and idempotently seed all 26 required permission keys (`taxes.view`, `taxes.create`, `taxes.update`, `taxes.deactivate`, `tax_rates.view`, `tax_rates.create`, `tax_rates.update`, `tax_groups.view`, `tax_groups.manage`, `tax_rules.view`, `tax_rules.create`, `tax_rules.update`, `tax_rules.approve`, `tax_assignments.view`, `tax_assignments.manage`, `tax_exemptions.view`, `tax_exemptions.manage`, `tax_exemptions.approve`, `tax_settings.view`, `tax_settings.update`, `taxes.calculate`, `tax_override.request`, `tax_override.approve`, `tax_reports.view`, `tax_reports.export`, `tax_audit.view`) via `INSERT ... ON CONFLICT (key) DO UPDATE` + conservative `role_permissions ... ON CONFLICT DO NOTHING`.
  - Enable RLS on all 11 company-owned tax tables using existing `public.current_company_id()` and `public.has_permission(key, null, null)` (non-recursive, `SECURITY INVOKER` policies matching `20261202000002`), plus `REVOKE UPDATE, DELETE` and immutability trigger on `tax_audit_logs`.
- **Rationale**: Reuses the exact existing RBAC and RLS platform patterns with zero circular queries and zero privilege leaks.

---

## Decision 8: Module Structure, Backward Compatibility & Reporting

- **Decision**:
  - Create `src/modules/taxes/` housing:
    - Engine services: `TaxResolutionService`, `TaxRuleEvaluationService`, `TaxCalculationService`, `TaxRoundingService`, `TaxSnapshotService`, `TaxValidationService`
    - Management & Reporting services: `TaxManagementService`, `TaxAuditService`, `TaxReportService` (all 10 reports + `exceljs` CSV/XLSX export)
    - TanStack Server Functions (`src/modules/taxes/api/*.server.ts`) and REST API routes (`src/routes/api/taxes/**/*.ts`), Zod schemas (`src/modules/taxes/schemas/`), and atomic UI components (`src/modules/taxes/components/`).
  - Keep `src/modules/finance/services/tax.service.ts` and `src/routes/lookups/financial/tax*` working seamlessly by delegating to `TaxManagementService` / `TaxResolutionService` behind `taxes.*` permissions.
- **Rationale**: Keeps all tax domain logic cohesive and single-sourced while preserving existing imports and financial lookup routes.
