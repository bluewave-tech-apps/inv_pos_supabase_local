# Relational Data Model: Price List Management & Centralized Pricing Engine

**Branch**: `012-price-list-engine` | **Date**: 2026-11-12 | **Spec**: [spec.md](./spec.md)  
**Database**: Supabase PostgreSQL (Single-Company Architecture)  

---

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    COMPANY ||--o{ PRICE_LIST : owns
    COMPANY ||--o{ PRICING_SETTING : configures
    PRICE_LIST ||--|{ PRICE_LIST_VERSION : contains
    PRICE_LIST ||--o{ PRICE_LIST_ASSIGNMENT : defines
    PRICE_LIST_VERSION ||--|{ PRICE_LIST_ITEM : contains
    PRICE_LIST_VERSION ||--o{ PRICE_LIST_VERSION_HISTORY : logs
    PRICE_LIST_ITEM ||--o{ PRICE_LIST_QUANTITY_TIER : offers
    
    PRODUCT ||--o{ PRICE_LIST_ITEM : priced_in
    PRODUCT_VARIANT ||--o{ PRICE_LIST_ITEM : overrides
    UNIT_OF_MEASURE ||--o{ PRICE_LIST_ITEM : measured_by
    CURRENCY ||--o{ PRICE_LIST_VERSION : denominated_in
    EMPLOYEE ||--o{ PRICE_LIST : creates
    EMPLOYEE ||--o{ PRICE_LIST_VERSION : publishes
    
    PRICE_LIST ||--o{ SALES_ORDER_LINE : references
    PRICE_LIST_VERSION ||--o{ SALES_ORDER_LINE : references
    PRICE_LIST_ITEM ||--o{ SALES_ORDER_LINE : snapshots
    PRICE_LIST_QUANTITY_TIER ||--o{ SALES_ORDER_LINE : applies
    
    PRICE_LIST ||--o{ SALES_INVOICE_LINE : references
    PRICE_LIST_VERSION ||--o{ SALES_INVOICE_LINE : references
    PRICE_LIST_ITEM ||--o{ SALES_INVOICE_LINE : snapshots
    PRICE_LIST_QUANTITY_TIER ||--o{ SALES_INVOICE_LINE : applies
```

---

## 2. Table Schemas & Definitions

### 2.1 `price_lists` (Master Price List Identity)

Represents the permanent commercial identity and policy container for a pricing agreement.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique internal identifier |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise tenant boundary |
| `code` | `VARCHAR(50)` | `NOT NULL` | Unique human-readable code (e.g. `RETAIL-DEFAULT`) |
| `name` | `VARCHAR(150)` | `NOT NULL` | Commercial descriptive name |
| `description` | `TEXT` | `NULL` | Detailed business description / terms |
| `type` | `VARCHAR(30)` | `NOT NULL` | Enum: `RETAIL`, `WHOLESALE`, `CUSTOMER`, `CHANNEL`, `PROMOTION`, `BRANCH`, `STORE` |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'ACTIVE'` | Enum: `ACTIVE`, `INACTIVE`, `ARCHIVED` |
| `allow_manual_override`| `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Flag allowing authorized cashier/agent override |
| `is_default` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Flag identifying designated company fallback list |
| `created_by_employee_id` | `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Author employee |
| `updated_by_employee_id` | `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Last modifying employee |
| `created_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Last update timestamp |
| `archived_at` | `TIMESTAMPTZ(6)` | `NULL` | Timestamp when list was archived |

**Indexes & Constraints**:
- `CONSTRAINT uq_price_lists_company_code UNIQUE (company_id, code)`
- `INDEX idx_price_lists_company_status (company_id, status)`
- `INDEX idx_price_lists_type (company_id, type)`

---

### 2.2 `price_list_versions` (Effective-Dated Version Snapshot)

Represents an immutable (when published) snapshot of prices with an effective starting date.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Version identifier |
| `price_list_id` | `BigInt` | `NOT NULL REFERENCES price_lists(id) ON DELETE RESTRICT` | Parent price list |
| `version_number` | `INTEGER` | `NOT NULL` | Sequential version (1, 2, 3...) |
| `currency_id` | `BigInt` | `NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT` | Denominated currency |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'DRAFT'` | Enum: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PUBLISHED`, `RETIRED` |
| `effective_from` | `TIMESTAMPTZ(6)`| `NOT NULL` | Timestamp when version becomes active |
| `tax_inclusive` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Whether unit prices include product sales tax |
| `notes` | `TEXT` | `NULL` | Release notes or revision remarks |
| `created_by_employee_id` | `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Draft creator |
| `submitted_by_employee_id`| `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Submitter for approval |
| `submitted_at` | `TIMESTAMPTZ(6)`| `NULL` | Submission timestamp |
| `approved_by_employee_id` | `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Approver employee |
| `approved_at` | `TIMESTAMPTZ(6)`| `NULL` | Approval timestamp |
| `published_by_employee_id`| `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Publisher employee |
| `published_at` | `TIMESTAMPTZ(6)`| `NULL` | Immutability lock timestamp |
| `created_at` | `TIMESTAMPTZ(6)`| `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| `NOT NULL DEFAULT NOW()` | Last update timestamp |

**Indexes & Constraints**:
- `CONSTRAINT uq_price_list_versions_number UNIQUE (price_list_id, version_number)`
- `INDEX idx_price_list_versions_resolution (price_list_id, status, effective_from DESC)`
- `CHECK (version_number > 0)`

---

### 2.3 `price_list_items` (Product & Variant Prices)

Defines base product prices and variant-specific override prices for a specific version and UOM.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Item identifier |
| `price_list_version_id`| `BigInt` | `NOT NULL REFERENCES price_list_versions(id) ON DELETE RESTRICT` | Parent version |
| `product_id` | `BigInt` | `NOT NULL REFERENCES products(id) ON DELETE RESTRICT` | Target product |
| `product_variant_id` | `BigInt` | `NULL REFERENCES product_variants(id) ON DELETE RESTRICT` | Optional variant override |
| `unit_of_measure_id` | `BigInt` | `NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT` | Pricing unit of measure |
| `unit_price` | `DECIMAL(18, 4)` | `NOT NULL` | Base unit selling price |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Item active flag |
| `created_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Update timestamp |

**Indexes & Constraints**:
- `CONSTRAINT uq_price_list_items_exact UNIQUE NULLS NOT DISTINCT (price_list_version_id, product_id, product_variant_id, unit_of_measure_id)`
- `CHECK (unit_price >= 0.0000)`
- `INDEX idx_price_list_items_variant (price_list_version_id, product_id, product_variant_id, unit_of_measure_id)`
- `INDEX idx_price_list_items_product (price_list_version_id, product_id, unit_of_measure_id)`

---

### 2.4 `price_list_quantity_tiers` (Volume Pricing Breaks)

Volume discount price breaks applied to an item when sales volume meets or exceeds thresholds.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Tier identifier |
| `price_list_item_id` | `BigInt` | `NOT NULL REFERENCES price_list_items(id) ON DELETE CASCADE` | Parent price item |
| `tier_sequence` | `INTEGER` | `NOT NULL DEFAULT 1` | Display / evaluation order |
| `min_quantity` | `DECIMAL(18, 4)` | `NOT NULL` | Inclusive lower bound ($Q \ge \text{min}$) |
| `max_quantity` | `DECIMAL(18, 4)` | `NULL` | Exclusive upper bound ($Q < \text{max}$, null = $\infty$) |
| `unit_price` | `DECIMAL(18, 4)` | `NOT NULL` | Tier unit selling price |
| `created_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Update timestamp |

**Indexes & Constraints**:
- `CONSTRAINT uq_price_list_quantity_tiers_item_min UNIQUE (price_list_item_id, min_quantity)`
- `CHECK (min_quantity > 0.0000)`
- `CHECK (max_quantity IS NULL OR max_quantity > min_quantity)`
- `CHECK (unit_price >= 0.0000)`
- `INDEX idx_price_list_quantity_tiers_lookup (price_list_item_id, min_quantity, max_quantity)`

---

### 2.5 `price_list_assignments` (Scope Target & Specificity)

Governs the commercial contexts where a Price List applies.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Assignment identifier |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise boundary |
| `price_list_id` | `BigInt` | `NOT NULL REFERENCES price_lists(id) ON DELETE RESTRICT` | Assigned price list |
| `scope_type` | `VARCHAR(30)` | `NOT NULL` | Enum: `CUSTOMER`, `CUSTOMER_GROUP`, `POS_TERMINAL`, `STORE`, `BRANCH`, `SALES_CHANNEL`, `COMPANY` |
| `target_id` | `VARCHAR(100)` | `NULL` | Foreign identifier of the target scope entity |
| `specificity_rank` | `INTEGER` | `NOT NULL` | Computed: `CUSTOMER` (700), `CUSTOMER_GROUP` (600), `POS_TERMINAL` (500), `STORE` (400), `BRANCH` (300), `SALES_CHANNEL` (200), `COMPANY` (100) |
| `priority` | `INTEGER` | `NOT NULL DEFAULT 1` | Tie-breaker within same specificity (higher wins) |
| `valid_from` | `TIMESTAMPTZ(6)`| `NOT NULL DEFAULT NOW()` | Start of assignment validity |
| `valid_to` | `TIMESTAMPTZ(6)`| `NULL` | End of assignment validity (null = open-ended) |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Activation toggle |
| `created_by_employee_id` | `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Creating employee |
| `created_at` | `TIMESTAMPTZ(6)`| `NOT NULL DEFAULT NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| `NOT NULL DEFAULT NOW()` | Update timestamp |

**Indexes & Constraints**:
- `CONSTRAINT chk_assignments_company_target CHECK ((scope_type = 'COMPANY' AND target_id IS NULL) OR (scope_type <> 'COMPANY' AND target_id IS NOT NULL))`
- `CHECK (valid_to IS NULL OR valid_to >= valid_from)`
- `INDEX idx_price_list_assignments_resolution (company_id, is_active, scope_type, specificity_rank DESC, priority DESC)`
- `INDEX idx_price_list_assignments_target (company_id, scope_type, target_id, is_active)`

---

### 2.6 `price_list_version_history` (Audit Log)

Immutable audit log of all administrative actions, draft edits, approval transitions, and publications.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Audit log identifier |
| `price_list_id` | `BigInt` | `NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE` | Affected price list |
| `price_list_version_id`| `BigInt` | `NULL REFERENCES price_list_versions(id) ON DELETE SET NULL` | Affected version |
| `action` | `VARCHAR(50)` | `NOT NULL` | Action: `CREATED`, `UPDATED`, `SUBMITTED`, `APPROVED`, `REJECTED`, `PUBLISHED`, `RETIRED`, `ITEMS_IMPORTED` |
| `actor_employee_id` | `BigInt` | `NULL REFERENCES employees(id) ON DELETE SET NULL` | Employee who executed action |
| `notes` | `TEXT` | `NULL` | Justification or comments |
| `diff_payload` | `JSONB` | `NULL` | JSON structure recording field/price differences |
| `created_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Audit timestamp |

---

### 2.7 `pricing_settings` (System Configuration)

Global and branch-level policy configuration.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Configuration identifier |
| `company_id` | `BigInt` | `NOT NULL REFERENCES companies(id) ON DELETE RESTRICT` | Enterprise boundary |
| `variant_fallback_to_product` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Fallback to base product price if variant unpriced |
| `missing_price_behavior` | `VARCHAR(30)` | `NOT NULL DEFAULT 'BLOCK_SALE'` | Enum: `BLOCK_SALE`, `FALLBACK_TO_DEFAULT`, `ALLOW_MANUAL_PRICE` |
| `customer_group_pricing_enabled`| `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Enable customer group pricing rules |
| `quantity_tiers_enabled` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Enable quantity break tiers |
| `require_customer_change_confirmation` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Require POS cashier confirmation on customer switch |
| `allow_price_override` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Global toggle for manual price override |
| `require_price_override_reason` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Require explanation text for overrides |
| `allow_zero_price` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Permit zero-price selling lines |
| `offline_pricing_enabled` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Permit local offline POS pricing cache |
| `offline_pricing_ttl_hours` | `INTEGER` | `NOT NULL DEFAULT 24` | Maximum validity of offline pricing cache |
| `default_price_list_id` | `BigInt` | `NULL REFERENCES price_lists(id) ON DELETE SET NULL` | Designated fallback list |
| `created_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Timestamp |
| `updated_at` | `TIMESTAMPTZ(6)` | `NOT NULL DEFAULT NOW()` | Timestamp |

**Indexes & Constraints**:
- `CONSTRAINT uq_pricing_settings_company UNIQUE (company_id)`

---

### 2.8 Extensions to Transaction Line Tables

Extend existing `sales_order_lines` and `sales_invoice_lines` with pricing snapshot columns to guarantee historical immutability:

```sql
-- Alter sales_order_lines
ALTER TABLE sales_order_lines
  ADD COLUMN price_list_id BIGINT REFERENCES price_lists(id) ON DELETE RESTRICT,
  ADD COLUMN price_list_version_id BIGINT REFERENCES price_list_versions(id) ON DELETE RESTRICT,
  ADD COLUMN price_list_item_id BIGINT REFERENCES price_list_items(id) ON DELETE RESTRICT,
  ADD COLUMN quantity_tier_id BIGINT REFERENCES price_list_quantity_tiers(id) ON DELETE SET NULL,
  ADD COLUMN original_unit_price DECIMAL(18, 4),
  ADD COLUMN pricing_resolved_at TIMESTAMPTZ(6),
  ADD COLUMN pricing_snapshot JSONB;

-- Alter sales_invoice_lines
ALTER TABLE sales_invoice_lines
  ADD COLUMN price_list_id BIGINT REFERENCES price_lists(id) ON DELETE RESTRICT,
  ADD COLUMN price_list_version_id BIGINT REFERENCES price_list_versions(id) ON DELETE RESTRICT,
  ADD COLUMN price_list_item_id BIGINT REFERENCES price_list_items(id) ON DELETE RESTRICT,
  ADD COLUMN quantity_tier_id BIGINT REFERENCES price_list_quantity_tiers(id) ON DELETE SET NULL,
  ADD COLUMN original_unit_price DECIMAL(18, 4),
  ADD COLUMN pricing_resolved_at TIMESTAMPTZ(6),
  ADD COLUMN pricing_snapshot JSONB;
```

---

## 3. Database Triggers & Invariants

### 3.1 Immutability Guard Trigger (Published Versions)

```sql
CREATE OR REPLACE FUNCTION trg_enforce_published_version_immutability()
RETURNS TRIGGER AS $$
DECLARE
  v_status VARCHAR(30);
BEGIN
  -- Determine parent version status
  IF TG_OP = 'DELETE' THEN
    SELECT status INTO v_status FROM price_list_versions WHERE id = OLD.price_list_version_id;
  ELSE
    SELECT status INTO v_status FROM price_list_versions WHERE id = NEW.price_list_version_id;
  END IF;

  IF v_status IN ('PUBLISHED', 'RETIRED') THEN
    RAISE EXCEPTION 'CANNOT_MODIFY_PUBLISHED_VERSION: Modifications or deletions to price items in a % version are strictly prohibited.', v_status;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_price_list_items_immutability
BEFORE INSERT OR UPDATE OR DELETE ON price_list_items
FOR EACH ROW EXECUTE FUNCTION trg_enforce_published_version_immutability();
```

---

## 4. State Machines

### 4.1 Price List Version Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create New Version
    DRAFT --> DRAFT : Edit Items & Tiers
    DRAFT --> PENDING_APPROVAL : Submit for Review
    PENDING_APPROVAL --> DRAFT : Reject (with reason)
    PENDING_APPROVAL --> APPROVED : Approve (independent sign-off)
    APPROVED --> PUBLISHED : Publish Atomic Lock
    DRAFT --> PUBLISHED : Publish Direct (if approval disabled)
    PUBLISHED --> RETIRED : Superseded / Retired
    RETIRED --> [*]
```

