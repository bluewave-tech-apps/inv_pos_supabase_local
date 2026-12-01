# Quickstart & Verification Guide: Feature 022

**Feature**: `022-sales-pricing-channels` — Sales Settings, Advanced Pricing Rules & Sales Channel Enhancements

## 1. Prerequisites
- Local Supabase PostgreSQL running (`.env` configured with `DATABASE_URL`)
- `pnpm install` completed (`pnpm@10.26.1`)
- Branch checked out: `git checkout 022-sales-pricing-channels`

## 2. Database Migration & Idempotent Seeding (Starting Phase 1)
```powershell
# Apply additive migrations (schema, RLS/immutability, RBAC permissions)
pnpm prisma:migrate

# Regenerate Prisma 7 client
pnpm prisma:generate

# Run idempotent RBAC & baseline pricing policy seed (safe to re-run repeatedly)
pnpm tsx prisma/seeds/sales-pricing-channels.seed.ts
```

## 3. Verification Commands
```powershell
# TypeScript strict check
pnpm typecheck

# Run Feature 022 unit, integration, concurrency, and RLS tests
pnpm vitest run src/test/sales-pricing-channels

# Run regression suites for Sales, POS, Pricing, Promotions, Sales Channels, Customers & RBAC
pnpm vitest run src/test/pricing src/test/promotions src/test/sales src/test/pos src/test/sales-channels src/test/customers src/test/auth-rbac
```

## 4. Key Manual Smoke Checks
1. **Sales Settings Hub**: Navigate to `/sales/settings` as `sales_manager` or `pricing_manager` and verify all 9 tabs render with effective policy previews.
2. **Default Channel Resolution**: Assign distinct default channels to a user and two roles with priorities; open `/sales/orders/create` and verify deterministic auto-selection (and manual prompt on equal-priority conflict).
3. **Customer-Specific Pricing & Consistency**: Add a negotiated price for Customer X on `/customers/$customerId` → Pricing tab; verify identical resolved prices in `/sales/orders/create` and `/pos`.
4. **Override Limits & Minimum Price**: Attempt an out-of-limit override and a below-minimum price; verify approval request creation, finalization block, dual-control enforcement, and immutable entry in Order Price History & Price Audit Log.
5. **Channel-Specific Promotions**: Restrict a promotion/coupon to `POS`; verify it applies in POS and is rejected in Direct Sales.
