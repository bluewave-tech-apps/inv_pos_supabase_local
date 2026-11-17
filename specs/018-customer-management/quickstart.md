# Quickstart & Phased Implementation Guide: Customer Management Module

**Feature**: `018-customer-management` | **Date**: 2026-11-17

## Phase Execution Order

### Phase 0 – Architecture & Database Foundation
1. Apply additive Prisma schema & PostgreSQL migrations extending `customer_groups`, `customers`, `customer_addresses`, `customer_credit_profiles` and adding `customer_individual_details`, `customer_business_details`, `customer_contacts`, `customer_tags`, `customer_tag_assignments`, `customer_group_history`, `customer_notes`, `customer_documents`, `customer_credit_limit_history`, `customer_merge_history`, `customer_audit_logs`, `customer_external_references`, `customer_settings`.
2. Add partial unique indexes (`is_default_billing`, `is_default_shipping`, `is_walkin`), subtype mutual-exclusion constraints + deferred completeness trigger, geography hierarchy validation trigger, append-only audit/merge triggers, and `COMMENT ON TABLE/COLUMN`.
3. Enable & configure RLS on every customer table using `public.current_employee_id()` and `public.has_permission(text)`.
4. Seed `customers` module, screens (`screens.registry.ts` + `screens`), granular `customers.*` permissions (`permissions.catalog.ts` + `permissions`), role permissions (`default-roles.ts` + `role_permissions`), `customer_settings` defaults, private `customer-documents` storage bucket, and permanent `CUS-WALKIN` customer.
5. Verify via `pnpm prisma:generate`, `pnpm typecheck`, and Phase 0 DB/RLS Vitest suite.

### Phase 1 – Customer Groups & Tags
- Group CRUD, Price List integration, credit policy defaults, group history, inactivation/delete protection, Tag CRUD & customer tag assignment, plus Groups/Tags UI routes.

### Phase 2 – Customer Core
- Individual & Business creation/edit/view/search/pagination, automatic `CUS-*` sequence generation, phone/email normalization, configurable duplicate detection + advisory locking + override logging, optional approval workflow, status lifecycle, and core UI routes.

### Phase 3 – Addresses & Contacts
- Multiple addresses over `addresses` + `countries`/`regions`, independent billing/shipping defaults, GPS coordinates, soft-archive, multiple contacts (with primary contact constraint), and address/contact UI tabs & dialogs.

### Phase 4 – Credit Management
- Credit profile editing, separate credit approval queue (with maker-checker enforcement), credit hold/release, credit limit history, and Finance-sourced live exposure (`SalesCreditService.calculateCreditExposure`).

### Phase 5 – Existing Module Integrations
- POS lightweight `/customers/search`, `CustomerSelectorDrawer`, `CUS-WALKIN` protection, and cash-vs-credit hold validation; Price Lists priority integration; Sales Orders & Invoices immutable snapshots; Sales Channels external references; Promotions & Coupons group/tag evaluation; Delivery Management & Fleetbase shipping snapshots; `EventOutbox` `customer.*` domain events & notifications.

### Phase 6 – Advanced Features & Hardening
- Customer Merge (cycle/self-merge guards + history), CSV/Excel Import & Export, Notes & Private Documents (signed URLs), Cross-Module Customer Activity Timeline, Customer Reports & Statistics, dynamic `AppSidebar.tsx` + `CommandSearchDialog.tsx` integration, and full Vitest DB/Backend/RBAC-RLS/UI/Integration test verification.
