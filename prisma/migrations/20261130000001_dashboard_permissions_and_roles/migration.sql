-- =============================================================================
-- Migration: 20261130000001_dashboard_permissions_and_roles
-- Feature: 021-company-dashboard-api (Migration A)
-- Description: Idempotently insert the 68 missing dashboard.* permissions under
--              existing module 'dashboard' (reusing existing dashboard.analytics.view),
--              apply conservative role_permissions grants per permission-matrix.md,
--              and record an immutable entry in security_audit_logs.
-- =============================================================================

-- 1. Ensure 'dashboard' module exists (idempotent safety check)
INSERT INTO public.modules (id, key, name, description, icon, route_prefix, display_order, is_active, is_nav_visible)
VALUES (1, 'dashboard', 'Executive Dashboard', 'Unified Company-Wide Inventory & POS Operations Dashboard', 'LayoutDashboard', '/', 1, TRUE, TRUE)
ON CONFLICT (key) DO NOTHING;

-- 2. Insert 68 missing dashboard.* permissions (preserving existing dashboard.analytics.view)
WITH perm_seed (key, resource, action, display_name, description, sensitivity) AS (
  VALUES
    -- Core (8)
    ('dashboard.view', 'dashboard', 'view', 'Access Company Dashboard', 'Access the Company Operations Dashboard module', 'STANDARD'),
    ('dashboard.overview.view', 'overview', 'view', 'View Dashboard Overview', 'View the Executive Overview tab and summaries', 'STANDARD'),
    ('dashboard.kpis.view', 'kpis', 'view', 'View Dashboard KPIs', 'View unified Dashboard KPI cards', 'STANDARD'),
    ('dashboard.attention.view', 'attention', 'view', 'View Operational Attention Alerts', 'View prioritized operational attention alerts', 'STANDARD'),
    ('dashboard.activity.view', 'activity', 'view', 'View Operational Activity Feed', 'View recent cross-module operational activity', 'STANDARD'),
    ('dashboard.filters.use', 'filters', 'use', 'Use Dashboard Scope Filters', 'Apply authorized branch and warehouse filters on dashboard views', 'STANDARD'),
    ('dashboard.export', 'export', 'export', 'Export Dashboard Data', 'Export permitted dashboard datasets to CSV or Excel', 'SENSITIVE'),
    ('dashboard.customize', 'customize', 'customize', 'Customize Dashboard Layout', 'Customize personal dashboard tab and widget preferences', 'STANDARD'),
    -- Products (5)
    ('dashboard.products.view', 'products', 'view', 'View Products Dashboard', 'View the Products Dashboard tab and product summaries', 'STANDARD'),
    ('dashboard.products.status.view', 'products.status', 'view', 'View Product Statuses', 'View product lifecycle status distribution', 'STANDARD'),
    ('dashboard.products.approval.view', 'products.approval', 'view', 'View Pending Product Approvals', 'View products awaiting approval and approval history', 'ELEVATED'),
    ('dashboard.products.catalog_health.view', 'products.catalog_health', 'view', 'View Catalog Completeness Health', 'View catalog completeness health and missing mandatory fields', 'STANDARD'),
    ('dashboard.products.movement.view', 'products.movement', 'view', 'View Product Movement Health', 'View top-moving, slow-moving, and non-moving products', 'STANDARD'),
    -- Inventory (11)
    ('dashboard.inventory.view', 'inventory', 'view', 'View Inventory Dashboard', 'View the Inventory Dashboard tab and summary', 'STANDARD'),
    ('dashboard.inventory.balances.view', 'inventory.balances', 'view', 'View Stock Balances', 'View on-hand, available, reserved, and restricted stock balances', 'STANDARD'),
    ('dashboard.inventory.low_stock.view', 'inventory.low_stock', 'view', 'View Low-Stock Items', 'View items at or below effective reorder thresholds', 'STANDARD'),
    ('dashboard.inventory.out_of_stock.view', 'inventory.out_of_stock', 'view', 'View Out-of-Stock Items', 'View items with zero available stock', 'STANDARD'),
    ('dashboard.inventory.valuation.view', 'inventory.valuation', 'view', 'View Inventory Cost Valuation', 'View ledger-cost inventory valuation and unit cost columns', 'SENSITIVE'),
    ('dashboard.inventory.incoming.view', 'inventory.incoming', 'view', 'View Incoming Inventory', 'View expected incoming inventory from approved purchase orders', 'STANDARD'),
    ('dashboard.inventory.reserved.view', 'inventory.reserved', 'view', 'View Reserved Inventory', 'View active stock reservations and reserved quantities', 'STANDARD'),
    ('dashboard.inventory.damaged.view', 'inventory.damaged', 'view', 'View Damaged & Quarantined Stock', 'View damaged, quarantined, expired, and blocked stock', 'STANDARD'),
    ('dashboard.inventory.movements.view', 'inventory.movements', 'view', 'View Stock Movements', 'View inventory movement history and slow-moving stock', 'STANDARD'),
    ('dashboard.inventory.locations.view', 'inventory.locations', 'view', 'View Warehouse & Location Distribution', 'View stock distribution across warehouses and storage bins', 'STANDARD'),
    ('dashboard.inventory.integrity.view', 'inventory.integrity', 'view', 'View Inventory Integrity Alerts', 'View negative stock anomalies and reconciliation discrepancies', 'ELEVATED'),
    -- Purchasing (6)
    ('dashboard.purchasing.view', 'purchasing', 'view', 'View Purchasing Dashboard', 'View the Purchasing Dashboard tab and summary', 'STANDARD'),
    ('dashboard.purchasing.orders.view', 'purchasing.orders', 'view', 'View Purchase Orders Summary', 'View purchase order pipeline lists and totals', 'STANDARD'),
    ('dashboard.purchasing.approvals.view', 'purchasing.approvals', 'view', 'View Pending PO Approvals', 'View purchase orders awaiting approval', 'ELEVATED'),
    ('dashboard.purchasing.overdue.view', 'purchasing.overdue', 'view', 'View Overdue Purchase Orders', 'View purchase orders past expected delivery date', 'STANDARD'),
    ('dashboard.purchasing.supplier_performance.view', 'purchasing.supplier_performance', 'view', 'View Supplier Performance', 'View supplier reliability and delivery lead-time metrics', 'ELEVATED'),
    ('dashboard.purchasing.price_variance.view', 'purchasing.price_variance', 'view', 'View Purchase Price Variance', 'View purchase price variance amounts against PO prices', 'SENSITIVE'),
    -- Receiving (5)
    ('dashboard.receiving.view', 'receiving', 'view', 'View Receiving Dashboard', 'View the Receiving Dashboard tab and summary', 'STANDARD'),
    ('dashboard.receiving.pending.view', 'receiving.pending', 'view', 'View Pending Receipts', 'View expected deliveries and pending purchase receipts', 'STANDARD'),
    ('dashboard.receiving.history.view', 'receiving.history', 'view', 'View Receiving History', 'View posted and reversed purchase receipts', 'STANDARD'),
    ('dashboard.receiving.discrepancies.view', 'receiving.discrepancies', 'view', 'View Receiving Discrepancies', 'View receiving quantity shortages, overages, and supplier variances', 'ELEVATED'),
    ('dashboard.receiving.inspection.view', 'receiving.inspection', 'view', 'View Receiving Inspections', 'View quality inspection status on received goods', 'STANDARD'),
    -- POS (7)
    ('dashboard.pos.view', 'pos', 'view', 'View POS Dashboard', 'View the POS Operations Dashboard tab', 'STANDARD'),
    ('dashboard.pos.terminals.view', 'pos.terminals', 'view', 'View POS Terminals', 'View POS terminal statuses and assigned warehouses', 'STANDARD'),
    ('dashboard.pos.sessions.view', 'pos.sessions', 'view', 'View POS Register Sessions', 'View register sessions, active sessions, and sessions awaiting close', 'STANDARD'),
    ('dashboard.pos.sales.view', 'pos.sales', 'view', 'View POS Sales Summaries', 'View POS gross and net sales revenue totals', 'SENSITIVE'),
    ('dashboard.pos.payments.view', 'pos.payments', 'view', 'View POS Payment Summaries', 'View payment method distributions and amounts', 'SENSITIVE'),
    ('dashboard.pos.refunds.view', 'pos.refunds', 'view', 'View POS Refund Summaries', 'View POS refund volumes and totals', 'SENSITIVE'),
    ('dashboard.pos.cash_variance.view', 'pos.cash_variance', 'view', 'View POS Cash Variances', 'View cash drawer reconciliation discrepancies and variances', 'SENSITIVE'),
    -- Shifts (6)
    ('dashboard.shifts.view', 'shifts', 'view', 'View Employee Shifts Dashboard', 'View the Employee Shifts Dashboard tab', 'STANDARD'),
    ('dashboard.shifts.active.view', 'shifts.active', 'view', 'View Active & Completed Shifts', 'View active and completed employee POS shifts', 'STANDARD'),
    ('dashboard.shifts.schedule.view', 'shifts.schedule', 'view', 'View Upcoming Shift Schedules', 'View upcoming scheduled staff shifts', 'STANDARD'),
    ('dashboard.shifts.attendance.view', 'shifts.attendance', 'view', 'View Shift Attendance Summaries', 'View shift execution and attendance summary metrics', 'ELEVATED'),
    ('dashboard.shifts.exceptions.view', 'shifts.exceptions', 'view', 'View Shift Exceptions', 'View force-ended shifts and shift exception flags', 'ELEVATED'),
    ('dashboard.shifts.reconciliation.view', 'shifts.reconciliation', 'view', 'View Shift Reconciliation', 'View shift-to-register cash reconciliation summaries', 'SENSITIVE'),
    -- Stock Count (6)
    ('dashboard.stock_count.view', 'stock_count', 'view', 'View Stock Count Dashboard', 'View the Stock Count Dashboard tab', 'STANDARD'),
    ('dashboard.stock_count.active.view', 'stock_count.active', 'view', 'View Active & Planned Counts', 'View active and planned physical stock count sessions', 'STANDARD'),
    ('dashboard.stock_count.progress.view', 'stock_count.progress', 'view', 'View Stock Count Progress', 'View distinct-item count progress and detailed session view', 'STANDARD'),
    ('dashboard.stock_count.variances.view', 'stock_count.variances', 'view', 'View Stock Count Variances', 'View stock count shortages, surpluses, and discrepancies', 'ELEVATED'),
    ('dashboard.stock_count.recounts.view', 'stock_count.recounts', 'view', 'View Stock Count Recounts', 'View items requiring multi-round recounts', 'STANDARD'),
    ('dashboard.stock_count.approvals.view', 'stock_count.approvals', 'view', 'View Pending Count Approvals', 'View stock count sessions awaiting approval', 'ELEVATED'),
    -- Transfers (5)
    ('dashboard.transfers.view', 'transfers', 'view', 'View Transfers Dashboard', 'View the Warehouse Transfers Dashboard tab', 'STANDARD'),
    ('dashboard.transfers.pending.view', 'transfers.pending', 'view', 'View Pending & Preparing Transfers', 'View pending, awaiting-approval, and preparing warehouse transfers', 'STANDARD'),
    ('dashboard.transfers.in_transit.view', 'transfers.in_transit', 'view', 'View In-Transit Transfers', 'View dispatched transfers currently in transit', 'STANDARD'),
    ('dashboard.transfers.receiving.view', 'transfers.receiving', 'view', 'View Transfer Receiving Status', 'View partially received warehouse transfers', 'STANDARD'),
    ('dashboard.transfers.exceptions.view', 'transfers.exceptions', 'view', 'View Transfer Exceptions', 'View warehouse transfer exceptions and transit losses', 'ELEVATED'),
    -- Notifications (3)
    ('dashboard.notifications.view', 'notifications', 'view', 'View Dashboard Notifications', 'View accessible and targeted dashboard notifications', 'STANDARD'),
    ('dashboard.notifications.read', 'notifications', 'read', 'Mark Notifications Read', 'Mark permitted dashboard notifications as read', 'STANDARD'),
    ('dashboard.notifications.acknowledge', 'notifications', 'acknowledge', 'Acknowledge Notifications', 'Acknowledge actionable dashboard notifications', 'ELEVATED'),
    -- Analytics (6 new; dashboard.analytics.view already exists)
    ('dashboard.analytics.inventory.view', 'analytics.inventory', 'view', 'View Inventory Analytics', 'View historical inventory turnover, coverage, dead stock, and transfer lead time', 'ELEVATED'),
    ('dashboard.analytics.purchasing.view', 'analytics.purchasing', 'view', 'View Purchasing Analytics', 'View receiving lead-time and purchase price variance analytics', 'ELEVATED'),
    ('dashboard.analytics.sales.view', 'analytics.sales', 'view', 'View Sales Analytics', 'View sales by branch, terminal, employee, refund rate, and payment mix', 'SENSITIVE'),
    ('dashboard.analytics.suppliers.view', 'analytics.suppliers', 'view', 'View Supplier Analytics', 'View historical supplier reliability analytics', 'ELEVATED'),
    ('dashboard.analytics.stock_accuracy.view', 'analytics.stock_accuracy', 'view', 'View Stock Accuracy Analytics', 'View historical stock count accuracy and variance trends', 'STANDARD'),
    ('dashboard.analytics.financial.view', 'analytics.financial', 'view', 'View Financial Analytics', 'View monetary valuation, revenue, PPV, and cash-variance financial analytics', 'CRITICAL')
)
INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
SELECT
  gen_random_uuid(),
  p.key,
  m.id,
  p.resource,
  p.action,
  p.display_name,
  p.description,
  p.sensitivity,
  TRUE
FROM perm_seed p
JOIN public.modules m ON m.key = 'dashboard'
ON CONFLICT (key) DO NOTHING;

-- 3. Conservative Role-to-Permission Grants per contracts/permission-matrix.md Section B
WITH role_perm_map (role_key, perm_key) AS (
  -- Super Admin, System Owner, Company Admin: all dashboard.* permissions
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key LIKE 'dashboard.%'
  WHERE r.key IN ('super_admin', 'system_owner', 'company_admin')

  UNION ALL
  -- Accountant & Auditor: full read + financial + export (excluding customize)
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key LIKE 'dashboard.%' AND p.key <> 'dashboard.customize'
  WHERE r.key IN ('accountant', 'auditor')

  UNION ALL
  -- Compliance Auditor: full read + financial (excluding export and customize)
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key LIKE 'dashboard.%' AND p.key NOT IN ('dashboard.export', 'dashboard.customize')
  WHERE r.key = 'compliance_auditor'

  UNION ALL
  -- Branch Manager & Store Manager: branch-scoped operations + POS financials (no inventory valuation or PPV)
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.kpis.view', 'dashboard.attention.view',
    'dashboard.activity.view', 'dashboard.filters.use', 'dashboard.export',
    'dashboard.products.view', 'dashboard.products.status.view', 'dashboard.products.approval.view',
    'dashboard.products.catalog_health.view', 'dashboard.products.movement.view',
    'dashboard.inventory.view', 'dashboard.inventory.balances.view', 'dashboard.inventory.low_stock.view',
    'dashboard.inventory.out_of_stock.view', 'dashboard.inventory.incoming.view', 'dashboard.inventory.reserved.view',
    'dashboard.inventory.damaged.view', 'dashboard.inventory.movements.view', 'dashboard.inventory.locations.view',
    'dashboard.inventory.integrity.view',
    'dashboard.purchasing.view', 'dashboard.purchasing.orders.view', 'dashboard.purchasing.approvals.view',
    'dashboard.purchasing.overdue.view', 'dashboard.purchasing.supplier_performance.view',
    'dashboard.receiving.view', 'dashboard.receiving.pending.view', 'dashboard.receiving.history.view',
    'dashboard.receiving.discrepancies.view', 'dashboard.receiving.inspection.view',
    'dashboard.pos.view', 'dashboard.pos.terminals.view', 'dashboard.pos.sessions.view',
    'dashboard.pos.sales.view', 'dashboard.pos.payments.view', 'dashboard.pos.refunds.view',
    'dashboard.pos.cash_variance.view',
    'dashboard.shifts.view', 'dashboard.shifts.active.view', 'dashboard.shifts.schedule.view',
    'dashboard.shifts.attendance.view', 'dashboard.shifts.exceptions.view', 'dashboard.shifts.reconciliation.view',
    'dashboard.stock_count.view', 'dashboard.stock_count.active.view', 'dashboard.stock_count.progress.view',
    'dashboard.stock_count.variances.view', 'dashboard.stock_count.recounts.view', 'dashboard.stock_count.approvals.view',
    'dashboard.transfers.view', 'dashboard.transfers.pending.view', 'dashboard.transfers.in_transit.view',
    'dashboard.transfers.receiving.view', 'dashboard.transfers.exceptions.view',
    'dashboard.notifications.view', 'dashboard.notifications.read', 'dashboard.notifications.acknowledge',
    'dashboard.analytics.view', 'dashboard.analytics.inventory.view', 'dashboard.analytics.sales.view',
    'dashboard.analytics.stock_accuracy.view'
  )
  WHERE r.key IN ('branch_manager', 'store_manager')

  UNION ALL
  -- Inventory Manager: inventory domain (including valuation) + export + stock count/transfers/receiving
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.kpis.view', 'dashboard.attention.view',
    'dashboard.filters.use', 'dashboard.export',
    'dashboard.products.view', 'dashboard.products.status.view', 'dashboard.products.catalog_health.view',
    'dashboard.products.movement.view',
    'dashboard.inventory.view', 'dashboard.inventory.balances.view', 'dashboard.inventory.low_stock.view',
    'dashboard.inventory.out_of_stock.view', 'dashboard.inventory.valuation.view', 'dashboard.inventory.incoming.view',
    'dashboard.inventory.reserved.view', 'dashboard.inventory.damaged.view', 'dashboard.inventory.movements.view',
    'dashboard.inventory.locations.view', 'dashboard.inventory.integrity.view',
    'dashboard.receiving.view', 'dashboard.receiving.pending.view', 'dashboard.receiving.history.view',
    'dashboard.receiving.discrepancies.view', 'dashboard.receiving.inspection.view',
    'dashboard.stock_count.view', 'dashboard.stock_count.active.view', 'dashboard.stock_count.progress.view',
    'dashboard.stock_count.variances.view', 'dashboard.stock_count.recounts.view', 'dashboard.stock_count.approvals.view',
    'dashboard.transfers.view', 'dashboard.transfers.pending.view', 'dashboard.transfers.in_transit.view',
    'dashboard.transfers.receiving.view', 'dashboard.transfers.exceptions.view',
    'dashboard.notifications.view', 'dashboard.notifications.read', 'dashboard.notifications.acknowledge',
    'dashboard.analytics.view', 'dashboard.analytics.inventory.view', 'dashboard.analytics.stock_accuracy.view'
  )
  WHERE r.key = 'inventory_manager'

  UNION ALL
  -- Warehouse Manager & Stock Controller: inventory/stock-count/transfers without valuation
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.kpis.view', 'dashboard.attention.view',
    'dashboard.filters.use',
    'dashboard.products.view', 'dashboard.products.status.view', 'dashboard.products.catalog_health.view',
    'dashboard.products.movement.view',
    'dashboard.inventory.view', 'dashboard.inventory.balances.view', 'dashboard.inventory.low_stock.view',
    'dashboard.inventory.out_of_stock.view', 'dashboard.inventory.incoming.view',
    'dashboard.inventory.reserved.view', 'dashboard.inventory.damaged.view', 'dashboard.inventory.movements.view',
    'dashboard.inventory.locations.view', 'dashboard.inventory.integrity.view',
    'dashboard.receiving.view', 'dashboard.receiving.pending.view', 'dashboard.receiving.history.view',
    'dashboard.receiving.discrepancies.view', 'dashboard.receiving.inspection.view',
    'dashboard.stock_count.view', 'dashboard.stock_count.active.view', 'dashboard.stock_count.progress.view',
    'dashboard.stock_count.variances.view', 'dashboard.stock_count.recounts.view', 'dashboard.stock_count.approvals.view',
    'dashboard.transfers.view', 'dashboard.transfers.pending.view', 'dashboard.transfers.in_transit.view',
    'dashboard.transfers.receiving.view', 'dashboard.transfers.exceptions.view',
    'dashboard.notifications.view', 'dashboard.notifications.read', 'dashboard.notifications.acknowledge',
    'dashboard.analytics.view', 'dashboard.analytics.inventory.view', 'dashboard.analytics.stock_accuracy.view'
  )
  WHERE r.key IN ('warehouse_manager', 'stock_controller')

  UNION ALL
  -- Warehouse Supervisor: operational warehouse views without valuation or count approvals
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.attention.view', 'dashboard.filters.use',
    'dashboard.inventory.view', 'dashboard.inventory.balances.view', 'dashboard.inventory.low_stock.view',
    'dashboard.inventory.out_of_stock.view', 'dashboard.inventory.incoming.view', 'dashboard.inventory.reserved.view',
    'dashboard.inventory.damaged.view', 'dashboard.inventory.movements.view', 'dashboard.inventory.locations.view',
    'dashboard.inventory.integrity.view',
    'dashboard.receiving.view', 'dashboard.receiving.pending.view', 'dashboard.receiving.history.view',
    'dashboard.receiving.discrepancies.view', 'dashboard.receiving.inspection.view',
    'dashboard.stock_count.view', 'dashboard.stock_count.active.view', 'dashboard.stock_count.progress.view',
    'dashboard.stock_count.variances.view', 'dashboard.stock_count.recounts.view',
    'dashboard.transfers.view', 'dashboard.transfers.pending.view', 'dashboard.transfers.in_transit.view',
    'dashboard.transfers.receiving.view', 'dashboard.transfers.exceptions.view',
    'dashboard.notifications.view', 'dashboard.notifications.read'
  )
  WHERE r.key = 'warehouse_supervisor'

  UNION ALL
  -- Procurement Specialist: purchasing & receiving without price_variance
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.filters.use',
    'dashboard.products.view', 'dashboard.products.status.view', 'dashboard.products.catalog_health.view',
    'dashboard.purchasing.view', 'dashboard.purchasing.orders.view', 'dashboard.purchasing.approvals.view',
    'dashboard.purchasing.overdue.view', 'dashboard.purchasing.supplier_performance.view',
    'dashboard.receiving.view', 'dashboard.receiving.pending.view', 'dashboard.receiving.history.view',
    'dashboard.receiving.discrepancies.view', 'dashboard.receiving.inspection.view',
    'dashboard.notifications.view', 'dashboard.notifications.read',
    'dashboard.analytics.view', 'dashboard.analytics.purchasing.view', 'dashboard.analytics.suppliers.view'
  )
  WHERE r.key = 'procurement_specialist'

  UNION ALL
  -- POS Manager: full POS & Shifts + export + sales analytics
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.kpis.view', 'dashboard.attention.view',
    'dashboard.filters.use', 'dashboard.export',
    'dashboard.pos.view', 'dashboard.pos.terminals.view', 'dashboard.pos.sessions.view',
    'dashboard.pos.sales.view', 'dashboard.pos.payments.view', 'dashboard.pos.refunds.view',
    'dashboard.pos.cash_variance.view',
    'dashboard.shifts.view', 'dashboard.shifts.active.view', 'dashboard.shifts.schedule.view',
    'dashboard.shifts.attendance.view', 'dashboard.shifts.exceptions.view', 'dashboard.shifts.reconciliation.view',
    'dashboard.notifications.view', 'dashboard.notifications.read', 'dashboard.notifications.acknowledge',
    'dashboard.analytics.view', 'dashboard.analytics.sales.view'
  )
  WHERE r.key = 'pos_manager'

  UNION ALL
  -- POS Supervisor: POS & Shifts without export
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.kpis.view', 'dashboard.attention.view',
    'dashboard.filters.use',
    'dashboard.pos.view', 'dashboard.pos.terminals.view', 'dashboard.pos.sessions.view',
    'dashboard.pos.sales.view', 'dashboard.pos.payments.view', 'dashboard.pos.refunds.view',
    'dashboard.pos.cash_variance.view',
    'dashboard.shifts.view', 'dashboard.shifts.active.view', 'dashboard.shifts.schedule.view',
    'dashboard.shifts.attendance.view', 'dashboard.shifts.exceptions.view', 'dashboard.shifts.reconciliation.view',
    'dashboard.notifications.view', 'dashboard.notifications.read'
  )
  WHERE r.key = 'pos_supervisor'

  UNION ALL
  -- Sales Manager: Products + POS sales/refunds + Sales Analytics (no cash variance or cost valuation)
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.kpis.view', 'dashboard.filters.use', 'dashboard.export',
    'dashboard.products.view', 'dashboard.products.status.view', 'dashboard.products.movement.view',
    'dashboard.pos.view', 'dashboard.pos.terminals.view', 'dashboard.pos.sessions.view',
    'dashboard.pos.sales.view', 'dashboard.pos.payments.view', 'dashboard.pos.refunds.view',
    'dashboard.notifications.view', 'dashboard.notifications.read',
    'dashboard.analytics.view', 'dashboard.analytics.sales.view'
  )
  WHERE r.key = 'sales_manager'

  UNION ALL
  -- Product Manager: Products + basic inventory availability
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'dashboard.view', 'dashboard.overview.view', 'dashboard.filters.use',
    'dashboard.products.view', 'dashboard.products.status.view', 'dashboard.products.approval.view',
    'dashboard.products.catalog_health.view', 'dashboard.products.movement.view',
    'dashboard.inventory.view', 'dashboard.inventory.balances.view',
    'dashboard.inventory.low_stock.view', 'dashboard.inventory.out_of_stock.view',
    'dashboard.notifications.view', 'dashboard.notifications.read'
  )
  WHERE r.key = 'product_manager'
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_perm_map m
JOIN public.roles r ON r.key = m.role_key
JOIN public.permissions p ON p.key = m.perm_key
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 4. Record immutable migration audit log entry (idempotent per eventType + targetEntityId)
INSERT INTO public.security_audit_logs (
  event_type,
  target_entity_type,
  target_entity_id,
  new_values,
  reason
)
SELECT
  'RBAC_DASHBOARD_PERMISSIONS_MIGRATED',
  'ROLE',
  'dashboard_module',
  jsonb_build_object(
    'module', 'dashboard',
    'new_permissions_count', 68,
    'reused_permissions', jsonb_build_array('dashboard.analytics.view'),
    'migration', '20261130000001_dashboard_permissions_and_roles'
  ),
  'Feature 021-company-dashboard-api Phase 1 RBAC permission expansion and conservative role grants'
WHERE NOT EXISTS (
  SELECT 1 FROM public.security_audit_logs
  WHERE event_type = 'RBAC_DASHBOARD_PERMISSIONS_MIGRATED'
    AND target_entity_id = 'dashboard_module'
);
