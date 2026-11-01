# Data Model: Foundational Master Data Modules (A–E) & Lookups Management

**Feature**: Foundational Master Data Modules (A–E) & Lookups Management  
**Branch**: `002-foundational-master-data`  
**Status**: Completed  
**Author**: Antigravity Database Architecture Specialist  

---

## 1. Domain Overview & Entity Relationship Diagram

The master data model encompasses **30 normalized entities** across 5 functional domains, designed strictly for a single-company architecture with zero `tenant_id` overhead.

```mermaid
erDiagram
    %% Domain A: Geography & Addresses
    Country ||--o{ Region : contains
    Region ||--o{ Region : sub_regions
    Country ||--o{ Address : locates
    Region ||--o{ Address : specifies
    AddressType ||--o{ BranchAddress : categorizes
    AddressType ||--o{ WarehouseAddress : categorizes
    Address ||--o{ BranchAddress : maps
    Address ||--o{ WarehouseAddress : maps

    %% Domain B: Organization & Branches
    Country ||--o{ Company : base_country
    Currency ||--|| Company : default_currency
    Company ||--o{ Branch : operates
    BranchType ||--o{ Branch : classifies
    Branch ||--o{ Branch : parent_branch
    Branch ||--o{ Department : organizes
    Department ||--o{ Department : parent_department
    Company ||--o{ CompanyBusinessActivity : engages
    BusinessActivity ||--o{ CompanyBusinessActivity : categorizes
    Branch ||--o{ BranchAddress : has_addresses

    %% Domain C: Warehouse Foundation
    Branch ||--o{ Warehouse : owns
    WarehouseType ||--o{ Warehouse : classifies
    WarehouseStatus ||--o{ Warehouse : lifecycle
    Warehouse ||--o{ WarehouseAddress : has_addresses
    Warehouse ||--o{ WarehouseZone : contains
    WarehouseZoneType ||--o{ WarehouseZone : classifies
    LocationType ||--o{ WarehouseLocation : classifies
    Warehouse ||--o{ WarehouseLocation : locates
    WarehouseZone ||--o{ WarehouseLocation : partitions
    WarehouseLocation ||--o{ WarehouseLocation : parent_location
    Warehouse ||--o{ WarehouseStorageCondition : requires
    StorageCondition ||--o{ WarehouseStorageCondition : defines

    %% Domain D: Units & Measurements
    UnitCategory ||--o{ UnitOfMeasure : groups
    
    %% Domain E: Currencies & Taxes
    Currency ||--o{ CurrencyRate : from_rates
    Currency ||--o{ CurrencyRate : to_rates
    Country ||--o{ TaxJurisdiction : governs
    TaxJurisdiction ||--o{ Tax : levies
    TaxType ||--o{ Tax : classifies
    TaxCategory ||--o{ Tax : categorizes
    Tax ||--o{ TaxRate : schedules
```

---

## 2. Detailed Entity Specifications

### Domain A: Geography & Addresses

#### 1. `countries`
- **Purpose**: Global reference countries (ISO 3166-1).
- **Fields**:
  - `id`: `INTEGER` (PK, generated identity)
  - `iso2`: `VARCHAR(2)` (UNIQUE, NOT NULL, uppercase, e.g. 'US', 'EG')
  - `iso3`: `VARCHAR(3)` (UNIQUE, NOT NULL, uppercase, e.g. 'USA', 'EGY')
  - `name`: `VARCHAR(100)` (NOT NULL)
  - `phone_code`: `VARCHAR(10)` (NOT NULL, e.g. '+1', '+20')
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **UI Mapping**: `/lookups/geography/countries` (List table with search, status filter, modal create/edit dialog).

#### 2. `regions`
- **Purpose**: Administrative geographic divisions (governorates, states, provinces, cities).
- **Fields**:
  - `id`: `INTEGER` (PK, generated identity)
  - `country_id`: `INTEGER` (FK -> `countries.id`, NOT NULL)
  - `parent_region_id`: `INTEGER` (FK -> `regions.id`, NULLABLE self-reference)
  - `code`: `VARCHAR(20)` (NOT NULL)
  - `name`: `VARCHAR(100)` (NOT NULL)
  - `region_type`: `VARCHAR(50)` (NOT NULL, e.g. 'PROVINCE', 'GOVERNORATE', 'CITY')
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**:
  - Unique `(country_id, code)`
  - Check `parent_region_id <> id`
- **UI Mapping**: `/lookups/geography/regions` (Tree table or filtered list by Country, modal create/edit dialog with Country -> Parent Region dependent select).

#### 3. `address_types`
- **Purpose**: Classifications for addresses.
- **Fields**:
  - `id`: `SMALLINT` (PK, generated identity)
  - `code`: `VARCHAR(30)` (UNIQUE, NOT NULL, e.g. 'HEAD_OFFICE', 'BRANCH', 'WAREHOUSE', 'BILLING', 'SHIPPING')
  - `name`: `VARCHAR(100)` (NOT NULL)
  - `description`: `TEXT` (NULLABLE)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
- **UI Mapping**: `/lookups/geography/address-types` (Standard lookup table with modal dialog).

#### 4. `addresses`
- **Purpose**: Reusable physical and postal addresses.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `country_id`: `INTEGER` (FK -> `countries.id`, NOT NULL)
  - `region_id`: `INTEGER` (FK -> `regions.id`, NULLABLE)
  - `city`: `VARCHAR(100)` (NOT NULL)
  - `district`: `VARCHAR(100)` (NULLABLE)
  - `street`: `VARCHAR(255)` (NOT NULL)
  - `building`: `VARCHAR(50)` (NULLABLE)
  - `floor`: `VARCHAR(20)` (NULLABLE)
  - `apartment`: `VARCHAR(20)` (NULLABLE)
  - `postal_code`: `VARCHAR(20)` (NULLABLE)
  - `latitude`: `NUMERIC(10, 7)` (NULLABLE, CHECK `latitude BETWEEN -90 AND 90`)
  - `longitude`: `NUMERIC(10, 7)` (NULLABLE, CHECK `longitude BETWEEN -180 AND 180`)
  - `additional_information`: `TEXT` (NULLABLE)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **UI Mapping**: `/lookups/geography/addresses` (List with coordinate badges, Country -> Region dependent filter, modal dialog).

#### 5. `branch_addresses` & 6. `warehouse_addresses`
- **Purpose**: Entity-address junction with typing and single-primary enforcement.
- **Fields**:
  - `branch_id` / `warehouse_id`: PK composite component (NOT NULL)
  - `address_id`: `UUID` (PK composite component, FK -> `addresses.id`, NOT NULL)
  - `address_type_id`: `SMALLINT` (PK composite component, FK -> `address_types.id`, NOT NULL)
  - `is_primary`: `BOOLEAN` (NOT NULL, default `false`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**: Partial unique index enforcing at most one primary address per entity and address type.

---

### Domain B: Organization & Branches

#### 7. `companies`
- **Purpose**: Single-company enterprise profile.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `code`: `VARCHAR(30)` (UNIQUE, NOT NULL)
  - `legal_name`: `VARCHAR(255)` (NOT NULL)
  - `commercial_name`: `VARCHAR(255)` (NULLABLE)
  - `tax_number`: `VARCHAR(50)` (NOT NULL)
  - `registration_number`: `VARCHAR(50)` (NOT NULL)
  - `country_id`: `INTEGER` (FK -> `countries.id`, NOT NULL)
  - `default_currency_id`: `SMALLINT` (FK -> `currencies.id`, NOT NULL, RESTRICT)
  - `email`: `VARCHAR(255)` (NULLABLE)
  - `phone`: `VARCHAR(50)` (NULLABLE)
  - `website`: `VARCHAR(255)` (NULLABLE)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **UI Mapping**: `/lookups/organization/company` (Enterprise profile form with base currency display & lock indicator).

#### 8. `branch_types`
- **Purpose**: Classifications for branches (HEAD_OFFICE, RETAIL, DISTRIBUTION, SHOWROOM, SERVICE_CENTER).
- **Fields**: `id` (`SMALLINT`), `code` (`VARCHAR(30)` UNIQUE), `name`, `description`, `is_active`.
- **UI Mapping**: `/lookups/organization/branch-types`.

#### 9. `branches`
- **Purpose**: Operational business branches.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `company_id`: `UUID` (FK -> `companies.id`, NOT NULL)
  - `branch_code`: `VARCHAR(30)` (NOT NULL)
  - `name`: `VARCHAR(150)` (NOT NULL)
  - `branch_type_id`: `SMALLINT` (FK -> `branch_types.id`, NOT NULL)
  - `parent_branch_id`: `UUID` (FK -> `branches.id`, NULLABLE self-reference)
  - `email`: `VARCHAR(255)` (NULLABLE)
  - `phone`: `VARCHAR(50)` (NULLABLE)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**: UNIQUE `(company_id, branch_code)`, CHECK `id <> parent_branch_id`.
- **UI Mapping**: `/lookups/organization/branches` (Tree list, parent branch selector, branch detail drawer with addresses, departments, warehouses).

#### 10. `departments`
- **Purpose**: Internal organizational functional departments.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `branch_id`: `UUID` (FK -> `branches.id`, NOT NULL)
  - `parent_department_id`: `UUID` (FK -> `departments.id`, NULLABLE)
  - `code`: `VARCHAR(30)` (NOT NULL)
  - `name`: `VARCHAR(150)` (NOT NULL)
  - `description`: `TEXT` (NULLABLE)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**: UNIQUE `(branch_id, code)`, CHECK `id <> parent_department_id`.
- **UI Mapping**: `/lookups/organization/departments` (Branch filter, department tree, modal dialog).

#### 11. `business_activities` & 12. `company_business_activities`
- **Purpose**: Commercial activities (RETAIL, WHOLESALE, MANUFACTURING, E_COMMERCE) with single-primary activity flag.
- **UI Mapping**: `/lookups/organization/business-activities`.

---

### Domain C: Warehouse Foundation

#### 13. `warehouse_types` & 14. `warehouse_statuses`
- **Purpose**: Classifications (MAIN, BRANCH, DISTRIBUTION_CENTER, TRANSIT, RETURNS, QUARANTINE, COLD_STORAGE) and lifecycles (DRAFT, ACTIVE, INACTIVE, CLOSED).
- **UI Mapping**: `/lookups/warehouse/types`, `/lookups/warehouse/statuses`.

#### 15. `warehouses`
- **Purpose**: Physical inventory storage facilities.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `branch_id`: `UUID` (FK -> `branches.id`, NOT NULL)
  - `warehouse_type_id`: `SMALLINT` (FK -> `warehouse_types.id`, NOT NULL)
  - `warehouse_status_id`: `SMALLINT` (FK -> `warehouse_statuses.id`, NOT NULL)
  - `warehouse_code`: `VARCHAR(30)` (NOT NULL)
  - `name`: `VARCHAR(150)` (NOT NULL)
  - `description`: `TEXT` (NULLABLE)
  - `allow_negative_stock`: `BOOLEAN` (NOT NULL, default `false`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**: UNIQUE `(branch_id, warehouse_code)`. Note: Company ID is NOT duplicated because it is derived via `branch.company_id`.
- **UI Mapping**: `/lookups/warehouse/warehouses` (List table with branch filter, status badges, negative stock toggle, warehouse detail drawer).

#### 16. `warehouse_zone_types` & 17. `warehouse_zones`
- **Purpose**: Functional subdivisions (RECEIVING, SHIPPING, COLD, RETURNS, QUARANTINE, GENERAL) partitioned strictly by warehouse.
- **Constraints**: UNIQUE `(warehouse_id, code)`.
- **UI Mapping**: `/lookups/warehouse/zone-types`, `/lookups/warehouse/zones`.

#### 18. `location_types`
- **Purpose**: Physical storage classifications (AISLE, RACK, SHELF, BIN, PALLET, FLOOR).
- **UI Mapping**: `/lookups/warehouse/location-types`.

#### 19. `warehouse_locations`
- **Purpose**: Single hierarchical table modeling the complete multi-tier storage tree.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `warehouse_id`: `UUID` (FK -> `warehouses.id`, NOT NULL)
  - `zone_id`: `UUID` (NULLABLE, FK -> `warehouse_zones.id`)
  - `parent_location_id`: `UUID` (NULLABLE, FK -> `warehouse_locations.id`)
  - `location_type_id`: `SMALLINT` (FK -> `location_types.id`, NOT NULL)
  - `location_code`: `VARCHAR(50)` (NOT NULL)
  - `name`: `VARCHAR(150)` (NOT NULL)
  - `max_weight`: `NUMERIC(18, 3)` (NULLABLE, CHECK `max_weight >= 0`)
  - `max_volume`: `NUMERIC(18, 3)` (NULLABLE, CHECK `max_volume >= 0`)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**:
  - UNIQUE `(warehouse_id, location_code)`
  - Composite FK `(parent_location_id, warehouse_id)` enforcing same-warehouse parenting
  - Composite FK `(zone_id, warehouse_id)` enforcing same-warehouse zone
  - CHECK `id <> parent_location_id`
- **UI Mapping**: `/lookups/warehouse/locations` (Warehouse selector, location hierarchy tree table, capacity indicators, modal dialog).

#### 20. `storage_conditions` & 21. `warehouse_storage_conditions`
- **Purpose**: Environmental regulatory requirements (AMBIENT, CHILLED, FROZEN, DRY, HUMIDITY_CONTROLLED) with min/max temperature and humidity ranges.
- **Constraints**: CHECK `min_temp <= max_temp`, CHECK `humidity BETWEEN 0 AND 100`, CHECK `min_humidity <= max_humidity`.
- **UI Mapping**: `/lookups/warehouse/storage-conditions`.

---

### Domain D: Units & Measurements

#### 22. `unit_categories`
- **Purpose**: Dimensional physical categories (COUNT, MASS, LENGTH, AREA, VOLUME, TIME).
- **UI Mapping**: `/lookups/measurements/categories`.

#### 23. `units_of_measure`
- **Purpose**: Standard and derived units with exact linear conversion factors.
- **Fields**:
  - `id`: `INTEGER` (PK, generated identity)
  - `category_id`: `SMALLINT` (FK -> `unit_categories.id`, NOT NULL)
  - `code`: `VARCHAR(20)` (UNIQUE, NOT NULL, e.g. 'KG', 'G', 'TON', 'M', 'CM', 'L', 'ML', 'PCS')
  - `name`: `VARCHAR(100)` (NOT NULL)
  - `symbol`: `VARCHAR(10)` (NOT NULL)
  - `factor_to_base`: `NUMERIC(24, 12)` (NOT NULL, CHECK `factor_to_base > 0`)
  - `is_base_unit`: `BOOLEAN` (NOT NULL, default `false`)
  - `decimal_places`: `SMALLINT` (NOT NULL, default 2, CHECK `decimal_places BETWEEN 0 AND 6`)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**:
  - Partial UNIQUE index `uq_base_unit_per_category` on `(category_id) WHERE is_base_unit = true`
  - CHECK `(is_base_unit = true AND factor_to_base = 1.0) OR (is_base_unit = false)`
- **UI Mapping**: `/lookups/measurements/units` (Category filter, base unit badge, conversion calculator widget, modal dialog).

---

### Domain E: Currencies & Taxes

#### 24. `currencies`
- **Purpose**: ISO 4217 currency master data.
- **Fields**:
  - `id`: `SMALLINT` (PK, generated identity)
  - `code`: `VARCHAR(3)` (UNIQUE, NOT NULL, uppercase, e.g. 'USD', 'EUR', 'EGP')
  - `name`: `VARCHAR(100)` (NOT NULL)
  - `symbol`: `VARCHAR(10)` (NOT NULL)
  - `decimal_places`: `SMALLINT` (NOT NULL, default 2, CHECK `decimal_places BETWEEN 0 AND 6`)
  - `is_active`: `BOOLEAN` (NOT NULL, default `true`)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
  - `updated_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **UI Mapping**: `/lookups/financial/currencies` (List table with company base currency indicator, modal dialog).

#### 25. `currency_rates`
- **Purpose**: Effective-dated historical exchange rates.
- **Fields**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `from_currency_id`: `SMALLINT` (FK -> `currencies.id`, NOT NULL)
  - `to_currency_id`: `SMALLINT` (FK -> `currencies.id`, NOT NULL)
  - `rate`: `NUMERIC(24, 12)` (NOT NULL, CHECK `rate > 0`)
  - `rate_type`: `VARCHAR(30)` (NOT NULL, default 'SPOT', e.g. 'SPOT', 'CASH', 'ACCOUNTING', 'MANUAL')
  - `source`: `VARCHAR(100)` (NULLABLE, e.g. 'Central Bank', 'Manual')
  - `effective_from`: `DATE` (NOT NULL)
  - `effective_to`: `DATE` (NULLABLE)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**:
  - CHECK `from_currency_id <> to_currency_id`
  - CHECK `effective_to IS NULL OR effective_to >= effective_from`
  - Temporal GiST exclusion constraint preventing overlapping date intervals for identical pair & rate type.
- **UI Mapping**: `/lookups/financial/exchange-rates` (Pair filter, rate history table, date picker dialog).

#### 26. `tax_types`, 27. `tax_categories`, 28. `tax_jurisdictions`
- **Purpose**: Statutory classifications (VAT, SALES_TAX, WITHHOLDING, EXCISE, CUSTOMS), categories (STANDARD, ZERO_RATED, EXEMPT, OUT_OF_SCOPE), and territorial authorities.
- **UI Mapping**: `/lookups/financial/tax-types`, `/lookups/financial/tax-categories`, `/lookups/financial/tax-jurisdictions`.

#### 29. `taxes` & 30. `tax_rates`
- **Purpose**: Specific statutory tax definitions and point-in-time percentage schedules.
- **Fields for `tax_rates`**:
  - `id`: `UUID` (PK, default `gen_random_uuid()`)
  - `tax_id`: `UUID` (FK -> `taxes.id`, NOT NULL)
  - `rate`: `NUMERIC(9, 6)` (NOT NULL, CHECK `rate BETWEEN 0 AND 100`)
  - `effective_from`: `DATE` (NOT NULL)
  - `effective_to`: `DATE` (NULLABLE)
  - `created_at`: `TIMESTAMPTZ` (NOT NULL, default `now()`)
- **Constraints**:
  - Temporal GiST exclusion constraint preventing overlapping effective date intervals for the same tax.
- **UI Mapping**: `/lookups/financial/taxes`, `/lookups/financial/tax-rates`.

