# POS API Catalog, Hierarchical Settings & Operational Runbook

## 1. Server Function & REST Endpoint Catalog

All Server Functions (`src/modules/pos/api/pos-*.api.ts`) and **45 REST Handlers** (`src/routes/api/pos/**`) enforce `requireAuthorizedPosContext`, Zod validation, `PosAuthorizationError` (`403`), `PosPinError` (`401`/`423`), and `ZodError` (`400`) via [pos-request-guard.server.ts](../../src/modules/pos/utils/pos-request-guard.server.ts) and [api-response.ts](../../src/modules/pos/utils/api-response.ts).

| Domain | ServerFn Module | REST Endpoints (`src/routes/api/pos/`) | Key Operations |
| :--- | :--- | :--- | :--- |
| **Terminals & Warehouses** | [pos-terminals.api.ts](../../src/modules/pos/api/pos-terminals.api.ts) | `terminals/index.ts`, `terminals/$terminalId.ts`, `activate.ts`, `suspend.ts`, `status.ts`, `warehouses.ts`, `activity.ts` | Terminal CRUD, lifecycle transitions, warehouse allowlist config, admin lookups, terminal activity feed |
| **Employees, Roles & PIN** | [pos-employees.api.ts](../../src/modules/pos/api/pos-employees.api.ts) | `terminals/$terminalId/employees.ts`, `roles/index.ts`, `pin/set.ts`, `pin/verify.ts`, `pin/status.ts`, `pin/unlock.ts` | N:M time-bounded assignments, role permission matrix, self/admin PIN reset, verify, unlock |
| **Hardware Devices & Printers** | [pos-devices.api.ts](../../src/modules/pos/api/pos-devices.api.ts) | `devices/index.ts`, `devices/$deviceId/status.ts`, `printers/index.ts` | Device registration, fingerprint uniqueness, status revocation, heartbeats, thermal/network printer defaults |
| **Registers & Sessions** | [pos-registers.api.ts](../../src/modules/pos/api/pos-registers.api.ts), [pos-sessions.api.ts](../../src/modules/pos/api/pos-sessions.api.ts) | `registers/index.ts`, `registers/pair.ts`, `registers/sessions.ts`, `registers/sessions/$registerSessionId/close.ts`, `reconcile.ts`, `cash-movements.ts`, `sessions/index.ts`, `sessions/$sessionId/close.ts`, `sessions/shifts.ts`, `sessions/shifts/$shiftId/handover.ts` | Cash register CRUD & pairing, atomic drawer open/blind count/close/reconcile/force-close, operating sessions, employee shift handover |
| **Checkout, Carts & Receipts** | [pos-checkout.api.ts](../../src/modules/pos/api/pos-checkout.api.ts) | `sales/index.ts`, `checkout/index.ts`, `checkout/carts.ts`, `carts/$cartId/items.ts`, `suspend.ts`, `complete.ts`, `receipts/$invoiceId.ts`, `receipts/$invoiceId/reprint.ts` | Barcode/SKU lookup, server-authoritative pricing & promo eval, split-tender checkout, suspended carts, receipt fetch/reprint logging |
| **Returns, Exchanges & Approvals** | [pos-returns.api.ts](../../src/modules/pos/api/pos-returns.api.ts) | `returns/index.ts`, `returns/$returnId.ts`, `returns/$returnId/approve.ts`, `approvals/index.ts`, `approvals/$approvalId/decide.ts`, `approvals/pin-override.ts` | Return eligibility & disposition, exchanges, supervisor approval requests, inline SoD PIN override |
| **Settings & Payment Methods** | [pos-settings.api.ts](../../src/modules/pos/api/pos-settings.api.ts) | `settings/index.ts`, `payment-methods/index.ts` | 4-tier effective settings resolver, bulk/single upsert, per-terminal tender config |
| **Reports, Audit & Offline Sync** | [pos-reports.api.ts](../../src/modules/pos/api/pos-reports.api.ts), [pos-offline.api.ts](../../src/modules/pos/api/pos-offline.api.ts) | `reports/index.ts`, `offline/sync.ts`, `offline/conflicts/$operationId/resolve.ts` | Dashboard KPIs, Z-report, variance, employee performance, CSV formula-safe export, audit viewer, offline sync & conflict resolution |

---

## 2. Hierarchical Settings Architecture (`PosSettingsService`)

Implemented in [pos-settings.service.ts](../../src/modules/pos/services/pos-settings.service.ts). Every effective setting resolves deterministically in strict precedence order (first match wins, falling back to hardcoded system defaults):

`TERMINAL` → `STORE` → `BRANCH` → `COMPANY` → `System Default`

### Supported Setting Groups (7)
1. **`GENERAL`**: `default_currency_code` (`'EGP'`), `require_customer_on_sale` (`false`), `auto_logout_minutes` (`30`), `pin_max_attempts` (`5`), `pin_lockout_minutes` (`15`), `max_cashier_refund_amount` (`1000`), `max_refund_without_approval` (`500`)
2. **`CHECKOUT`**: `max_cashier_discount_percent` (`15`), `require_price_list` (`false`), `allow_price_override` (`false`), `require_reason_on_discount` (`true`), `allow_suspended_carts` (`true`), `enable_barcode_auto_add` (`true`), `rounding_increment` (`0`)
3. **`PAYMENT`**: `allow_split_payments` (`true`), `max_payment_methods_per_sale` (`4`), `allow_over_tender_cash_only` (`true`), `require_reference_for_card` (`false`), `gift_card_provider` (`'default-reference'`)
4. **`INVENTORY`**: `return_window_days` (`30`), `quarantine_warehouse_id` (`null`), `default_stock_check_mode` (`'STRICT'`), `allow_cross_branch_warehouse_view` (`false`)
5. **`REGISTER`**: `cash_variance_tolerance_amount` (`5`), `require_blind_cash_count` (`false`), `require_denomination_breakdown` (`false`), `allow_shared_store_registers` (`true`)
6. **`RECEIPT`**: `receipt_header`, `receipt_footer`, `show_cashier_name` (`true`), `show_tax_breakdown` (`true`), `auto_print_after_checkout` (`true`), `default_paper_size` (`'THERMAL_80MM'`), `reprint_requires_manager` (`false`)
7. **`OFFLINE`**: `max_offline_sale_amount` (`1500`), `max_offline_queue_count` (`50`), `max_offline_hours` (`24`), `sync_batch_size` (`20`)

---

## 3. End-to-End Operational Lifecycle & Offline Sync Runbook

### Standard Store Shift Flow
1. **Provisioning**: Admin activates a terminal (`DRAFT -> ACTIVE`), maps `PosTerminalWarehouse` rows from approved `StoreWarehouse` records, assigns `CASHIER` / `POS_MANAGER` employees (`PosTerminalEmployee`), and activates the bound `PosDevice` & `PosTerminalPrinter`.
2. **Shift Start**: Cashier opens a `PosRegisterSession` with opening float (`pos_session_cash_movements` `OPENING_FLOAT`) and opens a `PosSession` (auto-starting their `PosEmployeeShift`).
3. **Checkout**:
   - Product scan calls `lookupProductsForPOS` using `Available = On Hand - Reserved - Safety Stock`.
   - Server resolves authoritative unit prices via `PosPricingService` and promotions/coupons via `PosPromotionService`.
   - Split payments validate non-negative tenders (`CARD` cannot exceed balance unless `CASH` handles change) and lock `stock_balances` rows atomically (`SELECT ... FOR UPDATE`).
   - Commits `SalesInvoice`, `InventoryTransaction` (`StockPostingEngine`), `PaymentTransaction`/`PaymentAllocation`, `PosSessionCashMovement`, `DocumentPrintLog`, `SecurityAuditLog`, and `EventOutbox`.
4. **Offline Mode & Conflict Resolution**:
   - Authorized offline terminals (`allowOfflineSales = true`) buffer sales in `usePosOfflineQueueStore` enforcing `max_offline_sale_amount`, `max_offline_queue_count`, and `max_offline_hours`.
   - Server replay (`PosOfflineSyncService`) deduplicates by `idempotencyKey`, catches `STOCK_DEPLETED` conflicts into `PosOfflineOperation` (`status = 'CONFLICT'`), emits `pos.offline.sync_failed`, and requires a manager with `pos.offline.conflict.resolve` to execute `RETRY_WITH_OVERRIDE`, `ACCEPT_BACKORDER`, or `DISCARD`.
5. **Blind Register Close & SoD Reconciliation**:
   - Closing calculates expected cash from `OPENING_FLOAT + CASH_SALE + CASH_IN - CASH_REFUND - CASH_OUT ± ADJUSTMENT`.
   - Any non-zero variance transitions through variance review; the operator who closed the register cannot approve/reconcile their own variance.

---

## 4. Security & Performance Verification Coverage

### Test Suites in `src/test/pos/` (11 Files)
- [pos-terminals.spec.ts](../../src/test/pos/pos-terminals.spec.ts) · [pos-employees-rbac.spec.ts](../../src/test/pos/pos-employees-rbac.spec.ts) · [pos-registers-sessions.spec.ts](../../src/test/pos/pos-registers-sessions.spec.ts) · [pos-sessions.spec.ts](../../src/test/pos/pos-sessions.spec.ts)
- [pos-checkout.spec.ts](../../src/test/pos/pos-checkout.spec.ts) · [pos-checkout-concurrency.spec.ts](../../src/test/pos/pos-checkout-concurrency.spec.ts) · [pos-returns-approvals.spec.ts](../../src/test/pos/pos-returns-approvals.spec.ts)
- [pos-devices-settings.spec.ts](../../src/test/pos/pos-devices-settings.spec.ts) · [pos-reports-offline.spec.ts](../../src/test/pos/pos-reports-offline.spec.ts)
- [pos-security-rls.spec.ts](../../src/test/pos/pos-security-rls.spec.ts) — Verifies all 12 attack vectors (no-role employee, unassigned terminal, cross-branch isolation, unmapped warehouse + DB trigger, cashier manager escalation & SoD, over-cap/disabled returns, expired assignment, suspended employee, suspended terminal & revoked device, unauthenticated/spoofed REST API calls, 15-table Supabase RLS & PIN non-exposure + `trg_immutable_pos_cash_movements`, and PIN brute-force lockout).
- [pos-e2e-performance.spec.ts](../../src/test/pos/pos-e2e-performance.spec.ts) — Verifies complete end-to-end lifecycle (`terminal -> warehouse/employee -> device/printer -> register/session -> suspend/resume -> split-tender checkout -> return -> close/reconcile -> reports/CSV`) and enforces `SC-001` (`P95 < 500ms` barcode/SKU lookup) & `SC-002` (`P95 < 500ms` settings/pricing/atomic checkout).
