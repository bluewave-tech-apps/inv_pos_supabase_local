# POS Architecture, ERD & Defense-in-Depth Security

## 1. Layered Module Topology

Every POS mutation flows through strict server-authoritative boundaries before touching inventory balances, sales invoices, cash drawers, or audit logs:

```mermaid
flowchart TD
    UI["POS UI Routes (Admin 20 + Operational 22)"] --> API["ServerFns / REST Route Handlers"]
    API --> Guard["requireAuthorizedPosContext"]
    Guard --> Authz["PosAuthorizationService (RBAC + ABAC + SoD)"]
    Authz --> Services["17 Domain Services (Decimal.js + Zod)"]
    Services --> ERP["Shared ERP Engines: StockPostingEngine, PricingResolutionService, PromotionCalculationService, SalesReturnService"]
    Services --> Audit["PosAuditService -> SecurityAuditLog + EventOutbox"]
    ERP --> PG["PostgreSQL + Prisma 7 + Supabase RLS (has_pos_terminal_access + triggers)"]
```

### Design Principles
- **Zero Duplicate ERP Entities**: Reuses `Company`, `Branch`, `Store`, `Warehouse`, `StoreWarehouse`, `Employee`, `ProductVariant`, `StockBalance`, `StockPostingEngine`, `SalesInvoice`, `SalesReturn`, `PaymentTransaction`, `RefundTransaction`, `ApprovalPolicy`, `SecurityAuditLog`, and `EventOutbox`.
- **Clean Lifecycle Separation**:
  - `PosTerminal` (`DRAFT -> ACTIVE <-> INACTIVE / MAINTENANCE / SUSPENDED -> DECOMMISSIONED`)
  - `PosDevice` (`REGISTERED -> ACTIVE <-> INACTIVE / MAINTENANCE -> REVOKED`)
  - `PosCashRegister` (`ACTIVE / INACTIVE / MAINTENANCE / RETIRED`) paired M:N via `PosTerminalRegister`
  - `PosRegisterSession` (`OPEN -> CLOSING / PENDING_VARIANCE_APPROVAL -> CLOSED -> RECONCILED / FORCE_CLOSED`)
  - `PosSession` (operating terminal session) & `PosEmployeeShift` (`ACTIVE -> HANDED_OVER -> ENDED / FORCE_ENDED`)
- **Fixed-Point Monetary Math**: All quantities, prices, taxes, discounts, refunds, and register cash counts use `decimal.js` (`DECIMAL(18, 4)` in Postgres), eliminating floating-point rounding drift.

---

## 2. Relational Entity Model & Database Invariants

```mermaid
erDiagram
    stores ||--o{ pos_terminals : "hosts"
    warehouses ||--o{ pos_terminal_warehouses : "mapped in"
    pos_terminals ||--o{ pos_terminal_warehouses : "fulfilled from"
    pos_terminals ||--o{ pos_terminal_employees : "operated by"
    employees ||--o{ pos_terminal_employees : "assigned to"
    employees ||--o| employee_pos_credentials : "PIN scrypt hash"
    pos_terminals ||--o{ pos_devices : "hosts peripherals"
    pos_devices ||--o{ pos_terminal_printers : "drives"
    stores ||--o{ pos_cash_registers : "owns"
    pos_terminals ||--o{ pos_terminal_registers : "paired via"
    pos_cash_registers ||--o{ pos_terminal_registers : "paired via"
    pos_cash_registers ||--o{ pos_register_sessions : "drawer sessions"
    pos_sessions ||--o{ pos_employee_shifts : "tracks"
    pos_register_sessions ||--o{ pos_session_cash_movements : "cash in/out/sale/refund"
    pos_terminals ||--o{ pos_suspended_carts : "holds"
    pos_suspended_carts ||--o{ pos_suspended_cart_lines : "lines"
    pos_terminals ||--o{ pos_action_approvals : "supervisor overrides"
    pos_terminals ||--o{ pos_offline_operations : "queued sync ops"
    pos_terminals ||--o{ pos_settings : "terminal overrides"
```

### Database-Level Triggers & Partial Unique Indexes
Applied across migrations `20261113100001`–`20261113100004`:
- **Partial Unique Indexes**:
  - `uq_pos_register_sessions_open_register`: Only one `OPEN` register session per cash register (combined with `SELECT ... FOR UPDATE` inside `PosRegisterService`).
  - `uq_pos_sessions_open_terminal`: Only one `OPEN` operating session per terminal.
  - `uq_pos_employee_shifts_active`: Only one active shift per employee per terminal.
  - `uq_pos_terminal_warehouses_default_active`: Exactly one default active warehouse per terminal.
  - `uq_pos_terminal_registers_default_active`: At most one default cash register link per terminal.
  - `uq_pos_terminal_printers_default_active`: At most one active default printer per terminal.
  - `uq_pos_terminal_employees_active`: Prevents duplicate overlapping active terminal-employee assignments.
  - `uq_pos_devices_serial_active` / `uq_pos_devices_fingerprint_active`: Unique hardware serial & fingerprint among non-revoked devices.
  - `uq_pos_offline_company_idemp` / `uq_pos_offline_terminal_local`: Idempotency enforcement for offline sync packets.
- **Database Triggers**:
  - `trg_validate_pos_terminal_warehouse` on `pos_terminal_warehouses`: Rejects direct SQL writes linking any warehouse not marked active/approved in `store_warehouses` for the terminal's store.
  - `trg_immutable_pos_cash_movements` on `pos_session_cash_movements`: Enforces append-only immutability by rejecting all `UPDATE` and `DELETE` statements.
  - `trg_pos_terminals_integrity` on `pos_terminals`: Enforces relational company/branch/store/warehouse consistency.

---

## 3. RBAC Catalog, 7 Business Roles & Contextual ABAC

### Database-Seeded RBAC Structure
- **95 `pos.*` Permissions** stored in `permissions` and linked into roles via `role_permissions` (all 10 baseline permissions such as `pos.sale.create`, `pos.terminal.view`, `pos.discount.apply`, `pos.discount.override`, `pos.session.*` remain preserved alongside granular terminal, device, register, return, offline, report, approval, and audit keys).
- **42 Registered POS Screens** in `screens` mapped in [screens.registry.ts](../../src/modules/rbac/registry/screens.registry.ts) (covering 20 admin screens + 21 operational screens + `/pos/receipt/$invoiceId`).
- **7 Configurable Role Templates** seeded by migration `20261113100004`:

| Role Key | Role Name | Permitted Capability Boundary |
| :--- | :--- | :--- |
| `pos_administrator` | POS Administrator | Terminal CRUD/lifecycle, warehouse/device/printer/payment-method/settings config, role & audit visibility; no silent cash variance self-approval |
| `pos_manager` | POS Manager / Store Supervisor | Assigned terminal management, employee assignments, register open/close/reconcile/force-close, sensitive action approvals, over-cap refunds & branch reports |
| `senior_cashier` | Senior Cashier / Head Cashier | Full checkout, extended discount authority, standard/approved returns & exchanges, register drawer open/close & own history |
| `cashier` | Cashier / POS Operator | Terminal login/PIN switch, barcode lookup, suspend/resume cart, split-tender checkout, receipt print/reprint, standard returns within cashier cap |
| `sales_associate` | Sales Associate | Product lookup, availability check, customer selection & cart preparation (**denied** payment capture, refunds, cash drawer mutations) |
| `stock_controller` | POS Stock Controller | Warehouse allocation view, multi-warehouse stock availability & discrepancy review (**denied** checkout completion, refunds, register cash ops) |
| `pos_auditor` | POS Auditor | Strictly read-only inspection across transactions, register sessions, cash movements, variances, offline conflicts, and `SecurityAuditLog` CSV/JSON exports |

### Contextual ABAC Evaluation (`PosAuthorizationService`)
Implemented in [pos-authorization.service.ts](../../src/modules/pos/services/pos-authorization.service.ts):
1. Verifies `Employee.status === 'ACTIVE'` and resolves scoped permissions via `authorizeOperation`.
2. Checks terminal existence, non-deletion (`deletedAt === null`), company boundary, and active status when `requireActiveTerminal: true`.
3. Enforces active, time-bounded `PosTerminalEmployee` assignment (`validFrom <= now < validUntil`) unless the caller holds `pos.terminal.manage`.
4. Enforces `PosTerminalWarehouse` allowlist + `warehouseSelectionPolicy` (`DEFAULT_ONLY`, `ALLOW_ALLOWED_LIST`, `REQUIRE_APPROVAL_NON_DEFAULT`).
5. Evaluates `SELF_SERVICE` kiosk restrictions (triggers mandatory supervisor override for privileged actions).
6. Evaluates hierarchical discount (`max_cashier_discount_percent`) and refund (`max_cashier_refund_amount`) thresholds.
7. Enforces Separation of Duties (`assertSeparationOfDuties`): requester can **never** approve their own discount/price/stock/refund override, offline conflict, or close variance reconciliation (`closerId !== reconcilerId`).

---

## 4. Operator PIN Hardening & Brute-Force Protection

Implemented in [pos-pin.service.ts](../../src/modules/pos/services/pos-pin.service.ts):
- **Complexity Rules**: 4–12 numeric digits; rejects repeating single digits (`1111`) and consecutive ascending/descending sequences (`1234`, `6543`).
- **Cryptographic Hashing**: 16-byte random salt + `node:crypto` `scrypt` (`64`-byte derived key, stored as `scrypt:<salt>:<hex>`) verified via `timingSafeEqual`.
- **Configurable Brute-Force Lockout**: Reads `pin_max_attempts` (default `5`) and `pin_lockout_minutes` (default `15`) from hierarchical settings; locks `employee_pos_credentials.locked_until` upon threshold breach, emits `POS_PIN_LOCKED` / `POS_PIN_LOCKED_ATTEMPT` to `SecurityAuditLog`, and returns HTTP `423` (`PIN_LOCKED`).

---

## 5. Supabase PostgreSQL Row-Level Security (RLS)

Enabled across all **15 POS tables** in [migration.sql](../../prisma/migrations/20261113100004_pos_rls_and_rbac_seed/migration.sql):
`pos_terminal_warehouses`, `pos_terminal_employees`, `employee_pos_credentials`, `pos_devices`, `pos_terminal_printers`, `pos_cash_registers`, `pos_terminal_registers`, `pos_register_sessions`, `pos_employee_shifts`, `pos_terminal_payment_methods`, `pos_settings`, `pos_suspended_carts`, `pos_suspended_cart_lines`, `pos_action_approvals`, `pos_offline_operations`.

### Key RLS Primitives
- **`public.has_pos_terminal_access(p_terminal_id TEXT)`**: `SECURITY DEFINER` SQL predicate validating `public.current_employee_id()`, non-deleted terminal, `public.current_company_id()`, `public.has_branch_scope(v_branch_id)`, manager overrides (`pos.terminal.manage` / `pos.admin.view`), or active time-valid `public.pos_terminal_employees` linkage.
- **Zero Client PIN Hash Exposure**: Policy `"deny_client_employee_pos_credentials"` (`FOR ALL TO authenticated, anon USING (FALSE) WITH CHECK (FALSE)`) prevents any Supabase client JWT (`authenticated` or `anon`) from selecting or mutating `scrypt` PIN hashes directly.
- **Role-Based Read/Write Scoping**: `anon` receives zero rows across all POS tables; `authenticated` reads only records matching its company/branch/assigned-terminal scope.

