# RBAC Permission Catalog, Role Assignment & Endpoint Authorization Matrix

**Feature**: `021-company-dashboard-api`  
**Module**: `dashboard` (`modules.id = 1`, `routePrefix: '/'`)  
**Total Dashboard Permissions**: **69** (**1 reused**, **68 missing to insert**)  
**Total Endpoints Covered**: **102** (100% explicit authorization mapping)

---

## Section A: Permission Catalog Audit & Migration Diff

Every permission uses the existing catalog convention (`module.resource.action`, stored under `moduleKey: 'dashboard'`). Only `dashboard.analytics.view` already exists in `src/modules/rbac/registry/permissions.catalog.ts`; the remaining **68** keys will be added via an idempotent Phase 1 migration (`ON CONFLICT (key) DO NOTHING`) after Phase 0 approval.

| # | Permission Key | Resource | Action | Sensitivity | Status | Description |
|---|---|---|---|---|---|---|
| 1 | `dashboard.view` | `dashboard` | `view` | `STANDARD` | INSERT | Access the Company Dashboard module |
| 2 | `dashboard.overview.view` | `overview` | `view` | `STANDARD` | INSERT | View the Overview tab |
| 3 | `dashboard.kpis.view` | `kpis` | `view` | `STANDARD` | INSERT | View Dashboard KPI cards |
| 4 | `dashboard.attention.view` | `attention` | `view` | `STANDARD` | INSERT | View operational attention alerts |
| 5 | `dashboard.activity.view` | `activity` | `view` | `STANDARD` | INSERT | View recent operational activity |
| 6 | `dashboard.filters.use` | `filters` | `use` | `STANDARD` | INSERT | Use authorized branch and warehouse filters |
| 7 | `dashboard.export` | `export` | `export` | `SENSITIVE` | INSERT | Export permitted Dashboard data |
| 8 | `dashboard.customize` | `customize` | `customize` | `STANDARD` | INSERT | Customize personal Dashboard layout |
| 9 | `dashboard.products.view` | `products` | `view` | `STANDARD` | INSERT | View Products Dashboard tab |
| 10 | `dashboard.products.status.view` | `products.status` | `view` | `STANDARD` | INSERT | View product statuses |
| 11 | `dashboard.products.approval.view` | `products.approval` | `view` | `ELEVATED` | INSERT | View pending product approvals |
| 12 | `dashboard.products.catalog_health.view` | `products.catalog_health` | `view` | `STANDARD` | INSERT | View catalog completeness health |
| 13 | `dashboard.products.movement.view` | `products.movement` | `view` | `STANDARD` | INSERT | View product movement analysis |
| 14 | `dashboard.inventory.view` | `inventory` | `view` | `STANDARD` | INSERT | View Inventory Dashboard tab |
| 15 | `dashboard.inventory.balances.view` | `inventory.balances` | `view` | `STANDARD` | INSERT | View stock balances |
| 16 | `dashboard.inventory.low_stock.view` | `inventory.low_stock` | `view` | `STANDARD` | INSERT | View low-stock items |
| 17 | `dashboard.inventory.out_of_stock.view` | `inventory.out_of_stock` | `view` | `STANDARD` | INSERT | View out-of-stock items |
| 18 | `dashboard.inventory.valuation.view` | `inventory.valuation` | `view` | `SENSITIVE` | INSERT | View inventory cost valuation |
| 19 | `dashboard.inventory.incoming.view` | `inventory.incoming` | `view` | `STANDARD` | INSERT | View incoming inventory |
| 20 | `dashboard.inventory.reserved.view` | `inventory.reserved` | `view` | `STANDARD` | INSERT | View reserved quantities |
| 21 | `dashboard.inventory.damaged.view` | `inventory.damaged` | `view` | `STANDARD` | INSERT | View damaged and quarantined inventory |
| 22 | `dashboard.inventory.movements.view` | `inventory.movements` | `view` | `STANDARD` | INSERT | View stock movement summaries |
| 23 | `dashboard.inventory.locations.view` | `inventory.locations` | `view` | `STANDARD` | INSERT | View warehouse and location distribution |
| 24 | `dashboard.inventory.integrity.view` | `inventory.integrity` | `view` | `ELEVATED` | INSERT | View inventory integrity alerts |
| 25 | `dashboard.purchasing.view` | `purchasing` | `view` | `STANDARD` | INSERT | View Purchasing Dashboard tab |
| 26 | `dashboard.purchasing.orders.view` | `purchasing.orders` | `view` | `STANDARD` | INSERT | View purchase order summaries |
| 27 | `dashboard.purchasing.approvals.view` | `purchasing.approvals` | `view` | `ELEVATED` | INSERT | View pending PO approvals |
| 28 | `dashboard.purchasing.overdue.view` | `purchasing.overdue` | `view` | `STANDARD` | INSERT | View overdue purchase orders |
| 29 | `dashboard.purchasing.supplier_performance.view` | `purchasing.supplier_performance` | `view` | `ELEVATED` | INSERT | View supplier performance |
| 30 | `dashboard.purchasing.price_variance.view` | `purchasing.price_variance` | `view` | `SENSITIVE` | INSERT | View purchase price variance |
| 31 | `dashboard.receiving.view` | `receiving` | `view` | `STANDARD` | INSERT | View Receiving Dashboard tab |
| 32 | `dashboard.receiving.pending.view` | `receiving.pending` | `view` | `STANDARD` | INSERT | View pending receipts |
| 33 | `dashboard.receiving.history.view` | `receiving.history` | `view` | `STANDARD` | INSERT | View receiving history |
| 34 | `dashboard.receiving.discrepancies.view` | `receiving.discrepancies` | `view` | `ELEVATED` | INSERT | View receiving discrepancies |
| 35 | `dashboard.receiving.inspection.view` | `receiving.inspection` | `view` | `STANDARD` | INSERT | View inspection status |
| 36 | `dashboard.pos.view` | `pos` | `view` | `STANDARD` | INSERT | View POS Dashboard tab |
| 37 | `dashboard.pos.terminals.view` | `pos.terminals` | `view` | `STANDARD` | INSERT | View POS terminal statuses |
| 38 | `dashboard.pos.sessions.view` | `pos.sessions` | `view` | `STANDARD` | INSERT | View register sessions |
| 39 | `dashboard.pos.sales.view` | `pos.sales` | `view` | `SENSITIVE` | INSERT | View POS sales summaries |
| 40 | `dashboard.pos.payments.view` | `pos.payments` | `view` | `SENSITIVE` | INSERT | View payment summaries |
| 41 | `dashboard.pos.refunds.view` | `pos.refunds` | `view` | `SENSITIVE` | INSERT | View refund summaries |
| 42 | `dashboard.pos.cash_variance.view` | `pos.cash_variance` | `view` | `SENSITIVE` | INSERT | View cash discrepancies |
| 43 | `dashboard.shifts.view` | `shifts` | `view` | `STANDARD` | INSERT | View Employee Shifts Dashboard tab |
| 44 | `dashboard.shifts.active.view` | `shifts.active` | `view` | `STANDARD` | INSERT | View active shifts |
| 45 | `dashboard.shifts.schedule.view` | `shifts.schedule` | `view` | `STANDARD` | INSERT | View shift schedules |
| 46 | `dashboard.shifts.attendance.view` | `shifts.attendance` | `view` | `ELEVATED` | INSERT | View attendance summaries |
| 47 | `dashboard.shifts.exceptions.view` | `shifts.exceptions` | `view` | `ELEVATED` | INSERT | View shift exceptions |
| 48 | `dashboard.shifts.reconciliation.view` | `shifts.reconciliation` | `view` | `SENSITIVE` | INSERT | View shift reconciliation summaries |
| 49 | `dashboard.stock_count.view` | `stock_count` | `view` | `STANDARD` | INSERT | View Stock Count Dashboard tab |
| 50 | `dashboard.stock_count.active.view` | `stock_count.active` | `view` | `STANDARD` | INSERT | View active counts |
| 51 | `dashboard.stock_count.progress.view` | `stock_count.progress` | `view` | `STANDARD` | INSERT | View count progress |
| 52 | `dashboard.stock_count.variances.view` | `stock_count.variances` | `view` | `ELEVATED` | INSERT | View stock discrepancies |
| 53 | `dashboard.stock_count.recounts.view` | `stock_count.recounts` | `view` | `STANDARD` | INSERT | View recount requirements |
| 54 | `dashboard.stock_count.approvals.view` | `stock_count.approvals` | `view` | `ELEVATED` | INSERT | View pending count approvals |
| 55 | `dashboard.transfers.view` | `transfers` | `view` | `STANDARD` | INSERT | View Warehouse Transfers Dashboard tab |
| 56 | `dashboard.transfers.pending.view` | `transfers.pending` | `view` | `STANDARD` | INSERT | View pending transfers |
| 57 | `dashboard.transfers.in_transit.view` | `transfers.in_transit` | `view` | `STANDARD` | INSERT | View dispatched transfers |
| 58 | `dashboard.transfers.receiving.view` | `transfers.receiving` | `view` | `STANDARD` | INSERT | View transfer receiving status |
| 59 | `dashboard.transfers.exceptions.view` | `transfers.exceptions` | `view` | `ELEVATED` | INSERT | View transfer exceptions |
| 60 | `dashboard.notifications.view` | `notifications` | `view` | `STANDARD` | INSERT | View Dashboard notifications |
| 61 | `dashboard.notifications.read` | `notifications` | `read` | `STANDARD` | INSERT | Mark permitted notifications as read |
| 62 | `dashboard.notifications.acknowledge` | `notifications` | `acknowledge` | `ELEVATED` | INSERT | Acknowledge permitted notifications |
| 63 | `dashboard.analytics.view` | `analytics` | `view` | `STANDARD` | **REUSE** | View Dashboard analytics tab (existing) |
| 64 | `dashboard.analytics.inventory.view` | `analytics.inventory` | `view` | `ELEVATED` | INSERT | View inventory analytics |
| 65 | `dashboard.analytics.purchasing.view` | `analytics.purchasing` | `view` | `ELEVATED` | INSERT | View purchasing analytics |
| 66 | `dashboard.analytics.sales.view` | `analytics.sales` | `view` | `SENSITIVE` | INSERT | View sales analytics |
| 67 | `dashboard.analytics.suppliers.view` | `analytics.suppliers` | `view` | `ELEVATED` | INSERT | View supplier analytics |
| 68 | `dashboard.analytics.stock_accuracy.view` | `analytics.stock_accuracy` | `view` | `STANDARD` | INSERT | View stock accuracy analytics |
| 69 | `dashboard.analytics.financial.view` | `analytics.financial` | `view` | `CRITICAL` | INSERT | View financial analytics |

---

## Section B: Conservative Role-to-Permission Assignment Proposal

> Frontline staff (`cashier`, `pos_cashier`, `warehouse_operator`, `warehouse_picker`, `delivery_driver`, `line_cook`, `waiter`, `integration_service`, `customer_service`) receive **ZERO** executive/financial dashboard permissions (at most `dashboard.notifications.view` / `.read` if explicitly enabled for operational alerts). Financial permissions (`*.valuation.view`, `*.price_variance.view`, `*.cash_variance.view`, `dashboard.analytics.financial.view`) are restricted strictly to executive, finance, and audit roles.

| Existing Role Key (`default-roles.ts`) | Core & Overview | Domain Operational Tabs | Sensitive Financial / Variance Metrics | Export |
|---|---|---|---|---|
| `super_admin` | All (wildcard) | All | All | Yes |
| `system_owner`, `company_admin` | All core (incl. customize) | All operational tabs | Yes (all financial, valuation, cash variance) | Yes |
| `accountant`, `compliance_auditor`, `auditor` | Core view/overview/kpis/attention/filters | Inventory, Purchasing, Receiving, POS, Shifts, Stock Count, Transfers, Analytics | Yes (`valuation`, `price_variance`, `cash_variance`, `financial`) | Yes (`accountant`, `auditor`) |
| `branch_manager`, `store_manager` | Core view/overview/kpis/attention/activity/filters | Products, Inventory (non-valuation), Purchasing (non-PPV), Receiving, POS, Shifts, Stock Count, Transfers, Notifications | `pos.sales/payments/refunds`, `pos.cash_variance`, `shifts.reconciliation` (branch-scoped) | Branch-scoped |
| `inventory_manager`, `warehouse_manager`, `stock_controller` | Core view/overview/kpis/attention/filters | Products, Inventory, Receiving, Stock Count, Transfers, Notifications, Inventory/Stock Accuracy Analytics | `inventory.valuation` (`inventory_manager` only) | Domain-scoped (`inventory_manager`) |
| `warehouse_supervisor` | Core view/overview/attention/filters | Inventory (non-valuation), Receiving, Stock Count (non-approval), Transfers, Notifications | No | No |
| `procurement_specialist` | Core view/overview/filters | Products (status/health), Purchasing, Receiving, Supplier Analytics | No (`price_variance` excluded) | No |
| `pos_manager`, `pos_supervisor` | Core view/overview/kpis/attention/filters | POS, Shifts, Notifications, Sales Analytics (`pos_manager`) | `pos.sales/payments/refunds`, `pos.cash_variance`, `shifts.reconciliation` | `pos_manager` only |
| `sales_manager` | Core view/overview/kpis/filters | Products, POS sales/refunds, Sales Analytics, Notifications | `pos.sales`, `analytics.sales` (no cash variance or cost valuation) | Sales-scoped |
| `product_manager` | Core view/overview/filters | Products (all), Inventory (balances/low/OOS), Notifications | No | No |

---

## Section C: Complete Permission-to-Endpoint Matrix (All 102 Endpoints)

All endpoints require: **(1)** valid authenticated Supabase user mapped to active non-blocked `Employee`, **(2)** `dashboard.view` + endpoint-specific permission(s), **(3)** company scope resolved from user context, and **(4)** branch/warehouse scope validation (`dashboard.filters.use` required when supplying `branch_id`/`warehouse_id` filters).

### C.1 Auth & Overview (6 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields (Secondary Gate) | RLS Policies / DB Enforcement | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/auth/permissions` | Authenticated employee (`dashboard.view` optional—returns effective map) | User assignments | None | `employees`, `employee_role_assignments`, `assignment_scopes`, `user_permission_overrides` | Read-only |
| `GET` | `/api/dashboard/overview/summary` | `dashboard.view` + `dashboard.overview.view` | Company / Branch / Warehouse | `stock_valuation` (`dashboard.inventory.valuation.view`), `cash_reconciliation_discrepancies` (`dashboard.pos.cash_variance.view`) | Company + authorized branch/warehouse predicates + RLS | Read-only |
| `GET` | `/api/dashboard/overview/kpis` | `dashboard.view` + `dashboard.kpis.view` | Company / Branch / Warehouse | Same as `/summary` | Same as `/summary` | Read-only |
| `GET` | `/api/dashboard/overview/attention` | `dashboard.view` + `dashboard.attention.view` | Company / Branch / Warehouse | Alerts filtered per `required_permission` & scope | Multi-module scope filtering | Read-only |
| `GET` | `/api/dashboard/overview/activity` | `dashboard.view` + `dashboard.activity.view` | Company / Branch / Warehouse | Monetary totals hidden without financial perms | `inventory_transactions`, `purchase_*`, `pos_register_sessions`, `inventory_count_sessions`, `inventory_transfers` | Read-only |
| `GET` | `/api/dashboard/overview/trends` | `dashboard.view` + `dashboard.overview.view` | Company / Branch / Warehouse | Sales/valuation series (`dashboard.analytics.financial.view`) | `sales_invoices`, `inventory_ledger_entries`, `purchase_orders`, `inventory_transfers` | Read-only |

### C.2 Products (9 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/products/summary` | `dashboard.products.view` | Company | None | `products_select_policy` (`company_id`) | Read-only |
| `GET` | `/api/dashboard/products/statuses` | `dashboard.products.view` + `dashboard.products.status.view` | Company | None | `products_select_policy` | Read-only |
| `GET` | `/api/dashboard/products/pending-approval` | `dashboard.products.view` + `dashboard.products.approval.view` | Company | Approval notes/actors | `products_select_policy`, `product_approval_history` | Read-only |
| `GET` | `/api/dashboard/products/catalog-health` | `dashboard.products.view` + `dashboard.products.catalog_health.view` | Company | None | `products_select_policy` | Read-only |
| `GET` | `/api/dashboard/products/missing-data` | `dashboard.products.view` + `dashboard.products.catalog_health.view` | Company | None | `products_select_policy` | Read-only |
| `GET` | `/api/dashboard/products/top-moving` | `dashboard.products.view` + `dashboard.products.movement.view` | Company / Branch / Warehouse | Revenue omitted without `dashboard.pos.sales.view` | `products`, `inventory_ledger_entries`, `sales_invoice_lines` | Read-only |
| `GET` | `/api/dashboard/products/slow-moving` | `dashboard.products.view` + `dashboard.products.movement.view` | Company / Branch / Warehouse | Same | Same | Read-only |
| `GET` | `/api/dashboard/products/non-moving` | `dashboard.products.view` + `dashboard.products.movement.view` | Company / Branch / Warehouse | Same | Same | Read-only |
| `GET` | `/api/dashboard/products/:productId` | `dashboard.products.view` | Company / Branch / Warehouse | Cost/valuation omitted without `dashboard.inventory.valuation.view` | `products`, `product_variants`, `stock_balances` | Read-only |

### C.3 Inventory (13 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/inventory/summary` | `dashboard.inventory.view` | Company / Branch / Warehouse | `total_valuation` (`dashboard.inventory.valuation.view`) | `stock_balances`, `warehouses` | Read-only |
| `GET` | `/api/dashboard/inventory/balances` | `dashboard.inventory.view` + `dashboard.inventory.balances.view` | Company / Branch / Warehouse | `unit_cost`, `valuation_amount` (`dashboard.inventory.valuation.view`) | `stock_balances`, `inventory_reorder_policies` | Read-only |
| `GET` | `/api/dashboard/inventory/low-stock` | `dashboard.inventory.view` + `dashboard.inventory.low_stock.view` | Company / Branch / Warehouse | Cost omitted without valuation perm | `stock_balances`, `inventory_reorder_policies` | Read-only |
| `GET` | `/api/dashboard/inventory/out-of-stock` | `dashboard.inventory.view` + `dashboard.inventory.out_of_stock.view` | Company / Branch / Warehouse | None | `stock_balances` | Read-only |
| `GET` | `/api/dashboard/inventory/valuation` | `dashboard.inventory.view` + `dashboard.inventory.valuation.view` | Company / Branch / Warehouse | `unit_cost`, `total_valuation` (SENSITIVE) | `stock_balances`, `inventory_ledger_entries` | Read-only |
| `GET` | `/api/dashboard/inventory/incoming` | `dashboard.inventory.view` + `dashboard.inventory.incoming.view` | Company / Branch / Warehouse | `unit_price`/`po_total` (`dashboard.purchasing.orders.view`) | `purchase_orders`, `purchase_order_lines` | Read-only |
| `GET` | `/api/dashboard/inventory/reserved` | `dashboard.inventory.view` + `dashboard.inventory.reserved.view` | Company / Branch / Warehouse | None | `stock_reservations`, `stock_reservation_lines` | Read-only |
| `GET` | `/api/dashboard/inventory/damaged` | `dashboard.inventory.view` + `dashboard.inventory.damaged.view` | Company / Branch / Warehouse | Cost omitted without valuation perm | `stock_balances` | Read-only |
| `GET` | `/api/dashboard/inventory/movements` | `dashboard.inventory.view` + `dashboard.inventory.movements.view` | Company / Branch / Warehouse | `unit_cost`, `movement_value` (`dashboard.inventory.valuation.view`) | `inventory_ledger_entries`, `inventory_transactions` | Read-only |
| `GET` | `/api/dashboard/inventory/by-warehouse` | `dashboard.inventory.view` + `dashboard.inventory.locations.view` | Company / Branch / Warehouse | Valuation omitted without valuation perm | `stock_balances`, `warehouses` | Read-only |
| `GET` | `/api/dashboard/inventory/by-location` | `dashboard.inventory.view` + `dashboard.inventory.locations.view` | Company / Branch / Warehouse | Same | `stock_balances`, `warehouse_locations` | Read-only |
| `GET` | `/api/dashboard/inventory/slow-moving` | `dashboard.inventory.view` + `dashboard.inventory.movements.view` | Company / Branch / Warehouse | Valuation omitted without valuation perm | `stock_balances`, `inventory_ledger_entries` | Read-only |
| `GET` | `/api/dashboard/inventory/integrity` | `dashboard.inventory.view` + `dashboard.inventory.integrity.view` | Company / Branch / Warehouse | Negative override audit actors | `stock_balances`, `stock_reconciliations`, `inventory_ledger_entries` | Read-only |

### C.4 Purchasing & Receiving (15 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/purchasing/summary` | `dashboard.purchasing.view` | Company / Branch / Warehouse | Committed financial value (`dashboard.purchasing.orders.view`) | `purchase_orders`, `purchase_order_lines` | Read-only |
| `GET` | `/api/dashboard/purchasing/orders` | `dashboard.purchasing.view` + `dashboard.purchasing.orders.view` | Company / Branch / Warehouse | Order financial totals | `purchase_orders` | Read-only |
| `GET` | `/api/dashboard/purchasing/pending-approval` | `dashboard.purchasing.view` + `dashboard.purchasing.approvals.view` | Company / Branch / Warehouse | Order financial totals | `purchase_orders`, `purchase_order_approvals` | Read-only |
| `GET` | `/api/dashboard/purchasing/awaiting-delivery` | `dashboard.purchasing.view` + `dashboard.purchasing.orders.view` | Company / Branch / Warehouse | Order financial totals | `purchase_orders` | Read-only |
| `GET` | `/api/dashboard/purchasing/partially-received` | `dashboard.purchasing.view` + `dashboard.purchasing.orders.view` | Company / Branch / Warehouse | Order financial totals | `purchase_orders`, `purchase_order_lines` | Read-only |
| `GET` | `/api/dashboard/purchasing/overdue` | `dashboard.purchasing.view` + `dashboard.purchasing.overdue.view` | Company / Branch / Warehouse | Order financial totals | `purchase_orders` | Read-only |
| `GET` | `/api/dashboard/purchasing/supplier-performance` | `dashboard.purchasing.view` + `dashboard.purchasing.supplier_performance.view` | Company / Branch / Warehouse | Variance totals (`dashboard.purchasing.price_variance.view`) | `suppliers`, `supplier_evaluations`, `purchase_orders`, `purchase_receipts` | Read-only |
| `GET` | `/api/dashboard/purchasing/price-variance` | `dashboard.purchasing.view` + `dashboard.purchasing.price_variance.view` | Company / Branch / Warehouse | `po_price_base`, `actual_price_base`, `variance_total_amount` | `purchase_price_variances` | Read-only |
| `GET` | `/api/dashboard/purchasing/lead-time` | `dashboard.purchasing.view` + `dashboard.purchasing.supplier_performance.view` | Company / Branch / Warehouse | None | `purchase_orders`, `purchase_receipts` | Read-only |
| `GET` | `/api/dashboard/receiving/summary` | `dashboard.receiving.view` | Company / Branch / Warehouse | Variance amounts (`dashboard.purchasing.price_variance.view`) | `purchase_receipts`, `purchase_receipt_lines` | Read-only |
| `GET` | `/api/dashboard/receiving/pending` | `dashboard.receiving.view` + `dashboard.receiving.pending.view` | Company / Branch / Warehouse | None | `purchase_orders`, `purchase_order_lines`, `purchase_receipts` | Read-only |
| `GET` | `/api/dashboard/receiving/history` | `dashboard.receiving.view` + `dashboard.receiving.history.view` | Company / Branch / Warehouse | Price variance (`dashboard.purchasing.price_variance.view`) | `purchase_receipts`, `purchase_receipt_lines` | Read-only |
| `GET` | `/api/dashboard/receiving/discrepancies` | `dashboard.receiving.view` + `dashboard.receiving.discrepancies.view` | Company / Branch / Warehouse | Price discrepancy (`dashboard.purchasing.price_variance.view`) | `purchase_receipt_lines`, `purchase_price_variances` | Read-only |
| `GET` | `/api/dashboard/receiving/inspection` | `dashboard.receiving.view` + `dashboard.receiving.inspection.view` | Company / Branch / Warehouse | None | `purchase_receipt_inspections`, `purchase_receipt_lines` | Read-only |
| `GET` | `/api/dashboard/receiving/supplier-variance` | `dashboard.receiving.view` + `dashboard.receiving.discrepancies.view` | Company / Branch / Warehouse | Net PPV (`dashboard.purchasing.price_variance.view`) | `purchase_receipts`, `purchase_receipt_lines`, `purchase_price_variances` | Read-only |

### C.5 POS & Employee Shifts (16 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/pos/summary` | `dashboard.pos.view` | Company / Branch / Warehouse | `sales_total` (`dashboard.pos.sales.view`), `cash_variance` (`dashboard.pos.cash_variance.view`) | `pos_terminals`, `pos_register_sessions`, `sales_invoices` | Read-only |
| `GET` | `/api/dashboard/pos/terminals` | `dashboard.pos.view` + `dashboard.pos.terminals.view` | Company / Branch / Warehouse | None | `pos_terminals`, `pos_devices` | Read-only |
| `GET` | `/api/dashboard/pos/register-sessions` | `dashboard.pos.view` + `dashboard.pos.sessions.view` | Company / Branch | `cash_variance`, `actual_closing_cash` (`dashboard.pos.cash_variance.view`) | `pos_register_sessions`, `pos_cash_registers` | Read-only |
| `GET` | `/api/dashboard/pos/active-sessions` | `dashboard.pos.view` + `dashboard.pos.sessions.view` | Company / Branch | Cash totals gated by `dashboard.pos.sales.view` | `pos_register_sessions`, `pos_sessions` | Read-only |
| `GET` | `/api/dashboard/pos/awaiting-close` | `dashboard.pos.view` + `dashboard.pos.sessions.view` | Company / Branch | `cash_variance` (`dashboard.pos.cash_variance.view`) | `pos_register_sessions` | Read-only |
| `GET` | `/api/dashboard/pos/sales-summary` | `dashboard.pos.view` + `dashboard.pos.sales.view` | Company / Branch / Warehouse | Gross/net sales totals | `sales_invoices` | Read-only |
| `GET` | `/api/dashboard/pos/payment-summary` | `dashboard.pos.view` + `dashboard.pos.payments.view` | Company / Branch | Payment method amounts | `payment_transactions` | Read-only |
| `GET` | `/api/dashboard/pos/refunds` | `dashboard.pos.view` + `dashboard.pos.refunds.view` | Company / Branch | Refund totals | `refund_requests`, `refund_payments` | Read-only |
| `GET` | `/api/dashboard/pos/cash-variances` | `dashboard.pos.view` + `dashboard.pos.cash_variance.view` | Company / Branch | `expected_cash`, `actual_cash`, `cash_variance` | `pos_register_sessions`, `pos_session_cash_movements` | Read-only |
| `GET` | `/api/dashboard/shifts/summary` | `dashboard.shifts.view` | Company / Branch | `sales_total` (`dashboard.pos.sales.view`) | `pos_employee_shifts` | Read-only |
| `GET` | `/api/dashboard/shifts/active` | `dashboard.shifts.view` + `dashboard.shifts.active.view` | Company / Branch | `sales_total` (`dashboard.pos.sales.view`) | `pos_employee_shifts` | Read-only |
| `GET` | `/api/dashboard/shifts/upcoming` | `dashboard.shifts.view` + `dashboard.shifts.schedule.view` | Company / Branch | None | `calendar_events`, `stores` | Read-only |
| `GET` | `/api/dashboard/shifts/completed` | `dashboard.shifts.view` + `dashboard.shifts.active.view` | Company / Branch | `sales_total` (`dashboard.pos.sales.view`) | `pos_employee_shifts` | Read-only |
| `GET` | `/api/dashboard/shifts/exceptions` | `dashboard.shifts.view` + `dashboard.shifts.exceptions.view` | Company / Branch | `cash_variance` (`dashboard.pos.cash_variance.view`) | `pos_employee_shifts`, `pos_register_sessions` | Read-only |
| `GET` | `/api/dashboard/shifts/attendance` | `dashboard.shifts.view` + `dashboard.shifts.attendance.view` | Company / Branch | None (no PII) | `pos_employee_shifts` | Read-only |
| `GET` | `/api/dashboard/shifts/reconciliation` | `dashboard.shifts.view` + `dashboard.shifts.reconciliation.view` | Company / Branch | `expected_cash`, `actual_cash`, `cash_variance` | `pos_employee_shifts`, `pos_register_sessions` | Read-only |

### C.6 Stock Count & Warehouse Transfers (16 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/stock-count/summary` | `dashboard.stock_count.view` | Company / Branch / Warehouse | `variance_value` (`dashboard.inventory.valuation.view`) | `inventory_count_sessions`, `inventory_count_variances` (Phase 7 RLS hardening) | Read-only |
| `GET` | `/api/dashboard/stock-count/active` | `dashboard.stock_count.view` + `dashboard.stock_count.active.view` | Company / Branch / Warehouse | Blind-count expected qty omitted if employee lacks review perm | `inventory_count_sessions`, `inventory_count_operational_locks` | Read-only |
| `GET` | `/api/dashboard/stock-count/planned` | `dashboard.stock_count.view` + `dashboard.stock_count.active.view` | Company / Branch / Warehouse | None | `inventory_count_sessions`, `inventory_count_plans` | Read-only |
| `GET` | `/api/dashboard/stock-count/awaiting-review` | `dashboard.stock_count.view` + `dashboard.stock_count.progress.view` | Company / Branch / Warehouse | `variance_value` (`dashboard.inventory.valuation.view`) | `inventory_count_sessions`, `inventory_count_variances` | Read-only |
| `GET` | `/api/dashboard/stock-count/awaiting-approval` | `dashboard.stock_count.view` + `dashboard.stock_count.approvals.view` | Company / Branch / Warehouse | `variance_value` (`dashboard.inventory.valuation.view`) | `inventory_count_sessions`, `inventory_count_variances` | Read-only |
| `GET` | `/api/dashboard/stock-count/variances` | `dashboard.stock_count.view` + `dashboard.stock_count.variances.view` | Company / Branch / Warehouse | `unit_cost`, `variance_value` (`dashboard.inventory.valuation.view`) | `inventory_count_variances` | Read-only |
| `GET` | `/api/dashboard/stock-count/recounts` | `dashboard.stock_count.view` + `dashboard.stock_count.recounts.view` | Company / Branch / Warehouse | None | `inventory_count_recounts`, `inventory_count_variances` | Read-only |
| `GET` | `/api/dashboard/stock-count/:countId` | `dashboard.stock_count.view` + `dashboard.stock_count.progress.view` | Company / Branch / Warehouse | `variance_value` (`dashboard.inventory.valuation.view`) | `inventory_count_sessions`, `snapshot_items`, `entries`, `operational_locks` | Read-only |
| `GET` | `/api/dashboard/transfers/summary` | `dashboard.transfers.view` | Company / Branch / Warehouse | Transfer valuation (`dashboard.inventory.valuation.view`) | `inventory_transfers`, `inventory_transfer_items` (`can_access_transfer`) | Read-only |
| `GET` | `/api/dashboard/transfers/pending` | `dashboard.transfers.view` + `dashboard.transfers.pending.view` | Company / Branch / Warehouse | Same | `inventory_transfers` | Read-only |
| `GET` | `/api/dashboard/transfers/awaiting-approval` | `dashboard.transfers.view` + `dashboard.transfers.pending.view` | Company / Branch / Warehouse | Same | `inventory_transfers` | Read-only |
| `GET` | `/api/dashboard/transfers/preparing` | `dashboard.transfers.view` + `dashboard.transfers.pending.view` | Company / Branch / Warehouse | Same | `inventory_transfers`, `inventory_transfer_pickings` | Read-only |
| `GET` | `/api/dashboard/transfers/in-transit` | `dashboard.transfers.view` + `dashboard.transfers.in_transit.view` | Company / Branch / Warehouse | Same | `inventory_transfers`, `inventory_transfer_dispatches` | Read-only |
| `GET` | `/api/dashboard/transfers/partial-receiving` | `dashboard.transfers.view` + `dashboard.transfers.receiving.view` | Company / Branch / Warehouse | Same | `inventory_transfers`, `inventory_transfer_receipts` | Read-only |
| `GET` | `/api/dashboard/transfers/exceptions` | `dashboard.transfers.view` + `dashboard.transfers.exceptions.view` | Company / Branch / Warehouse | Loss valuation (`dashboard.inventory.valuation.view`) | `inventory_transfer_exceptions` | Read-only |
| `GET` | `/api/dashboard/transfers/history` | `dashboard.transfers.view` | Company / Branch / Warehouse | Valuation (`dashboard.inventory.valuation.view`) | `inventory_transfers` | Read-only |

### C.7 Notifications (8 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/notifications/summary` | `dashboard.notifications.view` | Recipient + Target Perm + Branch | None | `app_notifications`, `app_notification_receipts` | Read-only |
| `GET` | `/api/dashboard/notifications` | `dashboard.notifications.view` | Recipient + Target Perm + Branch | Related entity validated | `app_notifications`, `app_notification_receipts` | Read-only |
| `GET` | `/api/dashboard/notifications/unread` | `dashboard.notifications.view` | Recipient + Target Perm + Branch | Same | `app_notifications`, `app_notification_receipts` | Read-only |
| `GET` | `/api/dashboard/notifications/critical` | `dashboard.notifications.view` | Recipient + Target Perm + Branch | Same | `app_notifications`, `app_notification_receipts` | Read-only |
| `GET` | `/api/dashboard/notifications/:notificationId` | `dashboard.notifications.view` | Recipient ownership / Target Perm / Branch | Blocks cross-employee access | `app_notifications`, `app_notification_receipts` | Read-only |
| `POST` | `/api/dashboard/notifications/:notificationId/read` | `dashboard.notifications.view` + `dashboard.notifications.read` | Recipient ownership / Target Perm / Branch | None | `app_notification_receipts` (`employee_id = current_employee_id()`) | Action (Mark Read) |
| `POST` | `/api/dashboard/notifications/:notificationId/acknowledge` | `dashboard.notifications.view` + `dashboard.notifications.acknowledge` | Recipient ownership / Target Perm / Branch | Audited in `security_audit_logs` | `app_notification_receipts` (`employee_id = current_employee_id()`) | Action (Acknowledge) |
| `POST` | `/api/dashboard/notifications/read-all` | `dashboard.notifications.view` + `dashboard.notifications.read` | User's accessible notifications only | None | `app_notification_receipts` | Action (Bulk Read) |

### C.8 Analytics & Exports (19 Endpoints)
| Method | Endpoint | Required Permission(s) | Scope | Sensitive Fields | Applicable RLS | Mode |
|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard/analytics/inventory-valuation` | `dashboard.analytics.view` + `dashboard.analytics.inventory.view` + `dashboard.analytics.financial.view` | Company / Branch / Warehouse | Monetary valuation | `inventory_ledger_entries`, `stock_balances` | Read-only |
| `GET` | `/api/dashboard/analytics/inventory-turnover` | `dashboard.analytics.view` + `dashboard.analytics.inventory.view` + `dashboard.analytics.financial.view` | Company / Branch / Warehouse | COGS & valuation | `sales_invoice_lines`, `inventory_ledger_entries` | Read-only |
| `GET` | `/api/dashboard/analytics/days-of-inventory` | `dashboard.analytics.view` + `dashboard.analytics.inventory.view` | Company / Branch / Warehouse | None | `stock_balances`, `sales_invoice_lines` | Read-only |
| `GET` | `/api/dashboard/analytics/dead-stock` | `dashboard.analytics.view` + `dashboard.analytics.inventory.view` | Company / Branch / Warehouse | Dead-stock value (`dashboard.analytics.financial.view`) | `stock_balances`, `inventory_ledger_entries` | Read-only |
| `GET` | `/api/dashboard/analytics/stock-accuracy` | `dashboard.analytics.view` + `dashboard.analytics.stock_accuracy.view` | Company / Branch / Warehouse | Variance value (`dashboard.analytics.financial.view`) | `inventory_count_sessions`, `inventory_count_variances` | Read-only |
| `GET` | `/api/dashboard/analytics/supplier-reliability` | `dashboard.analytics.view` + `dashboard.analytics.suppliers.view` | Company / Branch / Warehouse | None | `purchase_orders`, `purchase_receipts`, `suppliers` | Read-only |
| `GET` | `/api/dashboard/analytics/receiving-lead-time` | `dashboard.analytics.view` + `dashboard.analytics.purchasing.view` | Company / Branch / Warehouse | None | `purchase_orders`, `purchase_receipts` | Read-only |
| `GET` | `/api/dashboard/analytics/purchase-price-variance` | `dashboard.analytics.view` + `dashboard.analytics.purchasing.view` + `dashboard.analytics.financial.view` | Company / Branch / Warehouse | Price variance financials | `purchase_price_variances` | Read-only |
| `GET` | `/api/dashboard/analytics/sales-by-branch` | `dashboard.analytics.view` + `dashboard.analytics.sales.view` + `dashboard.analytics.financial.view` | Company / Branch | Revenue totals | `sales_invoices`, `branches` | Read-only |
| `GET` | `/api/dashboard/analytics/sales-by-terminal` | `dashboard.analytics.view` + `dashboard.analytics.sales.view` + `dashboard.analytics.financial.view` | Company / Branch / Warehouse | Revenue totals | `sales_invoices`, `pos_terminals` | Read-only |
| `GET` | `/api/dashboard/analytics/sales-by-employee` | `dashboard.analytics.view` + `dashboard.analytics.sales.view` + `dashboard.analytics.financial.view` | Company / Branch | Revenue totals (no HR PII) | `sales_invoices`, `pos_employee_shifts` | Read-only |
| `GET` | `/api/dashboard/analytics/refund-rate` | `dashboard.analytics.view` + `dashboard.analytics.sales.view` + `dashboard.analytics.financial.view` | Company / Branch | Refund & sales totals | `refund_requests`, `sales_invoices` | Read-only |
| `GET` | `/api/dashboard/analytics/payment-mix` | `dashboard.analytics.view` + `dashboard.analytics.sales.view` + `dashboard.analytics.financial.view` | Company / Branch | Payment amounts | `payment_transactions` | Read-only |
| `GET` | `/api/dashboard/analytics/cash-variance-trends` | `dashboard.analytics.view` + `dashboard.analytics.financial.view` | Company / Branch | Cash variance amounts | `pos_register_sessions` | Read-only |
| `GET` | `/api/dashboard/analytics/stock-count-trends` | `dashboard.analytics.view` + `dashboard.analytics.stock_accuracy.view` | Company / Branch / Warehouse | Variance value (`dashboard.analytics.financial.view`) | `inventory_count_sessions`, `inventory_count_variances` | Read-only |
| `GET` | `/api/dashboard/analytics/transfer-lead-time` | `dashboard.analytics.view` + `dashboard.analytics.inventory.view` | Company / Branch / Warehouse | None | `inventory_transfers`, `dispatches`, `receipts` | Read-only |
| `POST` | `/api/dashboard/export` | `dashboard.export` + dataset permission(s) | Company / Branch / Warehouse | Column redaction per sensitive permissions; audited | Underlying dataset tables + `dashboard_export_jobs` | Action (Export) |
| `GET` | `/api/dashboard/export/:exportId/status` | `dashboard.export` + job owner (`requested_by_employee_id = current`) | Owner employee | None | `dashboard_export_jobs` | Read-only |
| `GET` | `/api/dashboard/export/:exportId/download` | `dashboard.export` + job owner + underlying dataset perm | Owner employee | Audited download | `dashboard_export_jobs` + Supabase Storage signed URL | Action (Download) |

---

## Section D: Permission-to-UI-Component Matrix

| UI Component / Element | Required Permission(s) | Behavior When Denied |
|---|---|---|
| Dashboard Navigation Entry | `dashboard.view` | Hide route/sidebar link; guard redirects to `/unauthorized` |
| Branch & Warehouse Filter Bar | `dashboard.filters.use` | Disable/hide filter selectors; show assigned scope badge |
| Customize Layout Button | `dashboard.customize` | Hide customization controls |
| Export Button & Format Picker | `dashboard.export` + active tab/dataset permission | Hide export control; exclude unpermitted columns from column picker |
| Overview Tab | `dashboard.overview.view` | Hide Overview tab |
| Overview KPI Cards (Products/Inv/PO/POS/SC) | `dashboard.kpis.view` (+ `dashboard.inventory.valuation.view`, `dashboard.pos.cash_variance.view` for sensitive cards) | Hide KPI strip or mask sensitive valuation/cash-variance cards |
| Attention Alerts Panel | `dashboard.attention.view` | Hide Attention panel; drill-down links disabled if user lacks alert's `required_permission` |
| Recent Activity Feed | `dashboard.activity.view` | Hide Activity feed |
| Products Tab & Sub-panels | `dashboard.products.view` + sub-perms (`status`, `approval`, `catalog_health`, `movement`) | Hide unauthorized tab/sub-panels |
| Inventory Tab, Columns & Sub-panels | `dashboard.inventory.view` + sub-perms (`balances`, `low_stock`, `out_of_stock`, `valuation`, `incoming`, `reserved`, `damaged`, `movements`, `locations`, `integrity`) | Hide `Unit Cost` & `Valuation` columns when `dashboard.inventory.valuation.view` is `false` |
| Purchasing Tab & PPV Columns | `dashboard.purchasing.view` + sub-perms (`orders`, `approvals`, `overdue`, `supplier_performance`, `price_variance`) | Hide PPV tab/columns when `price_variance.view` is `false` |
| Receiving Tab & Sub-panels | `dashboard.receiving.view` + sub-perms (`pending`, `history`, `discrepancies`, `inspection`) | Hide unauthorized sub-panels |
| POS Tab, Sales & Cash Variance Columns | `dashboard.pos.view` + sub-perms (`terminals`, `sessions`, `sales`, `payments`, `refunds`, `cash_variance`) | Hide sales totals, refunds, and cash variance columns unless explicitly granted |
| Employee Shifts Tab & Reconciliation | `dashboard.shifts.view` + sub-perms (`active`, `schedule`, `attendance`, `exceptions`, `reconciliation`) | Hide reconciliation financial columns unless `dashboard.shifts.reconciliation.view` is `true` |
| Stock Count Tab & Restrictions Banner | `dashboard.stock_count.view` + sub-perms (`active`, `progress`, `variances`, `recounts`, `approvals`) | Hide variance values without `valuation.view`; hide blind expected quantities |
| Transfers Tab & Exceptions | `dashboard.transfers.view` + sub-perms (`pending`, `in_transit`, `receiving`, `exceptions`) | Hide unauthorized transfer sub-panels |
| Notifications Tab & Read/Ack Buttons | `dashboard.notifications.view`; `read` for Mark Read; `acknowledge` for Acknowledge | Hide Read / Acknowledge buttons independently if action permission missing |
| Analytics Tab & Financial Charts | `dashboard.analytics.view` + domain analytics perms (`inventory`, `purchasing`, `sales`, `suppliers`, `stock_accuracy`, `financial`) | Hide financial valuation, PPV, revenue, and cash-variance charts when `dashboard.analytics.financial.view` is `false` |
