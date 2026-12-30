# Company Operations Dashboard API Reference (`021-company-dashboard-api`)

> **Endpoints**: 102 REST routes under `/api/dashboard/*` (97 strictly read-only GET endpoints, 5 audited/receipt POST/GET endpoints)  
> **Security Model**: Supabase JWT Bearer authentication -> RBAC effective permission resolution -> Branch/Warehouse scope intersection -> Field-level redaction -> PostgreSQL RLS (`withDashboardRlsContext`)

---

## 1. Standard Request & Response Contract

### Common Query Parameters (GET Endpoints)
| Parameter | Type | Default | Constraint | Description |
|---|---|---|---|---|
| `branch_id` | Numeric BigInt string | `null` | Requires `dashboard.filters.use` + branch in scope | Filter to authorized branch (`403 SCOPE_VIOLATION` if outside scope) |
| `warehouse_id` | Numeric BigInt string | `null` | Requires `dashboard.filters.use` + warehouse in scope | Filter to authorized warehouse (`403 SCOPE_VIOLATION` if outside scope; excludes `WH-TRANSIT-VIRTUAL`) |
| `date_from` | `YYYY-MM-DD` | Domain default | Max 366-day range with `date_to` | Inclusive start date |
| `date_to` | `YYYY-MM-DD` | Today (UTC) | Must be `>= date_from` | Inclusive end date |
| `search` | String | `null` | Max 120 chars | SKU / code / reference / name search |
| `status` | String | `null` | Domain allowlist | Filter by operational document status |
| `page` | Integer | `1` | `>= 1` | Page index |
| `page_size` | Integer | `25` | `1..100` | Records per page |
| `sort_by` / `sort_order` | String | `desc` | Allowlisted per endpoint | `asc` or `desc` |

### Standard Envelopes & Error Codes
All endpoints set `Cache-Control: no-store`, attach `defaultSecurityHeaders`, serialize `BigInt`/`Decimal`/`Date` losslessly, and never expose stack traces or raw SQL errors.

- **Success (`200` / `202`)**: `{ "success": true, "data": ..., "meta": { "generated_at": "...", "filters": {...}, "pagination": {...} } }`
- **Error (`400` / `401` / `403` / `404` / `409` / `422`)**: `{ "success": false, "error": { "code": "...", "message": "...", "required_permission"?: "..." } }`
  - `UNAUTHORIZED` (`401`): Missing/expired JWT, quarantined/suspended/terminated employee.
  - `FORBIDDEN` (`403`): Missing required `dashboard.*` permission(s) or non-owner notification/export access.
  - `SCOPE_VIOLATION` (`403`): `branch_id` or `warehouse_id` outside user's authorized company/branch/warehouse scope (including outside effective date window).
  - `VALIDATION_ERROR` (`400`): Invalid UUID/BigInt ID, malformed date, `date_range > 366` days, invalid sort/status.
  - `UNSUPPORTED_FORMAT` (`422`): `format: "pdf"` requested on `POST /api/dashboard/export`.

---

## 2. Core Business & Accounting Invariants
1. **Available Stock Calculation**: Uses only `stock_status = 'AVAILABLE'` rows (`GREATEST(0, quantity_on_hand - quantity_reserved)`). Never double-subtracts `DAMAGED` or `QUARANTINED` balances.
2. **Virtual Transit Warehouse Exclusion**: `WH-TRANSIT-VIRTUAL` balances are excluded from all physical warehouse stock counts/KPIs/totals and tracked exclusively in **Transfers**.
3. **Inventory Valuation**: Uses latest `inventory_ledger_entries.unit_cost` (NEVER selling price). Rows lacking cost history report `unvalued_quantity` rather than assuming 0 cost silently.
4. **Incoming POs**: Counts only `purchase_orders` in `APPROVED` or `PARTIALLY_RECEIVED` status (`DRAFT`/`CANCELLED` excluded).
5. **Stock Count Separation**: Progress tracks `COUNT(DISTINCT snapshot_item_id)`. Unapproved count variances never alter official `stock_balances`. Blind counts redact expected quantities/values where required.
6. **Multi-Currency Handling**: Monetary totals convert to `Company.defaultCurrency` using document `exchange_rate` or `currency_rates` (`rateType = 'SPOT'`). Unconverted foreign entries set `currencyConversionStatus = 'PARTIAL_UNCONVERTED'`, null out cross-currency grand totals, and return full `byCurrency` breakdowns.

---

## 3. Complete 102-Endpoint Inventory by Group

### A. Auth & Overview (6 Endpoints)
- `GET /api/dashboard/auth/permissions` — Current user's 69 `dashboard.*` permission booleans + allowed branches/warehouses scope.
- `GET /api/dashboard/overview/summary` — Cross-domain operational summary (`dashboard.overview.view`).
- `GET /api/dashboard/overview/kpis` — Headline KPIs with conditional valuation/cash-variance redaction (`dashboard.overview.view` + `dashboard.kpis.view`).
- `GET /api/dashboard/overview/attention` — Actionable operational alerts (`dashboard.overview.view` + `dashboard.attention.view`).
- `GET /api/dashboard/overview/activity` — Unified operational timeline (`dashboard.overview.view` + `dashboard.activity.view`).
- `GET /api/dashboard/overview/trends` — Operational velocity & trend series (`dashboard.overview.view`).

### B. Inventory (13 Endpoints — `dashboard.inventory.view` + sub-permission)
- `GET /api/dashboard/inventory/summary`
- `GET /api/dashboard/inventory/balances` (`dashboard.inventory.balances.view`)
- `GET /api/dashboard/inventory/low-stock` (`dashboard.inventory.low_stock.view`)
- `GET /api/dashboard/inventory/out-of-stock` (`dashboard.inventory.out_of_stock.view`)
- `GET /api/dashboard/inventory/valuation` (`dashboard.inventory.valuation.view`)
- `GET /api/dashboard/inventory/incoming` (`dashboard.inventory.incoming.view`)
- `GET /api/dashboard/inventory/reserved` (`dashboard.inventory.reserved.view`)
- `GET /api/dashboard/inventory/damaged` (`dashboard.inventory.damaged.view`)
- `GET /api/dashboard/inventory/movements` (`dashboard.inventory.movements.view`)
- `GET /api/dashboard/inventory/by-warehouse` (`dashboard.inventory.locations.view`)
- `GET /api/dashboard/inventory/by-location` (`dashboard.inventory.locations.view`)
- `GET /api/dashboard/inventory/slow-moving` (`dashboard.inventory.movements.view`)
- `GET /api/dashboard/inventory/integrity` (`dashboard.inventory.integrity.view`)

### C. Products (9 Endpoints — `dashboard.products.view` + sub-permission)
- `GET /api/dashboard/products/summary`
- `GET /api/dashboard/products/statuses` (`dashboard.products.status.view`)
- `GET /api/dashboard/products/pending-approval` (`dashboard.products.approval.view`)
- `GET /api/dashboard/products/catalog-health` (`dashboard.products.catalog_health.view`)
- `GET /api/dashboard/products/missing-data` (`dashboard.products.catalog_health.view`)
- `GET /api/dashboard/products/top-moving` (`dashboard.products.movement.view`)
- `GET /api/dashboard/products/slow-moving` (`dashboard.products.movement.view`)
- `GET /api/dashboard/products/non-moving` (`dashboard.products.movement.view`)
- `GET /api/dashboard/products/:productId`

### D. Purchasing & Receiving (15 Endpoints)
- Purchasing (`dashboard.purchasing.view`): `/summary`, `/orders`, `/pending-approval`, `/awaiting-delivery`, `/partially-received`, `/overdue`, `/supplier-performance`, `/price-variance`, `/lead-time`
- Receiving (`dashboard.receiving.view`): `/summary`, `/pending`, `/history`, `/discrepancies`, `/inspection`, `/supplier-variance`

### E. POS & Employee Shifts (16 Endpoints)
- POS (`dashboard.pos.view`): `/summary`, `/terminals`, `/register-sessions`, `/active-sessions`, `/awaiting-close`, `/sales-summary`, `/payment-summary`, `/refunds`, `/cash-variances`
- Shifts (`dashboard.shifts.view`): `/summary`, `/active`, `/upcoming`, `/completed`, `/exceptions`, `/attendance`, `/reconciliation`

### F. Stock Count & Transfers (16 Endpoints)
- Stock Count (`dashboard.stock_count.view`): `/summary`, `/active`, `/planned`, `/awaiting-review`, `/awaiting-approval`, `/variances`, `/recounts`, `/:countId`
- Transfers (`dashboard.transfers.view`): `/summary`, `/pending`, `/awaiting-approval`, `/preparing`, `/in-transit`, `/partial-receiving`, `/exceptions`, `/history`

### G. Notifications & Realtime (8 Endpoints — `dashboard.notifications.view`)
- `GET /api/dashboard/notifications/summary`
- `GET /api/dashboard/notifications`
- `GET /api/dashboard/notifications/unread`
- `GET /api/dashboard/notifications/critical`
- `GET /api/dashboard/notifications/:notificationId`
- `POST /api/dashboard/notifications/:notificationId/read` (`dashboard.notifications.read`)
- `POST /api/dashboard/notifications/:notificationId/acknowledge` (`dashboard.notifications.acknowledge`, audited in `security_audit_logs`)
- `POST /api/dashboard/notifications/read-all` (`dashboard.notifications.read`)

**Supabase Realtime Channels (Invalidation-Only)**:
- `dashboard:company:{companyId}`
- `dashboard:company:{companyId}:branch:{branchId}`
- `dashboard:company:{companyId}:warehouse:{warehouseId}`
- `dashboard:company:{companyId}:user:{employeeId}`
Client hook `useDashboardRealtime` subscribes per active tab, debounces invalidation by 500ms, deduplicates channel bindings, tears down on unmount/sign-out, and recovers via exponential backoff.

### H. Historical Analytics & Audited Exports (19 Endpoints)
- Analytics (`dashboard.analytics.view` + domain permission + `dashboard.analytics.financial.view` for monetary endpoints; all return `isHistorical: true` & `currencyConversionStatus`):
  `inventory-valuation`, `inventory-turnover`, `days-of-inventory`, `dead-stock`, `stock-accuracy`, `supplier-reliability`, `receiving-lead-time`, `purchase-price-variance`, `sales-by-branch`, `sales-by-terminal`, `sales-by-employee`, `refund-rate`, `payment-mix`, `cash-variance-trends`, `stock-count-trends`, `transfer-lead-time`
- Exports (`dashboard.export` + dataset permission):
  - `POST /api/dashboard/export` (CSV with UTF-8 BOM `\uFEFF` + `^[=+\-@\t\r]` formula neutralization, ExcelJS `.xlsx` with metadata header block, `422 UNSUPPORTED_FORMAT` for PDF, synchronous `<= 10,000` rows or async `202` via `dashboard_export_jobs` with `FORCE ROW LEVEL SECURITY`)
  - `GET /api/dashboard/export/:exportId/status` (requesting employee only)
  - `GET /api/dashboard/export/:exportId/download` (requesting employee only, audited in `security_audit_logs`)
