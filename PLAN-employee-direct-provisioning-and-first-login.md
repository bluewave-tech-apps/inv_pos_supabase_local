# PLAN: Employee Direct User Creation & First-Login Password Enforcement

**Feature**: Employee Direct User Provisioning & Password Security Lifecycle  
**Target Files**:
- `prisma/schema.prisma`
- `src/modules/employees/schemas/employee.schema.ts`
- `src/modules/employees/types/employee.types.ts`
- `src/modules/employees/api/employees.server.ts`
- `src/modules/employees/components/EmployeeInviteWizard.tsx`
- `src/modules/employees/components/FirstLoginPasswordDialog.tsx` (New)
- `src/modules/auth/types/auth.types.ts`
- `src/modules/auth/api/auth.server.ts`
- `src/modules/auth/hooks/useAuth.ts`
- `src/components/layout/AppLayout.tsx`

---

## 🎯 1. Clear Goals & Architectural Scope

1. **Replace Email Invitation with Direct Provisioning**:
   - Retire `supabase.auth.admin.inviteUserByEmail`.
   - Implement `createEmployeeWithUserServerFn` leveraging `getSupabaseAdmin().auth.admin.createUser({ email, password, email_confirm: true })`.
   - Directly link the created `auth.user.id` to the `Employee.authUserId` field and mark status as `ACTIVE` with `isPasswordChanged: false`.

2. **Schema & Database Synchronization**:
   - Add `isPasswordChanged Boolean @default(false) @map("is_password_changed")` to the `Employee` model in `prisma/schema.prisma`.
   - Run `prisma db push` / `prisma migrate` and `pnpm prisma:generate` to regenerate Prisma 7 client types.

3. **Wizard UI/UX Refactor (`EmployeeInviteWizard.tsx`)**:
   - **Step 1 (Personal & Contact Details)**: Make both `email` and `phone` strictly mandatory with Zod validation.
   - **Step 2 (Branch & Assignment)**: Retain branch and badge assignment.
   - **Step 3 (Role & Credentials)**:
     - Load live roles dynamically from the database using `getRolesServerFn`.
     - Automatically pre-select a baseline role (`cashier` or `sales_representative`, falling back to first active business role).
     - Display an auto-generated secure temporary password (e.g., `Staff@2026#xK9`) with show/hide toggle, regenerate button, and custom edit support.
   - **Completion Summary & Share Options**:
     - Display created employee summary with clear credentials card.
     - One-click "Copy Credentials" button.
     - Direct WhatsApp share link (`https://wa.me/{phone}?text=...`) with pre-filled professional invitation & login template.
     - Direct Email share link (`mailto:{email}?subject=...&body=...`).

4. **First-Login Password Reset Enforcement**:
   - Build `FirstLoginPasswordDialog.tsx`:
     - Strictly blocking modal dialog (cannot close, backdrop click disabled, escape key disabled).
     - Real-time password strength meter (Weak / Fair / Good / Strong).
     - Standard Enterprise checklist: minimum 8 characters, 1 uppercase, 1 lowercase, 1 number, 1 special character.
     - Live visual validation pills / checkmarks for each criterion.
     - "Log Out" escape hatch button if the user chooses not to set their password now.
   - Update user password via `supabase.auth.updateUser({ password: newPassword })`.
   - Call server function `completeFirstLoginPasswordChangeServerFn` to set `isPasswordChanged: true`.
   - Integrate into `AppLayout.tsx` so any authenticated employee with `isPasswordChanged === false` is immediately intercepted.

---

## ⚠️ Risk & Critical Alerts

> [!IMPORTANT]
> **Admin Service Role Key Isolation**:
> Direct user creation with confirmed email must occur strictly on the server (`createServerFn`) via `getSupabaseAdmin()`. The `service_role` key must never be bundled into or exposed on the client.

> [!WARNING]
> **Phone Number Formatting for WhatsApp**:
> Contact phone numbers entered by users may contain spaces, dashes, or international prefixes (e.g., `+1 (555) 019-2834`). The WhatsApp share generator must sanitize phone strings to pure digits (e.g. `15550192834` or E.164) before building the `https://wa.me/` URI.

---

## ⛓️ 2. Dependency Chains & Execution Order

```mermaid
flowchart TD
    A[Phase 1: Prisma Schema Update & DB Push] --> B[Phase 2: Types & Zod Schemas Synchronization]
    B --> C[Phase 3: Server Functions - Direct User Creation & First Login Completion]
    C --> D[Phase 4: Wizard UI Step 3 Roles Fetch & Credentials Generator]
    D --> E[Phase 5: Wizard Completion Screen with WhatsApp & Email Share]
    C --> F[Phase 6: First-Login Password Enforcement Modal & Strength Checker]
    F --> G[Phase 7: AppLayout Integration & Verification Testing]
```

---

## 📋 3. Phase-by-Phase Breakdown

### Phase 1: Database Schema & Prisma Client
- **Task ID**: `TASK-001`
- **Owner**: `database-architect`
- **Actions**:
  1. Edit `prisma/schema.prisma` in `model Employee`:
     ```prisma
     isPasswordChanged Boolean @default(false) @map("is_password_changed")
     ```
  2. Execute `npx prisma db push` or migration.
  3. Execute `pnpm prisma:generate` to regenerate `@prisma/client`.

### Phase 2: Schemas & Type Contracts
- **Task ID**: `TASK-002`
- **Owner**: `backend-specialist`
- **Actions**:
  1. Update `src/modules/employees/schemas/employee.schema.ts`:
     - Make `phone` required in `inviteEmployeeSchema` (rename or aliased to `createEmployeeDirectSchema`).
     - Add `initialPassword` field (min 8 chars) to schema.
  2. Update `src/modules/employees/types/employee.types.ts` & `src/modules/auth/types/auth.types.ts`:
     - Add `isPasswordChanged: boolean` to `AuthEmployeeProfile` and `EmployeeDetail`.
     - Create payload types for `completeFirstLoginPasswordChangeServerFn`.

### Phase 3: Server Functions (TanStack Start & Supabase Admin)
- **Task ID**: `TASK-003`
- **Owner**: `backend-specialist`
- **Actions**:
  1. In `src/modules/employees/api/employees.server.ts`:
     - Implement `createEmployeeDirectServerFn`:
       - Call `supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { firstName, lastName } })`.
       - Handle existing user collisions or errors gracefully.
       - Create or link `prisma.employee` with `authUserId`, `status = 'ACTIVE'`, and `isPasswordChanged: false`.
       - Assign selected initial roles and branch/warehouse scopes.
       - Log security event `EMPLOYEE_CREATED_DIRECT`.
       - Return employee details + generated password for immediate admin dispatch.
  2. In `src/modules/auth/api/auth.server.ts`:
     - Update `loginServerFn` and `getCurrentSessionServerFn` to return `isPasswordChanged`.
     - Implement `completeFirstLoginPasswordChangeServerFn`:
       - Verify caller session.
       - Update `prisma.employee.update({ where: { authUserId: sessionUser.id }, data: { isPasswordChanged: true } })`.
       - Log audit event `PASSWORD_INITIAL_CHANGE_COMPLETED`.

### Phase 4: Employee Invite Wizard Step 3 Refactor
- **Task ID**: `TASK-004`
- **Owner**: `frontend-developer`
- **Actions**:
  1. In `src/modules/employees/components/EmployeeInviteWizard.tsx`:
     - Fetch live roles using `getRolesServerFn` (or TanStack Query `useQuery`).
     - Auto-select baseline role (`cashier` or first active business role).
     - Add password state with secure generator utility (random 12 chars with letters, numbers, symbols).
     - Add toggle to view/hide password, button to regenerate, and input to customize.
     - Validate `phone` and `email` as required fields in Step 1.

### Phase 5: Credential Sharing & Delivery Screen
- **Task ID**: `TASK-005`
- **Owner**: `frontend-developer`
- **Actions**:
  1. Replace basic "Invitation Dispatched" message with a comprehensive credentials card:
     - Show Email, Phone, Role, and Temporary Password with copy buttons.
     - "Share via WhatsApp" button: cleans phone number to E.164, opens `https://wa.me/{cleanPhone}?text={encodedGreetingAndCredentials}`.
     - "Share via Email" button: opens `mailto:{email}?subject={encodedSubject}&body={encodedBody}`.
     - "Copy All Credentials" button with toast / copied indicator.
     - "Back to Employee List" navigation button.

### Phase 6: First-Login Password Enforcement Dialog
- **Task ID**: `TASK-006`
- **Owner**: `frontend-developer` & `security-auditor`
- **Actions**:
  1. Create `src/modules/employees/components/FirstLoginPasswordDialog.tsx`:
     - Accessible Radix UI Dialog.
     - `onPointerDownOutside={(e) => e.preventDefault()}` and `onEscapeKeyDown={(e) => e.preventDefault()}` to prevent dismissal.
     - New password input & confirm password input.
     - Real-time strength evaluator calculating:
       - Length >= 8
       - Uppercase (A-Z)
       - Lowercase (a-z)
       - Number (0-9)
       - Special symbol (!@#$%^&*...)
     - Interactive checklist displaying green checkmarks and animated strength bar (Weak / Fair / Good / Strong).
     - On submission:
       - Update Supabase password: `supabase.auth.updateUser({ password: newPassword })`.
       - Call `completeFirstLoginPasswordChangeServerFn()`.
       - Update local `useAuthStore` employee state (`isPasswordChanged: true`).
     - Log Out button allowing safe exit if user cannot complete immediately.

### Phase 7: Global Layout Mounting & System Verification
- **Task ID**: `TASK-007`
- **Owner**: `quality-inspector` & `test-engineer`
- **Actions**:
  1. Mount `FirstLoginPasswordDialog` in `src/components/layout/AppLayout.tsx`.
  2. Dialog checks `useAuth().employeeProfile?.isPasswordChanged === false` when authenticated.
  3. Validate end-to-end:
     - Wizard creates user in Supabase auth and Employee table.
     - Step 3 loads real database roles and selects default role.
     - WhatsApp and Email links populate proper credentials.
     - Logging in with temporary password triggers the blocking modal.
     - Password strength validation works with live hints.
     - Successfully changing password marks `isPasswordChanged = true` and unlocks application.

---

## 🧪 4. Specific Verification Plan

### Automated Tests
- Run `pnpm test` (Vitest) for server functions and password strength utility functions.
- Run `pnpm typecheck` (`tsc --noEmit`) to verify zero TypeScript errors across Prisma client and TanStack Start server functions.

### Manual Verification Matrix
1. **Creation Flow**:
   - Navigate to `/employees/invite`.
   - Verify Email and Phone are required in Step 1.
   - Verify Step 3 displays live roles fetched from database.
   - Verify default role is pre-selected and default password is generated.
   - Click "Create Employee & Generate Credentials".
   - Verify completion screen displays WhatsApp, Email, and Copy buttons.
   - Test WhatsApp button generates valid `https://wa.me/...` URL with phone and message.
2. **First Login Flow**:
   - Sign in with newly created employee credentials.
   - Confirm blocking dialog immediately appears and cannot be dismissed.
   - Test typing passwords: check that strength meter and checklist indicators update in real-time.
   - Submit new valid strong password.
   - Confirm dialog closes, employee is in active session, and database record has `is_password_changed = true`.

