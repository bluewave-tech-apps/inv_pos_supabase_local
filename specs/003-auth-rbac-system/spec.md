# Feature Specification: Complete Authentication, RBAC & Authorization Management System

**Feature Branch**: `003-auth-rbac-system`  
**Created**: 2026-11-02  
**Status**: Draft  
**Input**: User description: "Complete Authentication, RBAC & Authorization Management System — Inventory & POS Application"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Secure Identity Authentication, Session Lifecycle & Recovery (Priority: P1)

As an enterprise employee or operations staff member, I need a secure, reliable sign-in portal to access the Inventory & POS application with my credentials, maintain an authenticated session while working, securely recover my password if forgotten, and cleanly terminate my session upon sign-out, so that corporate data and business transactions remain protected against unauthorized access.

**Why this priority**: Authentication is the foundational gatekeeper for the entire application. Without verified identity authentication and session management, no employee can access their daily work and no business operations can be securely attributed.

**Independent Test**: Can be fully tested by submitting valid employee credentials on the login screen, verifying redirection to the intended application dashboard, testing session restoration across page reloads, initiating password recovery with safe feedback, completing password reset through a verified session, and verifying that sign-out cleanly clears active session tokens and restricts access to protected screens.

**Acceptance Scenarios**:

1. **Given** an active employee with verified login credentials, **When** they submit valid email and password on the login screen, **Then** the system authenticates the user, establishes a secure session, and redirects them to their intended destination or the main application dashboard.
2. **Given** a user attempting to sign in with invalid credentials or an unverified email, **When** they submit the login form, **Then** the system denies access and presents a clear, secure error message without exposing whether the email exists in the system.
3. **Given** an employee who has forgotten their password, **When** they submit their email on the forgot-password screen, **Then** the system accepts the request, dispatches a password recovery email, and provides a safe confirmation notice.
4. **Given** an employee opening a valid password recovery link, **When** they provide a new password complying with security complexity policies, **Then** the system updates their password, terminates previous recovery sessions, and confirms successful password change.
5. **Given** an authenticated user in an active session, **When** they click "Sign Out", **Then** the system immediately terminates the session, resets local authorization state, and redirects the user to the login portal, preventing subsequent back-navigation into protected screens.
6. **Given** an authenticated employee whose corporate profile is deactivated or suspended by an administrator, **When** they attempt any subsequent operation, **Then** the system immediately blocks the request and redirects them to an account-disabled notice.

---

### User Story 2 - Employee Profile Linking & Controlled Onboarding / Invitation Workflow (Priority: P1)

As an HR or Operations Administrator, I need a guided workflow to register new employees, configure their department and branch assignments, and send secure account invitations so that user accounts are created and linked to employee records, while strictly prohibiting unverified or public signups from obtaining business access.

**Why this priority**: Business operations require that every system action is bound to a verified employee profile with clear employment status. Preventing unprivileged public signups from gaining unauthorized access is essential for enterprise security.

**Independent Test**: Can be fully tested by creating an employee record in draft status, triggering an invitation email, accepting the invitation as the new employee, establishing initial credentials, verifying the identity is securely linked to the employee profile, and confirming that unlinked public signups receive zero operational permissions.

**Acceptance Scenarios**:

1. **Given** an authorized administrator, **When** they initiate the "Invite Employee" workflow and provide full name, official email, department, job title, and primary branch, **Then** the system creates the employee profile in an invited state and dispatches an onboarding invitation.
2. **Given** an invited candidate opening their invitation link, **When** they accept the invitation and establish their account password, **Then** the system links their authenticated identity to their employee profile and transitions account status to active.
3. **Given** a public user registering an account independently (if public registration is enabled), **When** they successfully verify their email and sign in, **Then** the system assigns zero business roles or permissions, quarantines the account, and displays a pending administrative approval notice until linked by an administrator.
4. **Given** an active employee profile, **When** an administrator updates their primary branch or contact information, **Then** the link between the authenticated identity and the employee profile remains unbroken.
5. **Given** an administrator managing employees, **When** they view an employee's details, **Then** the interface clearly displays their linked authentication status, invitation state, assigned branch, and current operational standing (Active, Suspended, Deactivated).

---

### User Story 3 - Centralized Modules & Screens Registry (Priority: P1)

As a Security Administrator, I need a centralized catalog of all application business modules and screens with clear descriptions, route paths, and mandatory access permissions, so that navigation menus, route protection, and permission assignments derive from an authoritative source of truth.

**Why this priority**: Fragmented or hardcoded screen definitions create security vulnerabilities, broken navigation states, and inconsistent permission enforcement. A centralized registry guarantees that every protected screen has an explicit access requirement.

**Independent Test**: Can be fully tested by reviewing the Modules and Screens registry screens in the Security administration portal, verifying that all 19 primary business modules and their associated screens are registered, confirming each screen maps to an explicit access permission, and validating that navigation menus dynamically adapt to the registry.

**Acceptance Scenarios**:

1. **Given** a Security Administrator accessing the Modules Management portal, **When** the page renders, **Then** all 19 standard enterprise modules (Dashboard, Organization, Lookups, Employees, Products, Suppliers, Purchasing, Warehouses, Inventory, Transfers, Sales, POS, Customers, Returns, Finance, Reports, Settings, Security, Audit) are displayed with their operational status and screen counts.
2. **Given** an administrator reviewing the Screens Management screen, **When** filtering by a specific module (e.g., "Warehouses"), **Then** all screens belonging to that module appear with their display names, route paths, active statuses, and required screen access permissions (e.g., `warehouses.warehouse.view`).
3. **Given** an attempt to register or update a screen without specifying an associated module or required access permission, **When** the administrator submits the screen form, **Then** the system rejects the entry with mandatory field validation errors.
4. **Given** an administrator toggling the active status or navigation visibility of a module or screen, **When** changes are saved, **Then** the change is immediately reflected in the system navigation hierarchy without requiring code redeployment.

---

### User Story 4 - Granular Permission Catalog & Standard Action Management (Priority: P1)

As a Security Administrator, I need a standardized permission catalog utilizing the `module.resource.action` naming convention, so that access to specific resources and business actions can be granted, audited, and restricted with complete clarity.

**Why this priority**: High-level roles alone cannot satisfy enterprise security requirements. Granular permissions allow distinguishing between view access, creation, modifications, posting, approvals, and deletions across sensitive business resources.

**Independent Test**: Can be fully tested by navigating through the Permission Catalog in the Security portal, searching by module, resource, or action, inspecting sensitive permission classifications, and verifying that standard business actions (such as create, update, delete, approve, post, void, export) are accurately cataloged.

**Acceptance Scenarios**:

1. **Given** the Permission Catalog screen, **When** viewed by a Security Administrator, **Then** permissions are categorized by module and resource, clearly displaying permission key, title, action type, and sensitivity classification.
2. **Given** an administrator searching for approval permissions, **When** filtering by action "approve", **Then** the list displays all approval permissions across Purchasing, Inventory Adjustments, Transfers, Sales Invoices, and Returns.
3. **Given** an administrator inspecting a sensitive permission (e.g., `pos.price.override` or `inventory.adjustment.post`), **When** viewing the permission details, **Then** the system highlights its high-sensitivity rating and displays its current role usage count.
4. **Given** an existing permission referenced by active roles or user overrides, **When** an administrator attempts to delete the permission, **Then** the system prohibits deletion and preserves relational integrity.

---

### User Story 5 - Business & System Roles Management with Interactive Permission Matrix (Priority: P1)

As a Security Administrator, I need to configure Business Roles (e.g., Branch Manager, Cashier, Store Keeper) and System Roles (e.g., Security Admin, Auditor) using an interactive Role Permission Matrix, so that enterprise responsibilities can be systematically mapped to granular permissions and adjusted as business processes evolve.

**Why this priority**: Roles bundle permissions into cohesive functional profiles. Without a visual permission matrix, managing hundreds of permissions across multiple roles is error-prone, opaque, and difficult to audit.

**Independent Test**: Can be fully tested by creating a custom business role, opening the interactive Role Permission Matrix, toggling permission sets by module and resource, saving the configuration, and verifying that effective permissions reflect immediately for all employees assigned that role.

**Acceptance Scenarios**:

1. **Given** the Roles Management screen, **When** an administrator reviews roles, **Then** roles are cleanly partitioned into Business Roles and System Roles, displaying assigned user counts and permission totals for each role.
2. **Given** the interactive Role Permission Matrix, **When** an administrator expands a module (e.g., "Products"), **Then** they see a matrix grid with permissions as rows and roles as columns, with clear checkboxes indicating granted permissions.
3. **Given** an administrator using the matrix, **When** they click "Select All" for a resource (e.g., `products.product`), **Then** all valid actions for that resource are selected for the target role without granting unintended wildcard access.
4. **Given** an administrator modifying role permissions, **When** they click "Save Changes", **Then** the system validates the modifications, writes an audit record, and makes the updated permissions effective immediately for all assigned users.
5. **Given** a protected System Role (such as the default Super Admin role), **When** an administrator attempts to delete the role or revoke its last active administrative assignment, **Then** the system strictly blocks the operation to prevent lockout.

---

### User Story 6 - Assignment-Based Scoping (Company, Branch, Warehouse) & Multi-Role Support (Priority: P1)

As an Operations Executive or Branch Director, I need to assign roles to employees with independent operational scopes (Company-wide, specific Branch, or specific Warehouse), and support multiple concurrent roles per employee without cross-pollinating permissions across scopes, so that staff have access strictly within their physical facilities and areas of responsibility.

**Why this priority**: In a multi-branch and multi-warehouse enterprise, permissions are meaningless without geographical and physical boundaries. A Warehouse Manager at Branch A must never be able to approve transfers or adjust stock in Branch B.

**Independent Test**: Can be fully tested by assigning an employee "Warehouse Manager" scoped to Branch A and "Inventory Auditor" scoped to Warehouse 3 in Branch B, verifying that the user can execute managerial actions exclusively in Branch A, read-only audit actions exclusively in Warehouse 3, and is blocked from managerial actions in Branch B.

**Acceptance Scenarios**:

1. **Given** an administrator assigning a role to an employee, **When** they configure the assignment, **Then** they specify the Role, Scope Type (Company, Branch, Warehouse), Target Scope entities (specific branch or warehouse selections), and optional effective start/end dates.
2. **Given** an employee with a Branch-scoped role assignment, **When** they access resources within that branch or its assigned warehouses, **Then** the system allows access for the permissions granted by that specific role.
3. **Given** an employee with multiple role assignments (e.g., Role 1 for Branch X and Role 2 for Branch Y), **When** performing an operation in Branch Y, **Then** the system evaluates permissions strictly under the Role 2 assignment and does not allow Role 1 permissions to apply in Branch Y.
4. **Given** a role assignment with an expiration date in the past, **When** the employee attempts an operation under that role, **Then** the system recognizes the assignment as expired and denies access.
5. **Given** an administrator revoking a role assignment, **When** the revocation is confirmed with a recorded reason, **Then** the assignment status transitions to Revoked and access is immediately discontinued.

---

### User Story 7 - Individual User Permission Overrides (GRANT & DENY with Strict Precedence) (Priority: P2)

As a Security Administrator, I need the ability to grant or deny specific individual permissions to an employee regardless of their assigned roles, with an explicit rule that DENY always supersedes any GRANT, so that temporary privileges or critical access restrictions can be enforced with surgical precision.

**Why this priority**: Real business environments encounter exceptions, such as temporarily disqualifying an employee under investigation from posting adjustments, or granting a senior cashier temporary access to apply manager discounts without modifying the entire cashier role.

**Independent Test**: Can be fully tested by identifying an employee whose role grants "Create Product", adding an explicit DENY override on "Create Product", verifying that the employee is immediately prevented from creating products, and then revoking the override to restore role-based access.

**Acceptance Scenarios**:

1. **Given** an employee whose assigned role includes a permission, **When** an administrator adds an explicit DENY override for that permission with a mandatory reason, **Then** the system saves the override, and the employee is immediately blocked from executing that action.
2. **Given** an employee whose assigned role lacks a permission, **When** an administrator adds a GRANT override for that permission, **Then** the employee is allowed to perform that action, strictly bounded by their valid organizational branch or warehouse scope.
3. **Given** a conflict between a role-based GRANT and an individual user DENY override, **When** the authorization engine evaluates the permission, **Then** the explicit DENY always prevails and access is denied.
4. **Given** an administrator viewing an employee's Authorization Profile, **When** the profile loads, **Then** it clearly lists all active GRANT and DENY overrides, their expiration dates, their business reasons, and the administrator who created them.
5. **Given** a temporary override whose end date has passed, **When** evaluating the user's permissions, **Then** the expired override is ignored and the system falls back to standard role evaluation.

---

### User Story 8 - Approval Policies & Segregation of Duties (Priority: P2)

As a Financial Controller or Compliance Manager, I need to define business approval policies separate from general role permissions (based on document type, monetary value, warehouse, and approval levels) and enforce segregation of duties so that high-risk transactions require designated approvals and users cannot approve their own submissions.

**Why this priority**: General permissions determine who can create or view transactions, but business governance requires rules for who can approve what (e.g., purchases over \$5,000 require GM approval; employees cannot approve their own stock adjustments).

**Independent Test**: Can be fully tested by creating an approval policy requiring manager approval for stock adjustments over \$1,000, creating an adjustment exceeding the threshold, verifying that the creator cannot approve their own submission, and confirming that an authorized manager with appropriate scope can successfully approve the transaction.

**Acceptance Scenarios**:

1. **Given** an administrator configuring Approval Policies, **When** they define a policy for Purchase Orders, **Then** they can specify transaction type, monetary threshold ranges, source/destination branches, required approval levels, and required approver permissions.
2. **Given** a business document submitted by an employee, **When** the document attributes trigger an active approval policy, **Then** the document transitions to "Pending Approval" and notifies eligible approvers within that scope.
3. **Given** a document awaiting approval, **When** the user who originally created or submitted the document attempts to execute the approval action, **Then** the system detects self-approval violation, blocks the operation, and prompts for an independent approver.
4. **Given** an approver possessing the required approval permission and valid branch scope, **When** they review and approve the document, **Then** the system updates the document status to Approved and logs an approval audit record.

---

### User Story 9 - Security Administration Dashboard & Immutable Audit Trail (Priority: P2)

As an IT Security Auditor or Compliance Officer, I need a comprehensive Security Dashboard displaying security health metrics, and an immutable Security Audit Log capturing all authentication events, role changes, assignments, and authorization denials, so that compliance, security posture, and historical accountability can be verified at any time.

**Why this priority**: Enterprise software must satisfy stringent auditing standards. Security administrators need visibility into active privileges, pending invitations, and historical privilege modifications to detect anomalies and satisfy compliance mandates.

**Independent Test**: Can be fully tested by accessing the Security Dashboard, reviewing aggregate security KPIs (total employees, active assignments, pending invites, overrides), performing role and assignment modifications, and verifying that the Security Audit Log displays immutable event records complete with actor identity, timestamp, target entity, and before/after states.

**Acceptance Scenarios**:

1. **Given** an authorized administrator accessing the Security Dashboard, **When** the screen renders, **Then** it displays summary metrics (total employees, active assignments, active overrides, pending invitations, expiring assignments) and quick links to core security workflows.
2. **Given** any administrative security action (creating a role, altering permissions, assigning a role, creating a user override, deactivating an employee), **When** the action completes, **Then** the system immediately appends an immutable audit log entry detailing actor, action, target entity, timestamp, and change payload.
3. **Given** an auditor reviewing the Security Audit Log, **When** filtering by actor, action type, date interval, or target employee, **Then** the log presents matching historical records with expandable detail views.
4. **Given** any user or standard administrator accessing the audit log, **When** attempting to edit or delete historical audit entries, **Then** the system strictly prohibits the action, ensuring the audit trail remains tamper-proof.

---

### User Story 10 - Dynamic Navigation Filtering & Frontend Authorization UX (Priority: P3)

As an end user (such as a Cashier, Store Keeper, or Sales Representative), I need the application sidebar navigation, screens, and action buttons to dynamically adapt to my effective permissions and assignment scope, hiding inaccessible modules and disabling unauthorized actions with clear explanations, so that I have a clean, focused, and intuitive user experience.

**Why this priority**: Showing inaccessible menus and broken buttons creates confusion, increases support tickets, and frustrates staff. Clean, permission-aware UI provides clear visual cues while the backend maintains security enforcement.

**Independent Test**: Can be fully tested by signing in under different employee accounts (e.g., Cashier vs Warehouse Supervisor), verifying that the sidebar displays only modules containing accessible screens, verifying that clicking unauthorized links triggers friendly access-denied feedback, and verifying that buttons for unauthorized actions are appropriately hidden or disabled.

**Acceptance Scenarios**:

1. **Given** an authenticated employee with Cashier permissions, **When** they view the application layout, **Then** the sidebar displays POS and customer lookup screens, while suppressing inaccessible modules like Warehouses, Purchasing, and Security.
2. **Given** a user navigating directly via URL to a screen they lack permission to view (e.g., `/settings/security`), **When** the route attempts to render, **Then** the system halts page rendering and displays a user-friendly Access Denied notice with return navigation.
3. **Given** a user viewing an accessible detail screen (e.g., Product Details), **When** they possess permission to view but lack permission to edit or delete, **Then** the action buttons for editing and deletion are suppressed or disabled with informational tooltips.
4. **Given** an administrator who updates an employee's permissions while their browser is open, **When** the employee performs their next action or navigates, **Then** the UI updates its navigation and button states to reflect the updated permissions without requiring a hard browser refresh.

---

### Edge Cases

- **Immediate Revocation under Active Sessions**: What happens when an administrator revokes an employee's role assignment or adds a DENY override while the employee is actively using the application? All subsequent server requests and data mutations must re-evaluate effective permissions immediately against the database and reject unauthorized operations, regardless of cached frontend state or active JWT expiration windows.
- **Last Active Super Admin Protection**: What happens when an administrator attempts to delete the Super Admin role, deactive the only active Super Admin employee, or revoke their role assignment? The system must detect that this would eliminate all administrative access, reject the operation, and display an explicit protection error.
- **Multi-Scope Isolation in Inter-Branch Transfers**: What happens when a warehouse operator attempts to create or dispatch an inventory transfer between Warehouse A (Branch 1) and Warehouse B (Branch 2)? The authorization engine must verify that the user possesses valid operational scope for the source warehouse to dispatch, and valid scope for the destination warehouse to receive, preventing unauthorized cross-branch asset diversion.
- **Warehouse Reassignment Between Branches**: What happens when a physical warehouse is reassigned from Branch A to Branch B in master data? Any role assignment scoped dynamically to Branch A must immediately lose access to that warehouse, while role assignments scoped to Branch B automatically inherit management scope over it.
- **Unlinked Auth Identity / Public Signup Isolation**: What happens when a user creates an account via public registration or an external identity provider without an administrator-linked employee record? The system must evaluate the user as having zero business roles, deny all business screen access, and display an unlinked account holding state.
- **Self-Privilege Escalation Prevention**: What happens when an administrator with role assignment privileges attempts to grant additional roles, expand assignment scopes, or create GRANT overrides for their own account? The system must prohibit self-privilege escalation unless explicitly permitted by a higher-tier administrative policy.
- **Stale UI State vs Server Boundary (Fail Closed)**: What happens if an employee's browser displays an enabled action button due to an offline state or delayed notification after their permission was revoked? When the user clicks the button, the server-side operation independently validates authorization, rejects the request with an access-denied error, and updates the client state.
- **Circular or Conflicting Scope Hierarchy**: What happens when an employee has a Company-wide assignment for a role with limited permissions (e.g., Viewer) and a Branch-specific assignment for a role with elevated permissions (e.g., Manager)? The elevated permissions apply strictly within that specific branch; they do not elevate the user's privileges across the rest of the company.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Core Identity & Authentication
- **FR-001**: System MUST utilize a single centralized identity provider for authentication and password management.
- **FR-002**: System MUST use the unique user identity identifier (`auth.users.id`) as the canonical identity anchor across all authentication and security records.
- **FR-003**: System MUST provide a secure Login portal accepting email and password credentials, with support for session persistence, show/hide password toggling, and input validation.
- **FR-004**: System MUST handle invalid credentials, disabled accounts, and unverified emails with secure, non-enumerating error messages.
- **FR-005**: System MUST provide a Forgot Password workflow that sends password reset links without disclosing whether an email address exists in the system.
- **FR-006**: System MUST provide a Reset Password screen that validates the recovery session, enforces password complexity rules, and safely updates credentials.
- **FR-007**: System MUST provide an Email Verification screen handling verification links, status indicators, and link resending.
- **FR-008**: System MUST provide a secure Sign Out action that terminates active sessions, resets local authorization state, and redirects to the login screen.
- **FR-009**: System MUST enforce a strict registration policy where public registration (if enabled) NEVER automatically grants employee status, business roles, or module permissions.
- **FR-010**: System MUST maintain session restoration across page refreshes and support secure token refresh in accordance with official authentication client behavior.
- **FR-011**: System MUST prohibit storing plain-text passwords or administrative service credentials in browser storage or client-accessible assets.
- **FR-012**: System MUST fail closed: any unauthenticated request to a protected screen or operation must be denied and redirected to the login screen.

#### Employee Lifecycle & Account Linking
- **FR-013**: System MUST link each authenticated user identity to at most one employee profile record using a unique foreign key relationship.
- **FR-014**: System MUST prohibit using email address as the permanent foreign key for linking authentication identities to employee profiles.
- **FR-015**: System MUST provide a multi-step "Invite Employee" administrative workflow capturing employee personal details, department, branch, account invitation options, and initial role assignments.
- **FR-016**: System MUST provide an Invitation Acceptance screen allowing invited employees to confirm their identity, establish their credentials, and link their account to their pre-created employee record.
- **FR-017**: System MUST execute administrative account operations (inviting users, deleting authentication identities, resetting accounts) strictly on the server side using protected administrative clients.
- **FR-018**: System MUST support distinct employee account statuses: Draft, Invited, Pending Verification, Active, Suspended, and Deactivated.
- **FR-019**: System MUST immediately terminate business operations for any employee whose account status transitions to Suspended or Deactivated.
- **FR-020**: System MUST allow updating an employee's email address or personal details without breaking their linked authentication identity or historical audit records.

#### Modules & Screens Registry
- **FR-021**: System MUST provide a centralized Modules Registry defining all 19 primary business modules with unique module keys, display names, descriptions, icons, display orders, active statuses, and navigation visibility flags.
- **FR-022**: System MUST provide a centralized Screens Registry defining all system screens with unique screen keys, module associations, display names, route paths, required screen access permissions, and navigation visibility.
- **FR-023**: System MUST enforce that every protected application screen is mapped to a registered screen key and requires an explicit access permission.
- **FR-024**: System MUST distinguish between a screen's access permission (required to view the screen) and operational action permissions (required to perform actions on that screen).
- **FR-025**: System MUST provide administrative screens to browse, search, and manage module and screen metadata.
- **FR-026**: System MUST detect and report any screens that lack registered access permissions or have stale route references.
- **FR-027**: System MUST support hierarchical module and screen relationships (parent and child screens) for multi-level navigation menus.
- **FR-028**: System MUST support toggling module or screen navigation visibility without modifying the underlying permission definitions.

#### Granular Permission Catalog
- **FR-029**: System MUST provide a centralized Permission Catalog utilizing the structured naming format `module.resource.action` (e.g., `products.product.create`, `inventory.adjustment.approve`).
- **FR-030**: System MUST define permissions with unique permission keys, display names, descriptions, module associations, resource names, action types, sensitivity levels, and active statuses.
- **FR-031**: System MUST support standard operational actions where applicable: `view`, `create`, `update`, `delete`, `submit`, `approve`, `reject`, `cancel`, `post`, `export`, `print`, `adjust`, `reserve`, `release`, `dispatch`, `receive`, `discount`, `refund`, `void`, `manage`, `assign`, `revoke`, `close`, `open`, `override`, and `reconcile`.
- **FR-032**: System MUST assign only logically valid actions to each resource and avoid generating nonsensical permission combinations.
- **FR-033**: System MUST classify permissions by sensitivity (Standard, Elevated, Sensitive, Critical).
- **FR-034**: System MUST provide search, filtering by module, and filtering by action across the permission catalog.
- **FR-035**: System MUST prevent deletion or modification of active permissions referenced by roles or user overrides.
- **FR-036**: System MUST initialize and seed the complete standard permission catalog covering all inventory, purchasing, sales, POS, and administrative modules.

#### Business Roles & System Roles Management
- **FR-037**: System MUST provide separate logical management for Business Roles and System Roles.
- **FR-038**: System MUST provide 12 standard Business Roles: General Manager, Branch Manager, Warehouse Manager, Warehouse Supervisor, Store Keeper, Purchasing Manager, Purchasing Officer, Sales Manager, Sales Representative, Cashier, Accountant, and Inventory Auditor.
- **FR-039**: System MUST provide 5 standard System Roles: Super Admin, Security Admin, System Admin, Auditor, and Support Admin.
- **FR-040**: System MUST enforce that Business Roles do not automatically grant security administration privileges, and System Roles do not automatically grant business transaction privileges.
- **FR-041**: System MUST provide an interactive Role Permission Matrix allowing administrators to view, compare, and modify permissions assigned to each role across modules and resources.
- **FR-042**: System MUST expand group selections (e.g., selecting all permissions for a module) into explicit individual permission records, strictly avoiding unrestricted runtime wildcards.
- **FR-043**: System MUST provide role cloning and duplication to facilitate creating specialized business roles.
- **FR-044**: System MUST display warnings and require explicit confirmation when granting sensitive or critical permissions to a role.
- **FR-045**: System MUST protect the Super Admin role and the last active Super Admin user from accidental deletion, deactivation, or privilege revocation.
- **FR-046**: System MUST prevent deleting a role that is currently assigned to active employees without prior reassignment.

#### Role Assignment & Scope Engine
- **FR-047**: System MUST support assigning multiple independent roles to a single employee.
- **FR-048**: System MUST attach operational scope independently to each role assignment, supporting Scope Types: Company, Branch, and Warehouse.
- **FR-049**: System MUST prevent permissions granted by one role assignment from inheriting or cross-pollinating the scope of another role assignment.
- **FR-050**: System MUST support Company scope, granting access across all company facilities exclusively for the permissions attached to that assignment.
- **FR-051**: System MUST support Branch scope, granting access to one or more selected branches and dynamically including all warehouses currently assigned to those branches.
- **FR-052**: System MUST support Warehouse scope, restricting access strictly to one or more explicitly selected warehouses.
- **FR-053**: System MUST automatically re-evaluate effective warehouse access when a warehouse is reassigned between branches in master data.
- **FR-054**: System MUST support effective date boundaries (start date and end date) on each role assignment and ignore expired or future assignments.
- **FR-055**: System MUST record assignment metadata: assigned by, assignment reason, creation timestamp, revocation timestamp, revoked by, and revocation reason.
- **FR-056**: System MUST immediately discontinue access when a role assignment is revoked or expires.

#### User Permission Overrides (GRANT / DENY)
- **FR-057**: System MUST support individual user-level permission overrides with explicit effects: `GRANT` or `DENY`.
- **FR-058**: System MUST enforce the fundamental priority rule: explicit DENY always wins over any role-based or override GRANT.
- **FR-059**: System MUST enforce that a GRANT override cannot expand an employee's access beyond their valid organizational branch and warehouse scope.
- **FR-060**: System MUST support effective start and end dates on user overrides, ignoring expired or revoked overrides during authorization checks.
- **FR-061**: System MUST require a documented business reason when creating or updating permission overrides, especially for sensitive permissions.
- **FR-062**: System MUST provide an administrative interface to manage and search user overrides, visually distinguishing DENY overrides from GRANT overrides.
- **FR-063**: System MUST provide an Employee Authorization Profile inspector that transparently explains the exact resolution path for any permission (role grant, override effect, scope restriction, final decision).
- **FR-064**: System MUST prohibit users from creating or modifying permission overrides for their own accounts.

#### Approval Policies & Segregation of Duties
- **FR-065**: System MUST maintain Approval Policies as an independent governance layer separate from base role permissions.
- **FR-066**: System MUST support defining approval policies by document type, monetary value thresholds, quantity thresholds, source branch, destination branch, warehouse, and approval levels.
- **FR-067**: System MUST require that designated approvers possess both the required approval permission and valid organizational scope over the document's facility.
- **FR-068**: System MUST enforce segregation of duties rules, including preventing users from approving their own submitted documents when prohibited by policy.
- **FR-069**: System MUST support multi-tier approval levels where high-value transactions require sequential approvals (e.g., Level 1: Branch Manager, Level 2: General Manager).
- **FR-070**: System MUST transition transactions to "Pending Approval" status when policy thresholds are met, restricting further document editing until approved or rejected.
- **FR-071**: System MUST log complete approval history (approver identity, approval timestamp, decision, comments) for each approval action.
- **FR-072**: System MUST provide an administrative interface to configure approval thresholds, policy conditions, and assigned approver roles.

#### Server-Side Authorization & Enforcement Boundary
- **FR-073**: System MUST enforce default-deny authorization: all requests are denied unless an explicit active grant exists and no explicit deny applies.
- **FR-074**: System MUST evaluate authorization strictly on the server side using the authenticated user identity, never trusting client-supplied user identifiers or claims.
- **FR-075**: System MUST evaluate the full authorization chain for every protected request: active user identity -> active employee profile -> active role assignments -> effective permissions -> scope boundaries -> resource ownership -> document state -> approval policies.
- **FR-076**: System MUST enforce authorization at the database layer using Row-Level Security (RLS) on all business tables, preventing unauthorized SELECT, INSERT, UPDATE, and DELETE operations.
- **FR-077**: System MUST implement critical multi-step operations (stock adjustments, transfer dispatch/receiving, order approvals, payment refunds, POS session closing) as atomic protected server-side operations or database procedures.
- **FR-078**: System MUST ensure that permission changes, role revocations, employee suspensions, and DENY overrides take effect immediately on subsequent requests without waiting for token refresh.
- **FR-079**: System MUST fail closed whenever an authorization check encounters an error, ambiguous state, or missing data.
- **FR-080**: System MUST validate both source and destination scopes for inter-branch and inter-warehouse inventory transfers.
- **FR-081**: System MUST execute administrative database functions with safe, fixed search paths and appropriate execution privilege restrictions.
- **FR-082**: System MUST prevent exposure of administrative service keys or unrestricted database bypass mechanisms to the client application.

#### Security Administration UI & UX
- **FR-083**: System MUST provide a dedicated Security & Access administration workspace adhering to enterprise design standards with responsive layouts, accessible controls, and clear visual hierarchy.
- **FR-084**: System MUST provide a Security Dashboard summarizing key security metrics (total employees, active assignments, pending invitations, active overrides, recent security events).
- **FR-085**: System MUST provide a Roles Management screen listing roles with filtering by role type (Business vs System), assigned user counts, permission totals, and action menus.
- **FR-086**: System MUST provide a Role Details screen with dedicated tabs for Overview, Permissions, Assigned Employees, and Audit History.
- **FR-087**: System MUST provide an interactive Role Permission Matrix with module/resource collapsing, search, action filtering, bulk selection shortcuts, and change tracking.
- **FR-088**: System MUST provide an Employee Management screen with search, status filters, department filters, branch filters, and account linking indicators.
- **FR-089**: System MUST provide a guided "Invite Employee" workflow with clear steps for personal info, account setup, initial role assignments, scope configuration, and review.
- **FR-090**: System MUST provide a Role Assignments management screen displaying employee, role, scope type, scope targets, effective dates, and status, with actions to assign, extend, or revoke.
- **FR-091**: System MUST provide a User Permission Overrides management screen with employee search, permission selector, GRANT/DENY effect selector, date limits, and mandatory reason capture.
- **FR-092**: System MUST provide an Employee Authorization Profile screen featuring an interactive Permission Inspector that diagnoses and explains authorization decisions for any selected permission.
- **FR-093**: System MUST provide confirmation dialogs with clear risk warnings before executing destructive or sensitive security operations (e.g., revoking roles, deactivating accounts, applying DENY overrides).
- **FR-094**: System MUST provide loading skeletons, clear empty states with actionable guidance, and friendly access-denied pages across all security screens.

#### Security Audit Logging & Immutability
- **FR-095**: System MUST automatically record an immutable security audit log entry for every security-relevant event: account invitations, identity linking, role creation/update/deactivation, permission changes, role assignments/revocations, scope adjustments, user overrides, and account status changes.
- **FR-096**: System MUST capture audit record attributes: actor identity, target employee identity, event type, target entity type, target entity identifier, previous state payload, new state payload, business reason, and timestamp.
- **FR-097**: System MUST record security authorization denials and failed privileged operations for security monitoring and threat detection.
- **FR-098**: System MUST provide a Security Audit Log browser with keyword search, actor filtering, action filtering, date range filtering, and structured detail view.
- **FR-099**: System MUST strictly prohibit modification or deletion of security audit log records by any application user or standard administrator.
- **FR-100**: System MUST prevent logging plain-text passwords, authentication tokens, session secrets, or sensitive personal credentials in audit payloads.
- **FR-101**: System MUST support exporting audit log records for authorized compliance officers.
- **FR-102**: System MUST associate security events with traceable transaction or request identifiers where available.

---

### Key Entities *(include if feature involves data)*

- **AuthIdentity**: Canonical authentication identity managed by the identity provider (`auth.users.id`), representing login credentials, email verification status, and authentication sessions.
- **EmployeeProfile**: Corporate employee record holding personal details, job title, department, primary branch assignment, employment status, and a unique foreign key reference to `AuthIdentity`.
- **ModuleRegistry**: Catalog of high-level application business domains (Dashboard, Inventory, POS, Security, etc.) with route prefixes, display order, active status, and navigation visibility.
- **ScreenRegistry**: Catalog of individual application screens belonging to modules, defining route paths, navigation hierarchies, display titles, and required screen access permissions.
- **PermissionDefinition**: Granular authorization rule using the format `module.resource.action` (e.g., `products.product.create`), with display name, description, module association, resource, action, and sensitivity level.
- **Role**: Functional grouping of permissions, classified as either a Business Role (e.g., Cashier, Store Keeper) or a System Role (e.g., Security Admin, Auditor), with active status and protection flags.
- **RolePermission**: Relational junction mapping specific permissions to roles, establishing the baseline permission matrix.
- **RoleAssignment**: Active assignment of a role to an employee, defining Assignment Type, Scope Type (Company, Branch, Warehouse), Scope Target entities, effective date boundaries, assignment status, and assigner metadata.
- **AssignmentScope**: Entity junction mapping a role assignment to specific target branches or warehouses when the assignment scope is not company-wide.
- **UserPermissionOverride**: Specific individual override attached directly to an employee profile, specifying the permission key, override effect (`GRANT` or `DENY`), optional scope limitation, effective date range, mandatory reason, and creator metadata.
- **ApprovalPolicy**: Transaction governance rule specifying document type, value/quantity thresholds, source/destination branches, required approval levels, and required approver permissions.
- **ApprovalAction**: Audit and workflow record capturing an approval or rejection event, linking the document, approver identity, approval level, decision, timestamp, and comments.
- **SecurityAuditLog**: Immutable chronological record of security actions, capturing actor, affected user, action type, target entity, before/after state payloads, timestamp, and justification reason.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of protected application screens, backend operations, and database tables enforce default-deny authorization requiring a verified identity, active employee profile, and effective permission grant.
- **SC-002**: 100% of public or unlinked user registrations receive zero business permissions and are quarantined from all enterprise data until explicitly linked to an employee profile by an authorized administrator.
- **SC-003**: Role revocations, permission modifications, employee suspensions, and DENY overrides take effect within 0 seconds on subsequent server requests without waiting for token refresh or session expiration.
- **SC-004**: 100% of explicit DENY permission overrides strictly supersede any role-based grants across all evaluation scenarios and scopes.
- **SC-005**: 100% of role assignments enforce independent scope isolation (Company, Branch, Warehouse) with zero cross-pollination of permissions across distinct assignments.
- **SC-006**: 100% of security administration operations (role creation/updates, assignments, revocations, overrides, employee linking, account status changes) produce immutable audit log entries.
- **SC-007**: System strictly blocks 100% of attempts to delete or deactive the final active Super Admin account, preventing total administrative lockout.
- **SC-008**: 100% of transactions subject to approval policies enforce segregation of duties, successfully preventing transaction submitters from approving their own records.
- **SC-009**: Server-side authorization decision resolution completes in under 25 milliseconds on protected business operations under standard operational load.
- **SC-010**: Authorized administrators can complete an employee invitation, account setup, and role assignment configuration in under 3 minutes using the guided onboarding workflow.
- **SC-011**: 100% of application navigation items and screen action buttons dynamically reflect the authenticated user's effective permissions and assigned scope, with zero layout distortion or broken page errors.
- **SC-012**: Security audit log records are 100% immutable, with zero capability for ordinary users or standard administrators to edit, tamper with, or delete historical audit entries.

---

## Assumptions

- **Single-Tenant Operating Model**: The application functions as a single-company enterprise deployment; multi-tenancy partitioning (`tenant_id`, tenant routing, or tenant-level isolation schemas) is explicitly excluded from the authorization architecture.
- **Canonical Identity Provider**: Supabase Auth serves as the sole external identity provider managing email/password credentials, password hashing, recovery tokens, and session JWTs; no custom password authentication table will be created in PostgreSQL.
- **PostgreSQL Row-Level Security (RLS)**: PostgreSQL RLS represents the authoritative database security boundary, ensuring that direct API access or database queries are restricted even if frontend guards are bypassed.
- **Frontend Authorization for User Experience Only**: Client-side permission checks, route guards, and button disabling exist purely to provide a clean, responsive user experience; the server boundary and database RLS independently and authoritatively enforce all security decisions.
- **Default-Deny Policy**: Any action, route, or resource without an explicit, valid permission grant is denied by default.
- **No Role Inheritance in Phase 1**: Roles do not inherit permissions from parent roles; every role contains an explicit set of assigned permissions to maintain total transparency and auditability.
- **Dynamic Branch-to-Warehouse Scope Binding**: A role assignment scoped to a branch automatically encompasses all warehouses currently registered under that branch in foundational master data; reassignment of a warehouse to a different branch dynamically re-scopes access.
- **Segregation of Duties Configuration**: While the system provides configurable segregation of duties, default settings will strictly prohibit self-approval on monetary transactions, stock adjustments, and high-value purchase orders.
- **Reuse of Existing Master Data**: Organization, Branch, Department, and Warehouse entities established in previous foundational modules (001 and 002) will be referenced directly without creating duplicate organizational tables.
