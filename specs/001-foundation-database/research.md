# Research & Technical Decisions: Foundation Database (Phases A–E)

**Feature**: Foundation Database Layer (Phases A–E)  
**Branch**: `001-foundation-database`  
**Status**: Completed  
**Author**: Antigravity Database Architecture & Systems Engineering  

---

## 1. Executive Summary

This research document analyzes and resolves key architectural decisions for building the foundational database layer for an enterprise Inventory & Warehouse Management System. The architecture spans five core domains:
- **Phase A**: Geography & Normalized Address Registry
- **Phase B**: Single-Company Organization, Branches, and Hierarchical Departments
- **Phase C**: Warehouse Topology, Zones, Multi-tier Physical Locations, and Environmental Storage Conditions
- **Phase D**: Measurement Units, Base Units, and High-Precision Linear Conversions
- **Phase E**: ISO Currencies, Historical Point-in-Time Exchange Rates, Tax Jurisdictions, and Date-Bracketed Tax Rates

All design choices adhere to single-company enterprise constraints (zero multi-tenancy), strict database normalization (3NF), relational referential integrity, and high-performance PostgreSQL query access paths.

---

## 2. Architectural Decisions & Technical Rationale

### Decision 1: Single-Company Architecture vs Multi-Tenancy

- **Decision**: The system is designed exclusively for a **single enterprise organization**. No `tenant_id` columns, multi-tenant row-level security partitions, or tenant schemas will be created.
- **Rationale**: 
  - The business specification explicitly mandates a single-company model.
  - Adding `tenant_id` would compromise query performance, bloat index B-trees with redundant prefix keys, and add non-value overhead.
  - Eliminating multi-tenancy simplifies foreign key integrity (e.g., composite foreign keys enforcing parent-child warehouse boundaries) and ensures straightforward data modeling.
- **Alternatives Considered**:
  - *Multi-tenant with `tenant_id` on all tables*: Rejected as explicitly forbidden by system constitution and business requirements.
  - *Schema-per-tenant*: Rejected as unnecessarily complex for a single-company operational footprint.

---

### Decision 2: Hierarchical Tree Modeling (Regions, Branches, Departments, Locations)

- **Decision**: Utilize **Adjacency Lists** (`parent_id` self-referencing foreign keys) combined with:
  1. PostgreSQL composite foreign keys to enforce warehouse boundary confinement (`FOREIGN KEY (parent_location_id, warehouse_id) REFERENCES warehouse_locations(id, warehouse_id)`).
  2. Database CHECK constraints to prevent direct self-parenting (`CHECK (id <> parent_id)`).
  3. Cycle prevention triggers and recursive Common Table Expressions (CTEs) for depth-limited tree resolution.
- **Rationale**:
  - *Boundary Isolation*: Warehouse locations (Aisle -> Rack -> Shelf -> Bin) must belong to the exact same warehouse as their parent location and parent zone. A composite foreign key `(parent_location_id, warehouse_id)` natively enforces this at the relational storage engine level without application-layer gaps.
  - *Fast Local Mutation*: Adjacency list writes are $O(1)$ and require no renumbering or string recalculation when moving a shelf or bin.
  - *Recursive CTE Performance*: For realistic warehouse depths (3 to 6 levels: Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin), recursive CTE queries execute in sub-milliseconds over indexed parent IDs.
- **Alternatives Considered**:
  - *PostgreSQL `ltree` extension*: Good for deep read-heavy taxonomies, but requires custom string-based path synchronization, complicates foreign keys, and cannot natively enforce same-warehouse referential constraints via relational foreign keys.
  - *Nested Sets*: Extremely costly updates on insertion or reorganization ($O(N)$ row locks). Rejected for operational warehouse topologies.

---

### Decision 3: Numerical Precision for Financial Rates, Conversion Factors, and Quantities

- **Decision**:
  - Unit Conversion Factors (`factor_to_base`): `NUMERIC(24, 12)`
  - Currency Exchange Rates (`rate`): `NUMERIC(24, 12)`
  - Tax Rates (`rate`): `NUMERIC(9, 6)` (Percentage rates between 0.000000 and 100.000000)
  - Physical Dimensions (`max_weight`, `max_volume`): `NUMERIC(18, 3)`
  - Latitude and Longitude: `NUMERIC(10, 7)`
  - Environmental Temperature/Humidity: `NUMERIC(5, 2)`
  - Backend Runtime: Use Prisma `Decimal` (backed by `decimal.js`) for all calculations; never cast to JavaScript IEEE 754 `Number` in math operations.
- **Rationale**:
  - Binary floating point (`FLOAT` / `DOUBLE PRECISION`) suffers from base-2 representation errors (e.g. `0.1 + 0.2 !== 0.3`). In inventory costing and high-volume currency conversion, rounding drift leads to cumulative auditing discrepancies.
  - 12 decimal places allow representing micro-conversions (e.g. 1 Milligram = 0.000001 KG, or small chemical micro-dosages) and extreme foreign exchange rates with zero loss of significance.
- **Alternatives Considered**:
  - *Integer Minor Units (cents)*: Suitable for single-currency payments, but inadequate for unit conversion factors (e.g. 0.000001) and floating fractional exchange rates.

---

### Decision 4: Non-Overlapping Historical Date Ranges (Currencies & Taxes)

- **Decision**: Implement PostgreSQL `daterange` exclusion constraints using the `btree_gist` extension:
  ```sql
  CREATE EXTENSION IF NOT EXISTS btree_gist;

  -- Currency rates exclusion:
  ALTER TABLE currency_rates
  ADD CONSTRAINT uq_currency_rate_period_exclude
  EXCLUDE USING gist (
    from_currency_id WITH =,
    to_currency_id WITH =,
    rate_type WITH =,
    daterange(effective_from, effective_to, '[)') WITH &&
  );

  -- Tax rates exclusion:
  ALTER TABLE tax_rates
  ADD CONSTRAINT uq_tax_rate_period_exclude
  EXCLUDE USING gist (
    tax_id WITH =,
    daterange(effective_from, effective_to, '[)') WITH &&
  );
  ```
  Prisma models will expose standard `DateTime @db.Date` fields (`effective_from`, `effective_to`), while the PostgreSQL migration script defines the GiST exclusion constraint.
- **Rationale**:
  - Guarantees at the database engine level that no race condition or concurrent transaction can insert overlapping active rates for the same entity pair.
  - The standard `[)` interval notation treats `effective_to` as an exclusive boundary (e.g., `[2026-01-01, 2026-07-01)` ends immediately as `[2026-07-01, ...)` begins), avoiding off-by-one boundary collisions.
  - When `effective_to` is NULL, the range extends to `infinity` (unbounded).
- **Alternatives Considered**:
  - *Application-level overlap validation*: Fails under concurrent transactions due to read-then-write race conditions unless serialized with table-level locking.

---

### Decision 5: Base Unit Multiplicity Enforcement

- **Decision**: Apply a partial unique index on the `units_of_measure` table:
  ```sql
  CREATE UNIQUE INDEX uq_base_unit_per_category 
  ON units_of_measure(category_id) 
  WHERE is_base_unit = true;
  ```
- **Rationale**:
  - Guarantees that each `unit_category` can have at most one unit marked `is_base_unit = true`.
  - Allows an unlimited number of secondary or derived units (`is_base_unit = false`) in the same category.
  - Natively supported and validated by PostgreSQL with zero trigger overhead.
- **Alternatives Considered**:
  - *Database trigger*: More verbose, slower, and susceptible to transaction isolation edge cases.

---

### Decision 6: Company Default Currency Migration & Circular Dependency Resolution

- **Decision**: Execute migration in a staged, dependency-safe sequence:
  1. Create `currencies` table first (Phase E dependency).
  2. Create `companies` table with `default_currency_id SMALLINT NULL`.
  3. Seed standard ISO currencies (including default base currency, e.g., USD or EGP).
  4. Backfill company records with the explicit default currency ID.
  5. Alter `companies.default_currency_id` to `NOT NULL` and add `REFERENCES currencies(id) ON DELETE RESTRICT`.
- **Rationale**:
  - `companies` references `currencies(id)`, but `companies` conceptually belongs to Phase B and `currencies` to Phase E.
  - Ordering the schema migration such that reference tables (`currencies`) are provisioned prior to enforcing foreign key constraints on `companies` guarantees clean, repeatable, non-breaking execution.
- **Alternatives Considered**:
  - *Deferred foreign key constraint*: Adds transaction complexity; a staged migration is cleaner and idempotent.

---

### Decision 7: Strongly Typed Classification Tables vs Generic Lookup Tables

- **Decision**: Reject the generic `lookup_values` / EAV anti-pattern. Implement explicit, strongly typed reference tables:
  - `address_types`
  - `branch_types`
  - `business_activities`
  - `warehouse_types`
  - `warehouse_statuses`
  - `warehouse_zone_types`
  - `location_types`
  - `storage_conditions`
  - `unit_categories`
  - `tax_types`
  - `tax_categories`
- **Rationale**:
  - Enforces database referential integrity with native foreign keys.
  - Allows Prisma and TypeScript to generate distinct types and query builders.
  - Eliminates data corruption where an ID from one category is mistakenly referenced as another.
  - Enables individual lookups to carry specific domain metadata (e.g. `unit_categories` carries base rules, `warehouse_statuses` governs operational locks).
- **Alternatives Considered**:
  - *Database ENUMs*: Adding or renaming enum values requires DDL locks and hinders internationalized display names.
  - *Single generic `lookup_values` table*: Anti-pattern that prevents native foreign keys, breaks type safety, and complicates indexing.

---

## 3. Best Practices & Framework Guidelines

1. **Prisma 7 Compatibility**:
   - Use `schema.prisma` with `@map()` and `@@map()` to maintain exact PostgreSQL snake_case table and column conventions.
   - Use `Decimal` for all `NUMERIC` fields.
   - Define custom indexes, partial unique indexes, and GiST exclusion constraints in native SQL migration files (`prisma/migrations/`) while maintaining Prisma schema definitions for standard relations and fields.
2. **TanStack Start Server Functions**:
   - Wrap server logic in `createServerFn({ method: 'GET' | 'POST' })`.
   - Validate all incoming payloads with Zod schemas matching database column constraints.
   - Execute multi-table updates inside `prisma.$transaction()`.
3. **Database Performance & Query Indexing**:
   - Index all foreign keys that participate in join or cascade checks.
   - Create composite indexes for high-frequency filters:
     - `branches(company_id, branch_code)`
     - `warehouses(branch_id, warehouse_code)`
     - `warehouse_locations(warehouse_id, location_code)`
     - `warehouse_locations(warehouse_id, zone_id)`
     - `currency_rates(from_currency_id, to_currency_id, rate_type)`
     - `tax_rates(tax_id, effective_from)`

---

## 4. Conclusion

All unknowns and technical requirements for Phases A–E are fully resolved. The architecture is ready for schema design, entity contracts, and implementation planning.

