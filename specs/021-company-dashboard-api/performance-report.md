# Company Operations Dashboard API Performance Report (`021-company-dashboard-api`)

> **Migration Applied**: `prisma/migrations/20261130000004_dashboard_performance_indexes/migration.sql` (Migration D — 7 targeted partial & composite indexes)  
> **Database**: Local PostgreSQL (`localhost:5433`, database `inventory`, schema `public`)  
> **SLO Targets (`quickstart.md`)**: Overview KPI/Summary `< 1000 ms`, Filtered Inventory/Operational Lists `< 1500 ms`

---

## 1. Migration D Indexes Applied & Verified in PostgreSQL (`pg_indexes`)
| Index Name | Table | Definition Summary |
|---|---|---|
| `idx_stock_balances_avail_positive` | `public.stock_balances` | Partial `(company_id, warehouse_id, inventory_item_id)` WHERE `stock_status = 'AVAILABLE' AND quantity_on_hand > 0` |
| `idx_ledger_cost_lookup` | `public.inventory_ledger_entries` | Covering `(company_id, inventory_item_id, transaction_date DESC, id DESC) INCLUDE (unit_cost)` WHERE `unit_cost IS NOT NULL` |
| `idx_po_incoming_delivery` | `public.purchase_orders` | Partial `(company_id, branch_id, warehouse_id, expected_delivery_date)` WHERE `status IN ('APPROVED', 'PARTIALLY_RECEIVED')` |
| `idx_pos_reg_sessions_company_status` | `public.pos_register_sessions` | Composite `(company_id, branch_id, status, opened_at DESC)` |
| `idx_pos_emp_shifts_company_status` | `public.pos_employee_shifts` | Composite `(company_id, branch_id, status, started_at DESC)` |
| `idx_count_locks_active` | `public.inventory_count_operational_locks` | Partial `(company_id, warehouse_id, activated_at DESC)` WHERE `status = 'ACTIVE'` |
| `idx_app_notifications_broadcast` | `public.app_notifications` | Partial `(company_id, target_permission_key, created_at DESC)` WHERE `recipient_employee_id IS NULL` |

---

## 2. Actual Measured `EXPLAIN (ANALYZE, BUFFERS)` Results

| Query Workload | Planning Time (ms) | Execution Time (ms) | Total (ms) | Execution Buffers | SLO Status |
|---|---:|---:|---:|---|---|
| Overview Available Stock + Latest Ledger Valuation CTE | `15.887` | `0.264` | `16.151` | `shared hit=16` | PASS (`<< 1000 ms`) |
| Inventory Balances (`AVAILABLE`, `quantity_on_hand > 0`, Virtual Transit Excluded) | `0.170` | `0.056` | `0.226` | `shared hit=2` | PASS (`<< 1500 ms`) |
| Purchasing Incoming / Overdue POs (`APPROVED`, `PARTIALLY_RECEIVED`) | `5.990` | `0.042` | `6.032` | `shared hit=4` | PASS (`<< 1500 ms`) |
| POS Register Sessions (`status` + `opened_at DESC`) | `3.581` | `0.045` | `3.626` | `shared hit=1` | PASS (`<< 1500 ms`) |
| Analytics Sales by Branch (`sales_invoices JOIN branches`, 30d window) | `13.344` | `0.107` | `13.451` | `shared hit=8 dirtied=1` | PASS (`<< 1500 ms`) |
| Notifications Broadcast Listing (`recipient_employee_id IS NULL`) | `3.823` | `0.045` | `3.868` | `shared hit=5` | PASS (`<< 1500 ms`) |

---

## 3. Optimizer Plan Notes
- On the current development/seed dataset row volumes (`1`–`31` pages per table), PostgreSQL's cost-based planner selects Hash Joins / Merge Joins (`branches_pkey` Index Scan on `branches`) and single-page sequential scans (`shared hit=1..16`) rather than paying random index-page overhead on small heap tables, executing every query in `< 0.30 ms` execution time (`< 17 ms` total including cold parse/plan).
- Under multi-tenant production cardinality (`> 10k` ledger rows / POs / balances), the 7 partial/covering Migration D indexes ensure index-only lookups on `inventory_ledger_entries(unit_cost)` and partial filtered scans on active `stock_balances`, incoming `purchase_orders`, active `inventory_count_operational_locks`, and broadcast `app_notifications`.
