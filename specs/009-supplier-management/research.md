# Technical Research & Architecture Decisions: Supplier Management Module

**Feature**: `009-supplier-management`  
**Date**: 2026-11-09  
**Status**: Completed  
**Author**: Antigravity Orchestrator  

---

## 1. Resolution of Clarifications

### Clarification 1: Credit Limit Exceeded Enforcement Action (FR-15, User Story 3)
- **Question**: What is the system policy when a proposed Purchase Order value causes the supplier's credit limit to be exceeded (`total_unpaid_commitments + new_po_amount > supplier.credit_limit`)?
- **Decision**: **Soft Block with Mandatory Elevated Financial Approval Workflow**.
  1. During PO creation or draft editing, if the order total causes open commitments to exceed the approved credit limit, the UI immediately displays a prominent warning card indicating current exposure, approved credit limit, and the over-limit variance.
  2. The PO cannot be immediately released or auto-approved. Upon submission, it is flagged with `approvalReason: 'EXCEEDS_CREDIT_LIMIT'` and routed into the Approval Engine.
  3. Releasing the PO requires explicit authorization from a user possessing elevated financial permissions (`suppliers.financial.manage` or `purchasing.order.approve_credit_override`).
  4. An enterprise configuration toggle (`suppliers.enforce_hard_credit_limit: boolean`, default `false`) is provided so organizations with zero-tolerance policies can enforce an absolute hard block if desired.
- **Rationale**: A hard block without override authority can catastrophically halt emergency procurement during factory or retail stockouts. A warning-only approach provides zero fiscal governance. An approval workflow with separation of duties ensures financial risk visibility while preserving operational agility.
- **Alternatives Considered**:
  - *Hard Block Only*: Rejected because it prevents emergency inventory orders and requires modifying vendor master data solely to push through a single priority order.
  - *Warning Only*: Rejected because buyers would routinely ignore warnings, leading to uncontrolled enterprise liability and audit findings.

---

### Clarification 2: Mandatory Compliance Document Expiration Action (FR-28, User Story 6)
- **Question**: What operational actions occur when a mandatory compliance document (e.g., Commercial Registration, Tax Card, Quality Certificate) passes its expiration date without renewal?
- **Decision**: **Automated Non-Compliant Status Flagging & PO Creation Blocking with Configurable Grace Period**.
  1. Compliance documents carry an `isMandatory: boolean` flag.
  2. A daily automated cron/scheduler job evaluates document expiration dates. When `current_date > expiration_date`:
     - The document status transitions to `EXPIRED`.
     - The supplier's `complianceStatus` transitions from `COMPLIANT` to `NON_COMPLIANT` (or `EXPIRED_DOCUMENTS`).
     - A compliance audit event is recorded in `supplier_status_history`.
  3. When an authorized user attempts to create or approve a new Purchase Order for this supplier:
     - The system checks if `current_date > (expiration_date + compliance_grace_days)`.
     - If the grace period has lapsed, the system strictly blocks PO submission (`MandatoryDocumentExpiredError: Supplier has expired mandatory compliance documents: [Document Type]`).
     - If within the grace period (configurable via `suppliers.compliance_grace_days`, default `0`), the PO is permitted but flags an urgent compliance warning banner.
  4. In-flight goods receipts for already approved purchase orders are allowed by default to prevent port/dock congestion, but receiving clerks are alerted on the receipt dock screen.
- **Rationale**: Immediate vendor suspension is too coarse because it may freeze communication and invoice settlement for non-operational reasons. Targeting the restriction at new purchasing commitments (PO creation) creates strong commercial pressure to renew legal documents without stranding shipments already at warehouse docks.
- **Alternatives Considered**:
  - *Immediate Automated Full Suspension (`status = SUSPENDED`)*: Rejected because it halts existing deliveries and disrupts warehouse operations for orders placed weeks in advance.
  - *Informational Notification Only*: Rejected because regulatory penalties for trading with expired commercial licenses or tax certificates require hard prevention of new financial commitments.

---

### Clarification 3: Supplier Suspension/Block vs. Existing Open Purchase Orders (FR-37, User Story 9)
- **Question**: What happens to existing open Purchase Orders and inbound shipments when a supplier's status transitions to `SUSPENDED` or `BLOCKED`?
- **Decision**: **Tiered Operational Segregation between `SUSPENDED` (Commercial/Audit Hold) and `BLOCKED` (Legal/Fraud Freeze)**.
  1. **When Status = `SUSPENDED` (Temporary Operational Hold)**:
     - **New PO Creation**: Strictly blocked (`SupplierSuspendedError`).
     - **Draft / Pending Approval POs**: Automatically shifted to `ON_HOLD`.
     - **Approved / Issued POs**: Permitted to receive already dispatched goods at the warehouse receiving dock. Warehouse receiving continues normally to avoid transit demurrage and stock abandonment.
  2. **When Status = `BLOCKED` (Severe Violation, Legal Sanction, or Fraud)**:
     - **New PO Creation**: Strictly blocked (`SupplierBlockedError`).
     - **Draft / Pending Approval POs**: Automatically cancelled with audit justification.
     - **Approved / Issued POs**: Put into immediate `BLOCKED_HOLD`.
     - **Goods Receiving**: Strictly prohibited at warehouse receiving docks (`ReceiptBlockedError: Cannot receive shipments from blocked vendor. Requires executive override.`).
- **Rationale**: Organizations suspend vendors for temporary reasons (e.g., annual contract renegotiation, pending document verification, dispute over a credit memo). Forcing cancellations of shipments already in containers or transit trucks creates logistical chaos. Conversely, a blocked vendor indicates severe legal or quality risk where no goods or money should change hands.
- **Alternatives Considered**:
  - *Uniform Cancellation for All Statuses*: Rejected because receiving docks would reject valid shipments contracted before the dispute.
  - *No Effect on Existing Orders*: Rejected for blocked vendors because counterfeit or unsafe goods would still be received into inventory.

---

## 2. Technology & Architectural Decisions

### Decision 1: Relational Schema Architecture & Existing Schema Compatibility
- **Context**: The existing database contains early baseline models `Supplier`, `SupplierContact`, and `SupplierProductPricing` defined during Spec 008 to support initial foreign keys from `PurchaseOrder` and `PurchaseReceipt`.
- **Decision**:
  1. **Enhance `Supplier`**: Add all enterprise master data columns (`supplierType`, `categoryId`, `status`, `paymentMode`, `creditPeriodDays`, `creditRating`, `website`, `email`, `phone`, `complianceStatus`, `evaluationScore`, `evaluationGrade`) while preserving existing fields (`id`, `companyId`, `code`, `name`, `legalName`, `taxNumber`, `commercialRegister`, `currencyId`, `paymentTerms`, `creditLimit`, `rating`, `isActive`, `notes`) and relations.
  2. **Expand `SupplierContact`**: Add `department`, `mobile`, `notes`, and maintain the constraint that exactly one active contact per supplier has `isPrimary = true`.
  3. **Introduce New Domain Models**:
     - `SupplierCategory`: Grouping by trade/industry.
     - `SupplierAddress`: Multi-address directory with type enums (`HEAD_OFFICE`, `BILLING`, `DELIVERY`, `RETURN`).
     - `SupplierBankAccount`: Sensitive encrypted banking coordinates with RBAC protection and secondary verification.
     - `SupplierProduct`: Master supplier-to-catalog link with supplier SKU, barcode, purchase UOM, MOQ, lead time, and preferred supplier designation.
     - `SupplierProductPrice`: Versioned, effective-dated pricing agreements with approval workflow.
     - `SupplierPriceBreak`: Quantity-tiered price breaks for each pricing agreement.
     - `SupplierDocument`: Uploaded legal certificates, contracts, and licenses.
     - `SupplierDocumentAlert`: 30-day, 7-day, 1-day advance expiration notifications tracking.
     - `SupplierEvaluation`: Periodic performance evaluations (automated scorecard or manual review).
     - `SupplierEvaluationItem`: Individual criterion scoring line with weights and feedback.
     - `SupplierStatusHistory`: Tamper-evident lifecycle audit log.
- **Rationale**: Zero breaking changes to `PurchaseOrder` or `PurchaseReceipt` foreign keys; backward compatibility with existing data while enabling full enterprise lifecycle governance.

---

### Decision 2: Sensitive Banking Data Encryption & Masking
- **Context**: Bank account numbers and IBANs are high-risk financial coordinates. Warehouse personnel and standard purchasing agents should not be exposed to bank coordinates.
- **Decision**:
  1. Banking credentials (`accountNumber` and `iban`) are encrypted at rest using AES-256-GCM via a dedicated utility `src/lib/security/encryption.ts` using an environment variable `ENCRYPTION_KEY`.
  2. For regular display, the API returns only masked strings (e.g. `**** **** **** 4821` and IBAN `EG** **** **** **** **** 9102`).
  3. Unmasked details are accessible exclusively through a specialized server action gated behind the `suppliers.bank.view` permission, with every unmask action logged in `SecurityAuditLog`.
  4. Changes to bank accounts require secondary verification by a separate financial approver (`suppliers.bank.manage`) before being usable for disbursement exports.
- **Rationale**: Satisfies enterprise compliance (SOC 2, ISO 27001, PCI-DSS principles) and prevents internal data leakage.

---

### Decision 3: Performance Scorecard Mathematical Engine
- **Context**: Spec FR-32 mandates automated scorecards weighted as:
  - On-Time Delivery: 30%
  - Quality Acceptance Rate: 30%
  - Order Fulfillment Ratio: 20%
  - Price Competitiveness: 10%
  - Lead Time Performance: 10%
- **Decision**:
  1. Implement `SupplierEvaluationService.calculateScorecard(supplierId, dateRange)`:
     - **On-Time Delivery Rate (%)**: `(Count of Receipts where actualDeliveryDate <= promisedDeliveryDate) / (Total Receipts in period) * 100`.
     - **Quality Acceptance Rate (%)**: `(Sum of acceptedBaseQuantity across receipts) / (Sum of totalReceivedBaseQuantity across receipts) * 100`. (Excludes rejected and damaged quantities).
     - **Order Fulfillment Rate (%)**: `(Sum of acceptedBaseQuantity) / (Sum of orderedBaseQuantity on eligible POs) * 100`, capped at 100%.
     - **Price Competitiveness (%)**: Evaluated against historical contract baseline or alternative supplier catalog prices for identical SKUs. Default 100% if single vendor, or `(Lowest Market Price / Supplier Price) * 100`.
     - **Lead Time Adherence (%)**: `100 - MAX(0, ((Actual Days - Contract Days) / Contract Days) * 100)`.
     - **Composite Weighted Score**: `(OnTime * 0.30) + (Quality * 0.30) + (Fulfillment * 0.20) + (PriceComp * 0.10) + (LeadTime * 0.10)`.
  2. Grade Thresholds:
     - `A` (90 - 100): Preferred / Top Tier
     - `B` (80 - 89.99): Satisfactory / Standard
     - `C` (70 - 79.99): Conditional / Needs Improvement
     - `D` (60 - 69.99): At Risk / Warning
     - `F` (< 60): Critical / Under Review
  3. Minimum Transactions Threshold: Configurable via `suppliers.evaluation_min_orders` (default: 3 orders). If fewer, the scorecard outputs `INSUFFICIENT_DATA` rather than a misleading zero score.
- **Rationale**: Transparent, deterministic metrics calculated directly from transactional goods receiving and PO data without arbitrary estimations.

---

### Decision 4: Centralized Approval Workflow & Separation of Duties
- **Context**: FR-29, FR-30, FR-31 require routing critical supplier operations through approvals and strictly prohibiting self-approvals.
- **Decision**:
  1. Leverage the existing `ApprovalPolicy` and `ApprovalAction` infrastructure:
     - Document Types: `SUPPLIER_ONBOARDING`, `SUPPLIER_BANK_ACCOUNT`, `SUPPLIER_PRICE_SCHEDULE`, `SUPPLIER_CREDIT_OVERRIDE`, `SUPPLIER_STATUS_REACTIVATION`.
  2. Enforce Separation of Duties at the service layer:
     ```typescript
     if (request.requesterEmployeeId === currentEmployeeId) {
       throw new SeparationOfDutiesError("Self-approval is strictly prohibited by corporate governance policy.");
     }
     ```
  3. Record the approval decision, reviewer comments, and timestamp in `ApprovalAction` and `SupplierStatusHistory`.
- **Rationale**: Conforms to existing governance design without building redundant approval engines.

---

### Decision 5: Document Expiration Tracking & Idempotent Alerting
- **Context**: FR-27 requires automated notifications at 30 days, 7 days, and 1 day prior to expiration without duplicate spam.
- **Decision**:
  1. The `SupplierDocumentAlert` model tracks alert dispatch events:
     - `documentId`, `alertType` (`EXPIRATION_30D`, `EXPIRATION_7D`, `EXPIRATION_1D`, `EXPIRED`), `targetDate`, `sentAt`, `status`.
  2. A scheduled runner (`SupplierDocumentMonitorService.runExpirationSweep()`) executes daily:
     - Checks all verified documents with expiration dates within thresholds.
     - Performs a database uniqueness check: `findUnique({ where: { documentId_alertType: { documentId, alertType } } })`.
     - If not already sent, sends notifications to procurement managers and logs the alert record.
  3. Guaranteed idempotency ensures that multiple runs of the cron task on the same day never produce duplicate notifications.
- **Rationale**: Eliminates notification fatigue and prevents spam while ensuring regulatory compliance.

---

### Decision 6: UI Component & Route Architecture
- **Context**: The existing application uses `@tanstack/react-router`, `@tanstack/react-table`, `shadcn/ui`, `lucide-react`, and Tailwind CSS 4.
- **Decision**:
  1. **Route Structure**:
     - `/suppliers`: Catalog list view with search, filter badges, status pills, and export buttons.
     - `/suppliers/new`: Multi-step onboarding dialog/form for registering a new supplier.
     - `/suppliers/$supplierId`: Master-detail dashboard with tabbed navigation:
       - `Overview`: Master details, status lifecycle bar, quick KPIs.
       - `Contacts`: Multi-contact directory with primary switch.
       - `Addresses`: Head Office, Billing, Delivery, Return addresses.
       - `Financial`: Payment mode, credit limits, encrypted bank accounts.
       - `Products`: Linked catalog items, purchase UOMs, MOQ, lead times.
       - `Pricing`: Historical tiered price agreements with date ranges.
       - `Documents`: Legal compliance document uploads & verification.
       - `Evaluation`: Scorecards & periodic reviews.
       - `Purchasing`: Branch/warehouse scoped POs and goods receipts.
       - `Audit`: Complete immutable status and change history.
     - `/suppliers/reports`: Vendor spend analytics, document compliance matrix, performance ranking.
  2. **Atomic Component Architecture**:
     - Components live in `src/modules/suppliers/components/`.
     - Zustand stores for draft state and UI filters in `src/modules/suppliers/stores/`.
     - Server functions and validation schemas in `src/modules/suppliers/api/` and `src/modules/suppliers/schemas/`.
- **Rationale**: Consistent with Spec 008, 004, and 003 patterns, delivering an intuitive user experience for enterprise buyers.

