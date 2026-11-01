# Phase 0 Technical Audit & Architecture Research
## Complete Authentication, RBAC & Authorization Management System
**Branch**: `003-auth-rbac-system` | **Date**: 2026-11-02

---

## 1. Executive Summary & Objective

This technical research artifact represents the Phase 0 audit and architectural decisions for integrating a production-ready Authentication, Role-Based Access Control (RBAC), Attribute-Based Access Control (ABAC), and PostgreSQL Row-Level Security (RLS) system into the existing Inventory & POS application.

The design strictly conforms to the approved decisions:
- **Tenant Model**: Single Tenant.
- **Identity Provider**: Supabase Auth (`auth.users.id`).
- **Canonical Relationship**: `auth.users.id -> employees.auth_user_id` (Unique foreign key; email is never the relationship key).
- **Role Model**: Business Roles (12 standard) + System Roles (5 standard).
- **Authorization Engine**: Multi-role assignment with independent Scope (Company, Branch, Warehouse) + Individual User Overrides (GRANT / DENY, where explicit DENY strictly wins).
- **Governance**: Independent Approval Policies with Anti-Self-Approval (Segregation of Duties).
- **Enforcement**: Server-side authorization + PostgreSQL Row-Level Security (RLS) + Protected Atomic Operations (RPC / Server Functions).
- **Immediate Revocation**: Real-time DB-backed authorization evaluation (zero reliance on stale JWT claims).

---

## 2. Existing Repository & Architecture Audit

### 2.1 Technology Stack in Use
- **Runtime & Bundler**: Node.js v26 + Vite 6 + TypeScript 5.7.
- **Frontend Framework**: React 19 + TanStack Start (`@tanstack/react-start` v1.112.0) + TanStack Router (`@tanstack/react-router` v1.112.0) + TanStack Query v5 + TanStack Table v8.
- **Database & ORM**: Local Supabase PostgreSQL (Port 5433 direct / 6543 pooled) + Prisma 7.10.1 (`@prisma/adapter-pg` with `pg.Pool`).
- **Styling & UI Components**: Tailwind CSS v4 + Radix UI Primitives + Framer Motion v12 + Lucide React icons + ClickHouse/Airtable inspired theme.
- **Internationalization**: `i18next` + `react-i18next` with full English (`en`) and Arabic (`ar`) RTL support.

### 2.2 Existing Authentication Flow Audit
- Current auth routes (`/auth/login`, `/auth/register`, `/auth/forgot-password`) exist only as static UI mockups (`src/routes/auth/*`).
- `src/lib/supabase/client.ts` initializes the Supabase browser client with anonymous key and local URL (`http://localhost:8001`).
- `src/lib/supabase/server.ts` provides a basic server client stub using the anon key; it lacks an administrative client (service role key) and lacks server-side session/cookie validation for TanStack Start SSR.
- Server functions in `src/modules/auth/api/auth.server.ts` return mock responses and query an initial starter `User` model.
- There is currently **zero real authentication enforcement**: all routes are publicly accessible, and the top navbar renders a hardcoded avatar (`AO`, `Operations Admin`).

### 2.3 Existing Database & Schema Audit
- **Public Tables in PostgreSQL**: 43 tables currently deployed.
- **Master Data (Phases A–E)**: Complete, high-precision models in place:
  - `companies`, `branches`, `branch_types`, `departments`, `business_activities`
  - `warehouses`, `warehouse_types`, `warehouse_statuses`, `warehouse_zones`, `warehouse_locations`, `storage_conditions`
  - `countries`, `regions`, `addresses`, `address_types`, `branch_addresses`, `warehouse_addresses`
  - `unit_categories`, `units_of_measure`, `currencies`, `currency_rates`, `tax_jurisdictions`, `tax_types`, `taxes`, `tax_rates`
- **Existing User/RBAC Starter Tables**:
  - `users`: basic table (`id String UUID`, `email`, `fullName`, `isActive`).
  - `roles`: basic starter table (`id String UUID`, `name`, `description`).
  - `permissions`: basic starter table (`id String UUID`, `action`, `subject`).
  - `user_roles`: starter junction table (`userId`, `roleId`).
  - `role_permissions`: starter junction table (`roleId`, `permissionId`).
- **Database Row-Level Security (RLS) Status**:
  - All 43 tables have `rowsecurity = true` in PostgreSQL.
  - **Total RLS policies in public schema = 0**.
  - Current queries execute via Prisma using the privileged PostgreSQL connection (`DIRECT_URL`), which bypasses RLS.
  - No direct client-side Supabase REST access is protected by valid RLS policies.

### 2.4 Tables to Reuse vs Tables to Evolve
1. **Reuse directly**:
   - `companies`, `branches`, `departments`: anchor for employee profiles, branch-scoped role assignments, and organizational boundaries.
   - `warehouses`, `warehouse_locations`: anchor for warehouse-scoped role assignments and physical stock operations.
2. **Evolve & Enhance**:
   - Introduce dedicated `employees` table linked to `auth.users.id` via unique UUID foreign key.
   - Evolve `roles` into structured Business Roles and System Roles (`role_type`, `is_system_protected`, `is_active`).
   - Replace basic `permissions` (`action:subject`) with the standardized granular catalog (`module.resource.action`).
   - Replace simple `user_roles` with `employee_role_assignments` containing explicit Scope (`scope_type`, `effective_from`, `effective_to`, `status`).
   - Add new structural tables: `modules`, `screens`, `assignment_scopes`, `user_permission_overrides`, `approval_policies`, `approval_actions`, `security_audit_logs`.

---

## 3. Missing RBAC & Security Capabilities

| Capability | Current State | Required State |
|---|---|---|
| **Identity Provider Linking** | None; mock User table | Supabase Auth `auth.users.id` linked uniquely to `employees.auth_user_id`. |
| **Employee Onboarding** | None | Multi-step invitation workflow with server-side admin client. |
| **Public Signup Policy** | Open register mock | Strict quarantine: zero business access until admin links employee profile. |
| **Modules & Screens Registry** | Hardcoded static links in sidebar | Database/Code registry as single source of truth for navigation and access. |
| **Permission Granularity** | 7 generic action:subject entries | Standardized `module.resource.action` covering ~120 granular business actions. |
| **Role Partitioning** | 5 flat strings | 12 Business Roles + 5 System Roles with explicit capabilities. |
| **Scoping Model** | None | Assignment-specific scope (Company, Branch, Warehouse) without cross-pollination. |
| **User Overrides** | None | GRANT and DENY overrides; explicit DENY always wins. |
| **Approval Governance** | None | Independent Approval Policies enforcing Segregation of Duties. |
| **Server-Side Enforcement** | Mock handlers | Strict default-deny authorization middleware in server functions & RPCs. |
| **PostgreSQL RLS** | 0 policies | Real security policies enforcing identity, employee status, role scopes. |
| **Immediate Invalidation** | N/A | Direct DB evaluation (<10ms) ensuring instant permission changes. |
| **Audit Logging** | None | Immutable `security_audit_logs` tracking all privilege modifications. |

---

## 4. Key Architectural Decisions & Rationales

### 4.1 Decision 1: Canonical Identity & Employee Profile Relationship
- **Decision**: Single identity provider using Supabase Auth. The employee profile (`employees`) has a unique, nullable foreign key `auth_user_id UUID` referencing `auth.users(id)` with `ON DELETE SET NULL` or `RESTRICT`.
- **Rationale**:
  - Email addresses can change during employment without invalidating audit trails or historical records.
  - An employee may be drafted or invited before their Supabase Auth account is provisioned.
  - When the invitation is accepted, the server links `auth.users.id` to `employees.auth_user_id`.
  - A 1:1 constraint (`@unique`) prevents one Auth identity from impersonating multiple employees.
- **Alternatives Considered**:
  - *Email as foreign key*: Rejected because emails are mutable and violate identity normalization.
  - *Custom password auth in PostgreSQL*: Explicitly forbidden by project constitution; duplicates Supabase Auth security hardening (hashing, brute-force mitigation, email verification).

### 4.2 Decision 2: Role Model & Permission Matrix Architecture
- **Decision**: Logical separation of Business Roles vs System Roles stored within the enhanced `roles` entity with `role_type` enum (`BUSINESS`, `SYSTEM`). Group permissions in the matrix expand into explicit individual `role_permissions` rows.
- **Rationale**:
  - Storing explicit permission rows avoids risky wildcard expansions (`*.*`) at runtime.
  - Individual permissions can be audited, revoked, or inspected without ambiguity.
  - Super Admin and Security Admin roles are marked `is_system_protected = true`, and a database constraint / trigger protects the final active Super Admin from deactivation.
- **Alternatives Considered**:
  - *Dynamic JSON array of strings in Role*: Rejected because it prevents relational foreign keys, indexing, and reverse lookups of which roles grant a specific permission.

### 4.3 Decision 3: Assignment-Based Scoping Model
- **Decision**: Operational scope (`scope_type`: `COMPANY`, `BRANCH`, `WAREHOUSE`) is attached to each `employee_role_assignment` row, with target entity IDs stored in `assignment_scopes`.
- **Rationale**:
  - Staff often hold distinct roles across different facilities (e.g., Warehouse Manager at Branch 1, Inventory Auditor at Branch 2).
  - Scope must never be stored globally on the employee or user profile.
  - When evaluating an operation in Warehouse W, the authorization engine matches permissions only from assignments whose scope includes Warehouse W (or its parent Branch).
- **Alternatives Considered**:
  - *Global user branch ID*: Rejected because it makes multi-branch and cross-facility assignments impossible.

### 4.4 Decision 4: Individual Overrides (GRANT / DENY) with Precedence
- **Decision**: `user_permission_overrides` table with `effect` enum (`GRANT`, `DENY`). The authorization resolution query evaluates:
  $$\text{ALLOW} = \text{ActiveEmployee} \land (\text{ActiveRoleGrant} \lor \text{GrantOverride}) \land \neg(\text{DenyOverride}) \land \text{ValidScope}$$
- **Rationale**:
  - An explicit DENY override immediately and unconditionally terminates access, regardless of how many roles the user holds.
  - GRANT overrides allow temporary privilege grants (with mandatory business reason and expiry) without creating ad-hoc roles.
- **Alternatives Considered**:
  - *First-match rule*: Rejected because it introduces ordering ambiguity. Explicit DENY priority is deterministic and fail-safe.

### 4.5 Decision 5: Separation of Approval Policies from RBAC
- **Decision**: Approval policies are managed in a dedicated `approval_policies` table. RBAC checks *who can submit or approve*, while Approval Policies check *document conditions* (amount, quantity, document state) and enforce *Segregation of Duties* (e.g., submitter ID $\neq$ approver ID).
- **Rationale**:
  - Conflating approval thresholds with role permissions causes role explosion (e.g., "Purchaser Level 1", "Purchaser Level 2").
  - Approval policies change frequently based on financial thresholds without altering baseline role permissions.
- **Alternatives Considered**:
  - *Embedding thresholds inside permission keys*: Rejected due to maintainability nightmare (`purchasing.po.approve.5000`).

### 4.6 Decision 6: Immediate Permission Revocation vs Token Claims
- **Decision**: Server functions and database queries perform immediate database-backed authorization lookups. Storing permissions inside long-lived JWT claims is explicitly avoided for sensitive operations.
- **Rationale**:
  - Revoked permissions, deactivated employees, or applied DENY overrides must take effect in 0 seconds.
  - Standard PostgreSQL indexed queries for effective user permissions execute in 1–5 milliseconds.
  - Supabase Realtime channel broadcasts permission invalidation events to active client browsers to trigger immediate UI re-fetching.
- **Alternatives Considered**:
  - *JWT claims with 1-hour expiry*: Rejected because a suspended employee could continue executing transactions for up to an hour.

### 4.7 Decision 7: PostgreSQL Row-Level Security (RLS) Design
- **Decision**: Implement PostgreSQL RLS policies on all business tables using security definer helper functions (`current_employee_id()`, `has_permission()`, `has_branch_scope()`, `has_warehouse_scope()`) with fixed `search_path = public`.
- **Rationale**:
  - Direct Supabase REST/GraphQL calls are automatically constrained by RLS.
  - Prevents data leakage even if an application route guard has a defect.
  - Secure helper functions encapsulate permission and scope resolution, avoiding repetitive, error-prone subqueries inside individual policy definitions.

---

## 5. Security Risks & Mitigation Strategy

| Risk | Severity | Mitigation Strategy |
|---|---|---|
| **Public Signup Privilege Escalation** | Critical | Quarantine all new signups; default authorization returns 0 permissions; employee linking requires an active administrator. |
| **Service Role Key Exposure** | Critical | Service role key is restricted strictly to server-side code (`process.env.SUPABASE_SERVICE_ROLE_KEY`); never exposed in `VITE_` client environment variables. |
| **Last Super Admin Lockout** | High | System prevents deactivation, role revocation, or deletion of the last remaining active Super Admin through application checks and database constraints. |
| **Cross-Branch / Cross-Warehouse Data Tampering** | High | Server functions and PostgreSQL RLS validate that the employee's role assignment scope encompasses the target branch/warehouse on every mutation. |
| **Segregation of Duties Bypass (Self-Approval)** | High | Approval execution engine verifies that the approving employee ID differs from the document creator/submitter ID. |
| **Stale Client Cache** | Medium | Server operations never trust client-asserted permissions; Supabase Realtime notifies clients of permission updates to trigger cache invalidation. |
| **Tampering with Audit Logs** | Medium | `security_audit_logs` has no UPDATE or DELETE policies or operations exposed to ordinary users or standard administrators. |

---

## 6. Existing Routes Requiring Authorization

The following routes currently have zero authorization protection and must be integrated:
1. `/` (Dashboard Overview): requires `dashboard.overview.view`
2. `/inventory` (Inventory Items): requires `inventory.stock.view`
3. `/inventory/movements` (Stock Movements): requires `inventory.movement.view`
4. `/inventory/suppliers` (Suppliers): requires `suppliers.supplier.view`
5. `/restaurant/pos` (POS Terminal): requires `pos.session.access`
6. `/restaurant/menu` (Menu Management): requires `products.product.view`
7. `/restaurant/kitchen` (KDS Kitchen): requires `pos.session.access`
8. `/restaurant/tables` (Table Layout): requires `pos.session.access`
9. `/events` (Calendar & Shifts): requires `dashboard.overview.view`
10. `/admin` (Settings & Configuration): requires `settings.general.view`
11. `/lookups/*` (All 30 Master Data screens): requires `lookups.*.view`
12. `/rbac/*` (Legacy RBAC routes): to be superseded by `/settings/security/*`

---

## 7. Recommended Implementation Sequence

```mermaid
flowchart TD
    P0[Phase 0: Technical Audit & Planning] --> P1[Phase 1: DB Schema, Prisma & RLS Migrations]
    P1 --> P2[Phase 2: Supabase Auth & Session Management]
    P2 --> P3[Phase 3: Employee Onboarding & Identity Linking]
    P3 --> P4[Phase 4: Registries & Seed Catalog]
    P4 --> P5[Phase 5: Authorization Engine & Server Middleware]
    P5 --> P6[Phase 6: Security Administration UI & Role Matrix]
    P6 --> P7[Phase 7: Existing App Route & Navigation Integration]
    P7 --> P8[Phase 8: Comprehensive Testing & Verification]
```

1. **Phase 1**: Database migrations adding `employees`, `modules`, `screens`, `permissions`, `roles`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`, `approval_policies`, `security_audit_logs`, and PostgreSQL RLS helper functions.
2. **Phase 2**: Production-ready Supabase Auth screens (Login, Forgot Password, Reset Password, Verify Email, Accept Invitation, Logout) with SSR cookie handling.
3. **Phase 3**: Employee management and invitation workflow with secure server-side administrative account operations.
4. **Phase 4**: Modules & Screens registry and granular Permission Catalog with standardized seeds.
5. **Phase 5**: Centralized server-side authorization service, permission resolution engine, and atomic RPC operations.
6. **Phase 6**: Security administration suite (Security Dashboard, Roles Management, Interactive Role Permission Matrix, Assignments, Overrides, Audit Logs).
7. **Phase 7**: Dynamic navigation filtering in `AppSidebar`, route guards in `beforeLoad`, and button gating across existing inventory, master data, and POS modules.
8. **Phase 8**: Automated end-to-end tests covering authentication, multi-role scoping, DENY precedence, and RLS database enforcement.

