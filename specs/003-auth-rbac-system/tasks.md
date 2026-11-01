# Tasks: Complete Authentication, RBAC & Authorization Management System

**Input**: Design documents from `/specs/003-auth-rbac-system/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`)  
**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `contracts/`

**Organization**: Tasks are grouped by user story to enable independent, test-driven implementation and verification of each capability slice.

## Format: `- [ ] [TaskID] [P?] [Story?] Description with file path`

- **[P]**: Can run in parallel (distinct file targets, no incomplete dependencies)
- **[Story]**: Mapped user story tag (`[US1]` through `[US10]`)
- Every task includes explicit repository file paths.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish security directory structure, environment configurations, and base type definitions.

- [X] T001 Create directory structure for auth and rbac modules in `src/modules/auth/`, `src/modules/employees/`, `src/modules/rbac/`, and `src/test/auth-rbac/`
- [X] T002 [P] Configure environment variable validation for Supabase Service Role and Auth settings in `src/lib/supabase/config.ts`
- [X] T003 [P] Create Supabase Admin client singleton using service role key in `src/lib/supabase/admin.ts`
- [X] T004 [P] Create Supabase SSR server client helper with cookie management in `src/lib/supabase/server.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema expansion, Prisma 7 client generation, core types, and PostgreSQL RLS security infrastructure that blocks all downstream user stories.

**⚠️ CRITICAL**: No user story implementation can begin until this foundational phase is complete.

- [X] T005 Define complete Prisma schema models for `Employee`, `Module`, `Screen`, `Permission`, `Role`, `RolePermission`, `EmployeeRoleAssignment`, `AssignmentScope`, `UserPermissionOverride`, `ApprovalPolicy`, `ApprovalAction`, and `SecurityAuditLog` in `prisma/schema.prisma`
- [X] T006 Generate updated Prisma 7 client and types via `prisma generate` in `src/generated/prisma/`
- [X] T007 Create and apply PostgreSQL migration for new security tables, foreign keys, and indexes in `prisma/migrations/20261102000000_auth_rbac_foundation/migration.sql`
- [X] T008 [P] Define core TypeScript domain interfaces and enum types in `src/modules/rbac/types/rbac.types.ts`
- [X] T009 [P] Define authentication and session TypeScript types in `src/modules/auth/types/auth.types.ts`
- [X] T010 [P] Define employee management TypeScript types in `src/modules/employees/types/employee.types.ts`
- [X] T011 Create PostgreSQL RLS security definer helper functions (`current_employee_id()`, `has_permission()`, `has_branch_scope()`, `has_warehouse_scope()`) with safe fixed `search_path` in `prisma/migrations/20261102000001_rls_helpers/migration.sql`
- [X] T012 Implement append-only security audit logging service in `src/modules/rbac/services/audit.server.ts`

**Checkpoint**: Foundation ready — database tables, Prisma models, RLS helper functions, and base types are operational.

---

## Phase 3: User Story 1 - Secure Identity Authentication, Session Lifecycle & Recovery (Priority: P1) 🎯 MVP

**Goal**: Deliver production-grade Supabase Auth sign-in, session restoration across page reloads, forgot/reset password recovery workflows, email verification, and clean sign-out with state resetting.

**Independent Test**: Sign in with valid credentials, verify redirection to dashboard; sign in with invalid credentials, verify safe error message; trigger forgot-password, complete reset via token, verify updated credentials; sign out, verify session termination and protected route lockout.

### Tests for User Story 1

- [X] T013 [P] [US1] Unit and contract tests for authentication server functions (login, logout, recovery) in `src/test/auth-rbac/auth.test.ts`

### Implementation for User Story 1

- [X] T014 [P] [US1] Create Zod validation schemas for login, forgot-password, and reset-password forms in `src/modules/auth/schemas/auth.schema.ts`
- [X] T015 [US1] Implement server functions for authentication (`loginServerFn`, `logoutServerFn`, `forgotPasswordServerFn`, `resetPasswordServerFn`, `getCurrentSessionServerFn`) in `src/modules/auth/api/auth.server.ts`
- [X] T016 [US1] Implement client-side `useAuth` hook managing Supabase session listener, token refresh, and user state in `src/modules/auth/hooks/useAuth.ts`
- [X] T017 [P] [US1] Implement production Login form component with password toggle and loading states in `src/modules/auth/components/LoginForm.tsx`
- [X] T018 [P] [US1] Implement Forgot Password form component with safe generic success feedback in `src/modules/auth/components/ForgotPasswordForm.tsx`
- [X] T019 [P] [US1] Implement Reset Password form component validating complexity policies in `src/modules/auth/components/ResetPasswordForm.tsx`
- [X] T020 [US1] Connect Login route view in `src/routes/auth/login.tsx`
- [X] T021 [US1] Connect Forgot Password route view in `src/routes/auth/forgot-password.tsx`
- [X] T022 [US1] Connect Reset Password route view in `src/routes/auth/reset-password.tsx`
- [X] T023 [US1] Create Email Verification route view handling confirmation callbacks in `src/routes/auth/verify-email.tsx`
- [X] T024 [US1] Integrate secure Sign Out handler into top user avatar dropdown in `src/components/layout/AppNavbar.tsx`

**Checkpoint**: User Story 1 complete — secure authentication, session restoration, recovery, and sign-out function independently.

---

## Phase 4: User Story 2 - Employee Profile Linking & Controlled Onboarding / Invitation Workflow (Priority: P1)

**Goal**: Implement enterprise employee profile management, multi-step administrative invitation workflow, and secure foreign-key linking (`auth.users.id -> employees.auth_user_id`), while quarantining public registrations with zero privileges.

**Independent Test**: Create an employee draft, invite them with assigned branch; accept invitation as employee, set initial credentials; verify identity links to employee record; verify unlinked self-registered users receive zero operational access.

### Tests for User Story 2

- [X] T025 [P] [US2] Integration test for employee creation, invitation dispatch, identity linking, and public registration quarantine in `src/test/auth-rbac/employee-linking.test.ts`

### Implementation for User Story 2

- [X] T026 [P] [US2] Create Zod validation schemas for employee creation, editing, and invitation acceptance in `src/modules/employees/schemas/employee.schema.ts`
- [X] T027 [US2] Implement server functions for employee operations (`getEmployeesServerFn`, `createEmployeeServerFn`, `inviteEmployeeServerFn`, `acceptInvitationServerFn`, `deactivateEmployeeServerFn`) using Supabase Admin client in `src/modules/employees/api/employees.server.ts`
- [X] T028 [P] [US2] Implement Employee List table component with department, branch, and auth linking status badges in `src/modules/employees/components/EmployeeListTable.tsx`
- [X] T029 [P] [US2] Implement multi-step guided Employee Invite Wizard component in `src/modules/employees/components/EmployeeInviteWizard.tsx`
- [X] T030 [P] [US2] Implement Employee Details tabs component displaying profile, branch, and auth linking status in `src/modules/employees/components/EmployeeDetailsTabs.tsx`
- [X] T031 [P] [US2] Implement Invitation Acceptance form component in `src/modules/auth/components/AcceptInvitationForm.tsx`
- [X] T032 [US2] Create Employee Directory route view in `src/routes/employees/index.tsx`
- [X] T033 [US2] Create Guided Employee Invitation route view in `src/routes/employees/invite.tsx`
- [X] T034 [US2] Create Employee Details route view in `src/routes/employees/$employeeId.tsx`
- [X] T035 [US2] Create Invitation Acceptance route view in `src/routes/auth/accept-invitation.tsx`
- [X] T036 [US2] Implement public signup lockdown redirecting unlinked users to a pending approval notice in `src/routes/auth/register.tsx`

**Checkpoint**: User Story 2 complete — employee lifecycle, secure invitation, and canonical identity linking are operational.

---

## Phase 5: User Story 3 - Centralized Modules & Screens Registry (Priority: P1)

**Goal**: Build the authoritative catalog of 19 business modules and 70+ screens with route patterns and required access permissions, enabling administrative management and dynamic discovery.

**Independent Test**: Load modules and screens registries in the security portal; verify all 19 standard modules and their screens are listed with valid permission requirements; verify screens lacking permission mapping are flagged.

### Tests for User Story 3

- [X] T037 [P] [US3] Registry integrity test verifying all 19 modules, screens, and route paths map to valid permission keys in `src/test/auth-rbac/registry-consistency.test.ts`

### Implementation for User Story 3

- [X] T038 [P] [US3] Define standard 19-module catalog in `src/modules/rbac/registry/modules.registry.ts`
- [X] T039 [P] [US3] Define standard 70+ screen registry with route patterns and required access permissions in `src/modules/rbac/registry/screens.registry.ts`
- [X] T040 [US3] Create database seeder script for modules and screens in `scripts/seed-modules-screens.ts`
- [X] T041 [US3] Implement server functions for querying and updating modules and screens metadata in `src/modules/rbac/api/registry.server.ts`
- [X] T042 [P] [US3] Implement Modules Management table component in `src/modules/rbac/components/ModulesManagementTable.tsx`
- [X] T043 [P] [US3] Implement Screens Management table component with module filters in `src/modules/rbac/components/ScreensManagementTable.tsx`
- [X] T044 [US3] Create Modules Management route view in `src/routes/settings/security/modules.tsx`
- [X] T045 [US3] Create Screens Management route view in `src/routes/settings/security/screens.tsx`

**Checkpoint**: User Story 3 complete — modules and screens registry established as the application source of truth.

---

## Phase 6: User Story 4 - Granular Permission Catalog & Standard Action Management (Priority: P1)

**Goal**: Establish the granular permission catalog (`module.resource.action`) covering ~120 specific business actions, with sensitivity classifications (Standard, Elevated, Sensitive, Critical) and usage metrics.

**Independent Test**: Query permission catalog filtered by module, resource, or action; verify sensitive permissions display appropriate risk classifications; confirm deletion of active permissions is blocked.

### Tests for User Story 4

- [X] T046 [P] [US4] Permission catalog validation test checking uniqueness, action validity, and sensitivity flags in `src/test/auth-rbac/permission-catalog.test.ts`

### Implementation for User Story 4

- [X] T047 [P] [US4] Define standardized permission catalog data covering Products, Warehouses, Inventory, Purchasing, Sales, POS, Finance, Reports, and Security in `src/modules/rbac/registry/permissions.catalog.ts`
- [X] T048 [US4] Create database seeder script for granular permissions in `scripts/seed-permissions.ts`
- [X] T049 [US4] Implement server functions for querying permissions and usage counts in `src/modules/rbac/api/permissions.server.ts`
- [X] T050 [P] [US4] Implement Permission Catalog browser component with module/action filters and sensitivity badges in `src/modules/rbac/components/PermissionCatalogTable.tsx`
- [X] T051 [US4] Create Permission Catalog route view in `src/routes/settings/security/permissions.tsx`

**Checkpoint**: User Story 4 complete — granular permission catalog active and accessible for role mapping.

---

## Phase 7: User Story 5 - Business & System Roles Management with Interactive Permission Matrix (Priority: P1)

**Goal**: Deliver management for 12 Business Roles and 5 System Roles, role cloning, Super Admin lockout protection, and the high-performance interactive Role Permission Matrix.

**Independent Test**: Open the Role Permission Matrix, toggle module and resource permission sets, save changes; verify explicit permission rows persist immediately; verify attempting to deactivate or delete the last Super Admin is rejected.

### Tests for User Story 5

- [X] T052 [P] [US5] Test role creation, matrix bulk expansion, role cloning, and last active Super Admin lockout protection in `src/test/auth-rbac/rbac-matrix.test.ts`

### Implementation for User Story 5

- [X] T053 [P] [US5] Define standard Business Roles (12) and System Roles (5) with initial default permission matrix data in `src/modules/rbac/registry/default-roles.ts`
- [X] T054 [US5] Create database seeder script for roles and role-permission junctions in `scripts/seed-roles-matrix.ts`
- [X] T055 [US5] Implement server functions for role CRUD, duplication, and matrix bulk updates (`getRolesServerFn`, `updateRoleMatrixServerFn`, `duplicateRoleServerFn`, `deactivateRoleServerFn`) in `src/modules/rbac/api/roles.server.ts`
- [X] T056 [P] [US5] Implement interactive Role Permission Matrix grid component with module/resource collapsing, search, and action filters in `src/modules/rbac/components/RolePermissionMatrix.tsx`
- [X] T057 [P] [US5] Implement Roles Management table component with role-type filtering and user counts in `src/modules/rbac/components/RolesManagementTable.tsx`
- [X] T058 [P] [US5] Implement Role Details view component with Overview, Permissions, and Assigned Employees tabs in `src/modules/rbac/components/RoleDetailsTabs.tsx`
- [X] T059 [US5] Create Roles Management route view in `src/routes/settings/security/roles/index.tsx`
- [X] T060 [US5] Create Role Details route view in `src/routes/settings/security/roles/$roleId.tsx`
- [X] T061 [US5] Create Role Permission Matrix route view in `src/routes/settings/security/role-matrix.tsx`

**Checkpoint**: User Story 5 complete — roles and the interactive permission matrix are fully manageable.

---

## Phase 8: User Story 6 - Assignment-Based Scoping & Multi-Role Support (Priority: P1)

**Goal**: Implement role assignments with independent operational scopes (Company, Branch, Warehouse), effective date intervals, and multi-role assignments without cross-pollination.

**Independent Test**: Assign an employee Warehouse Manager for Branch A and Auditor for Warehouse 3 in Branch B; verify manager actions are allowed in Branch A and blocked in Branch B; verify audit actions are allowed in Warehouse 3; verify expired assignments are ignored.

### Tests for User Story 6

- [X] T062 [P] [US6] Integration test for Company, Branch, and Warehouse scope evaluation, dynamic warehouse inclusion, and non-cross-pollination in `src/test/auth-rbac/scoping.test.ts`

### Implementation for User Story 6

- [X] T063 [P] [US6] Create Zod schemas for role assignment creation, scope target selection, and revocation in `src/modules/rbac/schemas/assignment.schema.ts`
- [X] T064 [US6] Implement server functions for role assignments (`createRoleAssignmentServerFn`, `revokeRoleAssignmentServerFn`, `getRoleAssignmentsServerFn`) in `src/modules/rbac/api/assignments.server.ts`
- [X] T065 [P] [US6] Implement guided Role Assignment dialog component with scope type selectors (Company/Branch/Warehouse) in `src/modules/rbac/components/RoleAssignmentDialog.tsx`
- [X] T066 [P] [US6] Implement Role Assignments management table component in `src/modules/rbac/components/RoleAssignmentsTable.tsx`
- [X] T067 [US6] Create Role Assignments route view in `src/routes/settings/security/assignments.tsx`

**Checkpoint**: User Story 6 complete — assignment-based operational scoping and multi-role assignments are active.

---

## Phase 9: User Story 7 - Individual User Permission Overrides (GRANT & DENY with Strict Precedence) (Priority: P2)

**Goal**: Implement individual user permission overrides supporting GRANT and DENY effects, enforcing the non-negotiable rule that explicit DENY strictly wins over any GRANT, with documented business justifications.

**Independent Test**: Assign a role granting product update, add an explicit DENY override on product update, verify product update is blocked; add a temporary GRANT override, verify permission is active within valid scope; verify expired overrides are ignored.

### Tests for User Story 7

- [X] T068 [P] [US7] Test override evaluation logic, DENY priority over role grants, and scope boundaries in `src/test/auth-rbac/overrides.test.ts`

### Implementation for User Story 7

- [X] T069 [P] [US7] Create Zod schemas for creating and revoking user permission overrides in `src/modules/rbac/schemas/override.schema.ts`
- [X] T070 [US7] Implement server functions for permission overrides (`createPermissionOverrideServerFn`, `revokePermissionOverrideServerFn`, `getOverridesServerFn`) in `src/modules/rbac/api/overrides.server.ts`
- [X] T071 [P] [US7] Implement User Permission Overrides table component visually highlighting DENY vs GRANT badges in `src/modules/rbac/components/PermissionOverridesTable.tsx`
- [X] T072 [P] [US7] Implement Permission Override creation dialog component with mandatory reason in `src/modules/rbac/components/PermissionOverrideDialog.tsx`
- [X] T073 [US7] Create User Permission Overrides route view in `src/routes/settings/security/overrides.tsx`
- [X] T074 [P] [US7] Implement Employee Authorization Profile inspector component explaining exact permission decision traces in `src/modules/rbac/components/AuthorizationProfileView.tsx`
- [X] T075 [US7] Create Employee Authorization Profile route view in `src/routes/settings/security/users/$userId.tsx`

**Checkpoint**: User Story 7 complete — individual user overrides and authorization diagnosis inspector are operational.

---

## Phase 10: User Story 8 - Approval Policies & Segregation of Duties (Priority: P2)

**Goal**: Deliver independent approval governance defining monetary/quantity thresholds, required approval levels, and segregation of duties (prohibiting self-approval on submitted documents).

**Independent Test**: Create an approval policy for purchase orders above \$5,000; submit a \$6,000 order; verify submitter is prevented from approving; verify an independent authorized approver within scope can approve; verify document status updates.

### Tests for User Story 8

- [X] T076 [P] [US8] Test approval policy threshold matching, segregation of duties anti-self-approval enforcement, and approval action recording in `src/test/auth-rbac/approval-policies.test.ts`

### Implementation for User Story 8

- [X] T077 [P] [US8] Create Zod schemas for approval policy creation and approval actions in `src/modules/rbac/schemas/approval.schema.ts`
- [X] T078 [US8] Implement server functions for approval policies (`getApprovalPoliciesServerFn`, `createApprovalPolicyServerFn`, `evaluateDocumentApprovalServerFn`, `recordApprovalActionServerFn`) in `src/modules/rbac/api/approval.server.ts`
- [X] T079 [P] [US8] Implement Approval Policies management table component in `src/modules/rbac/components/ApprovalPoliciesTable.tsx`
- [X] T080 [P] [US8] Implement Approval Policy creation dialog component in `src/modules/rbac/components/ApprovalPolicyDialog.tsx`
- [X] T081 [US8] Create Approval Policies route view in `src/routes/settings/security/approval-policies.tsx`

**Checkpoint**: User Story 8 complete — approval policies and segregation of duties are active.

---

## Phase 11: User Story 9 - Security Administration Dashboard & Immutable Audit Trail (Priority: P2)

**Goal**: Build the Security Administration Dashboard displaying real-time security KPIs, and an immutable Security Audit Log capturing all administrative actions with actor identity and before/after state payloads.

**Independent Test**: Perform role modifications, assignments, and overrides; inspect the Security Audit Log to verify chronological immutable event records with before/after payloads; verify attempt to modify or delete logs is blocked.

### Tests for User Story 9

- [X] T082 [P] [US9] Test security audit log event generation, search filters, and tamper-resistance in `src/test/auth-rbac/audit-log.test.ts`

### Implementation for User Story 9

- [X] T083 [US9] Implement server functions for dashboard KPIs and audit log queries (`getSecurityDashboardMetricsServerFn`, `getSecurityAuditLogsServerFn`) in `src/modules/rbac/api/dashboard.server.ts`
- [X] T084 [P] [US9] Implement Security Dashboard summary KPI cards and quick-action buttons component in `src/modules/rbac/components/SecurityDashboardCards.tsx`
- [X] T085 [P] [US9] Implement Security Audit Log data table component with structured JSON payload viewer in `src/modules/rbac/components/SecurityAuditLogTable.tsx`
- [X] T086 [US9] Create Security Administration Dashboard route view in `src/routes/settings/security/index.tsx`
- [X] T087 [US9] Create Security Audit Logs route view in `src/routes/settings/security/audit-logs.tsx`

**Checkpoint**: User Story 9 complete — security overview metrics and immutable audit trails are operational.

---

## Phase 12: User Story 10 - Dynamic Navigation Filtering & Frontend Authorization UX (Priority: P3)

**Goal**: Integrate authorization across the entire application interface, dynamically filtering `AppSidebar` menus, protecting routes with friendly access-denied fallbacks, and gating action buttons.

**Independent Test**: Log in under different roles (e.g., Cashier vs Warehouse Supervisor); verify sidebar displays only accessible modules; verify clicking unauthorized URLs triggers clean Access Denied view; verify operational buttons (Edit, Delete, Post) are gated.

### Tests for User Story 10

- [X] T088 [P] [US10] Component tests for `PermissionGate`, `ScreenGuard`, and dynamic navigation filter logic in `src/test/auth-rbac/navigation-ui.test.ts`

### Implementation for User Story 10

- [X] T089 [P] [US10] Implement client-side `useAuthorization`, `usePermission`, and `useScreenAccess` hooks in `src/modules/rbac/hooks/useAuthorization.ts`
- [X] T090 [P] [US10] Implement reusable `<PermissionGate>` and `<ScreenGuard>` UI components in `src/modules/rbac/components/PermissionGate.tsx`
- [X] T091 [US10] Implement centralized server-side authorization engine (`authorizeOperation`, `getMyAuthorization`) in `src/modules/rbac/services/authorization.server.ts`
- [X] T092 [US10] Update `AppSidebar.tsx` to dynamically query user authorization and filter navigation sections and items in `src/components/layout/AppSidebar.tsx`
- [X] T093 [US10] Update `AppNavbar.tsx` to display authenticated employee details, primary branch, and dynamic role badge in `src/components/layout/AppNavbar.tsx`
- [X] T094 [US10] Create user-friendly Access Denied fallback route view with navigation recovery in `src/routes/unauthorized.tsx`
- [X] T095 [US10] Configure Supabase Realtime channel to broadcast permission invalidation events and trigger immediate client cache invalidation in `src/modules/rbac/services/realtime-invalidation.ts`

**Checkpoint**: User Story 10 complete — application UI dynamically adapts to permissions with zero layout distortion.

---

## Phase 13: Application Module Integration & PostgreSQL RLS Hardening

**Purpose**: Protect all existing business routes, wrap critical operations with server authorization, and establish PostgreSQL RLS policies.

- [X] T096 Apply PostgreSQL RLS policies to business tables (`warehouses`, `warehouse_locations`, `branches`, `companies`, `orders`, `products`) in `prisma/migrations/20261102000002_business_rls_policies/migration.sql`
- [X] T097 [P] Add route authorization `beforeLoad` guards to Dashboard route in `src/routes/index.tsx`
- [X] T098 [P] Add route authorization `beforeLoad` guards to Inventory routes in `src/routes/inventory/index.tsx` and `src/routes/inventory/movements.tsx`
- [X] T099 [P] Add route authorization `beforeLoad` guards to Restaurant & POS routes in `src/routes/restaurant/pos.tsx`, `menu.tsx`, and `tables.tsx`
- [X] T100 [P] Add route authorization `beforeLoad` guards to Lookups master data routes in `src/routes/lookups.tsx`
- [X] T101 Wrap critical mutation operations (stock movements, orders, warehouse changes) with `authorizeOperation()` in `src/modules/inventory/api/inventory.server.ts` and `src/modules/warehouse/api/warehouse.server.ts`
- [X] T102 Implement bootstrap script for initial Super Admin creation in `scripts/bootstrap-super-admin.ts`

---

## Phase 14: Polish & Production Verification

**Purpose**: Execute end-to-end test suite, verify quickstart instructions, and certify production readiness.

- [X] T103 [P] Execute full authorization and RBAC Vitest suite verifying 100% test pass in `src/test/auth-rbac/`
- [X] T104 [P] Verify documentation integrity and quickstart workflows in `specs/003-auth-rbac-system/quickstart.md`
- [X] T105 Perform final security verification: confirm no service role keys leak into client assets and verify last Super Admin protection.

---

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    P1[Phase 1: Setup] --> P2[Phase 2: Foundational DB & RLS]
    P2 --> P3[Phase 3: US1 - Authentication MVP]
    P2 --> P4[Phase 4: US2 - Employee Linking]
    P2 --> P5[Phase 5: US3 - Modules & Screens Registry]
    P2 --> P6[Phase 6: US4 - Permission Catalog]
    P5 & P6 --> P7[Phase 7: US5 - Roles & Permission Matrix]
    P4 & P7 --> P8[Phase 8: US6 - Scoping & Assignments]
    P7 & P8 --> P9[Phase 9: US7 - User Overrides]
    P8 --> P10[Phase 10: US8 - Approval Policies]
    P7 & P8 --> P11[Phase 11: US9 - Security Dashboard & Audit]
    P3 & P7 & P8 --> P12[Phase 12: US10 - Navigation & UI UX]
    P12 --> P13[Phase 13: App Integration & RLS Hardening]
    P13 --> P14[Phase 14: Polish & Verification]
```

### Parallel Execution Opportunities

- **Phase 1 (Setup)**: T002, T003, and T004 can execute in parallel.
- **Phase 2 (Foundational)**: T008, T009, and T010 can execute in parallel once T006 completes.
- **Phase 3 (US1 Auth)**: Form components (T017, T018, T019) can execute in parallel.
- **Phase 4 (US2 Employee Linking)**: Table components (T028, T029, T030, T031) can execute in parallel.
- **Phase 7 (US5 Roles Matrix)**: Matrix grid (T056) and tables (T057, T058) can execute in parallel.
- **Phase 13 (App Integration)**: Route guard integration tasks (T097, T098, T099, T100) can execute in parallel.

---

## Implementation Strategy

### MVP Milestone (Phase 1, 2, and 3)
1. Complete Setup and Foundational database migrations and types.
2. Complete User Story 1 (Supabase Auth sign-in, session restoration, recovery, logout).
3. **Validate MVP**: Sign-in with authentic Supabase credentials, verify session persistence, test password reset.

### Incremental Feature Deliveries
1. **Increment 1 (US2)**: Employee onboarding wizard and canonical identity linking.
2. **Increment 2 (US3 & US4)**: Modules registry, screens registry, and granular permission catalog.
3. **Increment 3 (US5)**: Business roles, system roles, and interactive permission matrix.
4. **Increment 4 (US6 & US7)**: Multi-role scoping (Company/Branch/Warehouse) and individual user overrides (explicit DENY).
5. **Increment 5 (US8 & US9)**: Approval policies, anti-self-approval, security dashboard, and immutable audit logs.
6. **Increment 6 (US10 & App Integration)**: Dynamic sidebar navigation, route guards, button gating, and PostgreSQL RLS policies.

