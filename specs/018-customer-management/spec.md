# Feature Specification: Customer Management Module

**Feature Branch**: `018-customer-management`  
**Created**: 2026-11-17  
**Status**: Draft  
**Input**: User description: "Centralized company-wide Customer Management Module supporting Individual and Business customers, Customer Groups and Tags, multiple addresses with independent billing and shipping defaults, multiple business contacts, configurable duplicate detection, optional customer approval, credit profile and credit hold management integrated with Finance, customer notes and documents, customer history and activity timeline, import/export, customer merge, reporting, and integration with POS, Pricing, Sales, Promotions, Invoicing, Returns/Refunds, Delivery, and Notifications."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Manage Individual and Business Customer Master Profiles (Priority: P1)

As a Sales Employee, Customer Service Representative, or Manager, I need to register, search, view, update, activate, deactivate, block, unblock, and archive both Individual and Business customers under a unified company-wide directory with automatically generated permanent customer codes, so that all branches, stores, and sales channels share one accurate customer record.

**Why this priority**: Centralized customer master data is the foundation for every downstream workflow (POS checkout, sales orders, pricing, invoicing, credit checks, and deliveries).

**Independent Test**: Can be fully tested by creating one Individual customer and one Business customer, verifying automatic unique customer code generation, searching by code, name, phone, email, tax number, and business legal name, editing profile attributes, transitioning status across active/inactive/blocked/archived states, and confirming blocked or inactive customers are restricted from prohibited new transactions while historical records remain intact.

**Acceptance Scenarios**:

1. **Given** an authorized employee creates a new Individual customer with mandatory display name, first name, and last name (and phone/email when required by company settings), **When** the registration is submitted, **Then** the system generates a unique non-reusable customer code, stores only individual profile attributes (never business attributes), and saves the customer as company-wide.
2. **Given** an authorized employee creates a new Business customer with legal business name, trade name, tax registration number, commercial registration number, and business type, **When** the registration is submitted, **Then** the system generates a unique non-reusable customer code, stores only business profile attributes (never individual attributes), and allows managing multiple business contacts.
3. **Given** a customer directory containing thousands of Individual and Business records, **When** an employee searches by customer code, display name, business legal name, phone, email, or tax number and filters by status, type, group, or tag, **Then** the system returns paginated matching results accurately across all branches.
4. **Given** an active customer record, **When** an authorized manager blocks, deactivates, reactivates, or archives the customer, **Then** the status change is recorded with actor and timestamp, new prohibited transactions are prevented for blocked/inactive customers, and historical sales and invoices remain viewable.

---

### User Story 2 - Configurable Duplicate Detection and Optional Customer Approval (Priority: P1)

As a Sales Manager or Compliance Administrator, I need the system to automatically check for potential duplicate customers (using normalized phone, normalized email, tax number, and commercial registration number) according to configurable company policies, and optionally route newly registered customers through an approval workflow before they can transact, so that customer data remains clean and vetted.

**Why this priority**: Preventing duplicate customer profiles and unapproved accounts at creation time avoids split credit exposure, fragmented purchase histories, and fraud.

**Independent Test**: Can be tested independently by configuring duplicate checks to "warning" vs "block" and enabling customer approval, attempting to register a matching phone/email/tax number, testing authorized duplicate override with reason capture, and approving/rejecting a pending customer to verify transaction eligibility.

**Acceptance Scenarios**:

1. **Given** duplicate detection is configured as "warning" for normalized phone or email, **When** an employee attempts to create a customer matching an existing normalized phone or email (excluding the permanent Walk-in Customer), **Then** the system displays the potential matching customers and allows creation only if the employee holds override permission and provides an override reason (or cancels to select the existing customer).
2. **Given** duplicate detection is configured as "block" for tax number or commercial registration number, **When** an employee submits a duplicate record (including concurrent submissions), **Then** the system rejects creation unless an authorized override is explicitly permitted and logged.
3. **Given** two customers happen to share the exact same name but have distinct phone, email, and tax identifiers, **When** duplicate detection runs, **Then** the system does not treat name similarity alone as a hard block.
4. **Given** customer approval is enabled in system settings, **When** a new customer is registered, **Then** its approval status starts as Pending and it cannot be used for new transactions until an authorized approver approves it (or remains permanently ineligible if rejected), with approver identity and timestamp recorded.
5. **Given** customer approval is disabled in system settings, **When** a new customer is registered, **Then** its approval status is set to Not Required and the customer becomes immediately eligible according to creation policy.

---

### User Story 3 - Customer Groups, Tags, and Pricing/Promotion Integration (Priority: P1)

As a Commercial Manager or Sales Manager, I need to organize customers into a single primary Customer Group (with default price list and default credit policy) and attach multiple Customer Tags, so that customer segmentation drives automatic pricing, promotion eligibility, and credit defaults without altering historical sales.

**Why this priority**: Customer Groups and Tags connect customer master data directly to automated pricing, promotional campaigns, and credit policy defaults.

**Independent Test**: Can be tested independently by creating a Customer Group linked to a price list and default credit policy, assigning a customer to that group plus multiple tags, verifying group assignment history is recorded, confirming inactive groups cannot receive new assignments, and verifying price list and promotion eligibility reflect the customer's group and tags.

**Acceptance Scenarios**:

1. **Given** an active Customer Group configured with a default price list, credit allowance, default credit limit, and priority, **When** a customer is assigned to that group, **Then** the customer belongs to at most one primary group, inherits eligible pricing/promotion/credit defaults according to system priority rules, and records the assignment in group history.
2. **Given** a customer already has completed historical sales orders and invoices, **When** the customer is moved to a different Customer Group, **Then** historical transactions keep their original prices and group context while only future transactions use the new group.
3. **Given** a Customer Group has been deactivated or has historical usage, **When** a user attempts to assign new customers to the inactive group or permanently delete the used group, **Then** the system rejects both actions and permits archiving/deactivation instead.
4. **Given** multiple active Customer Tags exist, **When** an authorized employee assigns or removes tags on a customer, **Then** multiple tags can coexist on the customer and are available to promotional eligibility checks and directory filtering.

---

### User Story 4 - Multiple Customer Addresses, Independent Defaults, and Delivery Snapshots (Priority: P2)

As a Sales Representative or Customer Service Agent, I need to maintain multiple geographic addresses for each customer with independent active defaults for billing and shipping, recipient contact details, delivery instructions, and GPS coordinates, so that orders, invoices, and deliveries capture accurate immutable destination snapshots.

**Why this priority**: Accurate billing and shipping addresses with GPS coordinates and recipient contacts are essential for invoicing, tax compliance, and last-mile delivery without corrupting historical orders when a customer moves.

**Independent Test**: Can be tested independently by adding three addresses to a customer (billing, shipping, and combined branch/work), setting one address as default billing and another as default shipping (plus toggling one address as both), archiving an unused address, editing a customer's address after a sales order/delivery exists, and verifying historical order/invoice/delivery snapshots remain unchanged.

**Acceptance Scenarios**:

1. **Given** a customer with multiple addresses across valid country and administrative region hierarchies, **When** an employee sets Address A as default billing and Address B as default shipping (or sets Address C as both), **Then** the system enforces at most one active default billing address and at most one active default shipping address per customer.
2. **Given** an address previously used on a completed sales order, invoice, or active delivery, **When** the employee edits or archives that customer address, **Then** the customer's address book updates for future transactions while previously created orders, invoices, and deliveries preserve their immutable address and recipient snapshots.
3. **Given** a sales order requires physical delivery, **When** fulfillment/delivery is initiated, **Then** the system supplies the selected shipping address, recipient name, recipient phone, delivery instructions, and GPS coordinates to the delivery workflow without tying active deliveries to future edits of the customer's address record.

---

### User Story 5 - Customer Credit Profile, Credit Hold, and Finance Integration (Priority: P2)

As a Credit Manager or Accountant, I need to manage each customer's credit profile (credit limit, currency, payment terms, credit sales eligibility, effective dates, and credit holds) with separate permissions for viewing, modifying, approving, holding, and releasing credit, while reading live outstanding and overdue balances directly from authoritative Finance/Accounts Receivable records, so that credit exposure is strictly controlled without duplicating financial ledgers.

**Why this priority**: Credit risk governance requires strict separation of duties and real-time balance accuracy from Finance rather than stale duplicated balance fields.

**Independent Test**: Can be tested independently by configuring a credit profile, attempting credit limit modification and credit approval with separate users/permissions, placing and releasing a Credit Hold, verifying Finance-sourced outstanding and available credit balances, confirming credit sales above available credit are rejected or routed for approval, and confirming cash sales are not blocked solely by Credit Hold when the customer's general status is Active.

**Acceptance Scenarios**:

1. **Given** a customer has an active credit profile and open posted invoices in Finance, **When** an authorized user views the customer's credit summary, **Then** the system displays credit limit, currency, payment terms, Finance-sourced outstanding balance, overdue balance, committed exposure, and calculated available credit without storing a separate duplicate financial ledger.
2. **Given** a customer is placed on Credit Hold with a documented reason (while general customer status remains Active), **When** an employee attempts a new credit sale for that customer, **Then** the system blocks the credit sale; however, **When** a cashier processes a pure cash/immediate-settlement POS sale for that same customer, **Then** the cash sale is allowed unless another policy or general Blocked status prohibits it.
3. **Given** a Credit Manager modifies a customer's credit limit when credit approval is enabled (or maker-checker separation is enforced), **When** the change is submitted, **Then** the modification requires separate approval by an authorized approver other than the requester, records full credit change history, and activates the new limit only upon approval.
4. **Given** an employee without credit management permissions attempts to change a credit limit, approve credit, or release a Credit Hold, **When** the action is triggered, **Then** the system denies the request and leaves the credit profile unchanged.

---

### User Story 6 - POS Customer Selection and Permanent Walk-in Customer (Priority: P1)

As a POS Cashier, I need a fast, lightweight customer search and selection experience inside the POS terminal—including quick customer creation where permitted and instant selection of a permanent, protected Walk-in Customer—so that counter checkout stays fast while respecting customer eligibility, pricing rules, and credit restrictions.

**Why this priority**: POS checkout speed and Walk-in Customer resilience directly impact daily store revenue and queue times.

**Independent Test**: Can be tested independently by opening a POS checkout session, searching customers by code/name/phone/email, selecting the permanent Walk-in Customer (verifying it cannot be deleted, merged, archived, or used for credit sales), switching customers mid-cart to observe pricing recalculation confirmation, and verifying blocked or unapproved customers cannot complete restricted transactions.

**Acceptance Scenarios**:

1. **Given** a cashier is at a POS terminal, **When** the cashier searches by customer code, name, phone, or email, **Then** the POS receives a lightweight customer summary response (without loading bulky profile, document, or full history payloads) suitable for sub-second checkout selection.
2. **Given** a walk-in retail shopper who does not wish to register, **When** the cashier selects (or defaults to) the permanent Walk-in Customer (`CUS-WALKIN`), **Then** the sale completes as a cash/immediate-payment sale without creating duplicate walk-in records, and credit sales remain disabled for Walk-in Customer.
3. **Given** a user attempts to delete, merge, or archive the permanent Walk-in Customer, or include it in routine duplicate checks, **When** the operation runs, **Then** the system protects the Walk-in Customer from deletion, merge, archiving, and false duplicate blocking.
4. **Given** a cashier switches the selected customer after items are already in the POS cart, **When** the new customer has a different price list or group pricing, **Then** the POS follows the configured repricing policy (recalculating eligible prices and requesting confirmation where required) without altering previously completed invoices.

---

### User Story 7 - Customer History, Notes, Private Documents, Merge, Import/Export, and Reporting (Priority: P2)

As a Customer Service Agent, Operations Manager, or Administrator, I need to view a unified Customer Activity Timeline across all owning modules (sales orders, POS sales, invoices, payments, returns, refunds, deliveries, promotions/coupons, notes, group changes, credit changes, and audit events), manage internal notes and private compliance/identity documents, safely merge duplicate customer accounts without losing historical records, import/export customer data, and review customer statistics, so that full lifecycle visibility and data hygiene are maintained.

**Why this priority**: Operational teams need a 360-degree customer timeline, safe duplicate cleanup via merge, and bulk onboarding/reporting capabilities once core profiles and transactions are active.

**Independent Test**: Can be tested independently by adding notes and uploading a document to private storage, viewing a customer's cross-module timeline retrieved from owning modules, importing and exporting a batch of customers, and merging a duplicate source customer into a master customer while verifying self-merge/cyclic-merge rejection, preserved historical invoices/orders, and immutable merge/audit history.

**Acceptance Scenarios**:

1. **Given** a customer has activity across POS sales, sales orders, invoices, payments, returns, refunds, deliveries, coupons, notes, and group/credit changes, **When** an authorized user views Customer History & Timeline, **Then** the system aggregates chronological records directly from the owning modules without duplicating transaction tables.
2. **Given** duplicate customer records exist (Source Customer and Master Customer), **When** an authorized administrator executes a Customer Merge, **Then** the system validates that Source and Master are distinct and non-cyclic, preserves all historical financial and transaction references, marks Source Customer as `merged` referencing Master Customer, blocks future new transactions on the merged Source Customer, and records an immutable merge history and audit entry.
3. **Given** an authorized employee uploads a customer identification or commercial document, **When** the document is saved, **Then** the file is stored in private file storage (not inline in relational records) and only employees with document viewing permissions can access it.
4. **Given** an employee prepares a CSV/spreadsheet batch for customer import or exports filtered customers, **When** import runs, **Then** validation rules, auto-code generation, and configured duplicate checks apply per row and clear row-level results are returned.

---

### User Story 8 - Granular Role-Based Access, Scope Protection, Audit Trail, and Domain Events (Priority: P1)

As a Security Administrator or Auditor, I need every customer screen, action, credit operation, document, note, setting, and cross-branch workflow to enforce granular permissions, user-level grant/deny overrides, and record-level protection—while publishing reliable business events and immutable audit logs—so that sensitive customer data (such as national IDs, documents, and credit profiles) is protected from unauthorized access or silent tampering.

**Why this priority**: Customer PII, credit controls, and merge/approval actions carry high compliance, privacy, and financial risk and must be enforced consistently across UI, server operations, and data access layers.

**Independent Test**: Can be tested independently by testing every business role profile (Super Admin, Company Admin, Branch Manager, Sales Manager, Sales Employee, POS Cashier, Accountant, Credit Manager, Customer Service, Delivery Manager, Delivery Driver) against allowed and denied operations—confirming Delivery Drivers only see recipient details for assigned deliveries, Cashiers cannot modify/approve credit or merge customers, unauthorized users cannot bypass checks via direct requests, and all sensitive actions emit audit logs and domain events.

**Acceptance Scenarios**:

1. **Given** an authenticated Delivery Driver without general customer directory access, **When** the driver views assigned deliveries, **Then** the driver sees only the recipient name, phone, and shipping snapshot for assigned deliveries and is denied access to the customer directory, credit profiles, and customer documents.
2. **Given** a POS Cashier or Sales Employee who lacks credit or merge permissions, **When** they attempt to update credit limits, approve credit, place/release credit holds, merge customers, or alter customer settings (either in the UI or via direct request), **Then** the action is denied and the attempt is safely rejected.
3. **Given** customer lifecycle actions occur (creation, update, approval, rejection, block/unblock, group change, address added, credit limit change, credit hold/release, duplicate detected, merge), **When** the transaction commits, **Then** an immutable audit entry is recorded and a domain event is queued reliably without including unnecessary sensitive personal data, and non-critical analytics or notifications never interrupt POS checkout.

---

### Edge Cases

- What happens when a customer is switched mid-cart in POS from a wholesale Customer Group to Walk-in Customer (or vice versa)? The system triggers the existing POS repricing confirmation flow and recalculates active cart line prices using the pricing priority hierarchy without modifying any previously posted invoice.
- What happens when two employees simultaneously submit identical phone, email, or tax numbers while duplicate detection is set to `block`? Server-side transactional validation serializes or checks committed normalized identifiers so at most one succeeds (unless an authorized override is explicitly recorded).
- What happens if a customer has `credit_hold = true` on their credit profile while `status = active`? Credit sales are blocked, whereas cash/immediate-payment POS sales remain permitted unless a separate policy or `status = blocked` forbids them.
- What happens if an employee attempts to merge a customer into itself, merge a customer into one that is already merged, or create a merge cycle (`A -> B -> A`)? The system detects the invalid/cyclic target and rejects the merge before mutating any state.
- What happens if an administrator tries to delete, archive, or merge the permanent Walk-in Customer (`CUS-WALKIN`)? The system blocks the operation to preserve POS checkout availability.
- What happens if an Individual customer record is submitted with business-only fields (or a Business customer with individual-only fields), or without its corresponding subtype detail record? Validation and data-integrity constraints reject the incomplete or mismatched state.
- What happens if a customer has an active delivery in flight and updates their default shipping address? Previously dispatched orders, invoices, and active deliveries keep their frozen address/recipient snapshot; only future orders use the newly selected or updated default address.
- What happens if Customer Approval is enabled after customers already exist in `not_required` or `approved` status? Existing approved/not-required customers remain usable; only newly created customers enter `pending` approval until approved.
- What happens if an employee has a company-wide vs branch/warehouse role assignment? Customer master records remain accessible company-wide when the employee has customer permissions, while sales orders, POS transactions, and deliveries remain governed by the employee's branch/warehouse assignment scope.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (Company-Wide Customer Master)**: System MUST maintain a single-company, company-wide customer master directory shared across all branches, stores, warehouses, POS terminals, and online/phone/internal sales channels, without assigning exclusive ownership of a customer to a single branch.
- **FR-002 (Automatic Customer Code)**: System MUST automatically generate a unique, immutable, non-reusable Customer Code for every customer when automatic code generation is enabled, and MUST enforce uniqueness across all customers.
- **FR-003 (Individual & Business Customer Subtypes)**: System MUST support exactly two customer types—`individual` (with first name, last name, optional date of birth, optional national ID) and `business` (with legal name, trade name, commercial registration number, business type, website)—and MUST enforce that each customer has only its matching subtype detail record and never both.
- **FR-004 (Customer Status Lifecycle)**: System MUST support customer statuses (`active`, `inactive`, `blocked`, `merged`), prevent blocked or merged customers from participating in new transactions (and prevent inactive customers according to policy), and preserve access to all historical transactions.
- **FR-005 (Customer Search & Filtering)**: System MUST support fast, paginated search across customer code, display name, business legal name, phone, email, and tax number, plus filtering by customer type, status, approval status, group, tags, and credit hold status.
- **FR-006 (Customer Groups)**: System MUST provide complete management of Customer Groups (list, create, view, edit, activate/deactivate, assign customers, view group members, view group history), enforce at most one primary group per customer, prevent new assignments to inactive groups, prevent physical deletion of groups with historical usage, and integrate group defaults with Pricing and Credit policies.
- **FR-007 (Customer Tags)**: System MUST allow managing reusable Customer Tags (code, name, color, active flag) and assigning/removing multiple tags per customer for segmentation, filtering, and promotion eligibility.
- **FR-008 (Multiple Addresses & Independent Defaults)**: System MUST support multiple addresses per customer integrated with existing country and administrative region hierarchies, support address types (`billing`, `shipping`, `home`, `work`, `branch`, `other`), store recipient contact details, delivery instructions, and GPS coordinates, enforce at most one active default billing address and at most one active default shipping address per customer (allowing a single address to serve as both), and archive rather than physically delete historical addresses.
- **FR-009 (Immutable Transaction Snapshots)**: System MUST ensure that editing or archiving a customer's profile, group, or address never alters historical sales orders, invoices, refunds, or active/completed deliveries, which must rely on captured snapshots.
- **FR-010 (Multiple Business Contacts)**: System MUST support multiple contact persons per customer (particularly for business accounts) with contact name, job title, phone, email, primary contact indicator, and active flag.
- **FR-011 (Configurable Duplicate Detection)**: System MUST normalize phone numbers and email addresses and evaluate potential duplicates across normalized phone, normalized email, tax number, and commercial registration number according to system-configured policies (`disabled`, `warning`, `block`), display potential matches, support authorized duplicate overrides with mandatory reason and approver recording, exclude the permanent Walk-in Customer from routine checks, prevent race conditions during concurrent creation, and never use customer name alone as a hard duplicate blocker.
- **FR-012 (Optional Customer Approval Workflow)**: System MUST support a configurable Customer Approval setting; when disabled, new customers receive `not_required` approval status; when enabled, new customers enter `pending` approval, cannot transact until approved by an authorized employee, remain blocked from new transactions if `rejected`, and retain approver identity and timestamp.
- **FR-013 (Customer Credit Profiles & Finance Integration)**: System MUST maintain Customer Credit Profiles (credit allowance, non-negative credit limit, credit currency, payment terms, credit hold flag and reason, effective dates, approval metadata), source live outstanding balances, overdue balances, and available credit exclusively from authoritative Finance / Accounts Receivable invoice and order records without maintaining a duplicate financial ledger, enforce separate permissions for credit viewing, modification, approval, hold placement, and hold release (with maker-checker separation when configured), and allow cash sales for active customers on Credit Hold unless general status or policy prohibits them.
- **FR-014 (POS Integration & Permanent Walk-in Customer)**: System MUST provide a lightweight POS customer search/lookup, quick customer creation where authorized, and a permanent protected Walk-in Customer (`CUS-WALKIN`) with credit sales disabled that cannot be deleted, archived, merged, or duplicated per sale, and MUST validate customer eligibility, price list resolution, and credit rules before completing any POS sale.
- **FR-015 (Cross-Module Integrations)**: System MUST integrate customer master data, group/tag eligibility, addresses, and credit rules with existing Price Lists (respecting pricing priority hierarchy), Sales Orders, Sales Channels (supporting external customer references without duplicate creation), Promotions & Coupons, Invoices, Payments/Refunds, Delivery Management (passing shipping snapshot, recipient, and GPS coordinates without storing external delivery IDs in the Customer module), and Notifications/Domain Events (publishing `customer.created`, `customer.updated`, `customer.approved`, `customer.rejected`, `customer.blocked`, `customer.unblocked`, `customer.group_changed`, `customer.address_added`, `customer.credit_limit_changed`, `customer.credit_hold`, `customer.credit_released`, `customer.duplicate_detected`, `customer.merged` reliably without blocking POS checkout or leaking unnecessary PII).
- **FR-016 (Customer Notes, Private Documents & Activity Timeline)**: System MUST support internal customer notes, private document storage (metadata linked to private object storage rather than inline binary storage), and a chronological Customer Activity Timeline retrieved from owning modules (POS sales, sales orders, invoices, payments, returns, refunds, deliveries, credit actions, promotions/coupons, notes, group/address changes).
- **FR-017 (Customer Merge, Import/Export & Reporting)**: System MUST support authorized Customer Merge (requiring distinct, non-cyclic source and master customers, marking source as `merged`, preserving all historical financial and transaction records, and maintaining merge/audit history), bulk Customer Import (applying validation, code generation, and duplicate rules) and Export, and Customer Statistics & Reports.
- **FR-018 (Dynamic Navigation, RBAC, Privacy & Settings)**: System MUST register the Customer Management module, all customer screens, and all granular customer permissions in the existing module/screen/permission registry so sidebar navigation, route protection, action buttons, backend operations, and data-access policies enforce authorization and user overrides consistently; protect sensitive fields (such as national IDs and private documents); and manage all configurable customer policies (`approval_required`, `phone_required`, `email_required`, `group_required`, `duplicate_phone_check`, `duplicate_email_check`, `duplicate_tax_number_check`, `allow_duplicate_override`, `auto_code_enabled`, `credit_enabled`, `credit_approval_required`, `address_required_for_delivery`, `default_group_id`, `walkin_customer_id`) through the existing System Settings architecture.

### Key Entities

- **Customer**: Core company-wide customer entity identified by a unique automatic Customer Code, customer type (`individual` or `business`), display name, normalized contact identifiers, tax number, acquisition source, lifecycle status, approval metadata, merge target reference, and audit metadata.
- **Customer Individual Details**: Subtype extension exclusively for `individual` customers holding first name, last name, optional date of birth, and optional national ID.
- **Customer Business Details**: Subtype extension exclusively for `business` customers holding legal name, trade name, commercial registration number, business type, and website.
- **Customer Group**: Primary classification entity for customers with unique group code, name, description, default price list association, default credit allowance/limit, priority, and active status, accompanied by **Customer Group History** tracking membership changes.
- **Customer Tag & Assignment**: Reusable multi-label markers (tag code, name, color, active state) linked to customers via many-to-many assignments.
- **Customer Address**: Customer address entry linked to standardized geographic hierarchies and address types, containing label, street/building details, landmark, GPS coordinates, recipient contact details, delivery instructions, and independent default billing and default shipping flags.
- **Customer Contact**: Named contact person associated with a customer (job title, phone, email, primary indicator, active state).
- **Customer Credit Profile & Credit Hold**: Credit governance profile linking a customer to credit allowance, credit limit, currency, payment terms, credit hold state/reason, effective period, and credit approval/hold audit records, paired with live Finance balance exposure.
- **Customer Note, Customer Document & Audit/Merge History**: Supporting entities for internal notes, private document metadata references, chronological audit logs, and immutable source-to-master merge records.
- **Customer Settings**: Company-level configuration governing customer code generation, required contact/group fields, duplicate detection policies and overrides, approval workflow, credit enforcement, default group, and protected Walk-in Customer reference.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Authorized employees can search and select an existing customer in the POS interface—or default to the permanent Walk-in Customer—in under 1 second without loading full profile, document, or history payloads, even with high customer volumes.
- **SC-002**: 100% of newly created customers receive a unique, non-reusable Customer Code and strictly conform to their declared subtype (`individual` or `business`) with zero mixed or orphaned subtype records.
- **SC-003**: 100% of duplicate detection checks under `warning` or `block` policies correctly identify matching normalized phone, normalized email, tax number, or commercial registration number records (including concurrent submissions), while excluding the Walk-in Customer and avoiding false blocks on identical names alone.
- **SC-004**: Each customer maintains at most one active default billing address and at most one active default shipping address at all times, and 100% of historical orders, invoices, refunds, and deliveries retain their original address and customer snapshots after customer profile or address edits.
- **SC-005**: 100% of credit sales exceeding available Finance-derived credit or targeting a customer on Credit Hold are blocked or routed for authorized approval, while 100% of pure cash POS sales for active customers on Credit Hold remain unblocked unless prohibited by general blocked status or policy.
- **SC-006**: 100% of unauthorized access attempts across UI routes, backend operations, and direct data queries (including Cashiers attempting credit/merge actions, Drivers querying unrestricted customer lists, or users without view/document permissions) are denied, and 100% of sensitive lifecycle mutations produce immutable audit records.
- **SC-007**: Customer merge operations preserve 100% of historical orders, invoices, payments, returns, and audit records under the master customer context while preventing self-merges, cyclic merges, and new transactions on merged records.

## Assumptions

- **Single-Company Operation**: Although existing platform data models include a company identifier for structural consistency, the application operates as a single-company deployment (non-multi-tenant) where customer master records are shared across all branches, stores, and channels.
- **Authoritative Geography, Currencies & Pricing**: Existing country/administrative region hierarchies, currency definitions, and the centralized Price List engine will be reused directly rather than duplicated.
- **Authoritative Financial Balances**: Existing Sales Invoices, Sales Orders, Payments, and Finance/Accounts Receivable records remain the sole authoritative source for customer outstanding, overdue, and available credit balances.
- **Existing Access Control & Dynamic Navigation**: All new customer screens, routes, permissions, and business role mappings will integrate into the existing module, screen, and permission registry and sidebar visibility system without introducing a parallel navigation or authorization system.
- **Private Document Storage**: Customer documents will be stored in the platform's existing private file storage infrastructure with signed/authorized access rather than storing binary payloads inside relational tables.
- **Non-Blocking POS Behavior**: Customer analytics updates, non-critical notifications, and event dispatching will run reliably after transaction commitment without blocking or slowing down active POS checkout flows.
