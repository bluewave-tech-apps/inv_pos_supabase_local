# Implementation Plan: Complete Authentication, RBAC & Authorization Management System

**Branch**: `003-auth-rbac-system` | **Date**: 2026-11-02 | **Spec**: [spec.md](./spec.md)  
**Input**: Complete Authentication, RBAC & Authorization Management System — Inventory & POS Application

---

## Summary

Implement a production-grade, enterprise-scale Authentication, Dynamic RBAC, Scoped Authorization, and PostgreSQL Row-Level Security (RLS) system integrated directly into the existing Inventory & POS application.

The solution anchors canonical identity to Supabase Auth (`auth.users.id`), links it uniquely to corporate staff records (`employees.auth_user_id`), structures permissions via a centralized Modules, Screens, and Granular Permission Registry (`module.resource.action`), supports independent Assignment-Based Scoping (Company, Branch, Warehouse), enables individual GRANT and DENY user overrides (with explicit DENY precedence), enforces independent Approval Policies with Segregation of Duties (Anti-Self-Approval), guarantees 0-second immediate permission revocation on new requests via database-backed evaluation, establishes PostgreSQL RLS security boundaries, and delivers a professional enterprise ERP Security Administration workspace.

---

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js v26.1  
**Primary Dependencies**:
- `@tanstack/react-start` v1.112.0, `@tanstack/react-router` v1.112.0
- `@supabase/supabase-js` v2.49.1, `@supabase/ssr` v0.5.2
- `prisma` & `@prisma/client` v7.10.1 (`@prisma/adapter-pg` + `pg.Pool`)
- `zod` v3.24.2, `react-hook-form` v7.54.2
- `tailwindcss` v4.0.9, `lucide-react` v1.16.0, `framer-motion` v12.4.7
- `i18next` & `react-i18next` v17  
**Storage**: Local Supabase PostgreSQL (Postgres 15+, port 5433 direct, 6543 pooled)  
**Testing**: Vitest v3.0.7  
**Target Platform**: Web (modern desktop and responsive mobile browsers), Node.js server runtime  
**Project Type**: Full-stack enterprise web application (TanStack Start SSR + React 19)  
**Performance Goals**:
- Server authorization resolution < 25ms p95.
- Immediate permission changes effective in 0s across subsequent requests.
- Role Permission Matrix rendering < 200ms with 150+ permissions across 17 roles.  
**Constraints**:
- Single Tenant enterprise model.
- Default-deny authorization across all routes, server functions, and database tables.
- No client-side exposure of Supabase Service Role Key.
- No email-as-foreign-key linking; canonical identity is `auth.users.id`.
- Explicit DENY always wins over any GRANT.
- Zero permission cross-pollination between independent role assignments.
- Last active Super Admin protection against deactivation or deletion.  
**Scale/Scope**: 19 business modules, 70+ registered screens, 12 business roles, 5 system roles, ~120 granular permissions, 10 security administration interfaces.

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Gate | Compliance Analysis | Status |
|---|---|---|
| **I. Single Identity Provider** | Supabase Auth is the single identity provider; no secondary password store in PostgreSQL. | **PASS** |
| **II. Database Security Boundary** | PostgreSQL RLS is enabled on all tables; secure helper functions enforce permissions at the database level. | **PASS** |
| **III. Fail-Closed Default Deny** | Unauthenticated, unlinked, or unauthorized requests fail closed with zero privilege leakage. | **PASS** |
| **IV. Strict Deny Priority** | Individual user DENY overrides unconditionally supersede role-based and GRANT overrides. | **PASS** |
| **V. Independent Assignment Scoping** | Operational scopes (Company, Branch, Warehouse) are bounded strictly to individual assignments. | **PASS** |
| **VI. Immediate Invalidation** | Authoritative checks evaluate against PostgreSQL directly; no long-lived JWT claim dependencies. | **PASS** |
| **VII. Immutability of Security Audit** | Security events are captured in append-only `security_audit_logs` without UPDATE/DELETE access. | **PASS** |
| **VIII. Preservation of Existing Master Data** | Models directly reuse established `companies`, `branches`, `warehouses`, and lookup tables without duplication. | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/003-auth-rbac-system/
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical audit & architecture decisions
├── data-model.md        # Phase 1 complete relational entities & dictionary
├── quickstart.md        # Phase 1 operational & setup quickstart guide
├── contracts/           # Phase 1 interface contracts
│   ├── auth-api.contract.ts
│   ├── authorization-service.contract.ts
│   └── security-admin-api.contract.ts
├── checklists/
│   └── requirements.md  # Quality validation checklist
└── tasks.md             # Phase 2 task execution breakdown (/speckit.tasks)
```

### Source Code Architecture

```text
src/
├── generated/
│   └── prisma/                         # Updated Prisma 7 client
├── lib/
│   ├── db/
│   │   └── prisma.ts                   # Prisma client singleton with BigInt serialization
│   └── supabase/
│       ├── client.ts                   # Browser Supabase client (anon key)
│       ├── server.ts                   # Server-side Supabase SSR client
│       └── admin.ts                    # Protected server-side Supabase Admin client (service role)
├── modules/
│   ├── auth/                           # Authentication Module
│   │   ├── api/
│   │   │   └── auth.server.ts          # Server functions: login, logout, password recovery, invite
│   │   ├── components/
│   │   │   ├── LoginForm.tsx
│   │   │   ├── ForgotPasswordForm.tsx
│   │   │   ├── ResetPasswordForm.tsx
│   │   │   └── AcceptInvitationForm.tsx
│   │   ├── hooks/
│   │   │   └── useAuth.ts              # Client auth state & Supabase Auth listener
│   │   ├── schemas/
│   │   │   └── auth.schema.ts          # Zod validation schemas
│   │   └── types/
│   │       └── auth.types.ts
│   ├── employees/                      # Employee Management Module
│   │   ├── api/
│   │   │   └── employees.server.ts     # Server functions: CRUD, invite, deactivate
│   │   ├── components/
│   │   │   ├── EmployeeListTable.tsx
│   │   │   ├── EmployeeInviteWizard.tsx
│   │   │   └── EmployeeDetailsTabs.tsx
│   │   ├── schemas/
│   │   │   └── employee.schema.ts
│   │   └── types/
│   │       └── employee.types.ts
│   └── rbac/                           # Core RBAC & Authorization Module
│       ├── api/
│       │   ├── rbac.server.ts          # Server functions: roles, permissions, matrix, assignments
│       │   └── audit.server.ts         # Server functions: security audit log retrieval
│       ├── components/
│       │   ├── RolePermissionMatrix.tsx # Interactive matrix grid
│       │   ├── RoleAssignmentDialog.tsx
│       │   ├── PermissionOverrideDialog.tsx
│       │   ├── AuthorizationProfileView.tsx # Permission resolution inspector
│       │   ├── ApprovalPoliciesTable.tsx
│       │   ├── SecurityAuditLogTable.tsx
│       │   └── PermissionGate.tsx      # Client UI permission gate component
│       ├── guards/
│       │   ├── ProtectedRoute.tsx      # Route guard wrapper
│       │   └── ScreenGuard.tsx
│       ├── hooks/
│       │   ├── useAuthorization.ts     # Client hook for effective permissions
│       │   ├── usePermission.ts
│       │   └── useScreenAccess.ts
│       ├── registry/
│       │   ├── modules.registry.ts     # Central Modules registry source of truth
│       │   ├── screens.registry.ts     # Central Screens registry source of truth
│       │   └── permissions.catalog.ts  # Standard Permission catalog definitions
│       ├── services/
│       │   ├── authorization.server.ts # Server authorization evaluation engine
│       │   ├── approval.server.ts      # Approval policy evaluation engine
│       │   └── audit.server.ts         # Append-only security audit service
│       └── types/
│           └── rbac.types.ts
├── routes/
│   ├── auth/                           # Authentication Route Views
│   │   ├── login.tsx                   # /auth/login
│   │   ├── forgot-password.tsx         # /auth/forgot-password
│   │   ├── reset-password.tsx          # /auth/reset-password
│   │   ├── verify-email.tsx            # /auth/verify-email
│   │   └── accept-invitation.tsx       # /auth/accept-invitation
│   ├── employees/                      # Employee Management Routes
│   │   ├── index.tsx                   # /employees
│   │   ├── invite.tsx                  # /employees/invite
│   │   └── $employeeId.tsx             # /employees/:employeeId
│   ├── settings/
│   │   └── security/                   # Security Administration Workspace
│   │       ├── index.tsx               # /settings/security (Dashboard)
│   │       ├── modules.tsx             # /settings/security/modules
│   │       ├── screens.tsx             # /settings/security/screens
│   │       ├── permissions.tsx         # /settings/security/permissions
│   │       ├── roles/
│   │       │   ├── index.tsx           # /settings/security/roles
│   │       │   └── $roleId.tsx         # /settings/security/roles/:roleId
│   │       ├── role-matrix.tsx         # /settings/security/role-matrix
│   │       ├── assignments.tsx         # /settings/security/assignments
│   │       ├── overrides.tsx           # /settings/security/overrides
│   │       ├── users/
│   │       │   └── $userId.tsx         # /settings/security/users/:userId (Profile Inspector)
│   │       ├── approval-policies.tsx   # /settings/security/approval-policies
│   │       └── audit-logs.tsx          # /settings/security/audit-logs
│   └── unauthorized.tsx                # Clean Access Denied fallback screen
└── test/
    └── auth-rbac/                      # Automated Vitest Test Suite
        ├── auth.test.ts                # Session, login, recovery, invite acceptance
        ├── rbac-matrix.test.ts         # Role expansion, default matrix, cloning
        ├── scoping.test.ts             # Company, Branch, Warehouse multi-role isolation
        ├── overrides.test.ts           # GRANT and explicit DENY precedence
        ├── approval-policies.test.ts   # Segregation of duties, anti-self-approval
        └── rls.test.ts                 # Direct PostgreSQL RLS enforcement verification
```

---

## Phased Implementation Sequence

### Phase 1: Database Foundation & Prisma Synchronization
- Update `prisma/schema.prisma` with `employees`, `modules`, `screens`, `permissions`, `roles`, `role_permissions`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides`, `approval_policies`, `approval_actions`, and `security_audit_logs`.
- Run Prisma migration creating tables, foreign keys, indexes, and unique constraints.
- Create SQL migration for PostgreSQL RLS policies and secure helper functions (`current_employee_id()`, `has_permission()`, `has_branch_scope()`, `has_warehouse_scope()`).
- Seed standard Module catalog (19 modules), Screen registry (70+ screens), Permission catalog (~120 permissions), and Default Role Matrix (12 Business Roles, 5 System Roles).

### Phase 2: Supabase Auth & Session Infrastructure
- Configure Supabase client with SSR cookie handling (`src/lib/supabase/server.ts`) and create server-side Admin client (`src/lib/supabase/admin.ts`).
- Build complete responsive authentication screens: Login (`/auth/login`), Forgot Password (`/auth/forgot-password`), Reset Password (`/auth/reset-password`), Email Verification (`/auth/verify-email`), Accept Invitation (`/auth/accept-invitation`), and Logout.
- Implement strict signup quarantine: public registrations receive 0 permissions and are quarantined until administratively linked.

### Phase 3: Employee Lifecycle & Account Linking
- Implement Employee CRUD and multi-step Guided Invitation workflow (`/employees/invite`).
- Securely execute user provisioning and invitation dispatch via server-side Admin client.
- Securely link `auth.users.id` to `employees.auth_user_id` upon invitation acceptance.
- Support account statuses (`DRAFT`, `INVITED`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`) and enforce immediate lockout upon deactivation.

### Phase 4: Server-Side Authorization Engine & RLS Enforcement
- Implement `authorization.server.ts` resolving effective permissions: active identity $\rightarrow$ active employee $\rightarrow$ active assignments $\rightarrow$ assignment scopes $\rightarrow$ user overrides (explicit DENY wins) $\rightarrow$ final decision.
- Implement PostgreSQL RLS policies across business tables (`warehouses`, `inventory`, `orders`, `branches`) using helper functions.
- Implement protected atomic server functions for critical business actions (order approvals, stock adjustments, transfer dispatches).
- Implement immutable security audit logging service (`audit.server.ts`).

### Phase 5: Security Administration Workspace UI
- Implement Security Dashboard (`/settings/security`) with real-time KPI metrics and quick actions.
- Implement interactive Role Permission Matrix (`/settings/security/role-matrix`) with module/resource collapsing, action filtering, bulk selection shortcuts, and change tracking.
- Implement Roles Management (`/settings/security/roles`) and Role Details with Assigned Staff and Audit History tabs.
- Implement Role Assignments (`/settings/security/assignments`) with Company, Branch, and Warehouse scope selectors.
- Implement User Permission Overrides (`/settings/security/overrides`) with GRANT / DENY visual differentiation and reason tracking.
- Implement Employee Authorization Profile Inspector (`/settings/security/users/:id`) explaining exact permission resolution paths.
- Implement Approval Policies (`/settings/security/approval-policies`) and Security Audit Logs browser (`/settings/security/audit-logs`).

### Phase 6: Application Navigation & Route Guard Integration
- Dynamically filter `AppSidebar` navigation menus based on `getMyAuthorizationServerFn()` (suppress inaccessible modules and screens).
- Protect TanStack Router routes via `beforeLoad` checks redirecting unauthorized users to `/unauthorized` or `/auth/login`.
- Wrap action buttons across existing modules (Products, Stock Adjustments, Transfers, POS) with `<PermissionGate>`.
- Set up Supabase Realtime channel to notify client browsers of permission invalidation events and trigger immediate state refresh.

### Phase 7: Verification & Automated Testing
- Unit & integration tests for authentication lifecycle, session restoration, and password recovery.
- RBAC tests verifying multi-role union, explicit DENY precedence, and scope non-cross-pollination.
- Direct database tests verifying PostgreSQL RLS blocks unauthorized queries.
- Approval policy tests verifying anti-self-approval and segregation of duties.
- Final security audit verifying last Super Admin protection and service role key isolation.
