# Refund Management Module (`017-refund-management`)

## Architecture & Domain Guarantees

The Refund Management module unifies **POS returns**, **Back-Office refunds**, **Product Exchanges**, **Order Cancellations**, **Inspection & Split Inventory Dispositions**, **Multi-Method Financial Payouts**, and **Scoped Analytics** on a single transactional state machine (`RefundRequest`).

### Three Decoupled Lifecycle Tracks

1. **Workflow Status (`RefundStatus`)**: `DRAFT -> REQUESTED / PENDING_APPROVAL -> APPROVED / REJECTED -> RECEIVED -> INSPECTION_PENDING -> INSPECTED -> PROCESSING / PARTIALLY_COMPLETED -> COMPLETED -> CLOSED` (or `CANCELLED`).
2. **Payment Status (`RefundPaymentStatus`)**: `NOT_STARTED -> PENDING -> PROCESSING -> PARTIALLY_REFUNDED | REFUNDED | FAILED | CANCELLED`.
3. **Inventory Status (`RefundInventoryStatus`)**: `NOT_RECEIVED -> RECEIVED -> INSPECTION_PENDING -> DISPOSITION_PENDING -> PARTIALLY_PROCESSED | PROCESSED`.

### Concurrency, Financial & Inventory Safeguards

- **Concurrent Return Locking**: `RefundService.createRefundRequest` acquires `SELECT ... FOR UPDATE` on `public.sales_invoice_lines`, atomically verifying `quantity - returned_quantity >= requestedQuantity` and incrementing `returned_quantity` on submission (released on rejection/cancellation/reversal).
- **Non-Blocking Payout Execution**: `RefundPaymentService.initiatePayment` commits `PENDING` `refund_payments` rows and a `refund.payment_requested` `event_outbox` record BEFORE invoking any external payment adapter via `refundPaymentProviderRegistry`. Retries preserve immutable `refund_payment_attempts` history, and settled payments post balanced `PaymentTransaction` (`CUSTOMER_REFUND`), `RefundTransaction`, and `PosSessionCashMovement` (`CASH_REFUND` when linked to an open `PosRegisterSession`).
- **Authorized Stock Posting**: All inventory movements route through `TransactionPostingEngine.postSalesReturnStock` inside `RefundInventoryService`, guarded atomically by `WHERE inventory_movement_id IS NULL`. `RETURN_TO_SUPPLIER` auto-generates linked `PurchaseReturn` drafts from purchase receipt cost basis.
- **Segregation of Duties & RLS**: Self-approval is always blocked (`RefundAuthorizationService.assertNotSelfApproval`), and multi-level/high-value thresholds require distinct supervisors holding `refunds.approval.approve_high_value`. All tables enforce PostgreSQL RLS policies (`company_id` + branch/warehouse membership).

## REST API Contracts

| Endpoint | Permission | Purpose |
|---|---|---|
| `GET /api/refunds` | `refunds.request.view` | Scoped list & filter |
| `POST /api/refunds` | `refunds.request.create` | Create draft/submitted refund |
| `GET /api/refunds/:id` | `refunds.request.view_details` | Full DTO details |
| `PATCH /api/refunds/:id` | `refunds.request.edit_draft` | Update draft |
| `POST /api/refunds/:id/submit` | `refunds.request.submit` | Submit & evaluate policy |
| `POST /api/refunds/:id/cancel` | `refunds.request.cancel` | Cancel & release qty |
| `POST /api/refunds/:id/approve` | `refunds.approval.approve` | Approve level / finalize |
| `POST /api/refunds/:id/reject` | `refunds.approval.reject` | Reject & release qty |
| `POST /api/refunds/:id/receive` | `refunds.inventory.receive` | Warehouse receiving |
| `POST /api/refunds/:id/inspect` | `refunds.inventory.inspect` | Condition & serial QC |
| `POST /api/refunds/:id/dispositions` | `refunds.inventory.dispose` | Split restock/scrap/RTS |
| `POST /api/refunds/:id/process-payment` | `refunds.payment.process` | Split payouts + outbox |
| `POST /api/refunds/:id/retry-payment` | `refunds.payment.retry` | Retry failed gateway |
| `POST /api/refunds/:id/reconcile-payment` | `refunds.payment.reconcile` | Mark settlement reconciled |
| `POST /api/refunds/:id/exchange` | `refunds.payment.process` | Execute replacement exchange |
| `POST /api/refunds/:id/reverse` | `refunds.exception.reverse_completed` | Compensating reversal |
| `GET /api/refunds/reports/summary` | `refunds.reports.view` | Dashboard & 15 reports |
| `GET/POST/PATCH /api/refunds/config/reasons` | `refunds.config.manage_reasons` | Bilingual reason config |
| `GET/POST/PATCH /api/refunds/config/policies` | `refunds.config.manage_policies` | Policy rules & limits |

## Database Migrations & Rollback

Applied forward migrations in order:
1. `prisma/migrations/20261115100000_017_refund_management/migration.sql` — Tables, enums, FKs, indexes (`refund_reasons`, `refund_policies`, `refund_policy_rules`, `refund_requests`, `refund_items`, `refund_approvals`, `refund_inspections`, `refund_item_dispositions`, `refund_payments`, `refund_payment_attempts`, `refund_attachments`, `refund_status_history`).
2. `prisma/migrations/20261115100100_017_refund_management_rls/migration.sql` — Row-Level Security policies and append-only audit guard trigger on `refund_status_history`.
3. `prisma/migrations/20261115100200_017_refund_management_rbac/migration.sql` — 44 `refunds.*` permissions, 9 screens, and default role grants (`refund_officer`, `inventory_officer`, etc.).

**Rollback Procedure** (if reverting before production traffic):
1. `DROP TRIGGER IF EXISTS trg_refund_status_history_immutable ON public.refund_status_history;`
2. `DELETE FROM public.role_permissions WHERE permission_id IN (SELECT id FROM public.permissions WHERE module = 'refunds');`
3. `DELETE FROM public.permissions WHERE module = 'refunds';`
4. `DROP TABLE IF EXISTS public.refund_status_history, public.refund_attachments, public.refund_payment_attempts, public.refund_payments, public.refund_item_dispositions, public.refund_inspections, public.refund_approvals, public.refund_items, public.refund_requests, public.refund_policy_rules, public.refund_policies, public.refund_reasons CASCADE;`
5. Remove corresponding `017_refund_management*` rows from `_prisma_migrations` if resetting cleanly.
