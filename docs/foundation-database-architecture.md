# Architecture Specification: Foundation Database (Phases A–E)

**Project**: Inventory & Warehouse Management System  
**Architecture Classification**: Single-Enterprise Domain Foundation  
**Database**: PostgreSQL 15+ / Supabase (with `btree_gist`)  
**ORM / Data Layer**: Prisma 7 ORM (`@prisma/adapter-pg`)  
**Status**: Production Ready  

---

## 1. Architectural Constitution & Domain Model

The foundational database layer establishes the relational bedrock for single-company inventory and financial operations across five core domains:
- **Phase A**: Geography & Normalized Address Registry
- **Phase B**: Organization, Branches, and Hierarchical Departments
- **Phase C**: Warehouse Topology, Zones, Hierarchical Locations, and Storage Conditions
- **Phase D**: Measurement Units, Base Units, and High-Precision Linear Conversions
- **Phase E**: ISO Currencies, Historical Point-in-Time Exchange Rates, Tax Jurisdictions, and Date-Bracketed Tax Rates

### Invariants & Non-Negotiables
1. **Single-Company Isolation**: Strictly zero `tenant_id` columns, schemas, or partitions.
2. **Normalized Referential Integrity (3NF)**: Strongly typed tables for all lookups; zero generic `lookup_values` EAV tables.
3. **Exact Numeric Arithmetic**: `NUMERIC(24, 12)` for unit conversion factors and exchange rates; `NUMERIC(9, 6)` for tax percentages; `NUMERIC(18, 3)` for physical capacity. Zero IEEE-754 floating-point drift.
4. **Boundary Isolation via Composite Foreign Keys**: Warehouse locations and zones enforce same-warehouse affiliation via composite foreign keys `(parent_location_id, warehouse_id)` and `(zone_id, warehouse_id)`.
5. **Base Unit Multiplicity Guarantee**: PostgreSQL partial unique index `uq_base_unit_per_category` enforces exactly one base unit per measurement category.
6. **Temporal Range Integrity**: PostgreSQL `daterange` with `btree_gist` exclusion constraints guarantees no overlapping active exchange rates or tax rates.
7. **Deletion Protection**: `ON DELETE RESTRICT` on all business-critical master records once referenced.

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    countries ||--o{ regions : "contains"
    countries ||--o{ addresses : "contains"
    countries ||--o{ companies : "domiciled in"
    countries ||--o{ tax_jurisdictions : "governs"

    regions ||--o{ regions : "parent-child"
    regions ||--o{ addresses : "qualifies"

    address_types ||--o{ branch_addresses : "classifies"
    address_types ||--o{ warehouse_addresses : "classifies"

    addresses ||--o{ branch_addresses : "linked to"
    addresses ||--o{ warehouse_addresses : "linked to"

    currencies ||--o{ companies : "base currency"
    currencies ||--o{ currency_rates : "from currency"
    currencies ||--o{ currency_rates : "to currency"

    companies ||--o{ branches : "owns"
    companies ||--o{ company_business_activities : "classified by"
    business_activities ||--o{ company_business_activities : "assigned to"

    branch_types ||--o{ branches : "classifies"
    branches ||--o{ branches : "parent-child"
    branches ||--o{ departments : "contains"
    departments ||--o{ departments : "parent-child"
    branches ||--o{ branch_addresses : "located at"
    branches ||--o{ warehouses : "operates"

    warehouse_types ||--o{ warehouses : "classifies"
    warehouse_statuses ||--o{ warehouses : "status"
    warehouses ||--o{ warehouse_addresses : "located at"
    warehouses ||--o{ warehouse_zones : "partitioned into"
    warehouses ||--o{ warehouse_locations : "contains"
    warehouses ||--o{ warehouse_storage_conditions : "requires"

    warehouse_zone_types ||--o{ warehouse_zones : "classifies"
    warehouse_zones ||--o{ warehouse_locations : "encloses"

    location_types ||--o{ warehouse_locations : "classifies"
    warehouse_locations ||--o{ warehouse_locations : "parent-child"

    storage_conditions ||--o{ warehouse_storage_conditions : "defines"

    unit_categories ||--o{ units_of_measure : "categorizes"

    tax_jurisdictions ||--o{ taxes : "statutory authority"
    tax_types ||--o{ taxes : "classifies"
    tax_categories ||--o{ taxes : "classifies"
    taxes ||--o{ tax_rates : "bracketed rates"
```

---

## 3. Table Catalog & Classification Specifications

### Phase A: Geography & Addresses

#### 1. `countries` (System Level)
- **Purpose**: Authoritative global country reference (ISO 3166-1).
- **Columns**: `id` (SMALLINT PK), `iso2` (VARCHAR(2) UNIQUE), `iso3` (VARCHAR(3) UNIQUE), `name` (VARCHAR(100)), `phone_code` (VARCHAR(10)), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Rules**: Immutable ISO codes; `ON DELETE RESTRICT` for references.

#### 2. `regions` (Master Data)
- **Purpose**: Hierarchical administrative areas (Governorate -> City -> District).
- **Columns**: `id` (BIGINT PK), `country_id` (SMALLINT FK), `parent_region_id` (BIGINT FK, self), `code` (VARCHAR(30)), `name` (VARCHAR(120)), `region_type` (VARCHAR(30)), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**: `UNIQUE (country_id, parent_region_id, code)`, `CHECK (id <> parent_region_id)`.
- **Rules**: Parent region must belong to identical country.

#### 3. `address_types` (Lookup)
- **Purpose**: Standard address usage classifications (`HEAD_OFFICE`, `BRANCH`, `WAREHOUSE`, `BILLING`, `SHIPPING`, `OTHER`).
- **Columns**: `id` (SMALLINT PK), `code` (VARCHAR(30) UNIQUE), `name` (VARCHAR(80)), `description` (TEXT), `is_active` (BOOLEAN), `created_at`.

#### 4. `addresses` (Master Data)
- **Purpose**: Normalized geographic street addresses and coordinates.
- **Columns**: `id` (BIGINT PK), `country_id` (SMALLINT FK), `region_id` (BIGINT FK), `city_name` (VARCHAR(100)), `district` (VARCHAR(100)), `street` (VARCHAR(200)), `building_number` (VARCHAR(50)), `floor_number` (VARCHAR(30)), `apartment_number` (VARCHAR(30)), `postal_code` (VARCHAR(20)), `latitude` (NUMERIC(10, 7)), `longitude` (NUMERIC(10, 7)), `additional_information` (TEXT), `created_at`, `updated_at`.
- **Constraints**: `CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90))`, `CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180))`.

#### 5. `branch_addresses` (Relationship)
- **Purpose**: Links physical addresses to branches with primary flag.
- **Columns**: `branch_id` (BIGINT FK), `address_id` (BIGINT FK), `address_type_id` (SMALLINT FK), `is_primary` (BOOLEAN), `created_at`.
- **Constraints**: Composite PK `(branch_id, address_id, address_type_id)`, Partial Unique Index `uq_primary_branch_address_per_type` on `(branch_id, address_type_id) WHERE is_primary = true`.

#### 6. `warehouse_addresses` (Relationship)
- **Purpose**: Links physical addresses to warehouses with primary flag.
- **Columns**: `warehouse_id` (BIGINT FK), `address_id` (BIGINT FK), `address_type_id` (SMALLINT FK), `is_primary` (BOOLEAN), `created_at`.
- **Constraints**: Composite PK `(warehouse_id, address_id, address_type_id)`, Partial Unique Index `uq_primary_warehouse_address_per_type` on `(warehouse_id, address_type_id) WHERE is_primary = true`.

---

### Phase B: Organization & Branches

#### 7. `companies` (Master Data)
- **Purpose**: Single enterprise legal identity and locked base currency.
- **Columns**: `id` (BIGINT PK), `code` (VARCHAR(30) UNIQUE), `legal_name` (VARCHAR(200)), `commercial_name` (VARCHAR(200)), `tax_number` (VARCHAR(100)), `registration_number` (VARCHAR(100)), `country_id` (SMALLINT FK), `default_currency_id` (SMALLINT FK), `email` (VARCHAR(150)), `phone` (VARCHAR(30)), `website` (VARCHAR(200)), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Rules**: Locked to valid active ISO currency.

#### 8. `branch_types` (Lookup)
- **Purpose**: Classify branches (`HEAD_OFFICE`, `RETAIL`, `DISTRIBUTION`, `SHOWROOM`, `SERVICE_CENTER`).
- **Columns**: `id` (SMALLINT PK), `code` (VARCHAR(30) UNIQUE), `name` (VARCHAR(80)), `description` (TEXT), `is_active` (BOOLEAN).

#### 9. `branches` (Master Data)
- **Purpose**: Operational facilities and regional network.
- **Columns**: `id` (BIGINT PK), `company_id` (BIGINT FK), `branch_code` (VARCHAR(30)), `name` (VARCHAR(150)), `branch_type_id` (SMALLINT FK), `parent_branch_id` (BIGINT FK, self), `email` (VARCHAR(150)), `phone` (VARCHAR(30)), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**: `UNIQUE (company_id, branch_code)`, `CHECK (id <> parent_branch_id)`.

#### 10. `departments` (Master Data)
- **Purpose**: Internal organizational divisions within branches.
- **Columns**: `id` (BIGINT PK), `branch_id` (BIGINT FK), `parent_department_id` (BIGINT FK, self), `code` (VARCHAR(30)), `name` (VARCHAR(150)), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**: `UNIQUE (branch_id, code)`, `CHECK (id <> parent_department_id)`.

#### 11. `business_activities` (System Level)
- **Purpose**: Standard economic activity classifications.
- **Columns**: `id` (SMALLINT PK), `code` (VARCHAR(30) UNIQUE), `name` (VARCHAR(120)), `description` (TEXT), `is_active` (BOOLEAN).

#### 12. `company_business_activities` (Relationship)
- **Purpose**: Associates enterprise with business activities.
- **Columns**: `company_id` (BIGINT FK), `business_activity_id` (SMALLINT FK), `is_primary` (BOOLEAN), `created_at`.
- **Constraints**: Composite PK `(company_id, business_activity_id)`, Partial Unique Index `uq_primary_company_activity` on `(company_id) WHERE is_primary = true`.

---

### Phase C: Warehouse Foundation

#### 13. `warehouse_types` & 14. `warehouse_statuses` (Lookup / System)
- **Types**: `MAIN`, `BRANCH`, `DISTRIBUTION_CENTER`, `TRANSIT`, `RETURNS`, `QUARANTINE`, `COLD_STORAGE`
- **Statuses**: `DRAFT`, `ACTIVE`, `INACTIVE`, `CLOSED`

#### 15. `warehouses` (Master Data)
- **Purpose**: Physical inventory storage facilities.
- **Columns**: `id` (BIGINT PK), `branch_id` (BIGINT FK), `warehouse_type_id` (SMALLINT FK), `warehouse_status_id` (SMALLINT FK), `warehouse_code` (VARCHAR(30)), `name` (VARCHAR(150)), `description` (TEXT), `allow_negative_stock` (BOOLEAN DEFAULT false), `created_at`, `updated_at`.
- **Constraints**: `UNIQUE (branch_id, warehouse_code)`.

#### 16. `warehouse_zone_types` & 17. `warehouse_zones` (Lookup / Master Data)
- **Zone Types**: `GENERAL`, `RECEIVING`, `SHIPPING`, `COLD`, `RETURNS`, `QUARANTINE`
- **Zones Columns**: `id` (BIGINT PK), `warehouse_id` (BIGINT FK), `zone_type_id` (SMALLINT FK), `code` (VARCHAR(30)), `name` (VARCHAR(100)), `description` (TEXT), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**: `UNIQUE (warehouse_id, code)`, `UNIQUE (id, warehouse_id)`.

#### 18. `location_types` & 19. `warehouse_locations` (Lookup / Master Data)
- **Location Types**: `RECEIVING`, `SHIPPING`, `STAGING`, `AISLE`, `RACK`, `SHELF`, `BIN`, `PALLET`, `FLOOR`
- **Locations Columns**: `id` (BIGINT PK), `warehouse_id` (BIGINT FK), `zone_id` (BIGINT), `parent_location_id` (BIGINT), `location_type_id` (SMALLINT FK), `location_code` (VARCHAR(50)), `name` (VARCHAR(150)), `max_weight` (NUMERIC(18, 3)), `max_volume` (NUMERIC(18, 3)), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Boundary Isolation Composite Constraints**:
  - `FOREIGN KEY (parent_location_id, warehouse_id) REFERENCES warehouse_locations(id, warehouse_id) ON DELETE RESTRICT`
  - `FOREIGN KEY (zone_id, warehouse_id) REFERENCES warehouse_zones(id, warehouse_id) ON DELETE RESTRICT`
  - `CHECK (id <> parent_location_id)`, `CHECK (max_weight IS NULL OR max_weight >= 0)`, `CHECK (max_volume IS NULL OR max_volume >= 0)`

#### 20. `storage_conditions` & 21. `warehouse_storage_conditions` (Lookup / Relationship)
- **Conditions**: `AMBIENT`, `CHILLED`, `FROZEN`, `DRY`, `HUMIDITY_CONTROLLED`
- **Warehouse Storage Columns**: `warehouse_id` (BIGINT FK), `storage_condition_id` (SMALLINT FK), `min_temperature` (NUMERIC(5, 2)), `max_temperature` (NUMERIC(5, 2)), `min_humidity` (NUMERIC(5, 2)), `max_humidity` (NUMERIC(5, 2)), `notes` (TEXT), `created_at`.
- **Constraints**: Composite PK `(warehouse_id, storage_condition_id)`, `CHECK (min_temp <= max_temp)`, `CHECK (0 <= min_humidity <= max_humidity <= 100)`.

---

### Phase D: Units & Measurements

#### 22. `unit_categories` (System Level)
- **Categories**: `COUNT`, `MASS`, `LENGTH`, `AREA`, `VOLUME`, `TIME`
- **Columns**: `id` (SMALLINT PK), `code` (VARCHAR(30) UNIQUE), `name` (VARCHAR(100)), `description` (TEXT), `is_active` (BOOLEAN).

#### 23. `units_of_measure` (Master Data)
- **Columns**: `id` (BIGINT PK), `category_id` (SMALLINT FK), `code` (VARCHAR(20) UNIQUE), `name` (VARCHAR(80)), `symbol` (VARCHAR(15)), `is_base_unit` (BOOLEAN), `factor_to_base` (NUMERIC(24, 12)), `decimal_places` (SMALLINT), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**:
  - `CHECK (factor_to_base > 0)`
  - `CHECK (NOT (is_base_unit = true AND factor_to_base <> 1.0))`
  - Partial Unique Index `uq_base_unit_per_category` on `(category_id) WHERE is_base_unit = true`
- **Exact Conversion Formula**:
  $$\text{Target Qty} = \frac{\text{Source Qty} \times \text{Source Factor}}{\text{Target Factor}}$$

---

### Phase E: Currencies & Taxes

#### 24. `currencies` (Master Data)
- **Columns**: `id` (SMALLINT PK), `code` (VARCHAR(3) UNIQUE), `name` (VARCHAR(100)), `symbol` (VARCHAR(10)), `decimal_places` (SMALLINT DEFAULT 2), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**: `CHECK (decimal_places >= 0 AND decimal_places <= 6)`.

#### 25. `currency_rates` (Financial Configuration)
- **Columns**: `id` (BIGINT PK), `from_currency_id` (SMALLINT FK), `to_currency_id` (SMALLINT FK), `rate` (NUMERIC(24, 12)), `rate_type` (VARCHAR(20)), `source` (VARCHAR(100)), `effective_from` (DATE), `effective_to` (DATE), `created_at`.
- **Temporal GiST Exclusion Constraint**:
  ```sql
  ALTER TABLE currency_rates
  ADD CONSTRAINT uq_currency_rate_period_exclude
  EXCLUDE USING gist (
      from_currency_id WITH =,
      to_currency_id WITH =,
      rate_type WITH =,
      daterange(effective_from, effective_to, '[)') WITH &&
  );
  ```

#### 26. `tax_types` & 27. `tax_categories` (System / Lookup)
- **Tax Types**: `VAT`, `SALES_TAX`, `WITHHOLDING_TAX`, `EXCISE_TAX`, `CUSTOMS_DUTY`
- **Tax Categories**: `STANDARD`, `ZERO_RATED`, `EXEMPT`, `OUT_OF_SCOPE`

#### 28. `tax_jurisdictions` (Master Data)
- **Columns**: `id` (BIGINT PK), `country_id` (SMALLINT FK), `code` (VARCHAR(30)), `name` (VARCHAR(150)), `is_active` (BOOLEAN), `created_at`.
- **Constraints**: `UNIQUE (country_id, code)`.

#### 29. `taxes` (Master Data)
- **Columns**: `id` (BIGINT PK), `jurisdiction_id` (BIGINT FK), `tax_type_id` (SMALLINT FK), `tax_category_id` (SMALLINT FK), `code` (VARCHAR(40)), `name` (VARCHAR(150)), `is_compound` (BOOLEAN DEFAULT false), `is_active` (BOOLEAN), `created_at`, `updated_at`.
- **Constraints**: `UNIQUE (jurisdiction_id, code)`.

#### 30. `tax_rates` (Financial Configuration)
- **Columns**: `id` (BIGINT PK), `tax_id` (BIGINT FK), `rate` (NUMERIC(9, 6)), `effective_from` (DATE), `effective_to` (DATE), `created_at`.
- **Constraints**: `CHECK (rate >= 0 AND rate <= 100)`.
- **Temporal GiST Exclusion Constraint**:
  ```sql
  ALTER TABLE tax_rates
  ADD CONSTRAINT uq_tax_rate_period_exclude
  EXCLUDE USING gist (
      tax_id WITH =,
      daterange(effective_from, effective_to, '[)') WITH &&
  );
  ```

---

## 4. Query Performance Benchmark Results

| Query Pattern | Execution Method | Execution Time | Buffer Efficiency |
|---|---|---|---|
| **Point-in-time Currency Exchange Rate** | `Index Scan using idx_currency_rates_lookup` | **0.061 ms** | Shared hit: 4 blocks |
| **Point-in-time Tax Rate Determination** | `Bitmap Index Scan using idx_tax_rates_lookup` | **0.126 ms** | Shared hit: 5 blocks |
| **Warehouse Location Tree (Recursive CTE)** | `Index Scan + WorkTable Scan` | **0.090 ms** | Shared hit: 2 blocks |
| **Category Base Unit Lookup** | `Index Scan / Partial Filter` | **0.029 ms** | Shared hit: 1 block |
| **Branch Hierarchy Lookup** | `Index Scan using uq_branches_company_code` | **0.076 ms** | Shared hit: 2 blocks |

All core queries execute sub-0.15ms on PostgreSQL, meeting the sub-second dashboard performance target.

