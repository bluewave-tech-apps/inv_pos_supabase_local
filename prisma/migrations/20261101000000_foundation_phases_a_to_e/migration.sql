-- =============================================================================
-- Migration: 20261101000000_foundation_phases_a_to_e
-- Description: Foundation Database Layer for Phases A through E
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- =============================================================================
-- 1. COUNTRIES (Phase A)
-- =============================================================================
CREATE TABLE IF NOT EXISTS countries (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    iso2 VARCHAR(2) NOT NULL UNIQUE,
    iso3 VARCHAR(3) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    phone_code VARCHAR(10),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

-- =============================================================================
-- 2. REGIONS (Phase A)
-- =============================================================================
CREATE TABLE IF NOT EXISTS regions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    country_id SMALLINT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
    parent_region_id BIGINT REFERENCES regions(id) ON DELETE RESTRICT,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(120) NOT NULL,
    region_type VARCHAR(30) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_regions_country_parent_code UNIQUE (country_id, parent_region_id, code),
    CONSTRAINT chk_regions_no_self_parent CHECK (id <> parent_region_id)
);

CREATE INDEX IF NOT EXISTS idx_regions_country_id ON regions(country_id);
CREATE INDEX IF NOT EXISTS idx_regions_parent_id ON regions(parent_region_id);

-- =============================================================================
-- 3. ADDRESS TYPES (Phase A)
-- =============================================================================
CREATE TABLE IF NOT EXISTS address_types (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

-- =============================================================================
-- 4. ADDRESSES (Phase A)
-- =============================================================================
CREATE TABLE IF NOT EXISTS addresses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    country_id SMALLINT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
    region_id BIGINT REFERENCES regions(id) ON DELETE RESTRICT,
    city_name VARCHAR(100),
    district VARCHAR(100),
    street VARCHAR(200),
    building_number VARCHAR(50),
    floor_number VARCHAR(30),
    apartment_number VARCHAR(30),
    postal_code VARCHAR(20),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    additional_information TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT chk_addresses_latitude CHECK (latitude IS NULL OR (latitude >= -90.0 AND latitude <= 90.0)),
    CONSTRAINT chk_addresses_longitude CHECK (longitude IS NULL OR (longitude >= -180.0 AND longitude <= 180.0))
);

CREATE INDEX IF NOT EXISTS idx_addresses_country_region ON addresses(country_id, region_id);

-- =============================================================================
-- 5. CURRENCIES (Phase E - Needed by Companies in Phase B)
-- =============================================================================
CREATE TABLE IF NOT EXISTS currencies (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(3) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    symbol VARCHAR(10),
    decimal_places SMALLINT NOT NULL DEFAULT 2,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT chk_currencies_decimal_places CHECK (decimal_places >= 0 AND decimal_places <= 6)
);

-- =============================================================================
-- 6. COMPANIES (Phase B)
-- =============================================================================
CREATE TABLE IF NOT EXISTS companies (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    legal_name VARCHAR(200) NOT NULL,
    commercial_name VARCHAR(200),
    tax_number VARCHAR(100),
    registration_number VARCHAR(100),
    country_id SMALLINT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
    default_currency_id SMALLINT NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
    email VARCHAR(150),
    phone VARCHAR(30),
    website VARCHAR(200),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_companies_country ON companies(country_id);
CREATE INDEX IF NOT EXISTS idx_companies_default_currency ON companies(default_currency_id);

-- =============================================================================
-- 7. BRANCH TYPES (Phase B)
-- =============================================================================
CREATE TABLE IF NOT EXISTS branch_types (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

-- =============================================================================
-- 8. BRANCHES (Phase B)
-- =============================================================================
CREATE TABLE IF NOT EXISTS branches (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    branch_code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    branch_type_id SMALLINT NOT NULL REFERENCES branch_types(id) ON DELETE RESTRICT,
    parent_branch_id BIGINT REFERENCES branches(id) ON DELETE RESTRICT,
    email VARCHAR(150),
    phone VARCHAR(30),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_branches_company_code UNIQUE (company_id, branch_code),
    CONSTRAINT chk_branches_no_self_parent CHECK (id <> parent_branch_id)
);

CREATE INDEX IF NOT EXISTS idx_branches_parent ON branches(parent_branch_id);
CREATE INDEX IF NOT EXISTS idx_branches_type ON branches(branch_type_id);

-- =============================================================================
-- 9. DEPARTMENTS (Phase B)
-- =============================================================================
CREATE TABLE IF NOT EXISTS departments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id BIGINT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    parent_department_id BIGINT REFERENCES departments(id) ON DELETE RESTRICT,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_departments_branch_code UNIQUE (branch_id, code),
    CONSTRAINT chk_departments_no_self_parent CHECK (id <> parent_department_id)
);

CREATE INDEX IF NOT EXISTS idx_departments_parent ON departments(parent_department_id);

-- =============================================================================
-- 10. BUSINESS ACTIVITIES & COMPANY ACTIVITIES (Phase B)
-- =============================================================================
CREATE TABLE IF NOT EXISTS business_activities (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS company_business_activities (
    company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    business_activity_id SMALLINT NOT NULL REFERENCES business_activities(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    PRIMARY KEY (company_id, business_activity_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_primary_company_activity 
ON company_business_activities(company_id) 
WHERE is_primary = true;

-- =============================================================================
-- 11. BRANCH ADDRESSES (Phase A Relationship)
-- =============================================================================
CREATE TABLE IF NOT EXISTS branch_addresses (
    branch_id BIGINT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    address_id BIGINT NOT NULL REFERENCES addresses(id) ON DELETE RESTRICT,
    address_type_id SMALLINT NOT NULL REFERENCES address_types(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    PRIMARY KEY (branch_id, address_id, address_type_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_primary_branch_address_per_type 
ON branch_addresses(branch_id, address_type_id) 
WHERE is_primary = true;

-- =============================================================================
-- 12. WAREHOUSE TYPES & STATUSES (Phase C)
-- =============================================================================
CREATE TABLE IF NOT EXISTS warehouse_types (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS warehouse_statuses (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true
);

-- =============================================================================
-- 13. WAREHOUSES (Phase C)
-- =============================================================================
CREATE TABLE IF NOT EXISTS warehouses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id BIGINT NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    warehouse_type_id SMALLINT NOT NULL REFERENCES warehouse_types(id) ON DELETE RESTRICT,
    warehouse_status_id SMALLINT NOT NULL REFERENCES warehouse_statuses(id) ON DELETE RESTRICT,
    warehouse_code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_warehouses_branch_code UNIQUE (branch_id, warehouse_code)
);

CREATE INDEX IF NOT EXISTS idx_warehouses_type ON warehouses(warehouse_type_id);
CREATE INDEX IF NOT EXISTS idx_warehouses_status ON warehouses(warehouse_status_id);

-- =============================================================================
-- 14. WAREHOUSE ZONE TYPES & WAREHOUSE ZONES (Phase C)
-- =============================================================================
CREATE TABLE IF NOT EXISTS warehouse_zone_types (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS warehouse_zones (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    zone_type_id SMALLINT NOT NULL REFERENCES warehouse_zone_types(id) ON DELETE RESTRICT,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_warehouse_zones_code UNIQUE (warehouse_id, code),
    CONSTRAINT uq_warehouse_zones_id_warehouse UNIQUE (id, warehouse_id)
);

CREATE INDEX IF NOT EXISTS idx_warehouse_zones_type ON warehouse_zones(zone_type_id);

-- =============================================================================
-- 15. LOCATION TYPES & WAREHOUSE LOCATIONS (Phase C)
-- =============================================================================
CREATE TABLE IF NOT EXISTS location_types (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS warehouse_locations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    zone_id BIGINT,
    parent_location_id BIGINT,
    location_type_id SMALLINT NOT NULL REFERENCES location_types(id) ON DELETE RESTRICT,
    location_code VARCHAR(50) NOT NULL,
    name VARCHAR(150),
    max_weight NUMERIC(18, 3),
    max_volume NUMERIC(18, 3),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_warehouse_locations_code UNIQUE (warehouse_id, location_code),
    CONSTRAINT uq_warehouse_locations_id_warehouse UNIQUE (id, warehouse_id),
    CONSTRAINT chk_locations_no_self_parent CHECK (id <> parent_location_id),
    CONSTRAINT chk_locations_weight_positive CHECK (max_weight IS NULL OR max_weight >= 0),
    CONSTRAINT chk_locations_volume_positive CHECK (max_volume IS NULL OR max_volume >= 0),
    -- Composite Foreign Keys Enforcing Same-Warehouse Boundary Isolation:
    CONSTRAINT fk_locations_same_warehouse_parent 
        FOREIGN KEY (parent_location_id, warehouse_id) 
        REFERENCES warehouse_locations(id, warehouse_id) 
        ON DELETE RESTRICT,
    CONSTRAINT fk_locations_same_warehouse_zone 
        FOREIGN KEY (zone_id, warehouse_id) 
        REFERENCES warehouse_zones(id, warehouse_id) 
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_warehouse_locations_parent ON warehouse_locations(parent_location_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_locations_zone ON warehouse_locations(zone_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_locations_type ON warehouse_locations(warehouse_id, location_type_id);

-- =============================================================================
-- 16. STORAGE CONDITIONS & WAREHOUSE CONDITIONS (Phase C)
-- =============================================================================
CREATE TABLE IF NOT EXISTS storage_conditions (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS warehouse_storage_conditions (
    warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    storage_condition_id SMALLINT NOT NULL REFERENCES storage_conditions(id) ON DELETE RESTRICT,
    min_temperature NUMERIC(5, 2),
    max_temperature NUMERIC(5, 2),
    min_humidity NUMERIC(5, 2),
    max_humidity NUMERIC(5, 2),
    notes TEXT,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    PRIMARY KEY (warehouse_id, storage_condition_id),
    CONSTRAINT chk_storage_temperature CHECK (
        min_temperature IS NULL OR max_temperature IS NULL OR min_temperature <= max_temperature
    ),
    CONSTRAINT chk_storage_humidity_bounds CHECK (
        (min_humidity IS NULL OR (min_humidity >= 0 AND min_humidity <= 100)) AND
        (max_humidity IS NULL OR (max_humidity >= 0 AND max_humidity <= 100))
    ),
    CONSTRAINT chk_storage_humidity_range CHECK (
        min_humidity IS NULL OR max_humidity IS NULL OR min_humidity <= max_humidity
    )
);

-- =============================================================================
-- 17. WAREHOUSE ADDRESSES (Phase A Relationship)
-- =============================================================================
CREATE TABLE IF NOT EXISTS warehouse_addresses (
    warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    address_id BIGINT NOT NULL REFERENCES addresses(id) ON DELETE RESTRICT,
    address_type_id SMALLINT NOT NULL REFERENCES address_types(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    PRIMARY KEY (warehouse_id, address_id, address_type_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_primary_warehouse_address_per_type 
ON warehouse_addresses(warehouse_id, address_type_id) 
WHERE is_primary = true;

-- =============================================================================
-- 18. UNIT CATEGORIES & UNITS OF MEASURE (Phase D)
-- =============================================================================
CREATE TABLE IF NOT EXISTS unit_categories (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS units_of_measure (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id SMALLINT NOT NULL REFERENCES unit_categories(id) ON DELETE RESTRICT,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    symbol VARCHAR(15),
    is_base_unit BOOLEAN NOT NULL DEFAULT false,
    factor_to_base NUMERIC(24, 12) NOT NULL,
    decimal_places SMALLINT NOT NULL DEFAULT 2,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT chk_units_factor_positive CHECK (factor_to_base > 0),
    CONSTRAINT chk_units_base_factor_is_one CHECK (NOT (is_base_unit = true AND factor_to_base <> 1.0))
);

-- Exactly one base unit per unit category:
CREATE UNIQUE INDEX IF NOT EXISTS uq_base_unit_per_category 
ON units_of_measure(category_id) 
WHERE is_base_unit = true;

CREATE INDEX IF NOT EXISTS idx_uom_category_active ON units_of_measure(category_id, is_active);

-- =============================================================================
-- 19. CURRENCY RATES (Phase E)
-- =============================================================================
CREATE TABLE IF NOT EXISTS currency_rates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    from_currency_id SMALLINT NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
    to_currency_id SMALLINT NOT NULL REFERENCES currencies(id) ON DELETE RESTRICT,
    rate NUMERIC(24, 12) NOT NULL,
    rate_type VARCHAR(20) NOT NULL DEFAULT 'SPOT',
    source VARCHAR(100),
    effective_from DATE NOT NULL,
    effective_to DATE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT chk_currency_rates_distinct CHECK (from_currency_id <> to_currency_id),
    CONSTRAINT chk_currency_rates_rate_positive CHECK (rate > 0),
    CONSTRAINT chk_currency_rates_dates CHECK (effective_to IS NULL OR effective_to > effective_from)
);

-- Temporal GiST Exclusion Constraint to Prevent Overlapping Active Currency Rates:
ALTER TABLE currency_rates
ADD CONSTRAINT uq_currency_rate_period_exclude
EXCLUDE USING gist (
    from_currency_id WITH =,
    to_currency_id WITH =,
    rate_type WITH =,
    daterange(effective_from, effective_to, '[)') WITH &&
);

CREATE INDEX IF NOT EXISTS idx_currency_rates_lookup 
ON currency_rates(from_currency_id, to_currency_id, rate_type, effective_from DESC);

-- =============================================================================
-- 20. TAX TYPES & TAX CATEGORIES (Phase E)
-- =============================================================================
CREATE TABLE IF NOT EXISTS tax_types (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS tax_categories (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true
);

-- =============================================================================
-- 21. TAX JURISDICTIONS (Phase E)
-- =============================================================================
CREATE TABLE IF NOT EXISTS tax_jurisdictions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    country_id SMALLINT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_tax_jurisdictions_country_code UNIQUE (country_id, code)
);

-- =============================================================================
-- 22. TAXES & TAX RATES (Phase E)
-- =============================================================================
CREATE TABLE IF NOT EXISTS taxes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    jurisdiction_id BIGINT NOT NULL REFERENCES tax_jurisdictions(id) ON DELETE RESTRICT,
    tax_type_id SMALLINT NOT NULL REFERENCES tax_types(id) ON DELETE RESTRICT,
    tax_category_id SMALLINT NOT NULL REFERENCES tax_categories(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(150) NOT NULL,
    is_compound BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_taxes_jurisdiction_code UNIQUE (jurisdiction_id, code)
);

CREATE INDEX IF NOT EXISTS idx_taxes_type ON taxes(tax_type_id);
CREATE INDEX IF NOT EXISTS idx_taxes_category ON taxes(tax_category_id);

CREATE TABLE IF NOT EXISTS tax_rates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tax_id BIGINT NOT NULL REFERENCES taxes(id) ON DELETE RESTRICT,
    rate NUMERIC(9, 6) NOT NULL,
    effective_from DATE NOT NULL,
    effective_to DATE,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT chk_tax_rates_percentage CHECK (rate >= 0.0 AND rate <= 100.0),
    CONSTRAINT chk_tax_rates_dates CHECK (effective_to IS NULL OR effective_to > effective_from)
);

-- Temporal GiST Exclusion Constraint to Prevent Overlapping Active Tax Rates:
ALTER TABLE tax_rates
ADD CONSTRAINT uq_tax_rate_period_exclude
EXCLUDE USING gist (
    tax_id WITH =,
    daterange(effective_from, effective_to, '[)') WITH &&
);

CREATE INDEX IF NOT EXISTS idx_tax_rates_lookup 
ON tax_rates(tax_id, effective_from DESC);

