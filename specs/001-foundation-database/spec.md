# Feature Specification: Inventory Management System — Foundation Database (Phases A–E)

**Feature Branch**: `001-foundation-database`  
**Created**: 2026-11-01  
**Status**: Draft  
**Input**: User description: "Inventory Management System — Foundation Database (Phases A–E)"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Company Structure & Branch Organizational Setup (Priority: P1)

As a System Administrator or Executive, I need to register our single enterprise company profile, assign its legal identification, configure its permanent base currency, and structure operational branches and departments in a hierarchy, so that all operational and financial activities across the enterprise have an authoritative organizational context.

**Why this priority**: Without an enterprise identity, base accounting currency, and branch hierarchy, no warehouses can be anchored, no staff can be assigned, and no commercial transactions can be tracked.

**Independent Test**: Can be fully tested by creating the primary company entity, assigning its default base currency, creating primary and regional branches (head office, retail, distribution) and hierarchical departments (Logistics -> Inbound), and verifying that organizational relationships and uniqueness constraints are strictly enforced.

**Acceptance Scenarios**:

1. **Given** no company profile exists, **When** the administrator enters company details (code, legal name, country, and valid default base currency), **Then** the company profile is established and the base currency is locked as the primary accounting denominator.
2. **Given** an existing company, **When** the administrator creates a branch with a unique branch code under that company and optionally links it to a parent branch, **Then** the branch is registered successfully.
3. **Given** an existing branch, **When** an administrator attempts to create another branch with an identical branch code for the same company, **Then** the system rejects the duplicate branch code with an error.
4. **Given** a branch hierarchy (e.g., Regional Hub -> District Branch), **When** a user attempts to update Regional Hub's parent to District Branch (creating a circular reference), **Then** the system rejects the update and preserves organizational integrity.
5. **Given** a branch with active warehouses or departments, **When** an administrator attempts to permanently delete the branch, **Then** the system prevents deletion and indicates active operational records depend on it.

---

### User Story 2 - Standardized Geography & Reusable Address Registry (Priority: P1)

As an Operations Manager, I need to maintain standardized country listings, multi-tier administrative regions (governorates, states, cities, districts), and a normalized address catalog linked to branches and warehouses, so that shipments, billing, and geographic reporting remain consistent and avoid redundant manual text entry.

**Why this priority**: Operational branches and physical warehouses depend on validated physical addresses and geographic coordinates for route planning, tax jurisdiction assignment, and regulatory compliance.

**Independent Test**: Can be fully tested by registering a standardized country (ISO 3166), defining a regional administrative hierarchy (Country -> Governorate -> City), attaching structured addresses with coordinates and address types (Head Office, Warehouse, Shipping) to branches and warehouses, and verifying that cross-country region mismatches are blocked.

**Acceptance Scenarios**:

1. **Given** active countries in the system, **When** an administrator configures administrative regions with valid parent-child linkages within the same country, **Then** the administrative hierarchy is established and searchable.
2. **Given** an administrative region assigned to Country A, **When** a user attempts to create an address referencing that region but selecting Country B, **Then** the system rejects the address creation due to geographic inconsistency.
3. **Given** an address record with geographic coordinates, **When** a user submits latitude outside [-90, 90] or longitude outside [-180, 180], **Then** the system rejects the submission with validation errors.
4. **Given** an operational branch or warehouse, **When** a user links multiple addresses, **Then** the system allows designating at most one primary address per address type (e.g., one primary shipping address, one primary billing address).

---

### User Story 3 - Multi-level Warehouse & Storage Location Topology (Priority: P1)

As a Warehouse Supervisor, I need to configure physical warehouses assigned to specific branches, define functional zones (receiving, bulk storage, picking, quarantine), and structure hierarchical storage locations (Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin) with capacity limits and storage conditions, so that inventory items can be tracked at exact physical coordinates with environmental safety.

**Why this priority**: Core inventory operations (receiving, putting away, picking, counting, transferring) require unambiguous physical locations and zone classifications to maintain stock visibility and prevent inventory misplacement.

**Independent Test**: Can be fully tested by creating a warehouse under a branch, assigning a functional status (Active, Inactive, Closed), defining warehouse zones, building a nested location tree (Aisle -> Rack -> Shelf -> Bin) with maximum weight and volume attributes, configuring temperature/humidity conditions, and verifying cross-warehouse location nesting is strictly forbidden.

**Acceptance Scenarios**:

1. **Given** an active branch, **When** a warehouse supervisor creates a warehouse with code, name, warehouse type, and operational status, **Then** the warehouse is registered and assigned to that branch.
2. **Given** an existing warehouse, **When** a user attempts to register a duplicate warehouse code within the same branch, **Then** the system rejects the operation.
3. **Given** a warehouse, **When** a supervisor defines zones and subsequent storage locations (aisle, rack, shelf, bin), **Then** each location accurately references its containing zone and parent location within the exact same warehouse.
4. **Given** Location X in Warehouse A, **When** an operator attempts to set Location X's parent to Location Y in Warehouse B, **Then** the system blocks the cross-warehouse hierarchy violation.
5. **Given** a warehouse marked with status "CLOSED", **When** an operator attempts to initiate new inventory movements or receipts against that warehouse, **Then** the system blocks the action and flags the warehouse as closed.
6. **Given** environmental storage condition definitions (Chilled, Ambient, Frozen), **When** a supervisor configures warehouse storage condition thresholds where minimum temperature exceeds maximum temperature, **Then** the system rejects the configuration.

---

### User Story 4 - Standardized Measurement Units & Conversion Framework (Priority: P2)

As an Inventory Manager or Purchasing Officer, I need standardized unit categories (Count, Mass, Length, Volume) with single base units and mathematically exact linear conversion factors, so that items can be purchased in bulk units (e.g., Ton, Box, Liter) and stocked or sold in base units (e.g., KG, Piece, ML) without rounding errors.

**Why this priority**: Inventory valuation, stock availability, and billing calculations require consistent unit normalization to prevent quantity discrepancies and mathematical drift.

**Independent Test**: Can be fully tested by creating unit categories, configuring a single base unit per category (factor = 1.0), adding derived units with exact positive conversion factors, and converting quantities between compatible units while verifying cross-category conversions are prevented.

**Acceptance Scenarios**:

1. **Given** a unit category (e.g., Mass), **When** an administrator sets the base unit (e.g., KG with factor 1.0), **Then** the system establishes KG as the foundational reference unit for Mass.
2. **Given** an existing base unit in category Mass, **When** an administrator attempts to mark a second unit in Mass as a base unit, **Then** the system prohibits multiple base units for the same category.
3. **Given** derived units in Mass (e.g., Gram with factor 0.001, Ton with factor 1000.0), **When** the system calculates quantity conversion from 5 Tons to Grams, **Then** the result equals exactly 5,000,000 Grams using linear base normalization without precision loss.
4. **Given** a unit of Mass (KG) and a unit of Length (Meter), **When** a user requests a direct linear unit conversion between them, **Then** the system rejects the conversion as incompatible categories.

---

### User Story 5 - Multi-Currency Management & Historical Exchange Rates (Priority: P2)

As a Financial Controller, I need to maintain standard ISO 4217 currencies and historical exchange rates with effective date ranges, so that foreign procurement and international operations convert accurately to the company base currency according to the exact transaction date.

**Why this priority**: Accurate accounting, landed cost calculations, and supplier payments depend on auditable, time-bracketed exchange rates that never alter historical financial records.

**Independent Test**: Can be fully tested by registering ISO currencies, setting up effective date intervals for exchange rate pairs, retrieving exchange rates for past and current dates, and verifying that rate intervals cannot overlap and historical rates cannot be silently modified.

**Acceptance Scenarios**:

1. **Given** active ISO currencies (USD, EUR, EGP), **When** an accountant enters an exchange rate from USD to EGP with an effective date range and positive rate, **Then** the rate is recorded for that specific period.
2. **Given** an existing exchange rate for USD to EGP effective from 2026-01-01 to 2026-06-30, **When** a user attempts to add another rate for the same currency pair and rate type overlapping that date interval, **Then** the system rejects the entry to prevent ambiguity.
3. **Given** historical transactions recorded under a previous exchange rate, **When** a new exchange rate takes effect on the current date, **Then** historical transactions retain their original exchange rate and are never recalculated.
4. **Given** an attempt to delete a currency that is set as the company default currency or referenced by exchange rates, **When** deletion is requested, **Then** the system rejects the operation.

---

### User Story 6 - Tax Jurisdictions & Date-Effective Tax Rates (Priority: P2)

As a Compliance Officer, I need to define tax jurisdictions, tax types (VAT, Customs, Withholding), and date-bracketed tax rates, so that purchase orders, sales invoices, and inventory valuation apply legally compliant tax percentages based on transaction date and location.

**Why this priority**: Tax regulations and percentage rates change periodically under government decrees; financial accuracy requires point-in-time rate determination without corrupting historical tax filings.

**Independent Test**: Can be fully tested by configuring a tax jurisdiction linked to a country, defining tax categories and taxes, applying date-effective tax rates, and retrieving applicable rates for past, present, and future document dates.

**Acceptance Scenarios**:

1. **Given** a tax jurisdiction for a country, **When** an administrator defines a tax (e.g., Standard VAT) with distinct tax types and tax categories, **Then** the tax definition is established.
2. **Given** a tax with a rate of 14% effective from 2024-01-01 to 2026-12-31, **When** a document dated 2026-05-01 requests the tax rate, **Then** the system returns 14%.
3. **Given** an existing tax rate effective period, **When** an administrator attempts to record an overlapping effective period for the same tax, **Then** the system rejects the conflicting period.
4. **Given** an attempt to enter a tax rate with negative percentage or rate exceeding 100%, **When** submitted, **Then** the system rejects the rate.

---

### Edge Cases

- **Circular Hierarchy Detection**: What happens when an administrator accidentally or maliciously creates a parent-child cycle in administrative regions, organizational branches, departments, or warehouse storage locations? The system must detect and reject circular references at both input validation and structural integrity checks.
- **Cross-Entity Boundary Contamination**: What happens when an operator assigns a storage location or zone to a parent location or zone in a different warehouse? The system must enforce strict boundary checks ensuring child and parent strictly share the identical warehouse identifier.
- **Base Unit Multiplicity Conflict**: What happens when an administrative user configures a new base unit in a category where one already exists? The system must block the second base unit via category-level uniqueness validation, requiring an explicit demotion of the existing base unit if replacement is intended.
- **Date Range Overlaps and Gaps**: What happens when exchange rates or tax rates have gaps or overlapping dates? Overlapping date ranges for the same entity pair and rate type are strictly rejected; historical queries on dates falling into gaps return an explicit "no rate configured for date" error rather than guessing.
- **Inactive or Closed Warehouse Operations**: What happens when an operator attempts to receive, transfer, or count inventory in a warehouse with status "CLOSED" or "INACTIVE"? The system must prevent new inventory transactions and disallow selecting inactive locations for active operations.
- **Negative Stock Configuration**: What happens when a warehouse has `allow_negative_stock = false`? The system must enforce stock availability validation before committing any outbound inventory transactions for that warehouse.
- **Deletion of Referenced Records**: What happens when a user attempts to delete a country, currency, branch, or unit that is referenced by transactions or operational records? The system strictly prevents deletion (restricting deletion of referenced business entities), requiring soft deactivation instead.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Domain A: Geography & Addresses
- **FR-001**: System MUST maintain standardized country records with ISO-2, ISO-3 codes, phone codes, and active statuses.
- **FR-002**: System MUST support hierarchical administrative regions (governorates, states, cities, districts) linked strictly to a valid country.
- **FR-003**: System MUST prevent duplicate region codes within the same country and administrative level.
- **FR-004**: System MUST store normalized addresses with optional geographic coordinates (latitude bounded to [-90, 90], longitude bounded to [-180, 180]) and validate that the region belongs to the designated country.
- **FR-005**: System MUST support associating multiple addresses to branches and warehouses with typed designations (Head Office, Warehouse, Billing, Shipping, Other) and enforce at most one primary address per type.

#### Domain B: Organization & Branches
- **FR-006**: System MUST maintain a single-company corporate entity profile containing unique registration codes, legal/commercial names, tax numbers, base country, and default accounting currency.
- **FR-007**: System MUST lock the company default currency to an existing active currency record, prohibiting deletion or unvalidated changes.
- **FR-008**: System MUST support multi-branch structures with unique branch codes per company, branch classifications (Head Office, Retail, Distribution, Showroom, Service Center), and optional hierarchical branch parentage.
- **FR-009**: System MUST prevent circular parent-child branch hierarchies and prevent deletion of branches associated with active warehouses or business transactions.
- **FR-010**: System MUST support hierarchical departments within branches, enforcing unique department codes per branch.
- **FR-011**: System MUST support classifying company business activities and designating at most one primary business activity for the company.

#### Domain C: Warehouse Foundation
- **FR-012**: System MUST maintain physical warehouses assigned to specific branches, classified by warehouse types (Main, Branch, Distribution Center, Transit, Returns, Quarantine, Cold Storage) and statuses (Draft, Active, Inactive, Closed).
- **FR-013**: System MUST enforce unique warehouse codes per branch and prohibit deleting warehouses referenced by operational transactions.
- **FR-014**: System MUST block inventory movements and receipts against warehouses with status "Closed".
- **FR-015**: System MUST provide an explicit `allow_negative_stock` control per warehouse (defaulting to false) to govern stock deduction permissions.
- **FR-016**: System MUST maintain functional warehouse zones (Receiving, Shipping, Cold, Returns, Quarantine, General) strictly partitioned by warehouse.
- **FR-017**: System MUST support multi-level hierarchical warehouse storage locations (Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin) with capacity constraints (non-negative maximum weight and volume), enforcing that all parent locations and zones belong to the identical warehouse.
- **FR-018**: System MUST define environmental storage condition requirements (temperature and humidity ranges, where minimum <= maximum and humidity in [0, 100]) per warehouse without storing transient sensor telemetry.

#### Domain D: Units & Measurements
- **FR-019**: System MUST categorize measurement units into standard domains (Count, Mass, Length, Area, Volume, Time).
- **FR-020**: System MUST enforce exactly one base unit per measurement category with a conversion factor of exactly 1.0.
- **FR-021**: System MUST store positive, high-precision conversion factors to the category base unit for all derived units.
- **FR-022**: System MUST execute linear unit conversions within the same category using high-precision decimal arithmetic without precision degradation.
- **FR-023**: System MUST reject direct linear conversions between units of incompatible categories.

#### Domain E: Currencies & Taxes
- **FR-024**: System MUST maintain international currencies following ISO 4217 standard codes with defined decimal display precisions.
- **FR-025**: System MUST record historical exchange rates between currency pairs with explicit conversion direction, rate type classification (Spot, Cash, Accounting, Manual), and effective date intervals.
- **FR-026**: System MUST enforce that exchange rates are strictly positive, source and target currencies differ, and effective date intervals do not overlap for the same currency pair and rate type.
- **FR-027**: System MUST retrieve exchange rates matching the exact document or transaction date without recalculating historical financial records.
- **FR-028**: System MUST define tax jurisdictions linked to geographic countries.
- **FR-029**: System MUST support standard tax types (VAT, Sales Tax, Withholding, Excise, Customs Duty) and tax categories (Standard, Zero-Rated, Exempt, Out of Scope).
- **FR-030**: System MUST define specific taxes within jurisdictions and record date-bracketed tax rates (percentages bounded between 0 and 100) with non-overlapping effective date intervals.

#### Cross-Cutting Architectural Rules
- **FR-031**: System MUST operate strictly as a single-company enterprise model without introducing tenant identifiers or multi-tenant system partitioning.
- **FR-032**: System MUST NOT use generic untyped lookup tables; all system classifications and lookups must use strongly typed entities with structured relational references.
- **FR-033**: System MUST NOT store financial rates, conversion factors, or monetary balances using imprecise floating-point numbers.
- **FR-034**: System MUST NOT allow cascading deletions on master data and reference records once referenced by business documents.
- **FR-035**: System MUST provide initial seed datasets for standard ISO countries, ISO currencies, standard unit categories/units, warehouse types/statuses, address types, branch types, and tax categories.

---

### Key Entities *(include if feature involves data)*

- **Country**: Standardized nation-state record (ISO2, ISO3, phone code, display name, active state).
- **Region**: Hierarchical administrative boundary within a country (Governorate, Province, City, District).
- **Address**: Normalized physical location record with street details, postal codes, and GPS coordinates.
- **AddressType & Junctions**: Lookup categorizing address roles (Head Office, Billing, Shipping) with branch and warehouse linking tables enforcing primary flags.
- **Company**: Root single-company operational profile with legal identity, tax/commercial numbers, and base currency link.
- **Branch & Department**: Operational facilities and internal sub-divisions forming administrative parent-child hierarchies.
- **BusinessActivity**: Economic industry classifications associated with the enterprise.
- **Warehouse**: Physical inventory facility belonging to a branch, with type, status, and negative stock controls.
- **WarehouseZone & Location**: Functional warehouse sub-areas and physical multi-tier storage cells (Aisle, Rack, Shelf, Bin) with weight/volume thresholds.
- **StorageCondition**: Environmental quality requirements (ambient, cold, humidity-controlled) associated with warehouses.
- **UnitCategory & UnitOfMeasure**: Physical quantity dimensions and measurement units with base unit flags and base conversion factors.
- **Currency & CurrencyRate**: ISO currencies and point-in-time exchange rates with non-overlapping effective date brackets.
- **TaxJurisdiction, Tax & TaxRate**: Tax authority definitions, statutory tax types, and effective date-bracketed tax percentages.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: System successfully enforces 100% of single-company organizational integrity constraints, blocking duplicate branch/warehouse codes and circular parent-child relationships across 100% of tested hierarchy updates.
- **SC-002**: Warehouse location tree traversals (Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin) resolve hierarchical topologies with 100% boundary isolation (zero cross-warehouse contamination).
- **SC-003**: 100% of intra-category unit conversions compute mathematically exact results across multi-step conversions without decimal rounding drift.
- **SC-004**: Historical exchange rates and tax rates resolve the exact effective rate matching any valid historical transaction date with 100% determinism and zero inadvertent retrospective alterations.
- **SC-005**: 100% of invalid entity combinations (cross-country address regions, multiple base units per category, overlapping rate intervals, negative capacity/rates) are rejected with clear validation feedback.
- **SC-006**: Core reference queries (branch listings, warehouse location trees, active unit conversions, point-in-time rate lookups) execute efficiently to support sub-second operational dashboard and checkout workflows.
- **SC-007**: Initial reference setup and standard seed ingestion (ISO countries, ISO currencies, standard units, system types) execute repeatedly and idempotently without duplicate records or identifier collision errors.

---

## Assumptions

- **Single-Tenant Scope**: The system serves a single enterprise organization; multi-tenancy (`tenant_id`) is explicitly omitted from all models and business logic.
- **High-Precision Decimal Representation**: All monetary exchange rates, conversion factors, weights, and volumes require exact high-precision decimal storage rather than binary floating-point representation.
- **Product-Specific Packaging Packaging Excluded**: Product-specific packaging units (e.g., 1 Box = 12 Pieces for Product X vs 24 Pieces for Product Y) are domain-specific to the subsequent Product Catalog phase and are deliberately excluded from universal unit measurement conversions.
- **Compound Tax Computation Engine**: Compound taxes are modeled with an informational indicator, but composite compounding algorithms will be executed in the business calculation service rather than hardcoded in basic tax entity queries.
- **Sensor Telemetry Separation**: Warehouse storage conditions describe environmental compliance specifications and operating limits, not high-frequency IoT streaming telemetry or sensor logs.
- **Standard Reference Datasets**: Reliable seed data for ISO 3166-1 countries, ISO 4217 currencies, and standard SI/metric units will be provisioned during foundational deployment.
