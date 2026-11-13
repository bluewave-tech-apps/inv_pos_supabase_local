# Quickstart & Developer Guide: Point of Sale (POS) Management Module

**Feature**: `014-pos-management-module` | **Date**: 2026-11-13 | **Plan**: [plan.md](./plan.md)

---

## 1. Prerequisites & Environment

- **Package Manager**: `pnpm`
- **Database**: Local Supabase PostgreSQL instance running and configured via `.env` (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
- **Existing ERP Modules**: Organization (`Company`, `Branch`, `Store`), Warehouses (`Warehouse`, `StoreWarehouse`, `WarehouseServiceBranch`), Employees & Dynamic RBAC (`003`), Products (`004`), Stock Balance Engine (`007`), Transactions/Sales/Payments (`010`), Price List Engine (`012`), Promotion & Coupon Engine (`013`).

## 2. Database Migration & Seed Workflow (Once Implemented)

```powershell
# 1. Apply Prisma & SQL migrations (schema extensions, new POS tables, triggers, RLS, RBAC seeds)
pnpm prisma migrate deploy

# 2. Regenerate Prisma Client TypeScript types
pnpm prisma generate

# 3. Verify TypeScript compilation
pnpm typecheck
```

## 3. End-to-End Operational Flow Verification

1. **POS Terminal Setup (`/pos/admin/terminals`)**:
   - Create a terminal linked to an active retail `Store` (Branch auto-inherited), assign a `defaultWarehouseId` and allowed secondary warehouses (`StoreWarehouse`-validated), and activate the terminal (`DRAFT` $\to$ `ACTIVE`).
2. **Employee Assignment & PIN Setup (`/pos/admin/terminals/$terminalId/employees`)**:
   - Assign an active employee with `validFrom`/`validUntil` dates and configure a 4–12 digit hashed POS PIN.
3. **Device & Cash Register Setup (`/pos/admin/devices`, `/pos/admin/registers`)**:
   - Register a physical device (assigned to the terminal) and a `PosCashRegister` paired to the terminal.
4. **Open Register Session, POS Session & Employee Shift (`/pos/open-register`, `/pos`)**:
   - Open a `PosRegisterSession` with a mandatory `openingBalance` (`OPENING_FLOAT`).
   - Start a `PosSession` for the terminal/device and a `PosEmployeeShift` for the cashier.
5. **Retail Checkout (`/pos`)**:
   - Scan product barcodes or search items, verify authoritative price list/promotion/tax calculation, optionally suspend & resume cart, accept split payment (`CASH` + `CARD` or `GIFT_CARD` / `STORE_CREDIT`), and complete sale with an idempotency key.
   - Verify: 1 `SalesInvoice`, 1 `InventoryTransaction`, `PaymentTransaction` + `PaymentAllocation`, `PosSessionCashMovement` (`CASH_SALE`), `DocumentPrintLog`, `SecurityAuditLog`, and `EventOutbox` rows created atomically.
6. **Returns, Approvals & Register Close (`/pos/returns`, `/pos/close-register`)**:
   - Process a partial return against the original invoice, test supervisor PIN override on an over-limit discount/refund, close the register session with counted actual cash, and verify exact `Expected Cash` and `Cash Variance` math.

## 4. Automated Test Execution

```powershell
# Run full POS unit, integration, concurrency, security & RLS test suites
pnpm test src/test/pos

# Run full repository regression suite
pnpm test
```

