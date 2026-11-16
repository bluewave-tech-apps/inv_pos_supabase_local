# Quickstart & Rollout Guide: Refund Management Module

**Feature**: `017-refund-management`  
**Branch**: `017-refund-management`

## 1. Prerequisites & Tooling

- Package manager: `pnpm`
- Runtime / DB: PostgreSQL / Supabase Local + Prisma 7 (`prisma generate`, `prisma migrate dev`)
- Test runner: `vitest run` (`pnpm test`)
- Typecheck: `tsc --noEmit` (`pnpm typecheck`)

## 2. Incremental Implementation Phases

Implement and verify one phase at a time — never skip phase acceptance gates:

1. **Phase 1 — Core Refund Engine**
   - Apply core DB migrations (`refund_reasons`, `refund_policies`, `refund_policy_rules`, `refund_requests`, `refund_items`, `refund_approvals`, `refund_attachments`, `refund_status_history`).
   - Run `pnpm prisma:generate`.
   - Implement `RefundCalculationService`, `RefundPolicyService`, `RefundStatusService`, `RefundService`, and core APIs (`/api/refunds`, `/api/refunds/:id`, `/api/refunds/eligible-invoices/:invoiceId`, `/submit`, `/cancel`, `/history`).
   - Run unit & concurrency tests (`vitest run src/test/refunds/`).

2. **Phase 2 — RBAC, RLS & Management Interface**
   - Register `refunds` module, screens, `refunds.*` permissions, and 8 business role grants in `src/modules/rbac/registry/`.
   - Apply RLS & SQL `COMMENT` migration + immutability triggers.
   - Build Management UI routes (`/refunds`, `/refunds/list`, `/refunds/new`, `/refunds/$refundId`, `/refunds/$refundId/approve`).
   - Verify branch/warehouse isolation and `GRANT`/`DENY` override security tests.

3. **Phase 3 — POS Integration**
   - Refactor `src/modules/pos/services/pos-returns.service.ts` and `PosReturnExchangeWorkbench.tsx` to delegate to the shared `RefundService`.
   - Enforce `refunds.create_pos` / `pos.return.create`, open cash session validation, supervisor approval prompts, and localized thermal/A4 refund receipts.

4. **Phase 4 — Physical Return & Inventory Integration**
   - Apply `refund_inspections` and `refund_item_dispositions` migrations + RLS.
   - Implement `RefundInspectionService` & `RefundInventoryService` calling `transactionPostingEngine.postSalesReturnStock` (never mutating `stock_balances` directly).
   - Build Return Inspection UI (`/refunds/$refundId/inspect`) supporting multi-disposition splitting (`RESTOCK`, `QUARANTINE`, `DAMAGED`, `SCRAP`, `RETURN_TO_SUPPLIER`, `HOLD`) and serial/batch validation.

5. **Phase 5 — Financial Payment Processing, Outbox & Transactions**
   - Apply `refund_payments`, `refund_payment_attempts`, and `app_notifications` migrations + RLS.
   - Implement `RefundPaymentService`, payment provider adapters, `EventOutbox` asynchronous payment worker (`FOR UPDATE SKIP LOCKED`), cash drawer linkage, safe payment retries, and reconciliation UI (`/refunds/$refundId/payment`).
   - Wire `app_notifications` bell feed in `AppNavbar.tsx`.

6. **Phase 6 — Exchanges, Exceptions, Reports & Localization**
   - Implement `EXCHANGE` (linked separate replacement invoice), `ORDER_CANCELLATION`, `REFUND_WITHOUT_RETURN`, `isWithoutInvoice` exception workflow, Refund Configuration UI (`/refunds/config`), and all 15 scoped operational/financial reports (`/refunds/reports`).
   - Add full `src/locales/en/refunds.json` & `src/locales/ar/refunds.json` translations and run full E2E Scenarios A–E.

## 3. Verification Commands

```powershell
pnpm prisma:generate
pnpm typecheck
pnpm test
```
