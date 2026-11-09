# Data Model & Relational Architecture: Supplier Management Module

**Feature**: Supplier Management Module  
**Branch**: `009-supplier-management`  
**Date**: 2026-11-09  
**Domain Expert**: `@database-architect` & `@backend-specialist`  
**Status**: Ready for Implementation  

---

## 1. Architectural Principles & Relational ERD

### Core Relational Architecture

The Supplier Management data model establishes an enterprise master-data foundation for vendors, procurement agreements, document compliance, and performance analytics:

1. **Company-Wide Master Entity**: Suppliers (`suppliers`) are enterprise-wide master data owned by `Company`. They are accessible across all operational branches without regional data duplication.
2. **Deterministic Lifecycle Governance**: Every vendor operates under a strictly controlled state machine (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` / `SUSPENDED` / `BLOCKED`). Every transition is immutably audited in `supplier_status_history`.
3. **Structured Commercial Multi-Directory**:
   - Multiple contacts per supplier with exactly one active `is_primary = true`.
   - Multiple categorized addresses (`HEAD_OFFICE`, `BILLING`, `DELIVERY`, `RETURN`) with exactly one `is_default = true` per category type.
4. **Encrypted & Protected Banking**: Sensitive banking coordinates (`account_number` and `iban`) are encrypted at rest using AES-256-GCM, masked for standard displays, and gated behind explicit financial RBAC permissions.
5. **Catalog & Purchasing UOM Association**: Suppliers map to products and variants via `supplier_products`, capturing supplier SKUs, barcodes, approved purchase units (with verified conversion factors to Base UOM), MOQs, lead times, and preferred vendor flags.
6. **Effective-Dated Tiered Pricing**: Contractual prices are managed in `supplier_product_prices` with quantity breaks in `supplier_price_breaks`. Overlapping date ranges for the same supplier, item, and currency are prevented by database constraints. Historical PO prices and POS retail prices remain completely decoupled and immutable.
7. **Document Compliance & Idempotent Expiration Tracking**: Compliance certificates (`supplier_documents`) track issue/expiration dates, verification states, and mandatory status. Automated alerts at 30, 7, and 1-day thresholds are tracked idempotently in `supplier_document_alerts`.
8. **Automated & Manual Performance Evaluation**: Evaluates delivery timeliness (30%), quality acceptance (30%), order fulfillment (20%), price competitiveness (10%), and lead time adherence (10%) based directly on goods receiving history, preserved in immutable evaluation snapshots.

```mermaid
erDiagram
    COMPANY ||--o{ SUPPLIER : owns
    SUPPLIER_CATEGORY ||--o{ SUPPLIER : classifies
    CURRENCY ||--o{ SUPPLIER : default_currency

    SUPPLIER ||--o{ SUPPLIER_STATUS_HISTORY : audits_lifecycle
    SUPPLIER ||--o{ SUPPLIER_CONTACT : employs
    SUPPLIER ||--o{ SUPPLIER_ADDRESS : locates
    SUPPLIER ||--o{ SUPPLIER_BANK_ACCOUNT : deposits_to

    PRODUCT ||--o{ SUPPLIER_PRODUCT : mapped_in
    PRODUCT_VARIANT |o--o{ SUPPLIER_PRODUCT : variant_mapped
    UNIT_OF_MEASURE ||--o{ SUPPLIER_PRODUCT : purchase_uom
    SUPPLIER ||--o{ SUPPLIER_PRODUCT : provides

    SUPPLIER_PRODUCT ||--o{ SUPPLIER_PRODUCT_PRICE : contracts
    CURRENCY ||--o{ SUPPLIER_PRODUCT_PRICE : priced_in
    SUPPLIER_PRODUCT_PRICE ||--|{ SUPPLIER_PRICE_BREAK : breaks_into

    SUPPLIER ||--o{ SUPPLIER_DOCUMENT : holds_compliance
    SUPPLIER_DOCUMENT ||--o{ SUPPLIER_DOCUMENT_ALERT : schedules_alerts

    SUPPLIER ||--o{ SUPPLIER_EVALUATION : evaluated_by
    SUPPLIER_EVALUATION ||--|{ SUPPLIER_EVALUATION_ITEM : details_scores

    SUPPLIER ||--o{ PURCHASE_ORDER : receives_orders
    SUPPLIER ||--o{ PURCHASE_RECEIPT : delivers_goods
```

---

## 2. Entity Specifications

### 2.1 `supplier_categories`
Classification taxonomy for grouping suppliers by industry or commodity (e.g., Raw Materials, Packaging, Logistics, IT Equipment).

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique category identifier |
| `company_id` | `BIGINT` | No | `FK -> companies(id)` | Owning enterprise company |
| `code` | `VARCHAR(50)` | No | Unique per company | Machine code (e.g. `CAT-RAW-MAT`) |
| `name` | `VARCHAR(150)` | No | Not empty | Category display name |
| `description` | `TEXT` | Yes | - | Detailed description of category |
| `is_active` | `BOOLEAN` | No | Default `TRUE` | Operational availability flag |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@unique([company_id, code])`
- `@@index([company_id, is_active])`

---

### 2.2 `suppliers` (Enhanced Master Record)
Central vendor master record. Extends the existing table to support comprehensive lifecycle, commercial, credit, and compliance attributes.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique supplier identifier |
| `company_id` | `BIGINT` | No | `FK -> companies(id)` | Owning enterprise company |
| `code` | `VARCHAR(50)` | No | `UNIQUE` globally | Permanent supplier code (e.g. `SUP-2026-0001`) |
| `name` | `VARCHAR(255)` | No | Not empty | Commercial trade name |
| `legal_name` | `VARCHAR(255)` | Yes | - | Registered statutory legal name |
| `supplier_type` | `VARCHAR(30)` | No | Default `'COMPANY'` | Enum: `'COMPANY'`, `'INDIVIDUAL'` |
| `category_id` | `BIGINT` | Yes | `FK -> supplier_categories(id)` | Assigned supplier category |
| `tax_number` | `VARCHAR(100)` | Yes | Unique per company if set | Tax / VAT registration number |
| `commercial_register` | `VARCHAR(100)`| Yes | - | Commercial registration / Trade license number |
| `currency_id` | `SMALLINT` | Yes | `FK -> currencies(id)` | Default procurement currency |
| `payment_mode` | `VARCHAR(20)` | No | Default `'CREDIT'` | Enum: `'CASH'`, `'CREDIT'`, `'BOTH'` |
| `payment_terms` | `VARCHAR(100)` | Yes | - | Commercial payment terms description |
| `credit_limit` | `DECIMAL(18, 4)`| No | Default `0.0000`, `>= 0` | Approved maximum credit commitment |
| `credit_period_days`| `INTEGER` | No | Default `30`, `>= 0` | Standard credit grace period in days |
| `credit_rating` | `VARCHAR(20)` | Yes | - | Internal credit tier: `'AAA'`, `'AA'`, `'A'`, `'B'`, `'C'` |
| `status` | `VARCHAR(30)` | No | Default `'DRAFT'` | Enum: `'DRAFT'`, `'PENDING_APPROVAL'`, `'ACTIVE'`, `'INACTIVE'`, `'SUSPENDED'`, `'BLOCKED'` |
| `compliance_status` | `VARCHAR(30)` | No | Default `'PENDING'` | Enum: `'PENDING'`, `'COMPLIANT'`, `'NON_COMPLIANT'`, `'EXPIRED_DOCUMENTS'` |
| `evaluation_score` | `DECIMAL(5, 2)`| Yes | `0.00` to `100.00` | Latest computed composite performance score |
| `evaluation_grade` | `VARCHAR(5)` | Yes | - | Latest letter grade (`'A'`, `'B'`, `'C'`, `'D'`, `'F'`) |
| `website` | `VARCHAR(255)` | Yes | - | Supplier public corporate website |
| `email` | `VARCHAR(150)` | Yes | - | Central purchasing contact email |
| `phone` | `VARCHAR(50)` | Yes | - | Central telephone number |
| `rating` | `INTEGER` | Yes | Default `5`, Range `1` to `5` | High-level subjective star rating |
| `is_active` | `BOOLEAN` | No | Default `TRUE` | Quick active flag |
| `notes` | `TEXT` | Yes | - | General operational or administrative notes |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Audit creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Audit modification timestamp |

**Indexes & Constraints**:
- `@@unique([code])`
- `@@unique([company_id, tax_number])` (where `tax_number IS NOT NULL`)
- `@@index([company_id, status])`
- `@@index([company_id, category_id])`
- `@@index([company_id, compliance_status])`

---

### 2.3 `supplier_status_history`
Immutable audit log recording every lifecycle transition for complete traceability and regulatory review.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique history record ID |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Associated supplier |
| `from_status` | `VARCHAR(30)` | No | - | Status prior to transition |
| `to_status` | `VARCHAR(30)` | No | - | New status applied |
| `reason` | `TEXT` | No | Not empty | Mandatory justification for transition |
| `changed_by_employee_id`| `BIGINT`| No | `FK -> employees(id)` | Actor executing the transition |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Immutable timestamp of transition |

**Indexes & Constraints**:
- `@@index([supplier_id, created_at])`
- Native PostgreSQL trigger prohibiting `UPDATE` or `DELETE` on this table.

---

### 2.4 `supplier_contacts` (Enhanced)
Multiple designated representatives per supplier with exactly one primary contact.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique contact identifier |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Parent supplier |
| `name` | `VARCHAR(150)` | No | Not empty | Full contact person name |
| `title` | `VARCHAR(100)` | Yes | - | Professional job title |
| `department` | `VARCHAR(100)` | Yes | - | Business department (Sales, Logistics, Billing) |
| `email` | `VARCHAR(150)` | Yes | - | Direct email address |
| `phone` | `VARCHAR(50)` | Yes | - | Direct landline telephone |
| `mobile` | `VARCHAR(50)` | Yes | - | Mobile / WhatsApp number |
| `is_primary` | `BOOLEAN` | No | Default `FALSE` | Exactly one primary contact per supplier |
| `is_active` | `BOOLEAN` | No | Default `TRUE` | Active operational status |
| `notes` | `TEXT` | Yes | - | Contact notes or special instructions |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@index([supplier_id, is_primary])`
- Application & trigger logic enforcing that setting `is_primary = TRUE` atomically clears `is_primary` on all other contacts of the same supplier.

---

### 2.5 `supplier_addresses`
Physical and commercial addresses categorized by logistic purpose.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique address identifier |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Parent supplier |
| `type` | `VARCHAR(30)` | No | - | Enum: `'HEAD_OFFICE'`, `'BILLING'`, `'DELIVERY'`, `'RETURN'` |
| `address_line_1`| `VARCHAR(255)` | No | Not empty | Street address line 1 |
| `address_line_2`| `VARCHAR(255)` | Yes | - | Building, suite, or unit line 2 |
| `city` | `VARCHAR(100)` | No | Not empty | City / Municipality |
| `state_region` | `VARCHAR(100)` | Yes | - | Governorate, state, or province |
| `postal_code` | `VARCHAR(30)` | Yes | - | Postal / ZIP code |
| `country_id` | `INTEGER` | No | `FK -> countries(id)` | Sovereign country reference |
| `is_default` | `BOOLEAN` | No | Default `FALSE` | Exactly one default address per address type |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@index([supplier_id, type, is_default])`
- Constraint enforcing that setting `is_default = TRUE` unsets defaults for matching `supplier_id` and `type`.

---

### 2.6 `supplier_bank_accounts`
Sensitive financial banking coordinates, encrypted at rest and protected by RBAC.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique bank record identifier |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Parent supplier |
| `bank_name` | `VARCHAR(150)` | No | Not empty | Commercial bank name |
| `account_holder`| `VARCHAR(150)` | No | Not empty | Beneficiary name on bank account |
| `account_number_encrypted`| `TEXT` | No | AES-256-GCM | Encrypted full account number |
| `account_number_masked` | `VARCHAR(50)`| No | e.g. `****1234` | Safe display masked account number |
| `iban_encrypted` | `TEXT` | Yes | AES-256-GCM | Encrypted International Bank Account Number |
| `iban_masked` | `VARCHAR(50)` | Yes | e.g. `EG**...9102` | Safe display masked IBAN |
| `swift_bic` | `VARCHAR(20)` | Yes | - | SWIFT / BIC international routing code |
| `branch_code` | `VARCHAR(50)` | Yes | - | Local bank branch routing code |
| `currency_id` | `SMALLINT` | Yes | `FK -> currencies(id)` | Account operating currency |
| `is_primary` | `BOOLEAN` | No | Default `FALSE` | Primary disbursement account |
| `verification_status`| `VARCHAR(30)` | No | Default `'PENDING'` | Enum: `'PENDING'`, `'VERIFIED'`, `'REJECTED'` |
| `verified_by_employee_id`| `BIGINT`| Yes | `FK -> employees(id)` | Finance officer who verified the account |
| `verified_at` | `TIMESTAMPTZ(6)`| Yes | - | Timestamp of financial verification |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@index([supplier_id, is_primary])`
- `@@index([supplier_id, verification_status])`

---

### 2.7 `supplier_products`
Many-to-many relationship linking suppliers to products and variants from the master catalog.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique supplier-product mapping ID |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Supplier |
| `product_id` | `BIGINT` | No | `FK -> products(id)` | Catalog product |
| `variant_id` | `BIGINT` | Yes | `FK -> product_variants(id)` | Optional specific variant |
| `supplier_sku` | `VARCHAR(100)` | Yes | - | Supplier internal catalog part number |
| `supplier_barcode`| `VARCHAR(100)`| Yes | - | Supplier package/case barcode |
| `purchase_uom_id`| `BIGINT` | No | `FK -> units_of_measure(id)` | Agreed purchasing unit of measure |
| `min_order_quantity`| `DECIMAL(18, 4)`| No | Default `1.0000`, `> 0` | Minimum Order Quantity (MOQ) |
| `lead_time_days`| `INTEGER` | No | Default `7`, `>= 0` | Standard contracted lead time |
| `is_preferred` | `BOOLEAN` | No | Default `FALSE` | Preferred supplier flag for this item |
| `is_active` | `BOOLEAN` | No | Default `TRUE` | Active mapping flag |
| `notes` | `TEXT` | Yes | - | Product-specific supplier instructions |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@unique([supplier_id, product_id, variant_id])`
- `@@index([product_id, is_preferred])`
- `@@index([supplier_id, is_active])`

---

### 2.8 `supplier_product_prices`
Effective-dated pricing agreement header for a supplier-product relationship.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique price schedule ID |
| `supplier_product_id`| `BIGINT` | No | `FK -> supplier_products(id)`| Parent supplier-product link |
| `currency_id` | `SMALLINT` | No | `FK -> currencies(id)` | Agreed transaction currency |
| `effective_from`| `TIMESTAMPTZ(6)`| No | - | Contract start timestamp |
| `effective_to` | `TIMESTAMPTZ(6)`| Yes | `effective_to > effective_from` | Contract end timestamp (NULL = indefinite) |
| `status` | `VARCHAR(30)` | No | Default `'DRAFT'` | Enum: `'DRAFT'`, `'PENDING_APPROVAL'`, `'APPROVED'`, `'REJECTED'`, `'EXPIRED'` |
| `approved_by_employee_id`| `BIGINT`| Yes | `FK -> employees(id)` | Approving manager reference |
| `approved_at` | `TIMESTAMPTZ(6)`| Yes | - | Approval confirmation timestamp |
| `is_active` | `BOOLEAN` | No | Default `TRUE` | Active price schedule flag |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@index([supplier_product_id, effective_from, effective_to, is_active])`
- Trigger preventing overlapping effective date ranges for the same `supplier_product_id` and `currency_id`.

---

### 2.9 `supplier_price_breaks`
Quantity-tier volume price breaks belonging to an effective-dated price agreement.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique price break ID |
| `price_id` | `BIGINT` | No | `FK -> supplier_product_prices(id)`| Parent price schedule |
| `min_quantity` | `DECIMAL(18, 4)`| No | `>= 1.0000` | Minimum tier quantity |
| `max_quantity` | `DECIMAL(18, 4)`| Yes | `> min_quantity` | Maximum tier quantity (NULL = unbounded) |
| `unit_price` | `DECIMAL(18, 4)`| No | `> 0.0000` | Contracted unit price for this volume tier |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |

**Indexes & Constraints**:
- `@@index([price_id, min_quantity])`
- Check constraint / Trigger ensuring non-overlapping and contiguous quantity ranges within a price schedule.

---

### 2.10 `supplier_documents`
Compliance records and legal contracts with statutory expiration tracking.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique document identifier |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Parent supplier |
| `document_type` | `VARCHAR(50)` | No | - | Enum: `'COMMERCIAL_REGISTRATION'`, `'TAX_CARD'`, `'TAX_CERTIFICATE'`, `'QUALITY_CERTIFICATE'`, `'IMPORT_LICENSE'`, `'CONTRACT'`, `'BANK_CERTIFICATE'`, `'OTHER'` |
| `document_number`| `VARCHAR(100)` | Yes | - | Official government/contract license number |
| `file_key` | `VARCHAR(255)` | No | Unique in storage | Secure storage object path in Supabase bucket |
| `file_name` | `VARCHAR(255)` | No | Not empty | Original uploaded file name |
| `mime_type` | `VARCHAR(100)` | No | - | MIME type (e.g. `application/pdf`, `image/png`) |
| `file_size_bytes`| `INTEGER` | No | `> 0` | File size in bytes |
| `issue_date` | `DATE` | Yes | - | Certificate issue date |
| `expiration_date`| `DATE` | Yes | - | Certificate expiration date |
| `is_mandatory` | `BOOLEAN` | No | Default `FALSE` | Whether document is mandatory for active trading |
| `verification_status`| `VARCHAR(30)` | No | Default `'PENDING'` | Enum: `'PENDING'`, `'VERIFIED'`, `'REJECTED'`, `'EXPIRED'` |
| `verified_by_employee_id`| `BIGINT`| Yes | `FK -> employees(id)` | Compliance auditor verifying certificate |
| `verified_at` | `TIMESTAMPTZ(6)`| Yes | - | Verification timestamp |
| `rejection_reason`| `TEXT` | Yes | - | Auditor notes if document rejected |
| `notes` | `TEXT` | Yes | - | Internal compliance notes |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@index([supplier_id, document_type])`
- `@@index([expiration_date, verification_status])`

---

### 2.11 `supplier_document_alerts`
Idempotent scheduled and dispatched expiration notifications.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique alert ID |
| `document_id` | `BIGINT` | No | `FK -> supplier_documents(id)`| Referenced document |
| `alert_type` | `VARCHAR(30)` | No | - | Enum: `'EXPIRATION_30D'`, `'EXPIRATION_7D'`, `'EXPIRATION_1D'`, `'EXPIRED'` |
| `target_date` | `DATE` | No | - | Scheduled trigger date |
| `sent_at` | `TIMESTAMPTZ(6)`| Yes | - | Delivery timestamp |
| `status` | `VARCHAR(20)` | No | Default `'PENDING'` | Enum: `'PENDING'`, `'SENT'`, `'FAILED'` |
| `error_details` | `TEXT` | Yes | - | Dispatch failure details if any |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |

**Indexes & Constraints**:
- `@@unique([document_id, alert_type])` (Guarantees zero duplicate alerts for the same threshold)
- `@@index([target_date, status])`

---

### 2.12 `supplier_evaluations`
Periodic vendor performance evaluation reviews (automated scorecards or formal management evaluations).

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique evaluation review ID |
| `supplier_id` | `BIGINT` | No | `FK -> suppliers(id)` | Evaluated supplier |
| `period_start` | `DATE` | No | - | Start of evaluation time window |
| `period_end` | `DATE` | No | `period_end >= period_start` | End of evaluation time window |
| `evaluation_type`| `VARCHAR(30)` | No | Default `'AUTOMATED'` | Enum: `'AUTOMATED'`, `'MANUAL'`, `'HYBRID'` |
| `overall_score` | `DECIMAL(5, 2)`| No | `0.00` to `100.00` | Composite weighted score |
| `grade` | `VARCHAR(5)` | No | - | Assigned letter grade (`'A'`, `'B'`, `'C'`, `'D'`, `'F'`) |
| `status` | `VARCHAR(30)` | No | Default `'DRAFT'` | Enum: `'DRAFT'`, `'SUBMITTED'`, `'APPROVED'` |
| `evaluator_employee_id`| `BIGINT`| Yes | `FK -> employees(id)` | Evaluator user reference |
| `approved_by_employee_id`| `BIGINT`| Yes | `FK -> employees(id)` | Approving manager reference |
| `notes` | `TEXT` | Yes | - | Review narrative and recommendations |
| `completed_at` | `TIMESTAMPTZ(6)`| Yes | - | Finalization timestamp |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ(6)`| No | Auto-update | Modification timestamp |

**Indexes & Constraints**:
- `@@index([supplier_id, period_start, period_end])`
- `@@index([overall_score, grade])`

---

### 2.13 `supplier_evaluation_items`
Individual scoring lines measuring specific criteria within an evaluation.

| Column | Type | Nullable | Constraints & Defaults | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT` | No | `PK`, `IDENTITY` | Unique evaluation item ID |
| `evaluation_id` | `BIGINT` | No | `FK -> supplier_evaluations(id)`| Parent evaluation record |
| `criterion_name`| `VARCHAR(100)` | No | Not empty | Metric name (e.g. `'On-Time Delivery'`, `'Quality Acceptance'`) |
| `category` | `VARCHAR(50)` | No | - | Enum: `'DELIVERY'`, `'QUALITY'`, `'FULFILLMENT'`, `'PRICING'`, `'SERVICE'` |
| `weight_percent`| `DECIMAL(5, 2)`| No | `0.00` to `100.00` | Weight percentage in total score |
| `target_score` | `DECIMAL(5, 2)`| No | Default `100.00` | Benchmark baseline score |
| `actual_score` | `DECIMAL(5, 2)`| No | `0.00` to `100.00` | Raw earned score |
| `weighted_score`| `DECIMAL(5, 2)`| No | `(actual * weight) / 100` | Contribution to composite score |
| `commentary` | `TEXT` | Yes | - | Line-specific notes or findings |
| `created_at` | `TIMESTAMPTZ(6)`| No | Default `NOW()` | Creation timestamp |

**Indexes & Constraints**:
- `@@index([evaluation_id, category])`

---

## 3. State Machines & Lifecycle Transitions

### 3.1 Supplier Master Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create profile
    DRAFT --> PENDING_APPROVAL : Submit for Approval (All legal & contact fields valid)
    PENDING_APPROVAL --> ACTIVE : Approved by Authorized Approver
    PENDING_APPROVAL --> DRAFT : Rejected with comments
    ACTIVE --> INACTIVE : Deactivate (No active POs / zero inventory impact)
    INACTIVE --> PENDING_APPROVAL : Request Reactivation
    ACTIVE --> SUSPENDED : Temporary Operational/Compliance Hold
    SUSPENDED --> ACTIVE : Reinstated by Manager
    ACTIVE --> BLOCKED : Severe Fraud/Quality Sanction
    SUSPENDED --> BLOCKED : Escalated Sanction
    BLOCKED --> ACTIVE : Executive Board Override
```

#### Lifecycle Transition Rules:
1. **DRAFT → PENDING_APPROVAL**:
   - Pre-condition: `code`, `name`, `supplier_type`, `category_id`, and at least 1 contact person and 1 address must be populated.
   - Separation of duties: Submitter recorded as requester.
2. **PENDING_APPROVAL → ACTIVE**:
   - Permitted only to users with `suppliers.supplier.approve`.
   - Separation of duties: Prohibited if `requesterEmployeeId === currentEmployeeId`.
   - On transition: Status becomes `ACTIVE`, supplier becomes selectable in PO creation dialogs.
3. **ACTIVE → SUSPENDED**:
   - Requires mandatory justification text.
   - Blocks new PO creation; in-flight approved POs can still be received at warehouse docks.
4. **ACTIVE / SUSPENDED → BLOCKED**:
   - Requires executive permission (`suppliers.supplier.suspend`) and mandatory reason.
   - Blocks new POs, freezes open POs to `ON_HOLD`, and strictly blocks goods receipts at receiving docks.
5. **Physical Deletion Prohibition**:
   - Physical deletion (`DELETE FROM suppliers WHERE id = ?`) is strictly prevented by foreign key RESTRICT constraints if any purchase orders, goods receipts, or inventory transactions exist.

---

### 3.2 Compliance Document State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING_VERIFICATION : Document Uploaded
    PENDING_VERIFICATION --> VERIFIED : Audited by Compliance Officer
    PENDING_VERIFICATION --> REJECTED : Rejected with reason
    VERIFIED --> EXPIRED : Date exceeds expiration_date
    REJECTED --> PENDING_VERIFICATION : Re-uploaded new copy
    EXPIRED --> PENDING_VERIFICATION : Renewed certificate uploaded
```

---

## 4. PostgreSQL Triggers, Constraints & Immutability

### 4.1 Immutability of Status History
```sql
CREATE OR REPLACE FUNCTION trg_supplier_status_history_immutability()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'supplier_status_history is append-only. UPDATE and DELETE operations are prohibited.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_supplier_status_history_prevent_tamper
BEFORE UPDATE OR DELETE ON supplier_status_history
FOR EACH ROW EXECUTE FUNCTION trg_supplier_status_history_immutability();
```

### 4.2 Non-Overlapping Price Schedule Range Enforcement
```sql
CREATE OR REPLACE FUNCTION trg_prevent_overlapping_supplier_prices()
RETURNS TRIGGER AS $$
DECLARE
    v_overlap_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO v_overlap_count
    FROM supplier_product_prices
    WHERE supplier_product_id = NEW.supplier_product_id
      AND currency_id = NEW.currency_id
      AND id != COALESCE(NEW.id, -1)
      AND is_active = TRUE
      AND status = 'APPROVED'
      AND (
          (NEW.effective_to IS NULL AND (effective_to IS NULL OR effective_to >= NEW.effective_from))
          OR (NEW.effective_to IS NOT NULL AND effective_from <= NEW.effective_to AND (effective_to IS NULL OR effective_to >= NEW.effective_from))
      );

    IF v_overlap_count > 0 THEN
        RAISE EXCEPTION 'A conflicting active approved price agreement already exists within this date range for the specified product and currency.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_supplier_product_prices_check_overlap
BEFORE INSERT OR UPDATE ON supplier_product_prices
FOR EACH ROW EXECUTE FUNCTION trg_prevent_overlapping_supplier_prices();
```

---

## 5. Row-Level Security (RLS) & Granular Permissions

### RLS Policies
1. **Suppliers Master Data (`suppliers`, `supplier_contacts`, `supplier_addresses`)**:
   - `SELECT`: Allowed for authenticated users belonging to the same `company_id`.
   - `INSERT / UPDATE`: Restricted to users with `suppliers.supplier.create` or `suppliers.supplier.edit`.
2. **Sensitive Bank Accounts (`supplier_bank_accounts`)**:
   - `SELECT`: Masked attributes accessible to standard users; raw encrypted credentials readable exclusively by users holding `suppliers.bank.view`.
   - `INSERT / UPDATE`: Restricted to users with `suppliers.bank.manage`.
3. **Purchasing & Goods Receipt History**:
   - Filtered dynamically by active employee's assigned branch and warehouse permissions.

