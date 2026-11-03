# Feature Specification: Products Module — Master Catalog, Variants, Units, SKU Governance & Multi-Tenant Lifecycle

**Feature Branch**: `004-products-module`  
**Created**: 2026-11-03  
**Status**: Draft  
**Input**: User description: "Professional AI Agent Prompt — Products Module Design & Implementation"

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Enterprise Product Master Foundation & Classification (Priority: P1)

As a Catalog Manager or Product Specialist, I need to create and maintain product master records with rich bilingual metadata (English/Arabic), hierarchical categories, and brand assignments, so that our enterprise maintains a single, authoritative definition of all sellable, purchasable, and stockable goods across the company without duplicating product records.

**Why this priority**: Product master records are the single source of truth required by purchasing, warehousing, sales, POS, and financial reporting. Without a standardized, validated product foundation, no operational transactions can be executed.

**Independent Test**: Can be fully tested by creating a multi-level product category hierarchy (parent/child), defining a brand, and creating a standard stockable product linked to both, verifying that the product master record is persisted, tenant-isolated, search-indexed, and viewable in the catalog.

**Acceptance Scenarios**:

1. **Given** an authorized user with `products.product.create` permission, **When** they submit a product with a valid unique code, English name, Arabic name, active category, active base unit of measure (UOM), and product type `STOCKABLE`, **Then** the system creates the product in `DRAFT` status and assigns ownership to the current company.
2. **Given** a user attempting to create a product with a product code that already exists within the same company, **When** they submit the form, **Then** the system rejects the creation with a descriptive duplicate-code validation error.
3. **Given** an administrator organizing category taxonomy, **When** creating a subcategory under an existing parent category, **Then** the system enforces that both parent and child belong to the same company, prohibits a category from referencing itself as a parent, and prevents circular parent-child loops.
4. **Given** an active category with existing assigned products, **When** a user attempts to delete the category, **Then** the system prohibits deletion, prompting the user to reassign products or deactivate the category instead.
5. **Given** a product search query containing a fragment of the product name, SKU, or category code, **When** executed by an authorized user, **Then** the system returns matching products within 500ms while strictly isolating results to the user's company.

---

### User Story 2 - Product Lifecycle Governance, Status Transitions & Optional Multi-Level Approval (Priority: P1)

As an Operations Director or Compliance Officer, I need products to progress through a controlled lifecycle (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` / `ARCHIVED`) governed by company approval policies, so that incomplete or unauthorized products cannot be ordered, received in warehouses, or sold at POS checkout registers.

**Why this priority**: In ERP operations, releasing unverified products leads to pricing errors, tax penalties, and warehouse inventory mismatches. Controlled lifecycle transitions prevent operational execution on incomplete master data.

**Independent Test**: Can be fully tested by configuring product approval policies for a company, drafting an incomplete product, verifying activation is blocked, submitting for approval, approving with an authorized approver (rejecting self-approval if prohibited), and verifying that active status enables transaction lookup.

**Acceptance Scenarios**:

1. **Given** a company where product approval workflow is enabled in settings, **When** a product creator finishes drafting a product and clicks "Submit for Approval", **Then** the product transitions to `PENDING_APPROVAL` and locks direct master modifications.
2. **Given** a product in `PENDING_APPROVAL`, **When** the creator attempts to approve their own product while the company policy prohibits self-approval, **Then** the system blocks the approval action with a policy violation notice.
3. **Given** an authorized approver with `products.approval.approve` permission, **When** they approve a pending product, **Then** the product transitions to `ACTIVE`, records the approver and timestamp in the approval action history, and becomes selectable in purchasing and POS.
4. **Given** a company where product approval workflow is disabled, **When** an authorized user with `products.product.activate` clicks "Activate" on a complete `DRAFT` product, **Then** the system validates all mandatory fields (category, base UOM, attributes, variants if enabled) and transitions the product directly to `ACTIVE`.
5. **Given** an active product flagged with `has_variants = true`, **When** a user attempts to activate the product before any valid variants are created, **Then** the system rejects activation with an explicit error requiring at least one valid variant.
6. **Given** an active product used in historical transactions, **When** an authorized user deactivates or archives the product, **Then** existing historical transactions remain untouched, while new purchasing orders and POS lines cannot select the deactivated product.

---

### User Story 3 - Advanced Variant Matrix & Multi-Dimensional Attribute Management (Priority: P2)

As a Merchandising Specialist or Inventory Planner, I need to define configurable attribute sets (e.g., Size, Color, Flavor, Material) and generate or manually manage product variants for products flagged with `has_variants = true`, so that customers can purchase specific variations while inventory and procurement track each variant's distinct identity and unit specifications.

**Why this priority**: Modern retail and food-service operations depend on variant matrices. Forcing simple products to have artificial variants clutters data, whereas complex apparel or packaged goods require granular variant control.

**Independent Test**: Can be fully tested by creating a product with variants enabled, configuring Size and Color attributes, generating variant combinations (e.g., Small/Red, Large/Blue), assigning distinct SKUs to each variant, and verifying that each variant maintains its own active status, unit conversion, and barcode associations.

**Acceptance Scenarios**:

1. **Given** a simple product where `has_variants = false`, **When** viewing the product details, **Then** the system does not force variant creation, and the product itself acts as the single sellable unit.
2. **Given** a product with `has_variants = true`, **When** a user selects attributes (e.g., Size: S, M, L and Color: Black, White), **Then** the system generates the permutation matrix, allowing selective enabling of valid combinations.
3. **Given** a variant combination, **When** created, **Then** it must receive a unique SKU, unique variant code, and inherit the parent product's category, brand, and base UOM unless an explicit variant UOM is configured.
4. **Given** an attempt to create two variants of the same product with identical attribute values (e.g., duplicate Size: M, Color: Blue), **When** submitted, **Then** the system rejects the duplicate combination.
5. **Given** an active variant, **When** deactivated individually, **Then** sister variants remain active and available for sale.

---

### User Story 4 - Immutable SKU History, Governance & Multi-Barcode Resolution (Priority: P2)

As an Inventory Controller or Systems Auditor, I need each Product and Variant to have a strictly unique SKU with complete, immutable historical tracking across SKU changes, along with multi-barcode support (EAN-13, UPC, Code 128, QR), so that warehouse scanners, POS terminals, and audit trails resolve items unambiguously and prevent historical identifier collision.

**Why this priority**: SKUs are business-critical identifiers across ERP systems. When suppliers change packaging or SKUs are corrected, historical references must never break, and previous SKUs must never be reissued to different products.

**Independent Test**: Can be fully tested by assigning a primary SKU, changing the SKU with a mandatory business reason, verifying that the old SKU is preserved in `product_sku_history`, attempting to assign the old SKU to a new product (verifying it is rejected), and scanning an old or new barcode to ensure exact product/variant resolution.

**Acceptance Scenarios**:

1. **Given** a product or variant, **When** assigned a SKU, **Then** the system validates that the normalized SKU is unique across all current and historical records within the company.
2. **Given** an authorized user with `products.sku.change` permission, **When** they update an existing product's SKU with a documented reason, **Then** the system atomically archives the old SKU into `product_sku_history` with effective end timestamp and marks the new SKU as `is_current = true`.
3. **Given** a retired or historical SKU from product A, **When** a user attempts to assign that same SKU to product B in the same company, **Then** the system strictly rejects the assignment to prevent cross-product collision.
4. **Given** a product or variant, **When** adding multiple barcodes (e.g., piece barcode and carton barcode), **Then** the system validates company-wide barcode uniqueness, allows designating exactly one primary barcode per unit/variant, and supports barcode type classification (EAN13, UPC, CODE128, QR).
5. **Given** a POS cashier scanning a barcode, **When** the barcode query executes, **Then** the system resolves the exact product, variant, and packaging unit in under 200ms.

---

### User Story 5 - Hierarchical Unit of Measure Conversions & Precision Calculations (Priority: P2)

As a Warehouse Manager or Procurement Officer, I need products and variants to support multi-tier packaging units (e.g., Base: Piece, Pack: 6 Pieces, Carton: 24 Pieces) with exact conversion factors and decimal precision, so that purchase orders in cartons automatically translate into accurate base stock quantities in warehouse receiving.

**Why this priority**: Goods are purchased in bulk containers, stored on pallets, and sold in individual units or packs. Ambiguous or hardcoded unit conversions cause severe stock discrepancies and accounting errors.

**Independent Test**: Can be fully tested by linking a product with base unit `Piece`, configuring a purchase packaging unit `Carton` with factor 24, calculating stock conversion for a receipt of 10 cartons, and verifying that the calculated base quantity equals exactly 240 pieces with zero rounding drift.

**Acceptance Scenarios**:

1. **Given** a product with base UOM `Piece`, **When** configuring packaging units, **Then** the user can define conversion ratios (e.g., 1 Box = 12 Pieces, 1 Pallet = 48 Boxes) linked to standardized UOM master records.
2. **Given** a defined unit conversion, **When** the system validates the conversion factor, **Then** it rejects non-positive, zero, or circular conversion factors.
3. **Given** a product variant with distinct packaging (e.g., 500ml Bottle vs 1.5L Bottle), **When** configured, **Then** the variant can have its own dedicated conversion hierarchy without altering sister variants.
4. **Given** a conversion between units of different measurement categories (e.g., converting Volume to Weight without density factor), **When** submitted, **Then** the system warns or blocks invalid cross-category conversions.

---

### User Story 6 - Tax Inheritance, Variant Overrides & Storage/Handling Compliance (Priority: P3)

As a Financial Controller or Warehouse Safety Supervisor, I need products to configure default tax rules (with variant override capabilities) and physical storage constraints (temperature, refrigeration, hazardous classification, batch/serial/expiration tracking requirements), so that POS and invoicing engines apply correct tax rules and warehouse receiving enforces compliance.

**Why this priority**: Tax miscalculations create legal non-compliance, while improper storage and lack of expiration/lot tracking cause inventory spoilage and regulatory fines.

**Independent Test**: Can be fully tested by setting a 15% standard VAT on a parent product, setting a zero-rated tax override on a specialized variant, verifying that tax lookup honors the override hierarchy, and verifying that storage flags (refrigeration, expiration tracking) are surfaced to warehouse receiving.

**Acceptance Scenarios**:

1. **Given** a product with a default tax configuration, **When** a variant has no tax override specified, **Then** tax evaluation inherits the product default tax.
2. **Given** a variant with an explicit tax override, **When** tax evaluation is performed for that variant, **Then** the system applies the variant tax override in priority over the product default.
3. **Given** a product flagged as `track_expiration = true` or `track_batch_lot = true`, **When** the product is saved, **Then** the system requires operational policies for lot/batch expiration during future warehouse receiving.
4. **Given** a product requiring cold-chain handling (`requires_refrigeration = true`), **When** viewing product storage specifications, **Then** the system displays required temperature ranges validated against standardized storage condition lookups.

---

### User Story 7 - Controlled Bulk Import, Export & Comprehensive Audit Logging (Priority: P3)

As a Catalog Administrator or Enterprise Auditor, I need to bulk import products from standardized templates with dry-run validation, export catalog data with permission filtering, and review an immutable audit trail of all master data changes, so that mass updates are safe, verifiable, and fully traceable.

**Why this priority**: Enterprise migrations and supplier catalog updates involve thousands of SKUs. Uncontrolled imports cause data corruption, while lack of audit trails prevents forensic analysis of unauthorized changes.

**Independent Test**: Can be fully tested by downloading a CSV/Excel import template, uploading a file containing 50 products with deliberate validation errors, running pre-validation to inspect error reports, correcting the file, executing atomic import, and verifying that audit log records capture the batch creation with user attribution.

**Acceptance Scenarios**:

1. **Given** an authorized user with `products.product.import`, **When** they upload a catalog file, **Then** the system executes a non-destructive dry-run validation reporting all duplicate SKUs, missing categories, and invalid UOMs before committing.
2. **Given** an import file with valid records, **When** confirmed for execution, **Then** the system processes records in a database transaction, stages outbox domain events, and creates audit log entries for each created product.
3. **Given** a user exporting products, **When** generating the export file, **Then** the system respects column visibility permissions (e.g., hiding cost prices from unauthorized users) and enforces company isolation.
4. **Given** any mutation on product master data (pricing updates, category change, activation, deactivation, SKU change), **When** committed, **Then** the system appends an immutable record into `security_audit_logs` capturing actor, target product ID, old values, new values, and timestamp.

---

## Edge Cases

- **Circular Category Hierarchy**: Attempting to set category A's parent to category B while category B's parent is category A. Handled by recursive parent traversal validation rejecting circular loops.
- **Concurrent SKU Allocation**: Two users attempting to assign the same new SKU to different products simultaneously. Handled by database unique constraints and transactional serialization.
- **Attempting to Reactivate an Old SKU**: User attempts to assign a SKU that was used 2 years ago and archived in `product_sku_history`. Handled by checking both current SKUs and historical SKU registry, rejecting reuse.
- **Activating Variant-Enabled Product with Zero Variants**: User toggles `has_variants = true` and clicks Activate. Blocked with error: "At least one valid variant must be created and active before activating the product."
- **Deactivating Product with Open Orders**: Product is marked inactive while open purchase orders or reserved stock exist. System allows marking inactive for future transactions but preserves existing order fulfillment.
- **Cross-Company Foreign Key Injection**: Malicious request attempts to assign a category or brand from Company B to a product in Company A. System validates all relational foreign keys against the current tenant context.
- **Physical Stock Quantity Mutation Guard**: Attempting to pass `stockQuantity` in product master update. System rejects or ignores physical stock fields; physical stock is managed strictly via warehouse stock balance transactions.
- **Arabic and English Name Validation**: Ensuring either English or Arabic name is mandatory, and text encoding properly stores multi-byte Unicode strings with bidirectional UI support.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Catalog & Categorization
- **FR-001**: System MUST provide hierarchical product category management supporting unlimited nesting depth, parent-child inheritance, category code, English name, Arabic name, sort order, and active status.
- **FR-002**: System MUST enforce that category codes are unique within the owning company.
- **FR-003**: System MUST prevent circular category references and prevent any category from being set as its own parent.
- **FR-004**: System MUST prohibit deleting categories that have active subcategories or assigned products.
- **FR-005**: System MUST provide Brand management supporting brand code, brand name, Arabic name, description, logo, and active status, with unique brand codes per company.

#### Product Master Data & Types
- **FR-006**: System MUST support product master records with unique product code, English name, Arabic name, description, category reference, optional brand reference, product type, base unit of measure, default tax reference, and image media.
- **FR-007**: System MUST validate that all related entities (category, brand, UOM, tax) belong to the same company as the product.
- **FR-008**: System MUST support product types: `STOCKABLE`, `CONSUMABLE`, `SERVICE`, `DIGITAL`, `BUNDLE`, and `KIT`.
- **FR-009**: System MUST enforce that physical inventory balances and warehouse locations are NOT stored as attributes of the product master entity.
- **FR-010**: System MUST maintain clear conceptual separation between Product Master, Product Variant, Inventory Balance, and Stock Movement.

#### Product Lifecycle & Approval
- **FR-011**: System MUST enforce a discrete product lifecycle state machine: `DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` → `ARCHIVED` (with `REJECTED` state when approval is denied).
- **FR-012**: System MUST prohibit direct arbitrary updates to product lifecycle status; all status transitions MUST occur via dedicated, authorized server operations.
- **FR-013**: System MUST support company-level configuration to enable or disable product approval workflows.
- **FR-014**: When approval is enabled, products MUST require submission and authorized approval before transitioning to `ACTIVE`.
- **FR-015**: System MUST enforce self-approval prohibition when configured in company approval policies.
- **FR-016**: System MUST block activation of any product where `has_variants = true` until at least one valid, complete variant exists.

#### Product Variants & Attributes
- **FR-017**: System MUST allow products to exist as simple products (`has_variants = false`) without forcing the creation of default variants.
- **FR-018**: System MUST allow configuring multi-dimensional product attributes (e.g., Size, Color, Flavor, Material) with defined allowable values and optional color hex codes.
- **FR-019**: System MUST allow generating and maintaining variants for products where `has_variants = true`, each with a distinct variant code, variant name, SKU, optional barcode, and active status.
- **FR-020**: System MUST prevent duplicate attribute combinations within the same product.
- **FR-021**: System MUST allow individual variants to be activated or deactivated independently without altering the state of sister variants.

#### SKU Governance & Barcode Management
- **FR-022**: System MUST enforce that each active Product and Variant has exactly one current SKU that is unique across the company.
- **FR-023**: System MUST maintain an append-only, immutable `product_sku_history` table recording previous SKUs, effective dates, change reasons, and modifying employee.
- **FR-024**: System MUST prohibit reassigning any previously used historical SKU to another product or variant within the same company.
- **FR-025**: System MUST support multiple barcodes per product or variant, specifying barcode type (EAN-13, UPC, Code 128, QR), unit association, and primary designation.
- **FR-026**: System MUST enforce barcode uniqueness within the company.

#### Units of Measure & Conversions
- **FR-027**: System MUST link each product to an active base unit of measure from the foundational UOM registry.
- **FR-028**: System MUST support product-level and variant-level packaging unit conversions (e.g., 1 Box = 12 Pieces) with high decimal precision (up to 12 decimal places).
- **FR-029**: System MUST validate unit conversion factors, preventing zero, negative, or ambiguous ratios.
- **FR-030**: System MUST ensure that inventory transaction calculations always convert packaging quantities to the base unit quantity without precision drift.

#### Tax Configuration & Storage Compliance
- **FR-031**: System MUST support linking a default tax to the product master, inherited from the foundational Tax module.
- **FR-032**: System MUST allow product variants to override the default product tax with a variant-specific tax rate.
- **FR-033**: System MUST store storage and handling requirements including refrigeration, fragile flag, hazardous material classification, temperature ranges, and lot/expiration tracking requirements.

#### Security, Audit & Integration
- **FR-034**: System MUST enforce Row-Level Security (RLS) on all product tables, strictly isolating records by `company_id` and verifying user permissions via database security-definer helper functions.
- **FR-035**: System MUST log all sensitive product operations (creation, updates, activation, SKU change, approval, deletion) into the immutable `security_audit_logs` table.

---

### Key Entities

- **ProductCategory**: Represents classification taxonomy. Attributes: `id`, `companyId`, `parentCategoryId`, `code`, `name`, `nameAr`, `description`, `imageUrl`, `sortOrder`, `isActive`, `createdAt`, `updatedAt`, `deletedAt`. Relationships: Self-referencing parent/child, one-to-many with Products.
- **Brand**: Represents brand or manufacturer. Attributes: `id`, `companyId`, `code`, `name`, `nameAr`, `description`, `logoUrl`, `isActive`, `createdAt`, `updatedAt`, `deletedAt`. Relationships: One-to-many with Products.
- **Product**: Authoritative master definition of an item. Attributes: `id`, `companyId`, `productCode`, `name`, `nameAr`, `description`, `categoryId`, `brandId`, `productType`, `status`, `hasVariants`, `baseUomId`, `defaultTaxId`, `storageConditionId`, `isFragile`, `requiresRefrigeration`, `trackExpiration`, `trackBatchLot`, `trackSerialNumber`, `imageUrl`, `createdByEmployeeId`, `updatedByEmployeeId`, `createdAt`, `updatedAt`, `deletedAt`. Relationships: Belongs to Company, Category, Brand, Base UOM, Tax; has many Variants, Barcodes, SKU History records, Unit Conversions.
- **ProductVariant**: Specific sellable or stockable variation. Attributes: `id`, `productId`, `companyId`, `variantCode`, `variantName`, `variantNameAr`, `sku`, `taxId`, `baseUomId`, `isActive`, `createdAt`, `updatedAt`, `deletedAt`. Relationships: Belongs to Product, Company; has many Variant Attribute Values, Barcodes, SKU History records.
- **ProductAttribute & ProductAttributeValue**: Configurable dimensions. `ProductAttribute`: `id`, `companyId`, `code`, `name`, `nameAr`, `type`. `ProductAttributeValue`: `id`, `attributeId`, `code`, `value`, `valueAr`, `colorHex`.
- **ProductVariantAttributeValue**: Junction linking variant to attribute values: `variantId`, `attributeId`, `attributeValueId`.
- **ProductSkuHistory**: Historical SKU tracking. Attributes: `id`, `companyId`, `productId`, `variantId`, `sku`, `normalizedSku`, `isCurrent`, `effectiveFrom`, `effectiveTo`, `changeReason`, `changedByEmployeeId`, `createdAt`.
- **ProductBarcode**: Scannable identifiers. Attributes: `id`, `companyId`, `productId`, `variantId`, `barcode`, `barcodeType`, `uomId`, `isPrimary`, `isActive`, `createdAt`.
- **ProductUnitConversion**: Product/variant specific packaging conversions. Attributes: `id`, `companyId`, `productId`, `variantId`, `fromUomId`, `toUomId`, `conversionFactor`, `createdAt`, `updatedAt`.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **Catalog Search Speed**: 95% of product searches by name, code, SKU, or barcode across a 100,000-item catalog return within 300 milliseconds.
- **SC-002**: **Product Creation Efficiency**: Authorized catalog managers can create and publish a complete simple product with base UOM and tax in under 90 seconds.
- **SC-003**: **Variant Generation Throughput**: Generating a 20-variant combination matrix with unique SKUs completes in under 2 seconds without UI freeze.
- **SC-004**: **Zero SKU Collision Guarantee**: 100% of attempts to assign an in-use or historically retired SKU to another product are rejected.
- **SC-005**: **Zero Stock Precision Drift**: Unit conversion calculations between packaging units and base units maintain exact mathematical parity across 1,000,000 simulated transactions.
- **SC-006**: **Tenant Isolation Verification**: 100% of automated security penetration tests verify zero cross-tenant data leaks between competing company catalogs.
- **SC-007**: **Approval Workflow Compliance**: 100% of products in companies with mandatory approval require explicit approval before appearing in active POS or purchase order lookups.
- **SC-008**: **Audit Traceability**: 100% of product modifications, SKU alterations, and lifecycle status changes produce immutable audit log records with verified actor identity.

---

## Assumptions

- **Tenant Ownership Structure**: Every employee belongs to a Primary Branch, which belongs to a Company. Company is the root tenant boundary for product master data.
- **Multi-Store & Warehouse Access**: While product master data is owned at the Company level, future inventory stocking and store selling availability will reference this company-wide catalog.
- **Tax Calculation Engine**: The Product Module stores default tax rules and overrides; the calculation of invoice line totals, discounts, and compound taxes is handled by the dedicated financial/invoicing engine.
- **Legacy Compatibility**: The legacy starter `Product` table and starter `products` routes in `inventory` and `restaurant` will be migrated smoothly, preserving existing foreign keys (`order_items`, `stock_movements`) while upgrading the schema to enterprise standards.
- **Localization**: English and Arabic are the standard primary enterprise languages; bilingual name fields (`name`, `nameAr`) are supported natively across all product entities.
