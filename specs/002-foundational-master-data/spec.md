# Feature Specification: Foundational Master Data Modules (A–E) & Lookups Management

**Feature Branch**: `002-foundational-master-data`  
**Created**: 2026-11-02  
**Status**: Draft  
**Input**: User description: "Implementation Prompt: Foundational Master Data Modules (A–E) — Inventory & Warehouse Management System"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Unified Lookups Navigation & Master Data Discovery (Priority: P1)

As an Inventory & Operations Administrator, I need a centralized, organized "Lookups" workspace in the application navigation that categorizes all foundational master-data modules into intuitive groups (Geography, Organization, Warehouse Setup, Units & Measurements, Financial Setup), so that I can easily discover, browse, search, and manage reference data without losing administrative context.

**Why this priority**: Without an organized entry point and clear visual hierarchy under Lookups, operations staff and administrators cannot locate or maintain the foundational records needed by every other business workflow.

**Independent Test**: Can be fully tested by navigating through the application sidebar under the Lookups menu, expanding and collapsing domain groupings (Geography, Organization, Warehouse Setup, Units & Measurements, Financial Setup), verifying responsive mobile/desktop drawer behavior, and confirming active route highlights and breadcrumbs accurately reflect the user's current location.

**Acceptance Scenarios**:

1. **Given** an authenticated administrator viewing the main application, **When** they open the navigation sidebar, **Then** they see a dedicated "Lookups" section containing categorized sub-menus for Geography, Organization, Warehouse Setup, Units & Measurements, and Financial Setup.
2. **Given** an administrator navigating into any master-data module (e.g., `/lookups/organization/branches`), **When** the page renders, **Then** the sidebar highlights the active menu item, and breadcrumbs display the full navigation path (e.g., Lookups > Organization > Branches).
3. **Given** a user on a mobile device or compact screen, **When** they access Lookups navigation, **Then** the menu provides a collapsible, touch-friendly drawer that retains full hierarchy and search accessibility without overlapping page content.

---

### User Story 2 - Organization Profile, Branches & Departments Management (Priority: P1)

As an Executive or Corporate Administrator, I need to configure our single operating company profile, establish its official legal registration, lock in its primary base accounting currency, and structure operational branches and departments into clear organizational hierarchies, so that all enterprise assets, staff assignments, and inventory facilities are rooted in a verified organizational structure.

**Why this priority**: Operational branches anchor warehouses, addresses, and transaction auditing. A valid company profile with a locked base currency is a strict prerequisite for all accounting, valuation, and procurement operations.

**Independent Test**: Can be fully tested by creating or updating the single company profile, linking its base currency from active currency records, registering distinct branches (Head Office, Retail, Distribution) with branch types, building hierarchical departments, and verifying that duplicate branch codes within the company or circular reporting relationships are rejected.

**Acceptance Scenarios**:

1. **Given** an initial enterprise setup, **When** the administrator accesses Company Setup, **Then** they can specify legal and commercial names, registration and tax identifiers, base country, and select a default accounting currency from active registered currencies.
2. **Given** an established company, **When** an administrator adds an operational branch with a unique code, branch type, contact information, and optional parent branch, **Then** the branch is registered and appears in the branch list and organizational tree.
3. **Given** an existing branch code, **When** an administrator attempts to create a second branch using the identical branch code within the same company, **Then** the system prevents submission and displays a clear duplicate code validation error.
4. **Given** a multi-tier branch or department structure, **When** an administrator attempts to set a parent that would create a circular reference (e.g., making Branch A report to Branch B while Branch B reports to Branch A), **Then** the system detects the cycle, rejects the modification, and preserves hierarchy integrity.
5. **Given** a branch detail screen, **When** viewed by an administrator, **Then** it presents tabbed or grouped sub-sections showing general details, assigned physical addresses, associated departments, and assigned warehouses.

---

### User Story 3 - Warehouse Network, Zones & Hierarchical Storage Locations (Priority: P1)

As a Warehouse Logistics Manager, I need to configure physical warehouses under specific branches, define functional zones (receiving, bulk storage, picking, quarantine), and structure hierarchical storage locations (Aisle, Rack, Shelf, Bin) with capacity thresholds (weight, volume) and storage conditions, so that warehouse staff can execute inventory put-away, transfers, and picking with physical precision and environmental safety.

**Why this priority**: Real physical inventory cannot be tracked without defined storage facilities and unambiguous location coordinates. Misconfigured locations lead to misplaced items, capacity breaches, and spoiled temperature-sensitive stock.

**Independent Test**: Can be fully tested by creating a warehouse linked to a branch, assigning status (Draft, Active, Inactive, Closed) and negative stock controls, creating zones, building a nested location hierarchy (Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin) with capacity limits, defining environmental storage conditions, and verifying cross-warehouse nesting is strictly blocked.

**Acceptance Scenarios**:

1. **Given** an active branch, **When** a manager creates a warehouse specifying warehouse type, code, operational status, and negative stock policy, **Then** the warehouse is registered and assigned exclusively to that branch.
2. **Given** a warehouse, **When** a supervisor defines zones and subsequent storage locations, **Then** the UI provides dependent selectors where selecting a warehouse restricts available zones and parent locations strictly to records within that same warehouse.
3. **Given** a location entry form, **When** a user enters negative capacity values for maximum weight or volume, **Then** the system rejects the entry with inline field validation.
4. **Given** a warehouse marked as "Closed", **When** an operator reviews the warehouse status, **Then** the system displays clear inactive/closed indicators and blocks new inventory receipts and operational movements.
5. **Given** a warehouse details screen, **When** accessed by a manager, **Then** it provides an interactive overview of assigned addresses, functional zones, storage location hierarchies, and environmental storage condition thresholds.

---

### User Story 4 - Standardized Geography & Reusable Address Catalog (Priority: P2)

As a Logistics Coordinator, I need to browse standardized countries, configure multi-level administrative regions (governorates, provinces, cities, districts), and maintain a normalized address registry linked to branches and warehouses with primary address flags, so that shipping, billing, and geographic reporting remain consistent without redundant manual text entry.

**Why this priority**: Standardized geographic coordinates and administrative boundaries eliminate shipping errors, facilitate route planning, and enforce valid regional tax jurisdictions.

**Independent Test**: Can be fully tested by selecting a standardized country, creating hierarchical regions (Country -> Province -> City), adding addresses with validated coordinates (latitude [-90, 90], longitude [-180, 180]), associating addresses with branches and warehouses, and verifying that at most one primary address per type is permitted.

**Acceptance Scenarios**:

1. **Given** a list of global countries, **When** an operator creates an administrative region, **Then** the operator selects the country, and optional parent region selectors dynamically filter to show only regions within that same country.
2. **Given** an address creation form, **When** a user selects Country X but attempts to select a region belonging to Country Y, **Then** the system prevents invalid region selection through client-side filtering and server validation.
3. **Given** a branch or warehouse address association, **When** a user designates an address as the primary shipping address, **Then** any previously designated primary shipping address for that entity is demoted so that exactly one primary address remains.
4. **Given** an address record with coordinates, **When** a user inputs latitude outside [-90, 90] or longitude outside [-180, 180], **Then** the form immediately flags the coordinate boundary error and blocks submission.

---

### User Story 5 - Standardized Units of Measure & High-Precision Conversions (Priority: P2)

As an Inventory Planner or Purchasing Officer, I need standardized unit categories (Count, Mass, Length, Area, Volume, Time) with exactly one designated base unit per category and exact linear conversion factors, so that items can be purchased, stocked, and sold across different units of measure without mathematical rounding drift.

**Why this priority**: Inventory valuation, bill-of-materials calculations, and warehouse stock levels depend on exact linear conversions between related units (e.g., Grams to Kilograms, Milliliters to Liters).

**Independent Test**: Can be fully tested by reviewing standard unit categories, creating derived units with exact conversion factors to base (e.g., Ton = 1,000, Gram = 0.001), testing unit conversion lookups, and verifying that multiple base units within the same category or direct conversions across incompatible categories are rejected.

**Acceptance Scenarios**:

1. **Given** a unit category (e.g., Mass), **When** an administrator views units of measure, **Then** the system clearly indicates the single base unit (factor = 1.0) and all derived units with their factor to base and decimal precision.
2. **Given** an existing base unit in a category, **When** a user attempts to create a second base unit in that same category, **Then** the system blocks the action and informs the user that only one base unit is permitted per category.
3. **Given** a quantity in a derived unit (e.g., 2.5 Tons), **When** a conversion to another unit in the same category (e.g., Kilograms) is calculated, **Then** the system computes the exact target quantity (2,500 KG) using linear base normalization without rounding distortion.
4. **Given** two units from distinct categories (e.g., Meters and Liters), **When** a user attempts a direct conversion, **Then** the system rejects the operation as dimensionally incompatible.

---

### User Story 6 - Multi-Currency Management & Historical Exchange Rates (Priority: P2)

As a Financial Controller, I need to maintain standard ISO currencies and configure date-bracketed exchange rates with effective date ranges, so that foreign procurement and multi-currency transactions convert deterministically to the company base currency according to the exact transaction date without altering historical records.

**Why this priority**: Financial audits and international purchasing require auditable exchange rate histories. Overwriting past exchange rates corrupts historical accounting and financial statements.

**Independent Test**: Can be fully tested by browsing active currencies, adding exchange rate pairs (from currency, to currency, rate type, effective from, effective to), verifying that overlapping effective dates for the same currency pair and rate type are blocked, and confirming historical rates cannot be silently modified.

**Acceptance Scenarios**:

1. **Given** active ISO currencies (USD, EUR, GBP), **When** a financial controller adds an exchange rate with an effective date interval, **Then** the rate is saved and listed under the currency pair's rate history.
2. **Given** an existing exchange rate valid from 2026-01-01 to 2026-06-30, **When** a user attempts to record another exchange rate for the identical currency pair and rate type with an overlapping date interval, **Then** the system rejects the submission with a clear date-conflict message.
3. **Given** an exchange rate creation form, **When** a user enters a rate less than or equal to zero, or selects the identical currency for both source and target, **Then** the system rejects the submission.
4. **Given** a currency referenced by past exchange rates or designated as the company's base currency, **When** an administrator attempts to delete the currency, **Then** deletion is blocked to preserve financial data integrity.

---

### User Story 7 - Tax Jurisdictions & Date-Effective Tax Rate Management (Priority: P2)

As a Compliance Officer, I need to define tax jurisdictions linked to countries, categorize taxes by statutory type and tax category, and maintain date-effective tax rates, so that purchasing, sales, and inventory cost calculations apply legally compliant tax percentages based on document date and jurisdiction.

**Why this priority**: Statutory tax rates (such as VAT or sales tax) change over time by government decree. Effective-dated tax rate intervals ensure current documents apply current rates while historical transactions remain immutable.

**Independent Test**: Can be fully tested by creating a tax jurisdiction linked to a country, configuring a tax with tax type and category, adding effective-dated tax rates (with non-overlapping date ranges and percentages between 0 and 100), and verifying that date conflicts or out-of-range rates are rejected.

**Acceptance Scenarios**:

1. **Given** a country, **When** a compliance officer defines a tax jurisdiction, **Then** the jurisdiction is registered and available for tax definitions within that country.
2. **Given** a tax jurisdiction, **When** an officer adds a tax with code, name, tax type (VAT, Sales Tax, Excise, Customs), and tax category (Standard, Zero-Rated, Exempt), **Then** the tax is established.
3. **Given** a defined tax, **When** an officer adds an effective tax rate with a percentage between 0 and 100 and a valid date interval, **Then** the rate becomes active for that period.
4. **Given** an existing tax rate valid from 2026-01-01 to 2026-12-31, **When** a user attempts to record an overlapping rate interval for that same tax, **Then** the system rejects the entry.

---

### User Story 8 - Standard List, Search, Filter & Row Action Workflows (Priority: P3)

As an Operations Staff member, I need consistent, responsive data tables across all Lookups screens equipped with instant keyword search, status filters, column sorting, pagination, and row-level actions (view details, edit, deactivate), so that I can efficiently manage hundreds of master data records without confusion.

**Why this priority**: Consistent interaction design reduces administrative training, prevents operator errors, and ensures seamless usability across all 30 foundational master-data entities.

**Independent Test**: Can be fully tested by opening any Lookups list screen, entering search terms, toggling active/inactive status filters, sorting table headers, advancing pagination pages, and verifying loading skeletons, empty states, and error alerts render correctly.

**Acceptance Scenarios**:

1. **Given** any Lookups list page, **When** the page loads, **Then** it displays a standard header with title, description, breadcrumbs, an action button to create new records, a search bar, and filter controls.
2. **Given** a table with records, **When** a user types a keyword into the search bar, **Then** the table immediately filters records matching relevant code or name fields.
3. **Given** a search or filter with zero matches, **When** the query completes, **Then** an informative empty state displays with a clear call-to-action to reset filters or create a new record.
4. **Given** a network or server failure, **When** fetching list data, **Then** the screen renders a non-intrusive error alert with a retry action rather than a blank or broken screen.
5. **Given** a record referenced by active business entities, **When** a user attempts to delete it, **Then** the action confirms that deletion is forbidden and offers soft deactivation instead.

---

### Edge Cases

- **Circular Hierarchy Detection**: What happens when an administrator configures a parent-child cycle in administrative regions, branches, departments, or warehouse storage locations? The system must detect cycles during validation and immediately reject the circular relationship, preserving tree integrity.
- **Cross-Boundary Assignment Violation**: What happens when an operator attempts to nest a storage location under a parent location or zone belonging to a different warehouse? The system must enforce strict warehouse boundary isolation, preventing cross-warehouse location nesting.
- **Base Currency Lock & Deletion Prevention**: What happens when an administrator attempts to delete or switch the company base currency while financial records or exchange rates exist? The system strictly prevents deletion and blocks currency changes to prevent retrospective accounting corruption.
- **Overlapping Effective Dates**: What happens when a user attempts to create an exchange rate or tax rate with date ranges that overlap an existing active period for the same entity? The system must reject the overlapping interval and instruct the user to adjust the effective dates.
- **Closed Warehouse Operational Lockdown**: What happens when an operator attempts to receive, move, or count stock in a warehouse with status "Closed"? The system must flag the warehouse as closed and prohibit new transactional activities.
- **Negative Stock Boundary**: What happens when an operator attempts an outbound transfer or shipment from a warehouse where `allow_negative_stock` is false and quantity on hand is insufficient? The system must reject the transaction and prevent inventory balance depletion below zero.
- **Referenced Record Deletion vs Soft Deactivation**: What happens when a user requests deletion of a country, branch, warehouse, unit, or currency referenced by downstream records? Destructive database deletion is strictly prohibited; the system requires soft deactivation (`is_active = false`) to preserve historical auditability.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Module A: Geography & Addresses
- **FR-001**: System MUST provide interactive CRUD screens and lookups for standardized Countries, enforcing unique ISO-2 and ISO-3 codes and ISO code length validation.
- **FR-002**: System MUST provide hierarchical administrative Region management under countries, enforcing that parent and child regions belong strictly to the same country.
- **FR-003**: System MUST provide Address Types management (Head Office, Branch, Warehouse, Billing, Shipping, Other).
- **FR-004**: System MUST provide a normalized Address catalog with country selection, optional regional filtering restricted to the selected country, street details, and geographic coordinates.
- **FR-005**: System MUST validate that address latitude is between -90 and 90, and longitude is between -180 and 180.
- **FR-006**: System MUST support associating multiple typed addresses to Branches and Warehouses, enforcing at most one primary address per entity and address type.

#### Module B: Organization & Branches
- **FR-007**: System MUST provide a single-company Company management screen displaying legal name, commercial name, registration number, tax number, base country, and default accounting currency.
- **FR-008**: System MUST lock `default_currency_id` to an existing active currency record and prevent arbitrary or missing default currencies.
- **FR-009**: System MUST provide Branch Types classification management.
- **FR-010**: System MUST provide Branch CRUD management with unique branch codes per company and optional hierarchical parent branch linking.
- **FR-011**: System MUST detect and reject circular parent-child branch hierarchies.
- **FR-012**: System MUST provide Department management per branch with unique department codes within each branch and hierarchical parent department linking within the same branch.
- **FR-013**: System MUST provide Business Activities management and allow assigning multiple activities to the company with at most one designated primary activity.

#### Module C: Warehouse Foundation
- **FR-014**: System MUST provide Warehouse Types and Warehouse Statuses (Draft, Active, Inactive, Closed) management.
- **FR-015**: System MUST provide Warehouse CRUD screens linked to branches, enforcing unique warehouse codes per branch and providing an explicit `allow_negative_stock` policy toggle.
- **FR-016**: System MUST provide Warehouse Zone Types and Warehouse Zones management partitioned strictly by warehouse.
- **FR-017**: System MUST provide Location Types classification management.
- **FR-018**: System MUST provide a unified hierarchical Warehouse Storage Locations management screen (Aisle -> Rack -> Shelf -> Bin) enforcing that zone and parent location belong strictly to the identical warehouse.
- **FR-019**: System MUST enforce non-negative capacity values for location maximum weight and maximum volume.
- **FR-020**: System MUST provide Environmental Storage Conditions catalog and Warehouse Storage Condition thresholds management, validating that minimum temperature does not exceed maximum temperature, humidity is bounded between 0 and 100, and minimum humidity does not exceed maximum humidity.
- **FR-021**: System MUST prohibit inventory transactions and movements against warehouses with status "Closed".

#### Module D: Units & Measurements
- **FR-022**: System MUST provide Unit Categories management (Count, Mass, Length, Area, Volume, Time).
- **FR-023**: System MUST provide Units of Measure CRUD management with unit code, name, symbol, decimal precision, and conversion factor to base.
- **FR-024**: System MUST enforce that each unit category has exactly one designated base unit whose conversion factor is exactly 1.0.
- **FR-025**: System MUST enforce that derived units have strictly positive conversion factors to the category base unit.
- **FR-026**: System MUST calculate linear unit conversions between units of the same category without mathematical rounding drift.
- **FR-027**: System MUST reject unit conversions between incompatible measurement categories.

#### Module E: Currencies & Taxes
- **FR-028**: System MUST provide international Currencies management with unique 3-character ISO codes and decimal display precisions bounded between 0 and 6.
- **FR-029**: System MUST provide historical Currency Exchange Rates management with effective date ranges, rate types (Spot, Cash, Accounting, Manual), and strictly positive rates.
- **FR-030**: System MUST prevent overlapping effective date intervals for the identical currency pair and rate type, and require that source and target currencies differ.
- **FR-031**: System MUST preserve historical exchange rates and forbid silent retrospective modification of previous rates.
- **FR-032**: System MUST provide Tax Types (VAT, Sales Tax, Withholding, Excise, Customs) and Tax Categories (Standard, Zero-Rated, Exempt, Out of Scope) management.
- **FR-033**: System MUST provide Tax Jurisdictions linked to countries with unique jurisdiction codes per country.
- **FR-034**: System MUST provide Taxes management linked to jurisdictions, tax types, and tax categories.
- **FR-035**: System MUST provide date-effective Tax Rates management with rate percentages bounded between 0 and 100 and non-overlapping effective date intervals.

#### Lookups Navigation & UI Workflows
- **FR-036**: System MUST organize all five modules under a dedicated, collapsible "Lookups" navigation section in the application sidebar with breadcrumbs, active state highlighting, and mobile responsiveness.
- **FR-037**: System MUST provide consistent list views for each entity equipped with search, status filtering, column sorting, and pagination.
- **FR-038**: System MUST provide responsive create/edit forms and dialogs with client and server input validation, required field markers, and inline error feedback.
- **FR-039**: System MUST provide dependent dropdown selectors that refresh automatically when parent selections change (e.g., Country -> Region; Warehouse -> Zone -> Parent Location).
- **FR-040**: System MUST provide comprehensive Entity Detail screens for high-relationship entities (Company, Branch, Warehouse, Currency, Tax) displaying related sub-records.
- **FR-041**: System MUST provide loading skeletons, clear empty states with creation prompts, and actionable error states across all CRUD screens.
- **FR-042**: System MUST prevent destructive deletion of records referenced by operational documents or other master records, offering soft deactivation instead.

#### Cross-Cutting Architectural Constraints
- **FR-043**: System MUST operate strictly as a single-company enterprise model without introducing `tenant_id`, multi-tenant partition schemas, or tenant routing logic.
- **FR-044**: System MUST NOT implement RBAC (Role-Based Access Control) in this phase; access follows existing application authentication conventions.
- **FR-045**: System MUST store financial rates, conversion factors, capacities, and currency amounts using exact high-precision decimal representation, never IEEE-754 floating-point numbers.
- **FR-046**: System MUST provide safe, repeatable reference seed data for standard ISO countries, ISO currencies, standard units, warehouse types, statuses, address types, branch types, and tax categories.

---

### Key Entities *(include if feature involves data)*

- **Country**: Sovereign nation reference with ISO-2, ISO-3, phone codes, and active status.
- **Region**: Hierarchical administrative sub-division (province, state, governorate, city, district) belonging to a specific country.
- **AddressType**: Classification tag for address roles (Head Office, Branch, Warehouse, Billing, Shipping, Other).
- **Address**: Normalized physical location record with street, building, city, postal code, and GPS coordinates (latitude, longitude).
- **BranchAddress & WarehouseAddress**: Entity-address junction assigning physical addresses with primary designation per address type.
- **Company**: Root single-company enterprise profile holding legal names, registration identifiers, tax numbers, and locked default currency.
- **BranchType & Branch**: Operational business locations (Head Office, Retail, Distribution) with unique branch codes and parent branch hierarchy.
- **Department**: Internal functional unit (Logistics, Inbound, Sales) linked to a specific branch with parent department hierarchy.
- **BusinessActivity & CompanyBusinessActivity**: Commercial industry classifications linked to the company with a primary activity flag.
- **WarehouseType & WarehouseStatus**: Operational classifications (Main, Distribution Center, Cold Storage) and lifecycles (Draft, Active, Inactive, Closed).
- **Warehouse**: Physical inventory facility belonging to a branch, with negative stock policy controls.
- **WarehouseZoneType & WarehouseZone**: Functional internal warehouse zones (Receiving, Shipping, Cold, Quarantine, General).
- **LocationType**: Storage coordinate classifications (Aisle, Rack, Shelf, Bin, Pallet, Floor).
- **WarehouseLocation**: Multi-tier physical storage coordinate tree with maximum weight and volume capacity attributes.
- **StorageCondition & WarehouseStorageCondition**: Environmental storage requirements (temperature, humidity ranges) configured for warehouses.
- **UnitCategory & UnitOfMeasure**: Measurement dimensions (Count, Mass, Length, Volume) and measurement units with base unit flags and exact conversion factors.
- **Currency & CurrencyRate**: ISO 4217 currencies and point-in-time exchange rate schedules with non-overlapping effective dates.
- **TaxType, TaxCategory, TaxJurisdiction, Tax & TaxRate**: Statutory tax classifications, territorial tax jurisdictions, tax definitions, and date-bracketed tax rate percentages.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the foundational master-data modules (Phases A through E, covering all 30 entities) are accessible and manageable under the unified Lookups navigation section.
- **SC-002**: Users can create, update, or deactivate any master-data record in under 30 seconds via guided forms with responsive validation feedback.
- **SC-003**: 100% of relational hierarchy cycles (in regions, branches, departments, and warehouse locations) and cross-boundary assignments are detected and blocked before committing to storage.
- **SC-004**: 100% of linear unit conversions within identical categories calculate exact mathematical values with zero rounding drift or precision loss.
- **SC-005**: 100% of historical currency exchange rates and tax rates resolve the exact effective rate matching any valid document date, with zero inadvertent retrospective rate alteration.
- **SC-006**: 100% of attempts to create overlapping effective rate intervals for identical currency pairs or tax definitions are rejected with clear user guidance.
- **SC-007**: List page search and status filters return matching results in under 500 milliseconds across tables containing up to 10,000 reference records.
- **SC-008**: 100% of attempts to delete master records referenced by other entities or operational transactions are safely prevented with an offer for soft deactivation.
- **SC-009**: Reference seed datasets execute idempotently across repeated deployments with zero duplicate records or collision errors.

---

## Assumptions

- **Single-Company Architecture**: The system operates exclusively for one enterprise organization; multi-tenancy (`tenant_id`, tenant routing, or tenant partitioning) is completely excluded from the scope.
- **No RBAC in this Phase**: Role-based access control, custom roles, permission policies, and role administration screens are excluded from this phase; screens rely on the application's existing authentication and layout conventions.
- **High-Precision Arithmetic**: All financial exchange rates, tax percentages, conversion factors, and capacities require high-precision decimal representation rather than binary floating-point numbers.
- **Universal vs Product-Specific Packaging**: Standard units and conversions represent universal dimensional measurements (e.g., 1 KG = 1,000 Grams; 1 Meter = 100 CM). Product-specific packaging units (e.g., 1 Box = 24 Pieces of Product X) belong to the subsequent Product Catalog phase and are deliberately excluded from foundational unit conversions.
- **Environmental Thresholds vs IoT Telemetry**: Storage conditions specify operating regulatory limits and warehouse capabilities (e.g., 2°C to 8°C for Chilled storage), not high-frequency IoT streaming sensor readings or live telemetry.
- **Historical Immutability**: Historical financial rates (exchange rates, tax rates) are immutable; rate adjustments require establishing new effective date intervals rather than updating historical values.
- **Standard Reference Seeds**: Standard international reference datasets for ISO 3166-1 countries, ISO 4217 currencies, and standard measurement units will be seeded out-of-the-box for immediate usability.
