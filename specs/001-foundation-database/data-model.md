# Data Model Specification: Foundation Database (Phases A–E)

**Feature**: Foundation Database Layer (Phases A–E)  
**Branch**: `001-foundation-database`  
**Status**: Completed  
**Domain**: Inventory & Warehouse Management System  

---

## 1. Domain Overview & Entity Classification

The foundation database layer is structured into five logical domains without introducing multi-tenancy or generic lookup anti-patterns.

| Classification | Description | Entities Included |
|---|---|---|
| **System Level** | System-defined reference and configuration data | `countries`, `business_activities`, `warehouse_statuses`, `unit_categories`, `tax_types` |
| **Lookup** | Strongly typed, selectable reference classifications | `address_types`, `branch_types`, `warehouse_types`, `warehouse_zone_types`, `location_types`, `storage_conditions`, `tax_categories` |
| **Master Data** | Primary operational business entities | `regions`, `addresses`, `companies`, `branches`, `departments`, `warehouses`, `warehouse_zones`, `warehouse_locations`, `units_of_measure`, `currencies`, `tax_jurisdictions`, `taxes` |
| **Relationship** | Junctions managing associations and business roles | `branch_addresses`, `warehouse_addresses`, `company_business_activities`, `warehouse_storage_conditions` |
| **Financial Configuration** | Date-bracketed rates and historical financial rules | `currency_rates`, `tax_rates` |

---

## 2. Phase A: Geography & Addresses

### A1. `countries`
- **Classification**: System Level
- **Purpose**: Authoritative global country reference (ISO 3166-1).

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `SMALLINT` | `Int` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Country numeric identifier |
| `iso2` | `VARCHAR(2)` | `String` | `NOT NULL, UNIQUE` | 2-letter ISO code (e.g. `EG`, `US`) |
| `iso3` | `VARCHAR(3)` | `String` | `NOT NULL, UNIQUE` | 3-letter ISO code (e.g. `EGY`, `USA`) |
| `name` | `VARCHAR(100)` | `String` | `NOT NULL` | Standard country name |
| `phone_code` | `VARCHAR(10)` | `String?` | `NULLABLE` | International dial code (e.g. `+20`) |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active operational status |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Record creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Last update timestamp |

---

### A2. `regions`
- **Classification**: Master Data
- **Purpose**: Multi-tier administrative hierarchies (governorates, states, provinces, cities, districts).

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unique region identifier |
| `country_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES countries(id) ON DELETE RESTRICT` | Owning country |
| `parent_region_id` | `BIGINT` | `BigInt?` | `NULLABLE, REFERENCES regions(id) ON DELETE RESTRICT` | Self-reference parent region |
| `code` | `VARCHAR(30)` | `String` | `NOT NULL` | Region code (e.g. `CAI`, `GZ`) |
| `name` | `VARCHAR(120)` | `String` | `NOT NULL` | Region name |
| `region_type` | `VARCHAR(30)` | `String` | `NOT NULL` | Level (e.g. `GOVERNORATE`, `CITY`, `DISTRICT`) |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active status |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Constraints**:
- `UNIQUE (country_id, parent_region_id, code)`: Unique code within scope.
- `CHECK (id <> parent_region_id)`: Prevents direct self-reference cycles.
- `INDEX idx_regions_country_id (country_id)`
- `INDEX idx_regions_parent_id (parent_region_id)`

---

### A3. `address_types`
- **Classification**: Lookup
- **Purpose**: Classify operational roles of addresses (`HEAD_OFFICE`, `BRANCH`, `WAREHOUSE`, `BILLING`, `SHIPPING`, `OTHER`).

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `SMALLINT` | `Int` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Lookup ID |
| `code` | `VARCHAR(30)` | `String` | `NOT NULL, UNIQUE` | Standard code |
| `name` | `VARCHAR(80)` | `String` | `NOT NULL` | Descriptive name |
| `description` | `TEXT` | `String?` | `NULLABLE` | Documentation |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |

---

### A4. `addresses`
- **Classification**: Master Data
- **Purpose**: Normalized geographic and street addresses.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Address ID |
| `country_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES countries(id) ON DELETE RESTRICT` | Country link |
| `region_id` | `BIGINT` | `BigInt?` | `NULLABLE, REFERENCES regions(id) ON DELETE RESTRICT` | Region link |
| `city_name` | `VARCHAR(100)` | `String?` | `NULLABLE` | City / municipality |
| `district` | `VARCHAR(100)` | `String?` | `NULLABLE` | District / neighborhood |
| `street` | `VARCHAR(200)` | `String?` | `NULLABLE` | Street name / thoroughfare |
| `building_number` | `VARCHAR(50)` | `String?` | `NULLABLE` | Building name or number |
| `floor_number` | `VARCHAR(30)` | `String?` | `NULLABLE` | Floor designation |
| `apartment_number` | `VARCHAR(30)` | `String?` | `NULLABLE` | Suite / unit number |
| `postal_code` | `VARCHAR(20)` | `String?` | `NULLABLE` | Postal code |
| `latitude` | `NUMERIC(10, 7)` | `Decimal?` | `NULLABLE` | Latitude coordinate |
| `longitude` | `NUMERIC(10, 7)` | `Decimal?` | `NULLABLE` | Longitude coordinate |
| `additional_information` | `TEXT` | `String?` | `NULLABLE` | Delivery notes |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Constraints**:
- `CHECK (latitude IS NULL OR (latitude >= -90.0 AND latitude <= 90.0))`
- `CHECK (longitude IS NULL OR (longitude >= -180.0 AND longitude <= 180.0))`
- `INDEX idx_addresses_country_region (country_id, region_id)`

---

### A5. Relationship Tables: `branch_addresses` & `warehouse_addresses`
- **Classification**: Relationship
- **Purpose**: Link physical addresses to branches and warehouses with typing and primary flags.

#### `branch_addresses`
| Column | PostgreSQL Type | Constraints |
|---|---|---|
| `branch_id` | `BIGINT` | `NOT NULL, REFERENCES branches(id) ON DELETE RESTRICT` |
| `address_id` | `BIGINT` | `NOT NULL, REFERENCES addresses(id) ON DELETE RESTRICT` |
| `address_type_id` | `SMALLINT` | `NOT NULL, REFERENCES address_types(id) ON DELETE RESTRICT` |
| `is_primary` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Primary Key**: `PRIMARY KEY (branch_id, address_id, address_type_id)`
- **Partial Unique Index**: `CREATE UNIQUE INDEX uq_primary_branch_address_per_type ON branch_addresses(branch_id, address_type_id) WHERE is_primary = true;`

#### `warehouse_addresses`
| Column | PostgreSQL Type | Constraints |
|---|---|---|
| `warehouse_id` | `BIGINT` | `NOT NULL, REFERENCES warehouses(id) ON DELETE RESTRICT` |
| `address_id` | `BIGINT` | `NOT NULL, REFERENCES addresses(id) ON DELETE RESTRICT` |
| `address_type_id` | `SMALLINT` | `NOT NULL, REFERENCES address_types(id) ON DELETE RESTRICT` |
| `is_primary` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Primary Key**: `PRIMARY KEY (warehouse_id, address_id, address_type_id)`
- **Partial Unique Index**: `CREATE UNIQUE INDEX uq_primary_warehouse_address_per_type ON warehouse_addresses(warehouse_id, address_type_id) WHERE is_primary = true;`

---

## 3. Phase B: Organization & Branches

### B1. `companies`
- **Classification**: Master Data (Single Company)
- **Purpose**: Legal and corporate identity of the organization.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Company ID |
| `code` | `VARCHAR(30)` | `String` | `NOT NULL, UNIQUE` | Unique company code |
| `legal_name` | `VARCHAR(200)` | `String` | `NOT NULL` | Statutory registered name |
| `commercial_name` | `VARCHAR(200)` | `String?` | `NULLABLE` | Trading name |
| `tax_number` | `VARCHAR(100)` | `String?` | `NULLABLE` | Tax registration number |
| `registration_number` | `VARCHAR(100)` | `String?` | `NULLABLE` | Commercial registration number |
| `country_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES countries(id) ON DELETE RESTRICT` | Domicile country |
| `default_currency_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES currencies(id) ON DELETE RESTRICT` | Base accounting currency |
| `email` | `VARCHAR(150)` | `String?` | `NULLABLE` | Official contact email |
| `phone` | `VARCHAR(30)` | `String?` | `NULLABLE` | Official phone number |
| `website` | `VARCHAR(200)` | `String?` | `NULLABLE` | Corporate URL |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes**:
- `INDEX idx_companies_country (country_id)`
- `INDEX idx_companies_default_currency (default_currency_id)`

---

### B2. `branch_types`
- **Classification**: Lookup
- **Purpose**: Classify branches (`HEAD_OFFICE`, `RETAIL`, `DISTRIBUTION`, `SHOWROOM`, `SERVICE_CENTER`).

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `SMALLINT` | `Int` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Lookup ID |
| `code` | `VARCHAR(30)` | `String` | `NOT NULL, UNIQUE` | Type code |
| `name` | `VARCHAR(80)` | `String` | `NOT NULL` | Display name |
| `description` | `TEXT` | `String?` | `NULLABLE` | Description |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |

---

### B3. `branches`
- **Classification**: Master Data
- **Purpose**: Operational locations and regional branches of the company.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Branch ID |
| `company_id` | `BIGINT` | `BigInt` | `NOT NULL, REFERENCES companies(id) ON DELETE RESTRICT` | Owning company |
| `branch_code` | `VARCHAR(30)` | `String` | `NOT NULL` | Branch code |
| `name` | `VARCHAR(150)` | `String` | `NOT NULL` | Branch name |
| `branch_type_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES branch_types(id) ON DELETE RESTRICT` | Branch type |
| `parent_branch_id` | `BIGINT` | `BigInt?` | `NULLABLE, REFERENCES branches(id) ON DELETE RESTRICT` | Parent branch |
| `email` | `VARCHAR(150)` | `String?` | `NULLABLE` | Branch email |
| `phone` | `VARCHAR(30)` | `String?` | `NULLABLE` | Branch phone |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Constraints**:
- `UNIQUE (company_id, branch_code)`
- `CHECK (id <> parent_branch_id)`
- `INDEX idx_branches_parent (parent_branch_id)`
- `INDEX idx_branches_type (branch_type_id)`

---

### B4. `departments`
- **Classification**: Master Data
- **Purpose**: Hierarchical business departments within branches (e.g. Operations -> Inbound).

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Department ID |
| `branch_id` | `BIGINT` | `BigInt` | `NOT NULL, REFERENCES branches(id) ON DELETE RESTRICT` | Owning branch |
| `parent_department_id` | `BIGINT` | `BigInt?` | `NULLABLE, REFERENCES departments(id) ON DELETE RESTRICT` | Parent department |
| `code` | `VARCHAR(30)` | `String` | `NOT NULL` | Department code |
| `name` | `VARCHAR(150)` | `String` | `NOT NULL` | Department name |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Constraints**:
- `UNIQUE (branch_id, code)`
- `CHECK (id <> parent_department_id)`
- `INDEX idx_departments_parent (parent_department_id)`

---

### B5. `business_activities` & `company_business_activities`
- **Classification**: System Level & Relationship
- **Purpose**: Classify economic activities (e.g. `WHOLESALE_TRADE`, `RETAIL_E_COMMERCE`).

#### `business_activities`
| Column | PostgreSQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `SMALLINT` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Activity ID |
| `code` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | Activity code |
| `name` | `VARCHAR(120)` | `NOT NULL` | Activity name |
| `description` | `TEXT` | `NULLABLE` | Description |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Active flag |

#### `company_business_activities`
| Column | PostgreSQL Type | Constraints |
|---|---|---|
| `company_id` | `BIGINT` | `NOT NULL, REFERENCES companies(id) ON DELETE RESTRICT` |
| `business_activity_id` | `SMALLINT` | `NOT NULL, REFERENCES business_activities(id) ON DELETE RESTRICT` |
| `is_primary` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Primary Key**: `PRIMARY KEY (company_id, business_activity_id)`
- **Partial Unique Index**: `CREATE UNIQUE INDEX uq_primary_company_activity ON company_business_activities(company_id) WHERE is_primary = true;`

---

## 4. Phase C: Warehouse Foundation

### C1. `warehouse_types` & C2. `warehouse_statuses`
- **Classification**: Lookup & System Level
- **Types**: `MAIN`, `BRANCH`, `DISTRIBUTION_CENTER`, `TRANSIT`, `RETURNS`, `QUARANTINE`, `COLD_STORAGE`
- **Statuses**: `DRAFT`, `ACTIVE`, `INACTIVE`, `CLOSED`

| Table | Columns | Constraints |
|---|---|---|
| `warehouse_types` | `id SMALLINT PRIMARY KEY`, `code VARCHAR(30) UNIQUE`, `name VARCHAR(80)`, `is_active BOOLEAN` | Lookup |
| `warehouse_statuses` | `id SMALLINT PRIMARY KEY`, `code VARCHAR(30) UNIQUE`, `name VARCHAR(80)`, `is_active BOOLEAN` | System Reference |

---

### C3. `warehouses`
- **Classification**: Master Data
- **Purpose**: Physical warehouse inventory facilities attached to branches.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Warehouse ID |
| `branch_id` | `BIGINT` | `BigInt` | `NOT NULL, REFERENCES branches(id) ON DELETE RESTRICT` | Owning branch |
| `warehouse_type_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES warehouse_types(id) ON DELETE RESTRICT` | Type classification |
| `warehouse_status_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES warehouse_statuses(id) ON DELETE RESTRICT` | Operational status |
| `warehouse_code` | `VARCHAR(30)` | `String` | `NOT NULL` | Unique code in branch |
| `name` | `VARCHAR(150)` | `String` | `NOT NULL` | Facility name |
| `description` | `TEXT` | `String?` | `NULLABLE` | Description |
| `allow_negative_stock` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT false` | Negative stock flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Constraints**:
- `UNIQUE (branch_id, warehouse_code)`
- `INDEX idx_warehouses_type (warehouse_type_id)`
- `INDEX idx_warehouses_status (warehouse_status_id)`

---

### C4. `warehouse_zone_types` & C5. `warehouse_zones`
- **Classification**: Lookup & Master Data
- **Zone Types**: `GENERAL`, `RECEIVING`, `SHIPPING`, `COLD`, `RETURNS`, `QUARANTINE`

#### `warehouse_zones`
| Column | PostgreSQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGINT` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Zone ID |
| `warehouse_id` | `BIGINT` | `NOT NULL, REFERENCES warehouses(id) ON DELETE RESTRICT` | Owning warehouse |
| `zone_type_id` | `SMALLINT` | `NOT NULL, REFERENCES warehouse_zone_types(id) ON DELETE RESTRICT` | Zone type |
| `code` | `VARCHAR(30)` | `NOT NULL` | Zone code |
| `name` | `VARCHAR(100)` | `NOT NULL` | Zone name |
| `description` | `TEXT` | `NULLABLE` | Description |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Constraints**:
- `UNIQUE (warehouse_id, code)`
- `UNIQUE (id, warehouse_id)`: Required for composite foreign key from locations!
- `INDEX idx_warehouse_zones_type (zone_type_id)`

---

### C6. `location_types` & C7. `warehouse_locations`
- **Classification**: System Lookup & Master Data
- **Location Types**: `RECEIVING`, `SHIPPING`, `STAGING`, `AISLE`, `RACK`, `SHELF`, `BIN`, `PALLET`, `FLOOR`

#### `warehouse_locations`
| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Location ID |
| `warehouse_id` | `BIGINT` | `BigInt` | `NOT NULL, REFERENCES warehouses(id) ON DELETE RESTRICT` | Owning warehouse |
| `zone_id` | `BIGINT` | `BigInt?` | `NULLABLE` | Zone link |
| `parent_location_id` | `BIGINT` | `BigInt?` | `NULLABLE` | Parent location link |
| `location_type_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES location_types(id) ON DELETE RESTRICT` | Location type |
| `location_code` | `VARCHAR(50)` | `String` | `NOT NULL` | Location barcode/code |
| `name` | `VARCHAR(150)` | `String?` | `NULLABLE` | Display name |
| `max_weight` | `NUMERIC(18, 3)` | `Decimal?` | `NULLABLE` | Maximum weight capacity (kg) |
| `max_volume` | `NUMERIC(18, 3)` | `Decimal?` | `NULLABLE` | Maximum volume capacity (m3) |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Boundary Integrity Constraints**:
- `UNIQUE (warehouse_id, location_code)`
- `UNIQUE (id, warehouse_id)`: Required for self-referencing composite FK!
- `CHECK (id <> parent_location_id)`: Prevents direct self-reference cycles.
- `CHECK (max_weight IS NULL OR max_weight >= 0)`
- `CHECK (max_volume IS NULL OR max_volume >= 0)`
- `FOREIGN KEY (parent_location_id, warehouse_id) REFERENCES warehouse_locations(id, warehouse_id) ON DELETE RESTRICT`: **Enforces same-warehouse parentage!**
- `FOREIGN KEY (zone_id, warehouse_id) REFERENCES warehouse_zones(id, warehouse_id) ON DELETE RESTRICT`: **Enforces same-warehouse zone affiliation!**
- `INDEX idx_warehouse_locations_parent (parent_location_id, warehouse_id)`
- `INDEX idx_warehouse_locations_zone (zone_id, warehouse_id)`
- `INDEX idx_warehouse_locations_type (warehouse_id, location_type_id)`

---

### C8. `storage_conditions` & C9. `warehouse_storage_conditions`
- **Classification**: Lookup & Relationship
- **Conditions**: `AMBIENT`, `CHILLED`, `FROZEN`, `DRY`, `HUMIDITY_CONTROLLED`

#### `warehouse_storage_conditions`
| Column | PostgreSQL Type | Constraints | Description |
|---|---|---|---|
| `warehouse_id` | `BIGINT` | `NOT NULL, REFERENCES warehouses(id) ON DELETE RESTRICT` | Warehouse link |
| `storage_condition_id` | `SMALLINT` | `NOT NULL, REFERENCES storage_conditions(id) ON DELETE RESTRICT` | Condition type |
| `min_temperature` | `NUMERIC(5, 2)` | `NULLABLE` | Min temperature (°C) |
| `max_temperature` | `NUMERIC(5, 2)` | `NULLABLE` | Max temperature (°C) |
| `min_humidity` | `NUMERIC(5, 2)` | `NULLABLE` | Min relative humidity (%) |
| `max_humidity` | `NUMERIC(5, 2)` | `NULLABLE` | Max relative humidity (%) |
| `notes` | `TEXT` | `NULLABLE` | Operating requirements |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Creation timestamp |

- **Primary Key**: `PRIMARY KEY (warehouse_id, storage_condition_id)`
- **Constraints**:
  - `CHECK (min_temperature IS NULL OR max_temperature IS NULL OR min_temperature <= max_temperature)`
  - `CHECK (min_humidity IS NULL OR (min_humidity >= 0 AND min_humidity <= 100))`
  - `CHECK (max_humidity IS NULL OR (max_humidity >= 0 AND max_humidity <= 100))`
  - `CHECK (min_humidity IS NULL OR max_humidity IS NULL OR min_humidity <= max_humidity)`

---

## 5. Phase D: Units & Measurements

### D1. `unit_categories`
- **Classification**: System Level
- **Categories**: `COUNT`, `MASS`, `LENGTH`, `AREA`, `VOLUME`, `TIME`

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `SMALLINT` | `Int` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Category ID |
| `code` | `VARCHAR(30)` | `String` | `NOT NULL, UNIQUE` | Category code |
| `name` | `VARCHAR(100)` | `String` | `NOT NULL` | Display name |
| `description` | `TEXT` | `String?` | `NULLABLE` | Description |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |

---

### D2. `units_of_measure`
- **Classification**: Master Data
- **Purpose**: Specific units of measure, baseline factor, and decimal precision.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Unit ID |
| `category_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES unit_categories(id) ON DELETE RESTRICT` | Category link |
| `code` | `VARCHAR(20)` | `String` | `NOT NULL, UNIQUE` | Unit code (e.g. `KG`, `G`, `PCS`) |
| `name` | `VARCHAR(80)` | `String` | `NOT NULL` | Unit name |
| `symbol` | `VARCHAR(15)` | `String?` | `NULLABLE` | Display symbol (e.g. `kg`, `m`) |
| `is_base_unit` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT false` | Base unit flag |
| `factor_to_base` | `NUMERIC(24, 12)` | `Decimal` | `NOT NULL` | Ratio to category base unit |
| `decimal_places` | `SMALLINT` | `Int` | `NOT NULL DEFAULT 2` | Display decimal places |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes & Rules**:
- `CHECK (factor_to_base > 0)`: Must be strictly positive.
- `CHECK (NOT (is_base_unit = true AND factor_to_base <> 1.0))`: Base unit factor must equal 1.
- `CREATE UNIQUE INDEX uq_base_unit_per_category ON units_of_measure(category_id) WHERE is_base_unit = true;`: **Guarantees exactly one base unit per category!**
- `INDEX idx_uom_category_active (category_id, is_active)`

---

## 6. Phase E: Currencies & Taxes

### E1. `currencies`
- **Classification**: Master Data
- **Purpose**: ISO 4217 financial currencies.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `SMALLINT` | `Int` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Currency ID |
| `code` | `VARCHAR(3)` | `String` | `NOT NULL, UNIQUE` | ISO 4217 code (e.g. `USD`, `EUR`, `EGP`) |
| `name` | `VARCHAR(100)` | `String` | `NOT NULL` | Currency name |
| `symbol` | `VARCHAR(10)` | `String?` | `NULLABLE` | Currency symbol (e.g. `$`, `€`, `E£`) |
| `decimal_places` | `SMALLINT` | `Int` | `NOT NULL DEFAULT 2` | Minor unit precision |
| `is_active` | `BOOLEAN` | `Boolean` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Update timestamp |

**Constraints**:
- `CHECK (decimal_places >= 0 AND decimal_places <= 6)`

---

### E2. `currency_rates`
- **Classification**: Financial Configuration
- **Purpose**: Point-in-time historical exchange rates with non-overlapping effective dates.

| Column | PostgreSQL Type | Prisma Type | Constraints | Description |
|---|---|---|---|---|
| `id` | `BIGINT` | `BigInt` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Rate ID |
| `from_currency_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES currencies(id) ON DELETE RESTRICT` | Source currency |
| `to_currency_id` | `SMALLINT` | `Int` | `NOT NULL, REFERENCES currencies(id) ON DELETE RESTRICT` | Target currency |
| `rate` | `NUMERIC(24, 12)` | `Decimal` | `NOT NULL` | Exchange rate (1 from = rate to) |
| `rate_type` | `VARCHAR(20)` | `String` | `NOT NULL DEFAULT 'SPOT'` | Type: `SPOT`, `CASH`, `ACCOUNTING`, `MANUAL` |
| `source` | `VARCHAR(100)` | `String?` | `NULLABLE` | Central bank or rate source |
| `effective_from` | `DATE` | `DateTime` | `NOT NULL` | Inclusive start date |
| `effective_to` | `DATE` | `DateTime?` | `NULLABLE` | Exclusive end date (NULL = open) |
| `created_at` | `TIMESTAMPTZ` | `DateTime` | `NOT NULL DEFAULT now()` | Record creation timestamp |

**Indexes & Rules**:
- `CHECK (from_currency_id <> to_currency_id)`: Source and target must differ.
- `CHECK (rate > 0)`: Rate must be strictly positive.
- `CHECK (effective_to IS NULL OR effective_to > effective_from)`: Valid date interval.
- **GiST Exclusion Constraint**:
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
- `INDEX idx_currency_rates_lookup (from_currency_id, to_currency_id, rate_type, effective_from DESC)`

---

### E3. `tax_types` & E4. `tax_categories`
- **Classification**: System Level & Lookup
- **Tax Types**: `VAT`, `SALES_TAX`, `WITHHOLDING_TAX`, `EXCISE_TAX`, `CUSTOMS_DUTY`
- **Tax Categories**: `STANDARD`, `ZERO_RATED`, `EXEMPT`, `OUT_OF_SCOPE`

| Table | Columns | Constraints |
|---|---|---|
| `tax_types` | `id SMALLINT PRIMARY KEY`, `code VARCHAR(30) UNIQUE`, `name VARCHAR(80)`, `is_active BOOLEAN` | System Reference |
| `tax_categories` | `id SMALLINT PRIMARY KEY`, `code VARCHAR(30) UNIQUE`, `name VARCHAR(80)`, `is_active BOOLEAN` | Lookup |

---

### E5. `tax_jurisdictions`
- **Classification**: Master Data
- **Purpose**: Geographic scope and governing statutory tax authority.

| Column | PostgreSQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGINT` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Jurisdiction ID |
| `country_id` | `SMALLINT` | `NOT NULL, REFERENCES countries(id) ON DELETE RESTRICT` | Associated country |
| `code` | `VARCHAR(30)` | `NOT NULL` | Jurisdiction code (e.g. `EGY-ETA`, `US-FED`) |
| `name` | `VARCHAR(150)` | `NOT NULL` | Authority name |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Creation timestamp |

- `UNIQUE (country_id, code)`

---

### E6. `taxes`
- **Classification**: Master Data
- **Purpose**: Specific statutory tax definition within a jurisdiction.

| Column | PostgreSQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGINT` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Tax ID |
| `jurisdiction_id` | `BIGINT` | `NOT NULL, REFERENCES tax_jurisdictions(id) ON DELETE RESTRICT` | Owning jurisdiction |
| `tax_type_id` | `SMALLINT` | `NOT NULL, REFERENCES tax_types(id) ON DELETE RESTRICT` | Tax type |
| `tax_category_id` | `SMALLINT` | `NOT NULL, REFERENCES tax_categories(id) ON DELETE RESTRICT` | Tax category |
| `code` | `VARCHAR(40)` | `NOT NULL` | Tax code (e.g. `VAT_STD_14`) |
| `name` | `VARCHAR(150)` | `NOT NULL` | Tax name |
| `is_compound` | `BOOLEAN` | `NOT NULL DEFAULT false` | Compound tax calculation flag |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Update timestamp |

- `UNIQUE (jurisdiction_id, code)`
- `INDEX idx_taxes_type (tax_type_id)`
- `INDEX idx_taxes_category (tax_category_id)`

---

### E7. `tax_rates`
- **Classification**: Financial Configuration
- **Purpose**: Effective percentage rates for taxes over date intervals.

| Column | PostgreSQL Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGINT` | `PRIMARY KEY GENERATED ALWAYS AS IDENTITY` | Rate ID |
| `tax_id` | `BIGINT` | `NOT NULL, REFERENCES taxes(id) ON DELETE RESTRICT` | Tax link |
| `rate` | `NUMERIC(9, 6)` | `NOT NULL` | Tax rate percentage (e.g. `14.000000` for 14%) |
| `effective_from` | `DATE` | `NOT NULL` | Inclusive start date |
| `effective_to` | `DATE` | `NULLABLE` | Exclusive end date (NULL = open) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Indexes & Rules**:
- `CHECK (rate >= 0.0 AND rate <= 100.0)`
- `CHECK (effective_to IS NULL OR effective_to > effective_from)`
- **GiST Exclusion Constraint**:
  ```sql
  ALTER TABLE tax_rates
  ADD CONSTRAINT uq_tax_rate_period_exclude
  EXCLUDE USING gist (
    tax_id WITH =,
    daterange(effective_from, effective_to, '[)') WITH &&
  );
  ```
- `INDEX idx_tax_rates_lookup (tax_id, effective_from DESC)`

