# Quickstart Guide: Supplier Management Module

**Feature Branch**: `009-supplier-management`  
**Module**: Supplier & Vendor Management  
**Prerequisites**: Feature 001-008 foundation & purchasing migrations applied, `pnpm` installed, local Supabase PostgreSQL running.  

---

## 1. Overview & Key Capabilities

The Supplier Management Module delivers enterprise master-data governance for vendors, compliance, and procurement:

- **Lifecycle Governance**: Controlled state machine (`DRAFT` → `PENDING_APPROVAL` → `ACTIVE` → `INACTIVE` / `SUSPENDED` / `BLOCKED`) with immutable audit logging in `supplier_status_history`.
- **Multi-Contact & Address Directory**: Primary contact resolution and categorized locations (`HEAD_OFFICE`, `BILLING`, `DELIVERY`, `RETURN`).
- **Encrypted Banking & Credit Controls**: AES-256-GCM encrypted bank accounts with masked display, secondary verification, and soft/hard credit limit enforcement.
- **Supplier-Product Catalog**: Unit of Measure (UOM) conversion verification, MOQs, lead times, and preferred vendor assignment.
- **Effective-Dated Tiered Pricing**: Volume price breaks, date collision detection, and complete isolation from historical POs and POS prices.
- **Statutory Document Compliance**: 30-day, 7-day, and 1-day advance notifications, Supabase Storage attachments, and automated PO creation blocking on expired mandatory documents.
- **Automated & Manual Evaluations**: Real-time scorecards evaluating goods receipt timeliness, quality acceptance, order fulfillment, and price competitiveness.
- **Separation of Duties**: Systemic enforcement preventing users from approving their own vendor onboarding, price changes, or bank details.

---

## 2. Environment Setup & Database Migrations

### Apply Migrations
```bash
# 1. Generate Prisma Client with extended supplier models
pnpm prisma:generate

# 2. Apply database migrations (including triggers, RLS policies, and constraints)
pnpm prisma:migrate

# 3. Seed supplier permissions, screens, and default role mappings
pnpm tsx scripts/seed-permissions.ts
pnpm tsx scripts/seed-modules-screens.ts
```

### Run Automated Tests
```bash
# Execute Vitest test suite for supplier management
pnpm test src/test/suppliers/
```

---

## 3. Core Operational Walkthroughs

### Walkthrough 1: Registering and Approving a New Supplier

```typescript
import { SupplierService } from '@/modules/suppliers/services/supplier.service';

const supplierService = new SupplierService();

// 1. Create a Draft Supplier
const supplier = await supplierService.createSupplier({
  companyId: '1',
  code: 'SUP-2026-0010',
  name: 'Nile Grains & Cereals Ltd',
  legalName: 'Nile Agricultural Trading SAE',
  supplierType: 'COMPANY',
  taxNumber: 'EG-987-654-321',
  commercialRegister: 'CR-104928',
  paymentMode: 'CREDIT',
  creditLimit: '150000.0000',
  creditPeriodDays: 45,
  email: 'procurement@nilegrains.com',
  phone: '+20 2 2456 7890',
});

// 2. Add Primary Contact & Delivery Address
await supplierService.addContact({
  supplierId: supplier.id,
  name: 'Ahmed Mansour',
  title: 'Commercial Director',
  email: 'a.mansour@nilegrains.com',
  phone: '+20 100 123 4567',
  isPrimary: true,
});

await supplierService.addAddress({
  supplierId: supplier.id,
  type: 'HEAD_OFFICE',
  addressLine1: '45 Corniche El Nil',
  city: 'Cairo',
  stateRegion: 'Cairo',
  countryId: 1, // Egypt
  isDefault: true,
});

// 3. Submit for Approval (Status -> PENDING_APPROVAL)
await supplierService.submitForApproval({
  supplierId: supplier.id,
  employeeId: '101', // Purchasing Officer
});

// 4. Authorized Manager Approves (Status -> ACTIVE)
// Note: separation of duties prevents employee 101 from approving
await supplierService.approveSupplier({
  supplierId: supplier.id,
  approverEmployeeId: '102', // Procurement Director
  reason: 'Legal documentation and tax cards verified in accordance with corporate procurement policy.',
});
```

---

### Walkthrough 2: Setting up Volume-Tiered Contract Pricing

Configure a negotiated tiered price schedule for Wheat Flour (Product ID: 501):
- 1 to 49 Sacks: 200.00 EGP / Sack
- 50 to 99 Sacks: 190.00 EGP / Sack
- 100+ Sacks: 175.00 EGP / Sack

```typescript
import { SupplierPricingService } from '@/modules/suppliers/services/supplier-pricing.service';

const pricingService = new SupplierPricingService();

// 1. Create Price Schedule with Volume Breaks
const priceSchedule = await pricingService.createPriceSchedule({
  supplierProductId: '205',
  currencyId: '1', // EGP
  effectiveFrom: '2026-11-01T00:00:00Z',
  effectiveTo: '2027-10-31T23:59:59Z',
  priceBreaks: [
    { minQuantity: '1.0000', maxQuantity: '49.0000', unitPrice: '200.0000' },
    { minQuantity: '50.0000', maxQuantity: '99.0000', unitPrice: '190.0000' },
    { minQuantity: '100.0000', maxQuantity: null, unitPrice: '175.0000' },
  ],
});

// 2. Approve Price Schedule
await pricingService.approvePriceSchedule({
  priceScheduleId: priceSchedule.id,
  decision: 'APPROVED',
  approverEmployeeId: '102',
});

// 3. Resolve Tiered Price for a Purchase Order of 60 Sacks
const resolvedPrice = await pricingService.resolveContractPrice({
  supplierId: supplier.id,
  productId: '501',
  quantity: '60.0000',
});
// resolvedPrice.unitPrice === '190.0000'
```

---

### Walkthrough 3: Uploading & Verifying Compliance Documents

Upload a commercial registration certificate with statutory expiration:

```typescript
import { SupplierDocumentService } from '@/modules/suppliers/services/supplier-document.service';

const docService = new SupplierDocumentService();

// 1. Upload Compliance Document
const doc = await docService.uploadDocument({
  supplierId: supplier.id,
  documentType: 'COMMERCIAL_REGISTRATION',
  documentNumber: 'CR-104928',
  fileName: 'nile_grains_cr_2026.pdf',
  fileKey: 'suppliers/1/docs/cr_2026.pdf',
  mimeType: 'application/pdf',
  fileSizeBytes: 245000,
  issueDate: '2025-11-01',
  expirationDate: '2026-11-01',
  isMandatory: true,
});

// 2. Compliance Auditor Verifies
await docService.verifyDocument({
  documentId: doc.id,
  decision: 'VERIFIED',
  auditorEmployeeId: '105', // Compliance Auditor
});

// 3. Execute Daily Expiration Sweep (Idempotent Notification Dispatch)
await docService.runExpirationSweep();
```

---

### Walkthrough 4: Generating an Automated Supplier Performance Scorecard

Compute the scorecard for a supplier across all deliveries during the last 6 months:

```typescript
import { SupplierEvaluationService } from '@/modules/suppliers/services/supplier-evaluation.service';

const evalService = new SupplierEvaluationService();

const scorecard = await evalService.calculateScorecard({
  supplierId: supplier.id,
  periodStart: '2026-05-01',
  periodEnd: '2026-11-01',
});

console.log(`On-Time Delivery Rate: ${scorecard.onTimeDeliveryRate}% (Weight 30%)`);
console.log(`Quality Acceptance Rate: ${scorecard.qualityAcceptanceRate}% (Weight 30%)`);
console.log(`Order Fulfillment Rate: ${scorecard.orderFulfillmentRate}% (Weight 20%)`);
console.log(`Composite Weighted Score: ${scorecard.compositeScore} / 100`);
console.log(`Letter Grade: ${scorecard.grade}`);
```

---

## 4. UI Navigation & Screens

1. **Suppliers List**: Navigate to `/suppliers` to view all active, draft, and suspended suppliers with search, category filtering, and status chips.
2. **Onboarding Form**: Click **"New Supplier"** to launch the comprehensive registration dialog.
3. **Supplier Profile**: Click any supplier in the table to open `/suppliers/$supplierId` with dedicated tabs:
   - **Overview**: Status actions, tax/registration details, key KPIs.
   - **Contacts**: Directory with primary contact switch.
   - **Addresses**: Head Office, Billing, Delivery, and Return address cards.
   - **Financials**: Credit limit, credit exposure gauge, and encrypted bank accounts.
   - **Products**: Linked catalog products, MOQ, lead times, and preferred vendor toggles.
   - **Pricing**: Effective-dated tiered price agreements and volume breaks.
   - **Compliance**: Document repository, expiration countdowns, and verification badges.
   - **Evaluation**: Historical automated scorecards and manual review submissions.
   - **Purchasing**: Filtered Purchase Orders and Goods Receipts associated with this vendor.
   - **Audit History**: Tamper-proof lifecycle log showing every status change and reason.
4. **Reports & Analytics**: Navigate to `/suppliers/reports` to inspect vendor spend summaries, document compliance matrices, and performance rankings.

