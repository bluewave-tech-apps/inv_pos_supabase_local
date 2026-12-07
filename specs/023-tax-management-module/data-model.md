# Data Model & Database Design: Centralized Tax Management Module – Inventory & POS

**Feature**: `023-tax-management-module`  
**Date**: 2026-12-07  
**Design Mode**: Additive-only PostgreSQL + Prisma 7 extensions (zero dropped/renamed legacy columns, `NUMERIC(18,4)` / `NUMERIC(9,6)` financial precision, UUID primary keys on all new tables, RLS + immutability & cross-company triggers)

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    companies ||--o{ taxes : "owns"
    companies ||--o{ tax_rates : "owns"
    companies ||--o{ tax_groups : "owns"
    companies ||--o| tax_settings : "configures"
    companies ||--o{ tax_rules : "governs"
    companies ||--o{ tax_exemptions : "grants"
    companies ||--o{ product_taxes : "scopes"
    companies ||--o{ variant_taxes : "scopes"
    companies ||--o{ transaction_line_taxes : "snapshots"
    companies ||--o{ tax_audit_logs : "audits"

    tax_types ||--o{ taxes : "classifies"
    tax_categories ||--o{ taxes : "categorizes"
    tax_jurisdictions ||--o{ taxes : "jurisdiction"

    taxes ||--o{ tax_rates : "has_rates"
    taxes ||--o{ tax_group_items : "grouped_in"
    tax_groups ||--o{ tax_group_items : "contains"

    products ||--o{ product_taxes : "assigned_taxes"
    taxes ||--o{ product_taxes : "assigned_to_product"
    tax_groups ||--o{ product_taxes : "group_on_product"

    product_variants ||--o{ variant_taxes : "override_taxes"
    taxes ||--o{ variant_taxes : "assigned_to_variant"
    tax_groups ||--o{ variant_taxes : "group_on_variant"

    customers ||--o{ tax_exemptions : "exempted"
    customer_groups ||--o{ tax_exemptions : "group_exempted"
    taxes ||--o{ tax_exemptions : "exempted_tax"
    tax_categories ||--o{ tax_exemptions : "exempted_category"

    taxes ||--o{ tax_rules : "target_tax"
    tax_groups ||--o{ tax_rules : "target_group"

    sales_order_lines ||--o{ transaction_line_taxes : "order_tax_snapshots"
    sales_invoice_lines ||--o{ transaction_line_taxes : "invoice_tax_snapshots"
    sales_return_lines ||--o{ transaction_line_taxes : "return_tax_reversals"
    refund_items ||--o{ transaction_line_taxes : "refund_tax_reversals"
    transaction_line_taxes ||--o{ transaction_line_taxes : "reverses_source"
```

---

## 2. Database Enums (Additive)

| Enum Name | Values | Purpose |
|---|---|---|
| `TaxCalculationMethod` | `PERCENTAGE`, `FIXED` | Percentage-of-base vs. fixed currency amount per unit |
| `TaxAssignmentMode` | `INHERIT`, `OVERRIDE` | Explicit variant inheritance vs. override (supports empty override) |
| `TaxPricingMode` | `EXCLUSIVE`, `INCLUSIVE` | Default price input mode on company tax settings & snapshots |
| `TaxRoundingMethod` | `HALF_UP`, `HALF_EVEN`, `UP`, `DOWN` | Configurable financial rounding strategy |
| `TaxRoundingLevel` | `LINE`, `DOCUMENT_TAX_SUMMARY` | Per-line tax rounding vs. grouped document tax summary rounding |
| `TaxZeroValueFixedPolicy` | `WAIVE`, `APPLY` | Whether fixed per-unit taxes apply on 100%-discounted/gift zero-value lines |
| `TaxRuleActionType` | `ADD_TAX`, `REPLACE_TAXES`, `EXEMPT_TAX`, `EXEMPT_ALL`, `OVERRIDE_RATE` | Action performed when a tax rule matches |
| `TaxRuleConflictPolicy` | `USE_HIGHEST_PRIORITY`, `COMBINE`, `STOP_ON_FIRST_MATCH`, `FAIL_ON_CONFLICT` | Deterministic handling when multiple rules match |
| `TaxApprovalStatus` | `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `REVOKED` | Lifecycle for tax rules & tax exemptions |
| `TaxExemptionScope` | `ALL_TAXES`, `SPECIFIC_TAX`, `TAX_CATEGORY` | Coverage of a customer/group exemption certificate |
| `TaxAuditAction` | `CREATE`, `UPDATE`, `DEACTIVATE`, `RATE_ADD`, `RATE_UPDATE`, `GROUP_UPDATE`, `ASSIGNMENT_UPDATE`, `RULE_CREATE`, `RULE_UPDATE`, `RULE_APPROVE`, `RULE_REJECT`, `EXEMPTION_CREATE`, `EXEMPTION_APPROVE`, `EXEMPTION_REJECT`, `EXEMPTION_REVOKE`, `SETTINGS_UPDATE`, `OVERRIDE_REQUEST`, `OVERRIDE_APPROVE`, `OVERRIDE_REJECT` | Structured audit event classification |
| `PosApprovalOperationType` *(existing)* | `+ TAX_OVERRIDE` | Additive enum value for POS manual tax override approvals |

---

## 3. Additive Alterations to Existing Tables

### 3.1 `taxes` (Existing PK: `BIGINT` — Extended in Place)
- `public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT` *(added nullable, backfilled per existing company, then `SET NOT NULL`)*
- `jurisdiction_id BIGINT` *(altered from `NOT NULL` to `NULL` so local commercial taxes do not require a statutory jurisdiction)*
- `description TEXT NULL`
- `calculation_method TaxCalculationMethod NOT NULL DEFAULT 'PERCENTAGE'`
- `calculation_sequence INT NOT NULL DEFAULT 100` *(determines deterministic ordering & compound base stacking)*
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `deleted_at TIMESTAMPTZ(6) NULL`
- **Constraints & Indexes**:
  - Replace global `uq_taxes_jurisdiction_code` with partial unique index `uq_taxes_company_code_active ON public.taxes(company_id, code) WHERE deleted_at IS NULL`.
  - `CHECK (calculation_sequence >= 0)`
  - Index `(company_id, is_active, calculation_sequence)`

### 3.2 `tax_rates` (Existing PK: `BIGINT` — Extended in Place)
- `public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT` *(backfilled from `taxes.company_id`, then `SET NOT NULL`)*
- `fixed_amount NUMERIC(18, 4) NULL`
- `currency_id SMALLINT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `notes TEXT NULL`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints & Indexes**:
  - Update `chk_tax_rates_percentage`: `CHECK (rate >= 0.0 AND rate <= 100.0)` and `CHECK (fixed_amount IS NULL OR fixed_amount >= 0.0)`.
  - Keep `chk_tax_rates_dates`: `CHECK (effective_to IS NULL OR effective_to > effective_from)`.
  - Update GiST exclusion constraint `uq_tax_rate_period_exclude`:
    ```sql
    EXCLUDE USING gist (
      tax_id WITH =,
      daterange(effective_from, effective_to, '[)') WITH &&
    ) WHERE (is_active = true)
    ```
  - Index `(company_id, tax_id, effective_from DESC)`

### 3.3 `product_variants` (Existing PK: `BIGINT`)
- `tax_assignment_mode TaxAssignmentMode NOT NULL DEFAULT 'INHERIT'`
- **Backfill**: Existing variants with `tax_id IS NOT NULL` are set to `tax_assignment_mode = 'OVERRIDE'` and seeded into `variant_taxes`; existing products with `default_tax_id IS NOT NULL` are seeded into `product_taxes`. Legacy `products.default_tax_id` and `product_variants.tax_id` remain intact for backward compatibility (`ON DELETE RESTRICT` applied via trigger/FK).

### 3.4 `sales_order_lines` & `sales_invoice_lines`
- On `sales_order_lines`:
  - `taxable_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000`
  - `tax_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000`
  - `tax_inclusive BOOLEAN NOT NULL DEFAULT false`
  - `tax_calculation_version VARCHAR(20) NOT NULL DEFAULT '1.0'`
  - `tax_snapshot JSONB NULL`
- On `sales_invoice_lines`:
  - `taxable_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000`
  - `tax_inclusive BOOLEAN NOT NULL DEFAULT false`
  - `tax_rate_effective NUMERIC(9, 6) NOT NULL DEFAULT 0.000000`
  - `tax_calculation_version VARCHAR(20) NOT NULL DEFAULT '1.0'`
  - `tax_snapshot JSONB NULL`

### 3.5 `sales_return_lines` & `refund_items`
- `tax_snapshot JSONB NULL` *(for fast display alongside normalized `transaction_line_taxes` reversal rows)*

---

## 4. New Tables (All UUID Primary Keys, Company-Isolated)

### 4.1 `tax_groups`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `code VARCHAR(40) NOT NULL`
- `name VARCHAR(150) NOT NULL`
- `description TEXT NULL`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints**: `UNIQUE (company_id, code)`

### 4.2 `tax_group_items`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `tax_group_id UUID NOT NULL REFERENCES public.tax_groups(id) ON DELETE CASCADE`
- `tax_id BIGINT NOT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT`
- `sequence INT NOT NULL DEFAULT 100`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints**: `UNIQUE (tax_group_id, tax_id)`, `CHECK (sequence >= 0)`, index `(company_id, tax_group_id, sequence)`

### 4.3 `tax_settings`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE RESTRICT`
- `default_pricing_mode TaxPricingMode NOT NULL DEFAULT 'EXCLUSIVE'`
- `rounding_method TaxRoundingMethod NOT NULL DEFAULT 'HALF_UP'`
- `rounding_precision SMALLINT NOT NULL DEFAULT 2` *(CHECK `rounding_precision BETWEEN 0 AND 4`)*
- `rounding_level TaxRoundingLevel NOT NULL DEFAULT 'LINE'`
- `zero_value_fixed_tax_policy TaxZeroValueFixedPolicy NOT NULL DEFAULT 'WAIVE'`
- `rule_conflict_policy TaxRuleConflictPolicy NOT NULL DEFAULT 'USE_HIGHEST_PRIORITY'`
- `allow_manual_tax_override BOOLEAN NOT NULL DEFAULT false`
- `require_override_approval BOOLEAN NOT NULL DEFAULT true`
- `require_exemption_approval BOOLEAN NOT NULL DEFAULT true`
- `allow_self_approval_exemption BOOLEAN NOT NULL DEFAULT false`
- `allow_self_approval_override BOOLEAN NOT NULL DEFAULT false`
- `default_tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE SET NULL`
- `updated_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`

### 4.4 `tax_rules`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `code VARCHAR(50) NOT NULL`
- `name VARCHAR(150) NOT NULL`
- `description TEXT NULL`
- `priority INT NOT NULL DEFAULT 100`
- `action_type TaxRuleActionType NOT NULL`
- `target_tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT`
- `target_tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT`
- `override_rate NUMERIC(9, 6) NULL`
- `override_fixed_amount NUMERIC(18, 4) NULL`
- `conditions JSONB NOT NULL` *(validated against strict whitelisted schema; no executable code)*
- `effective_from DATE NOT NULL`
- `effective_to DATE NULL`
- `approval_status TaxApprovalStatus NOT NULL DEFAULT 'APPROVED'`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `approved_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `approved_at TIMESTAMPTZ(6) NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints & Indexes**:
  - `UNIQUE (company_id, code)`
  - `CHECK (effective_to IS NULL OR effective_to > effective_from)`
  - `CHECK (override_rate IS NULL OR (override_rate >= 0 AND override_rate <= 100))`
  - `CHECK (override_fixed_amount IS NULL OR override_fixed_amount >= 0)`
  - Index `(company_id, is_active, approval_status, priority DESC)` and GIN index on `conditions`

### 4.5 `tax_exemptions`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `customer_id BIGINT NULL REFERENCES public.customers(id) ON DELETE RESTRICT`
- `customer_group_id BIGINT NULL REFERENCES public.customer_groups(id) ON DELETE RESTRICT`
- `certificate_number VARCHAR(100) NOT NULL`
- `exemption_scope TaxExemptionScope NOT NULL DEFAULT 'ALL_TAXES'`
- `tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT`
- `tax_category_id SMALLINT NULL REFERENCES public.tax_categories(id) ON DELETE RESTRICT`
- `valid_from DATE NOT NULL`
- `valid_to DATE NULL`
- `approval_status TaxApprovalStatus NOT NULL DEFAULT 'PENDING_APPROVAL'`
- `reason TEXT NOT NULL`
- `requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT`
- `approved_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `approved_at TIMESTAMPTZ(6) NULL`
- `revoked_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `revoked_at TIMESTAMPTZ(6) NULL`
- `revocation_reason TEXT NULL`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints & Indexes**:
  - `UNIQUE (company_id, certificate_number)`
  - `CHECK (customer_id IS NOT NULL OR customer_group_id IS NOT NULL)`
  - `CHECK (valid_to IS NULL OR valid_to > valid_from)`
  - `CHECK ((exemption_scope = 'ALL_TAXES' AND tax_id IS NULL AND tax_category_id IS NULL) OR (exemption_scope = 'SPECIFIC_TAX' AND tax_id IS NOT NULL) OR (exemption_scope = 'TAX_CATEGORY' AND tax_category_id IS NOT NULL))`
  - Index `(company_id, customer_id, approval_status, is_active)` and `(company_id, customer_group_id, approval_status, is_active)`

### 4.6 `product_taxes`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE`
- `tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT`
- `tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT`
- `priority INT NOT NULL DEFAULT 100`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints & Indexes**:
  - `CHECK ((tax_id IS NOT NULL AND tax_group_id IS NULL) OR (tax_id IS NULL AND tax_group_id IS NOT NULL))`
  - Partial unique indexes: `(product_id, tax_id) WHERE tax_id IS NOT NULL` and `(product_id, tax_group_id) WHERE tax_group_id IS NOT NULL`
  - Index `(company_id, product_id, is_active, priority)`

### 4.7 `variant_taxes`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `product_variant_id BIGINT NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE`
- `tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT`
- `tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT`
- `priority INT NOT NULL DEFAULT 100`
- `is_active BOOLEAN NOT NULL DEFAULT true`
- `created_by_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints & Indexes**:
  - `CHECK ((tax_id IS NOT NULL AND tax_group_id IS NULL) OR (tax_id IS NULL AND tax_group_id IS NOT NULL))`
  - Partial unique indexes: `(product_variant_id, tax_id) WHERE tax_id IS NOT NULL` and `(product_variant_id, tax_group_id) WHERE tax_group_id IS NOT NULL`
  - Index `(company_id, product_variant_id, is_active, priority)`

### 4.8 `transaction_line_taxes` (Immutable Historical Snapshot Table)
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `document_type VARCHAR(30) NOT NULL` (`SALES_ORDER` | `SALES_INVOICE` | `POS_INVOICE` | `SALES_RETURN` | `REFUND`)
- `sales_order_line_id BIGINT NULL REFERENCES public.sales_order_lines(id) ON DELETE CASCADE`
- `sales_invoice_line_id BIGINT NULL REFERENCES public.sales_invoice_lines(id) ON DELETE CASCADE`
- `sales_return_line_id BIGINT NULL REFERENCES public.sales_return_lines(id) ON DELETE CASCADE`
- `refund_item_id BIGINT NULL REFERENCES public.refund_items(id) ON DELETE CASCADE`
- `source_transaction_line_tax_id UUID NULL REFERENCES public.transaction_line_taxes(id) ON DELETE RESTRICT`
- `tax_id BIGINT NULL REFERENCES public.taxes(id) ON DELETE RESTRICT`
- `tax_rate_id BIGINT NULL REFERENCES public.tax_rates(id) ON DELETE RESTRICT`
- `tax_group_id UUID NULL REFERENCES public.tax_groups(id) ON DELETE RESTRICT`
- `tax_rule_id UUID NULL REFERENCES public.tax_rules(id) ON DELETE RESTRICT`
- `tax_exemption_id UUID NULL REFERENCES public.tax_exemptions(id) ON DELETE RESTRICT`
- `tax_code VARCHAR(40) NOT NULL`
- `tax_name VARCHAR(150) NOT NULL`
- `tax_type_code VARCHAR(30) NOT NULL`
- `applied_rate NUMERIC(9, 6) NOT NULL DEFAULT 0.000000`
- `fixed_amount NUMERIC(18, 4) NULL`
- `calculation_method TaxCalculationMethod NOT NULL`
- `is_compound BOOLEAN NOT NULL DEFAULT false`
- `calculation_sequence INT NOT NULL DEFAULT 100`
- `pricing_mode TaxPricingMode NOT NULL`
- `currency_code VARCHAR(10) NOT NULL`
- `taxable_amount NUMERIC(18, 4) NOT NULL` *(negative on reversals)*
- `tax_amount NUMERIC(18, 4) NOT NULL` *(negative on reversals)*
- `exempted_amount NUMERIC(18, 4) NOT NULL DEFAULT 0.0000`
- `is_exempt BOOLEAN NOT NULL DEFAULT false`
- `is_reversal BOOLEAN NOT NULL DEFAULT false`
- `calculation_version VARCHAR(20) NOT NULL DEFAULT '1.0'`
- `is_locked BOOLEAN NOT NULL DEFAULT false`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Constraints & Indexes**:
  - `CHECK (((sales_order_line_id IS NOT NULL)::int + (sales_invoice_line_id IS NOT NULL)::int + (sales_return_line_id IS NOT NULL)::int + (refund_item_id IS NOT NULL)::int) = 1)`
  - Indexes on `(company_id, document_type, created_at)`, `(sales_order_line_id)`, `(sales_invoice_line_id)`, `(sales_return_line_id)`, `(refund_item_id)`, `(tax_id)`, `(source_transaction_line_tax_id)`

### 4.9 `tax_audit_logs` (Append-Only Immutable Audit Table)
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT`
- `actor_employee_id BIGINT NULL REFERENCES public.employees(id) ON DELETE SET NULL`
- `action TaxAuditAction NOT NULL`
- `entity_type VARCHAR(60) NOT NULL`
- `entity_id VARCHAR(100) NOT NULL`
- `before_state JSONB NULL`
- `after_state JSONB NULL`
- `reason TEXT NULL`
- `correlation_id VARCHAR(100) NULL`
- `created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()`
- **Indexes**: `(company_id, entity_type, entity_id, created_at DESC)`, `(company_id, action, created_at DESC)`, `(actor_employee_id, created_at DESC)`

---

## 5. Triggers, Integrity Guards & RLS Policies

### 5.1 Database Triggers
1. **`prevent_tax_audit_mutation()`**: `BEFORE UPDATE OR DELETE` on `tax_audit_logs` raises exception (`REVOKE UPDATE, DELETE` from `PUBLIC, authenticated`).
2. **`prevent_locked_tax_snapshot_mutation()`**: `BEFORE UPDATE OR DELETE` on `transaction_line_taxes` raises exception whenever `OLD.is_locked = true`.
3. **`prevent_referenced_tax_deletion()`**: `BEFORE DELETE` on `taxes` and `tax_rates` checks `transaction_line_taxes`, `sales_order_lines`, `sales_invoice_lines`, `product_taxes`, `variant_taxes`, and raises exception if referenced historically.
4. **`enforce_tax_company_consistency()`**: `BEFORE INSERT OR UPDATE` on `tax_rates`, `tax_group_items`, `product_taxes`, `variant_taxes`, `tax_rules`, `tax_exemptions`, and `transaction_line_taxes` verifies every referenced parent/target (`taxes`, `tax_groups`, `products`, `product_variants`, `customers`, `customer_groups`, `sales_order_lines`, `sales_invoice_lines`) belongs to the exact same `company_id` (preventing cross-company joins even at raw SQL level).

### 5.2 Row-Level Security (RLS) Summary
All 11 company-owned tables (`taxes`, `tax_rates`, `tax_groups`, `tax_group_items`, `tax_settings`, `tax_rules`, `tax_exemptions`, `product_taxes`, `variant_taxes`, `transaction_line_taxes`, `tax_audit_logs`) have `ENABLE ROW LEVEL SECURITY` with:
- `service_role` full access policy (matching existing platform pattern).
- `authenticated` policies strictly gated by `company_id = public.current_company_id()` AND `public.has_permission('<permission_key>')`:
  - `taxes`: SELECT `taxes.view` | INSERT `taxes.create` | UPDATE `taxes.update` or `taxes.deactivate` | DELETE blocked (`false`)
  - `tax_rates`: SELECT `tax_rates.view` | INSERT `tax_rates.create` | UPDATE `tax_rates.update` | DELETE blocked (`false`)
  - `tax_groups` & `tax_group_items`: SELECT `tax_groups.view` | ALL `tax_groups.manage`
  - `tax_settings`: SELECT `tax_settings.view` | INSERT/UPDATE `tax_settings.update`
  - `tax_rules`: SELECT `tax_rules.view` | INSERT `tax_rules.create` | UPDATE `tax_rules.update` or `tax_rules.approve`
  - `tax_exemptions`: SELECT `tax_exemptions.view` | INSERT/UPDATE `tax_exemptions.manage` or `tax_exemptions.approve`
  - `product_taxes` & `variant_taxes`: SELECT `tax_assignments.view` or `products.view` | ALL `tax_assignments.manage`
  - `transaction_line_taxes`: SELECT `taxes.view` or `sales.orders.view` or `sales.invoices.view` or `pos.sale.view` or `tax_reports.view` | INSERT `taxes.calculate` or `pos.sale.create` or `sales.orders.create` or `sales.invoices.create` | UPDATE/DELETE allowed only when `is_locked = false` (never once finalized)
  - `tax_audit_logs`: SELECT `tax_audit.view` | INSERT `taxes.view` / authenticated tax mutations | UPDATE/DELETE prohibited (`REVOKE` + trigger).
