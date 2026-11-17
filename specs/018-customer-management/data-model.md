# Data Model: Customer Management Module

**Feature**: `018-customer-management` | **Date**: 2026-11-17  
**Design Principle**: Non-destructive `BigInt` + `company_id` schema aligned with existing `prisma/schema.prisma` foreign keys and `addresses` / `currencies` / `price_lists` / `employees` tables.

---

## 1. Enumerations (PostgreSQL & Prisma)

- `CustomerType`: `INDIVIDUAL` | `BUSINESS`
- `CustomerStatus`: `ACTIVE` | `INACTIVE` | `BLOCKED` | `MERGED`
- `CustomerApprovalStatus`: `NOT_REQUIRED` | `PENDING` | `APPROVED` | `REJECTED`
- `CustomerSource`: `MANUAL` | `POS` | `ONLINE` | `PHONE` | `IMPORT` | `API`
- `DuplicateCheckPolicy`: `DISABLED` | `WARNING` | `BLOCK`

---

## 2. Extended Existing Tables

### 2.1 `customer_groups` (`CustomerGroup`)
Preserves existing `id`, `company_id`, `code`, `name`, `discount_percent`, `priority`, `is_active`, `created_at`, `updated_at`.
**Added Columns**:
- `description` (`TEXT NULL`)
- `default_price_list_id` (`BIGINT NULL` FK -> `price_lists.id` `ON DELETE SET NULL`)
- `allow_credit_sales` (`BOOLEAN NOT NULL DEFAULT false`)
- `default_credit_limit` (`DECIMAL(18,4) NOT NULL DEFAULT 0` with `CHECK (default_credit_limit >= 0)`)
- `created_by_employee_id` (`BIGINT NULL` FK -> `employees.id` `ON DELETE SET NULL`)
- `updated_by_employee_id` (`BIGINT NULL` FK -> `employees.id` `ON DELETE SET NULL`)

### 2.2 `customers` (`Customer`)
Preserves existing `id`, `company_id`, `customer_group_id`, `customer_code`, `name` (serves as authoritative `display_name`), `tax_id`, `phone`, `email`, `payment_terms`, `credit_limit`, `current_balance` (legacy read-compat only), `allow_credit_sales`, `is_active`, `created_at`, `updated_at`.
**Added Columns**:
- `customer_type` (`CustomerType NOT NULL DEFAULT 'INDIVIDUAL'`)
- `normalized_phone` (`VARCHAR(30) NULL`)
- `normalized_email` (`VARCHAR(150) NULL`)
- `source` (`CustomerSource NOT NULL DEFAULT 'MANUAL'`)
- `status` (`CustomerStatus NOT NULL DEFAULT 'ACTIVE'`)
- `approval_status` (`CustomerApprovalStatus NOT NULL DEFAULT 'NOT_REQUIRED'`)
- `approved_by_employee_id` (`BIGINT NULL` FK -> `employees.id` `ON DELETE SET NULL`)
- `approved_at` (`TIMESTAMPTZ NULL`)
- `rejection_reason` (`TEXT NULL`)
- `merged_into_customer_id` (`BIGINT NULL` FK -> `customers.id` `ON DELETE RESTRICT`)
- `is_walkin` (`BOOLEAN NOT NULL DEFAULT false`)
- `notes` (`TEXT NULL`)
- `created_by_employee_id` (`BIGINT NULL` FK -> `employees.id` `ON DELETE SET NULL`)
- `updated_by_employee_id` (`BIGINT NULL` FK -> `employees.id` `ON DELETE SET NULL`)
- `deleted_at` (`TIMESTAMPTZ NULL`)

**Constraints & Indexes**:
- `UNIQUE (id, customer_type)` (supports composite subtype FKs)
- `CHECK (merged_into_customer_id IS NULL OR merged_into_customer_id <> id)`
- `CHECK ((status = 'MERGED' AND merged_into_customer_id IS NOT NULL) OR (status <> 'MERGED'))`
- `CHECK (NOT is_walkin OR (status = 'ACTIVE' AND allow_credit_sales = false AND deleted_at IS NULL))`
- `UNIQUE (company_id) WHERE is_walkin = true` (at most one Walk-in Customer per company)
- Indexes on `(company_id, status, approval_status)`, `(company_id, normalized_phone)`, `(company_id, normalized_email)`, `(company_id, tax_id)`, `(company_id, customer_group_id)`, plus GIN trigram / `pg_trgm` or text-pattern indexes for fast search on `customer_code`, `name`, `normalized_phone`, `normalized_email`, `tax_id`.

### 2.3 `customer_addresses` (`CustomerAddress`)
Reuses existing link to `addresses` (`country_id`, `region_id`, `city_name`, `district`, `street`, `building_number`, `floor_number`, `apartment_number`, `postal_code`, `latitude`, `longitude`) and `address_types` (`BILLING`, `SHIPPING`, `HOME`, `WORK`, `BRANCH`, `OTHER`).
**Added Columns**:
- `landmark` (`VARCHAR(150) NULL`)
- `delivery_instructions` (`TEXT NULL`)
- `created_by_employee_id` (`BIGINT NULL` FK -> `employees.id`)
- `updated_by_employee_id` (`BIGINT NULL` FK -> `employees.id`)
- `deleted_at` (`TIMESTAMPTZ NULL`)

**Constraints & Indexes**:
- Partial unique index `uq_customer_addresses_default_billing`: `UNIQUE (customer_id) WHERE is_default_billing = true AND is_active = true AND deleted_at IS NULL`
- Partial unique index `uq_customer_addresses_default_shipping`: `UNIQUE (customer_id) WHERE is_default_shipping = true AND is_active = true AND deleted_at IS NULL`
- Trigger `trg_validate_address_geography` on `addresses`: validates `region_id` belongs to `country_id` when `region_id IS NOT NULL`, and validates `latitude BETWEEN -90 AND 90`, `longitude BETWEEN -180 AND 180`.
- Trigger `trg_prevent_customer_address_physical_delete`: prevents hard `DELETE` when referenced or enforces soft-archive (`is_active = false, deleted_at = NOW()`).

### 2.4 `customer_credit_profiles` (`CustomerCreditProfile`)
Preserves existing `id`, `company_id`, `customer_id` (unique), `credit_limit`, `payment_terms_days`, `grace_period_days`, `max_overdue_days_allowed`, `is_credit_hold`, `credit_hold_reason`, `hold_placed_at`, `hold_placed_by_employee_id`, `currency_id`, `notes`, `created_at`, `updated_at`.
**Added Columns**:
- `allow_credit_sales` (`BOOLEAN NOT NULL DEFAULT false`)
- `payment_terms` (`VARCHAR(100) NULL`)
- `effective_from` (`TIMESTAMPTZ NULL`)
- `effective_to` (`TIMESTAMPTZ NULL`)
- `approval_status` (`CustomerApprovalStatus NOT NULL DEFAULT 'NOT_REQUIRED'`)
- `pending_credit_limit` (`DECIMAL(18,4) NULL`)
- `approved_by_employee_id` (`BIGINT NULL` FK -> `employees.id`)
- `approved_at` (`TIMESTAMPTZ NULL`)
- `updated_by_employee_id` (`BIGINT NULL` FK -> `employees.id`)

**Constraints**:
- `CHECK (credit_limit >= 0)`
- `CHECK (pending_credit_limit IS NULL OR pending_credit_limit >= 0)`
- `CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from)`

---

## 3. New Customer Management Tables

### 3.1 `customer_individual_details` (`CustomerIndividualDetail`)
- `customer_id` (`BIGINT` PK, FK -> `customers.id`)
- `customer_type` (`CustomerType NOT NULL DEFAULT 'INDIVIDUAL' CHECK (customer_type = 'INDIVIDUAL')`)
- Composite FK `(customer_id, customer_type)` -> `customers(id, customer_type)` `ON DELETE CASCADE`
- `first_name` (`VARCHAR(100) NOT NULL`)
- `last_name` (`VARCHAR(100) NOT NULL`)
- `date_of_birth` (`DATE NULL`)
- `national_id` (`VARCHAR(60) NULL`) — restricted sensitivity in API projections
- `created_at`, `updated_at`

### 3.2 `customer_business_details` (`CustomerBusinessDetail`)
- `customer_id` (`BIGINT` PK, FK -> `customers.id`)
- `customer_type` (`CustomerType NOT NULL DEFAULT 'BUSINESS' CHECK (customer_type = 'BUSINESS')`)
- Composite FK `(customer_id, customer_type)` -> `customers(id, customer_type)` `ON DELETE CASCADE`
- `legal_name` (`VARCHAR(200) NOT NULL`)
- `trade_name` (`VARCHAR(200) NULL`)
- `commercial_registration_number` (`VARCHAR(100) NULL`)
- `business_type` (`VARCHAR(80) NULL`)
- `website` (`VARCHAR(255) NULL`)
- `created_at`, `updated_at`
- Index on `(commercial_registration_number)` for duplicate detection & search.

**Deferred Completeness Trigger**:
- `CONSTRAINT TRIGGER trg_customers_require_subtype_detail` (`DEFERRABLE INITIALLY DEFERRED` after `INSERT`/`UPDATE OF customer_type` on `customers`) verifies that every committed `INDIVIDUAL` row has a `customer_individual_details` row and every `BUSINESS` row has a `customer_business_details` row.

### 3.3 `customer_contacts` (`CustomerContact`)
- `id` (`BIGInt` PK)
- `company_id` (`BIGINT` FK -> `companies.id`)
- `customer_id` (`BIGINT` FK -> `customers.id`)
- `contact_name` (`VARCHAR(150) NOT NULL`)
- `job_title` (`VARCHAR(100) NULL`)
- `phone` (`VARCHAR(30) NULL`)
- `email` (`VARCHAR(150) NULL`)
- `is_primary` (`BOOLEAN NOT NULL DEFAULT false`)
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`)
- `created_at`, `updated_at`
- Partial unique index: at most one active `is_primary = true` contact per customer.

### 3.4 `customer_tags` (`CustomerTag`) & `customer_tag_assignments` (`CustomerTagAssignment`)
- `customer_tags`: `id` (`BIGINT` PK), `company_id` (`BIGINT`), `tag_code` (`VARCHAR(50)`), `name` (`VARCHAR(100)`), `color` (`VARCHAR(20)`), `is_active` (`BOOLEAN DEFAULT true`), `created_at`, `updated_at`. `UNIQUE (company_id, tag_code)`.
- `customer_tag_assignments`: `customer_id` (`BIGINT`), `tag_id` (`BIGINT`), `assigned_at` (`TIMESTAMPTZ`), `assigned_by_employee_id` (`BIGINT NULL`). Composite PK `(customer_id, tag_id)`.

### 3.5 `customer_group_history` (`CustomerGroupHistory`)
- `id` (`BIGINT` PK), `company_id`, `customer_id`, `previous_group_id` (`BIGINT NULL`), `new_group_id` (`BIGINT NULL`), `changed_by_employee_id` (`BIGINT NULL`), `reason` (`TEXT NULL`), `changed_at` (`TIMESTAMPTZ DEFAULT now()`). Append-only.

### 3.6 `customer_credit_limit_history` (`CustomerCreditLimitHistory`)
- `id` (`BIGINT` PK), `company_id`, `customer_id`, `credit_profile_id`, `action` (`VARCHAR(40)` — `REQUESTED`, `UPDATED`, `APPROVED`, `REJECTED`), `previous_limit` (`DECIMAL(18,4)`), `new_limit` (`DECIMAL(18,4)`), `requested_by_employee_id`, `approved_by_employee_id`, `reason` (`TEXT NULL`), `created_at`. Append-only.

### 3.7 `customer_notes` (`CustomerNote`)
- `id` (`BIGINT` PK), `company_id`, `customer_id`, `title` (`VARCHAR(150) NULL`), `content` (`TEXT NOT NULL`), `is_pinned` (`BOOLEAN DEFAULT false`), `created_by_employee_id` (`BIGINT`), `updated_by_employee_id` (`BIGINT NULL`), `created_at`, `updated_at`, `deleted_at` (`TIMESTAMPTZ NULL`).

### 3.8 `customer_documents` (`CustomerDocument`)
- `id` (`BIGINT` PK), `company_id`, `customer_id`, `document_type` (`VARCHAR(60) NOT NULL`), `document_number` (`VARCHAR(100) NULL`), `storage_bucket` (`VARCHAR(80) NOT NULL DEFAULT 'customer-documents'`), `file_key` (`VARCHAR(400) NOT NULL`), `file_name` (`VARCHAR(255) NOT NULL`), `mime_type` (`VARCHAR(120) NOT NULL`), `file_size_bytes` (`INTEGER NOT NULL`), `expires_at` (`DATE NULL`), `notes` (`TEXT NULL`), `uploaded_by_employee_id` (`BIGINT`), `created_at`, `deleted_at` (`TIMESTAMPTZ NULL`).
- Binary payloads live exclusively in the private Supabase Storage bucket `customer-documents`.

### 3.9 `customer_external_references` (`CustomerExternalReference`)
- `id` (`BIGINT` PK), `company_id`, `customer_id`, `sales_channel_id` (`UUID` FK -> `sales_channels.id`), `external_customer_id` (`VARCHAR(150) NOT NULL`), `metadata` (`JSONB NULL`), `created_at`, `updated_at`.
- `UNIQUE (company_id, sales_channel_id, external_customer_id)` prevents duplicate customer creation across online channels.

### 3.10 `customer_merge_history` (`CustomerMergeHistory`) & `customer_audit_logs` (`CustomerAuditLog`)
- `customer_merge_history`: `id` (`BIGINT` PK), `company_id`, `source_customer_id` (`BIGINT`), `master_customer_id` (`BIGINT`), `merged_by_employee_id` (`BIGINT`), `reason` (`TEXT NOT NULL`), `snapshot` (`JSONB NOT NULL`), `merged_at` (`TIMESTAMPTZ DEFAULT now()`). Append-only (immutability trigger prevents UPDATE/DELETE).
- `customer_audit_logs`: `id` (`BIGINT` PK), `company_id`, `customer_id` (`BIGINT NULL`), `entity_type` (`VARCHAR(60)`), `entity_id` (`VARCHAR(100)`), `action` (`VARCHAR(60)`), `actor_employee_id` (`BIGINT NULL`), `old_values` (`JSONB NULL`), `new_values` (`JSONB NULL`), `reason` (`TEXT NULL`), `created_at` (`TIMESTAMPTZ DEFAULT now()`). Append-only (immutability trigger prevents UPDATE/DELETE).

### 3.11 `customer_settings` (`CustomerSetting`)
- `id` (`BIGINT` PK), `company_id` (`BIGINT UNIQUE` FK -> `companies.id`)
- `approval_required` (`BOOLEAN NOT NULL DEFAULT false`)
- `phone_required` (`BOOLEAN NOT NULL DEFAULT false`)
- `email_required` (`BOOLEAN NOT NULL DEFAULT false`)
- `group_required` (`BOOLEAN NOT NULL DEFAULT false`)
- `duplicate_phone_check` (`DuplicateCheckPolicy NOT NULL DEFAULT 'WARNING'`)
- `duplicate_email_check` (`DuplicateCheckPolicy NOT NULL DEFAULT 'WARNING'`)
- `duplicate_tax_number_check` (`DuplicateCheckPolicy NOT NULL DEFAULT 'BLOCK'`)
- `allow_duplicate_override` (`BOOLEAN NOT NULL DEFAULT true`)
- `auto_code_enabled` (`BOOLEAN NOT NULL DEFAULT true`)
- `credit_enabled` (`BOOLEAN NOT NULL DEFAULT true`)
- `credit_approval_required` (`BOOLEAN NOT NULL DEFAULT false`)
- `address_required_for_delivery` (`BOOLEAN NOT NULL DEFAULT true`)
- `default_group_id` (`BIGINT NULL` FK -> `customer_groups.id` `ON DELETE SET NULL`)
- `walkin_customer_id` (`BIGINT NULL` FK -> `customers.id` `ON DELETE RESTRICT`)
- `updated_by_employee_id` (`BIGINT NULL` FK -> `employees.id`)
- `created_at`, `updated_at`

---

## 4. State Machines

### Customer Lifecycle Status
- `ACTIVE` <-> `INACTIVE` (activate / deactivate)
- `ACTIVE` / `INACTIVE` -> `BLOCKED` -> `ACTIVE` (block / unblock)
- `ACTIVE` / `INACTIVE` -> `MERGED` (terminal; `merged_into_customer_id` set; cannot transact or unmerge)
- Walk-in (`is_walkin = true`): locked in `ACTIVE`; transitions to `INACTIVE`, `BLOCKED`, `MERGED`, or `deleted_at IS NOT NULL` are rejected by constraint and service rules.

### Customer Approval Status
- When `approval_required = false`: `NOT_REQUIRED`.
- When `approval_required = true`: `PENDING` -> `APPROVED` | `REJECTED`.
- Only `NOT_REQUIRED` or `APPROVED` customers with `status = 'ACTIVE'` can participate in new transactions.
