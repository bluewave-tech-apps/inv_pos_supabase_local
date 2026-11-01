# Data Model: Authentication, RBAC & Authorization Management System
**Branch**: `003-auth-rbac-system` | **Date**: 2026-11-02

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    AUTH_USERS ||--o| EMPLOYEES : "links 1:1 via auth_user_id"
    COMPANIES ||--o{ EMPLOYEES : "employs"
    BRANCHES ||--o{ EMPLOYEES : "primary branch"
    DEPARTMENTS ||--o{ EMPLOYEES : "department"
    
    MODULES ||--o{ SCREENS : "contains"
    MODULES ||--o{ PERMISSIONS : "groups"
    
    ROLES ||--o{ ROLE_PERMISSIONS : "defines"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "assigned to"
    
    EMPLOYEES ||--o{ EMPLOYEE_ROLE_ASSIGNMENTS : "receives"
    ROLES ||--o{ EMPLOYEE_ROLE_ASSIGNMENTS : "assigned as"
    EMPLOYEE_ROLE_ASSIGNMENTS ||--o{ ASSIGNMENT_SCOPES : "scoped to"
    BRANCHES ||--o{ ASSIGNMENT_SCOPES : "target branch"
    WAREHOUSES ||--o{ ASSIGNMENT_SCOPES : "target warehouse"
    
    EMPLOYEES ||--o{ USER_PERMISSION_OVERRIDES : "overrides"
    PERMISSIONS ||--o{ USER_PERMISSION_OVERRIDES : "overridden perm"
    
    APPROVAL_POLICIES ||--o{ APPROVAL_ACTIONS : "triggers"
    EMPLOYEES ||--o{ APPROVAL_ACTIONS : "acts as approver"
    
    EMPLOYEES ||--o{ SECURITY_AUDIT_LOGS : "acted upon / acted by"
```

---

## 2. Detailed Data Dictionary

### 2.1 `employees` (Corporate Staff Profiles)
Represents enterprise staff members. Can exist in Draft/Invited state before linking to Supabase Auth.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `BigInt` | PK, Autoincrement | Unique internal employee identifier. |
| `auth_user_id` | `UUID` | Nullable, Unique, FK -> `auth.users(id)` | Canonical link to Supabase Auth user identity. |
| `employee_number` | `VarChar(50)` | Unique, Not Null | Unique company employee badge / staff code. |
| `first_name` | `VarChar(100)` | Not Null | Given name. |
| `last_name` | `VarChar(100)` | Not Null | Family name. |
| `email` | `VarChar(150)` | Unique, Not Null | Official corporate email for invites and notifications. |
| `phone` | `VarChar(30)` | Nullable | Primary contact phone number. |
| `job_title` | `VarChar(100)` | Nullable | Official employment position title. |
| `department_id` | `BigInt` | Nullable, FK -> `departments(id)` | Assigned organizational department. |
| `primary_branch_id` | `BigInt` | Not Null, FK -> `branches(id)` | Home/reporting operational branch. |
| `status` | `VarChar(30)` | Not Null, Default `DRAFT` | `DRAFT`, `INVITED`, `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`. |
| `invited_at` | `Timestamptz(6)` | Nullable | Timestamp when invitation was dispatched. |
| `joined_at` | `Timestamptz(6)` | Nullable | Timestamp when invitation was accepted. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Audit creation timestamp. |
| `updated_at` | `Timestamptz(6)` | Not Null, Default `now()` | Audit modification timestamp. |

---

### 2.2 `modules` (Modules Registry)
Authoritative catalog of all functional business modules in the application.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `SmallInt` | PK, Autoincrement | Small integer module identifier. |
| `key` | `VarChar(50)` | Unique, Not Null | Unique module identifier key (e.g., `inventory`, `pos`, `security`). |
| `name` | `VarChar(100)` | Not Null | Human-readable title for menus and administration. |
| `description` | `Text` | Nullable | Functional domain summary. |
| `icon` | `VarChar(50)` | Nullable | Lucide icon identifier name. |
| `route_prefix` | `VarChar(100)` | Nullable | Base URL prefix (e.g., `/inventory`, `/lookups`). |
| `display_order` | `SmallInt` | Not Null, Default `0` | Order of presentation in navigation. |
| `is_active` | `Boolean` | Not Null, Default `true` | Module operational toggle. |
| `is_nav_visible` | `Boolean` | Not Null, Default `true` | Visibility flag for sidebar navigation. |
| `parent_module_id` | `SmallInt` | Nullable, FK -> `modules(id)` | Optional parent module for sub-grouping. |

---

### 2.3 `screens` (Screens Registry)
Authoritative registry of individual screens and views with mandatory access permissions.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `Int` | PK, Autoincrement | Unique screen identifier. |
| `module_id` | `SmallInt` | Not Null, FK -> `modules(id)` | Associated parent module. |
| `key` | `VarChar(100)` | Unique, Not Null | Unique screen key (e.g., `inventory.balances`, `pos.terminal`). |
| `name` | `VarChar(150)` | Not Null | Screen title. |
| `description` | `Text` | Nullable | Functional explanation of the screen. |
| `route_path` | `VarChar(200)` | Not Null | Exact TanStack Router path pattern. |
| `required_permission_key` | `VarChar(100)` | Not Null | Mandatory permission key required to access the screen. |
| `parent_screen_id` | `Int` | Nullable, FK -> `screens(id)` | Parent screen for nested views and breadcrumbs. |
| `display_order` | `SmallInt` | Not Null, Default `0` | Presentation order within module. |
| `is_active` | `Boolean` | Not Null, Default `true` | Screen operational status. |
| `is_nav_visible` | `Boolean` | Not Null, Default `true` | Visibility in sidebar navigation. |

---

### 2.4 `permissions` (Granular Permission Catalog)
Standardized permission definitions adhering strictly to `module.resource.action`.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, Default `uuid_generate_v4()` | Unique permission UUID. |
| `key` | `VarChar(100)` | Unique, Not Null | Standardized permission string (e.g., `products.product.create`). |
| `module_id` | `SmallInt` | Not Null, FK -> `modules(id)` | Originating business module. |
| `resource` | `VarChar(60)` | Not Null | Specific business entity (e.g., `product`, `adjustment`, `session`). |
| `action` | `VarChar(40)` | Not Null | Action verb (e.g., `view`, `create`, `approve`, `post`, `void`). |
| `display_name` | `VarChar(150)` | Not Null | Human-readable action label. |
| `description` | `Text` | Nullable | Detailed scope and business impact of the permission. |
| `sensitivity` | `VarChar(30)` | Not Null, Default `STANDARD` | `STANDARD`, `ELEVATED`, `SENSITIVE`, `CRITICAL`. |
| `is_active` | `Boolean` | Not Null, Default `true` | Operational toggle. |

---

### 2.5 `roles` (Business & System Roles)
Functional roles bundling permissions.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, Default `uuid_generate_v4()` | Unique role UUID. |
| `key` | `VarChar(60)` | Unique, Not Null | Unique programmatic role key (e.g., `cashier`, `super_admin`). |
| `name` | `VarChar(100)` | Not Null | Display role name. |
| `description` | `Text` | Nullable | Summary of responsibilities. |
| `role_type` | `VarChar(20)` | Not Null, Default `BUSINESS` | `BUSINESS` or `SYSTEM`. |
| `is_system_protected` | `Boolean` | Not Null, Default `false` | If true, protected from deletion or arbitrary mutation. |
| `is_active` | `Boolean` | Not Null, Default `true` | Role operational status. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Created timestamp. |
| `updated_at` | `Timestamptz(6)` | Not Null, Default `now()` | Updated timestamp. |

---

### 2.6 `role_permissions` (Role-to-Permission Mapping)
Relational junction establishing the permissions granted by each role.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `role_id` | `UUID` | PK (composite), FK -> `roles(id)` | Target role. |
| `permission_id` | `UUID` | PK (composite), FK -> `permissions(id)` | Granted permission. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Timestamp when mapped. |

---

### 2.7 `employee_role_assignments` (Scoped Role Assignments)
Associates a role with an employee under an independent operational scope and time interval.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, Default `uuid_generate_v4()` | Unique assignment UUID. |
| `employee_id` | `BigInt` | Not Null, FK -> `employees(id)` | Target employee. |
| `role_id` | `UUID` | Not Null, FK -> `roles(id)` | Assigned role. |
| `scope_type` | `VarChar(20)` | Not Null | `COMPANY`, `BRANCH`, `WAREHOUSE`. |
| `effective_from` | `Timestamptz(6)` | Not Null, Default `now()` | Date from which assignment is active. |
| `effective_to` | `Timestamptz(6)` | Nullable | Optional expiration date. |
| `status` | `VarChar(20)` | Not Null, Default `ACTIVE` | `ACTIVE`, `EXPIRED`, `REVOKED`. |
| `assigned_by_id` | `BigInt` | Nullable, FK -> `employees(id)` | Administrator who created assignment. |
| `assignment_reason` | `Text` | Nullable | Business justification. |
| `revoked_by_id` | `BigInt` | Nullable, FK -> `employees(id)` | Administrator who revoked assignment. |
| `revocation_reason` | `Text` | Nullable | Justification for revocation. |
| `revoked_at` | `Timestamptz(6)` | Nullable | Revocation timestamp. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Creation timestamp. |
| `updated_at` | `Timestamptz(6)` | Not Null, Default `now()` | Update timestamp. |

---

### 2.8 `assignment_scopes` (Multi-Entity Scope Targets)
Junction table specifying explicit target branches or warehouses for non-company assignments.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `BigInt` | PK, Autoincrement | Unique target record ID. |
| `assignment_id` | `UUID` | Not Null, FK -> `employee_role_assignments(id)` | Parent role assignment. |
| `scope_type` | `VarChar(20)` | Not Null | `BRANCH` or `WAREHOUSE`. |
| `branch_id` | `BigInt` | Nullable, FK -> `branches(id)` | Target branch when scope is branch-level. |
| `warehouse_id` | `BigInt` | Nullable, FK -> `warehouses(id)` | Target warehouse when scope is warehouse-level. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Timestamp. |

---

### 2.9 `user_permission_overrides` (Individual GRANT / DENY Overrides)
Direct employee permission overrides that supersede role grants.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, Default `uuid_generate_v4()` | Unique override UUID. |
| `employee_id` | `BigInt` | Not Null, FK -> `employees(id)` | Target employee. |
| `permission_id` | `UUID` | Not Null, FK -> `permissions(id)` | Overridden permission. |
| `effect` | `VarChar(10)` | Not Null | `GRANT` or `DENY` (DENY strictly wins). |
| `scope_type` | `VarChar(20)` | Nullable | Optional scope restriction (`COMPANY`, `BRANCH`, `WAREHOUSE`). |
| `branch_id` | `BigInt` | Nullable, FK -> `branches(id)` | Optional branch scope target. |
| `warehouse_id` | `BigInt` | Nullable, FK -> `warehouses(id)` | Optional warehouse scope target. |
| `effective_from` | `Timestamptz(6)` | Not Null, Default `now()` | Start date interval. |
| `effective_to` | `Timestamptz(6)` | Nullable | Optional end date interval. |
| `status` | `VarChar(20)` | Not Null, Default `ACTIVE` | `ACTIVE`, `EXPIRED`, `REVOKED`. |
| `reason` | `Text` | Not Null | Mandatory administrative justification. |
| `created_by_id` | `BigInt` | Not Null, FK -> `employees(id)` | Administrator granting/denying override. |
| `revoked_by_id` | `BigInt` | Nullable, FK -> `employees(id)` | Administrator revoking override. |
| `revocation_reason` | `Text` | Nullable | Revocation justification. |
| `revoked_at` | `Timestamptz(6)` | Nullable | Revocation timestamp. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Creation timestamp. |

---

### 2.10 `approval_policies` (Transaction Approval Rules)
Defines document conditions requiring explicit approval before final posting or execution.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, Default `uuid_generate_v4()` | Policy identifier. |
| `document_type` | `VarChar(60)` | Not Null | `PURCHASE_ORDER`, `STOCK_ADJUSTMENT`, `TRANSFER`, `SALES_RETURN`, etc. |
| `name` | `VarChar(150)` | Not Null | Descriptive policy title. |
| `description` | `Text` | Nullable | Policy explanation. |
| `min_amount` | `Decimal(18,2)` | Nullable | Minimum monetary threshold. |
| `max_amount` | `Decimal(18,2)` | Nullable | Maximum monetary threshold. |
| `min_quantity` | `Decimal(18,3)` | Nullable | Minimum item quantity threshold. |
| `max_quantity` | `Decimal(18,3)` | Nullable | Maximum item quantity threshold. |
| `branch_id` | `BigInt` | Nullable, FK -> `branches(id)` | Optional branch filter. |
| `warehouse_id` | `BigInt` | Nullable, FK -> `warehouses(id)` | Optional warehouse filter. |
| `approval_level` | `SmallInt` | Not Null, Default `1` | Sequential approval level (1, 2, 3). |
| `required_permission_key` | `VarChar(100)` | Not Null | Permission key required by the approver. |
| `allow_self_approval` | `Boolean` | Not Null, Default `false` | Segregation of duties anti-self-approval rule. |
| `is_active` | `Boolean` | Not Null, Default `true` | Operational status. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Creation timestamp. |
| `updated_at` | `Timestamptz(6)` | Not Null, Default `now()` | Modification timestamp. |

---

### 2.11 `approval_actions` (Approval Audit Trail)
Chronological record of approval decisions on business documents.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | PK, Default `uuid_generate_v4()` | Action identifier. |
| `policy_id` | `UUID` | Nullable, FK -> `approval_policies(id)` | Triggered policy reference. |
| `document_type` | `VarChar(60)` | Not Null | Target document type. |
| `document_id` | `VarChar(100)` | Not Null | Target document identifier. |
| `approver_employee_id` | `BigInt` | Not Null, FK -> `employees(id)` | Employee executing approval/rejection. |
| `action` | `VarChar(30)` | Not Null | `APPROVED`, `REJECTED`, `CANCELLED`. |
| `approval_level` | `SmallInt` | Not Null, Default `1` | Approval sequence tier. |
| `comments` | `Text` | Nullable | Approver notes or rejection rationale. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Execution timestamp. |

---

### 2.12 `security_audit_logs` (Immutable Security Audit Trail)
Tamper-proof record of all administrative security events and access modifications.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `BigInt` | PK, Autoincrement | Sequential log ID. |
| `actor_auth_id` | `UUID` | Nullable, FK -> `auth.users(id)` | Authenticated identity performing action. |
| `actor_employee_id` | `BigInt` | Nullable, FK -> `employees(id)` | Employee profile performing action. |
| `event_type` | `VarChar(80)` | Not Null | `ROLE_CREATED`, `ROLE_ASSIGNED`, `OVERRIDE_APPLIED`, `EMPLOYEE_INVITED`, etc. |
| `target_entity_type` | `VarChar(80)` | Not Null | `ROLE`, `ASSIGNMENT`, `OVERRIDE`, `EMPLOYEE`, `POLICY`. |
| `target_entity_id` | `VarChar(100)` | Not Null | Target identifier. |
| `target_employee_id` | `BigInt` | Nullable, FK -> `employees(id)` | Affected employee (if applicable). |
| `old_values` | `JsonB` | Nullable | State payload before change. |
| `new_values` | `JsonB` | Nullable | State payload after change. |
| `reason` | `Text` | Nullable | Documented administrative justification. |
| `ip_address` | `VarChar(45)` | Nullable | Client IP address. |
| `user_agent` | `Text` | Nullable | Client device / browser user-agent. |
| `created_at` | `Timestamptz(6)` | Not Null, Default `now()` | Event occurrence timestamp. |

---

## 3. Core Database Constraints & Indexes

1. **Foreign Key Integrity**:
   - `employees.auth_user_id` -> `auth.users(id)` ON DELETE SET NULL.
   - `employees.primary_branch_id` -> `branches(id)` ON DELETE RESTRICT.
   - `role_permissions.role_id` -> `roles(id)` ON DELETE CASCADE.
   - `role_permissions.permission_id` -> `permissions(id)` ON DELETE RESTRICT.
   - `employee_role_assignments.employee_id` -> `employees(id)` ON DELETE RESTRICT.
   - `employee_role_assignments.role_id` -> `roles(id)` ON DELETE RESTRICT.
2. **High-Performance Authorization Indexes**:
   - `employees(auth_user_id)` UNIQUE WHERE `auth_user_id IS NOT NULL`.
   - `employees(email)` UNIQUE.
   - `employees(status, primary_branch_id)`.
   - `employee_role_assignments(employee_id, status, effective_from, effective_to)`.
   - `assignment_scopes(assignment_id, scope_type, branch_id, warehouse_id)`.
   - `user_permission_overrides(employee_id, permission_id, status)`.
   - `security_audit_logs(actor_employee_id, event_type, created_at DESC)`.
   - `security_audit_logs(target_employee_id, created_at DESC)`.

