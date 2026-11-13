# Developer & Operational Quickstart: Promotion & Coupon Management Module

**Feature Branch**: `013-promotion-coupon-engine`  
**Date**: 2026-11-13  
**Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

---

## 1. Centralized Calculation Pipeline

All sales channels (POS, Online, Mobile App, Internal Sales, Phone Order, Marketplace, B2B, Social Commerce) and the Promotion Simulator invoke the single backend `PromotionCalculationService`:

```text
Request (Channel, Branch, Store, Terminal, Customer, Items, CouponCodes, Payment, Delivery)
   │
   ├── 1. Resolve authoritative unit prices via PricingResolutionService (Feature 012)
   ├── 2. Load active, schedule-valid PromotionVersions (cached or single batched query)
   ├── 3. Filter by Channel (promotion_channels) & Scope (promotion_scopes: ALL/INCLUDE/EXCLUDE)
   ├── 4. Evaluate nested ConditionTree (ALL / ANY / NONE) via typed evaluators
   ├── 5. Validate submitted CouponCodes (read-only) & map coupon-triggered promotions
   ├── 6. Resolve Stacking & Priority deterministically:
   │       Price List -> Product Discounts -> Buy X Get Y & Bundles -> Order Discounts
   │       -> Coupon Discounts -> Shipping/Payment Discounts -> Taxes
   ├── 7. Allocate Order & Coupon discounts proportionally across eligible lines (Decimal + penny reconciliation)
   ├── 8. Check Gift inventory availability (StockBalance.availableQuantity; zero stock mutation on preview)
   └── 9. Return complete breakdown (totals, allocations, giftLines, versionRefs, rejectedPromotions)
```

---

## 2. Coupon Operation Lifecycle

1. **Validate (`POST /api/coupons/validate`)**: Non-consuming check of coupon existence, active state, validity dates, linked active promotion, customer/channel/branch eligibility, usage limits, and rate-limit protection.
2. **Reserve (`POST /api/coupons/reserve`)**: Acquires `SELECT ... FOR UPDATE` row lock on `coupons`, verifies `used_count + reserved_count < max_uses` and per-customer caps, creates time-bounded `coupon_reservations` row (`ttlMinutes`, default 15 min) with `idempotency_key`.
3. **Redeem (`POST /api/coupons/redeem` or inside POS/Order Checkout Tx)**: Atomically converts reservation to `REDEEMED`, increments `used_count`, decrements `reserved_count`, inserts `coupon_redemptions`, and stages `coupon.redeemed` in `event_outbox`.
4. **Release (`POST /api/coupons/release`)**: On payment failure, checkout cancellation, or TTL expiry, releases reservation and decrements `reserved_count`.

---

## 3. POS & Returns Integration

- **POS Checkout**: `POSCart` calls `posPromotionPreviewServerFn` whenever cart lines, customer, branch, channel, or payment method changes. During `PosSalesService.executeCheckout()`, the server re-runs `PromotionCalculationService` inside the ACID transaction, validates/redeems coupons atomically, adds gift lines with `isGiftLine = true` and `TransactionPostingEngine` stock deductions, writes `promotion_applications` + `promotion_application_lines`, and stages `promotion.applied` in `event_outbox`.
- **POS Fallback**: If the promotion engine throws an availability/timeout error on a live terminal, `POSCart` enters `ALLOW_SALE_WITHOUT_PROMOS` fallback, alerts the cashier, blocks unverified coupons, and allows completing the sale at authoritative Price List prices with `promotionFallbackUsed = true`.
- **Returns & Refunds**: `SalesReturnService.createSalesReturn()` delegates valuation to `PromotionReturnEvaluatorService`, which reads the original `promotion_applications` snapshot and applies `RETURN_ALL`, `RECALCULATE_ELIGIBILITY`, `KEEP_GIFT`, or `DEDUCT_GIFT_VALUE`, blocking duplicate or over-paid refunds.

---

## 4. Verification & Test Suites

```bash
# Typecheck
pnpm typecheck

# Unit & Integration Tests (Promotions, Coupons, Concurrency, RLS, POS, Returns)
pnpm test src/test/promotions

# Full test suite regression check
pnpm test
```

