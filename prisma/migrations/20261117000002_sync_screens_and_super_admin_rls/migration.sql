-- =============================================================================
-- Migration: 20261117000002_sync_screens_and_super_admin_rls
-- Description: Idempotently upsert all registered screens into public.screens
--              and update public.has_permission() so active super_admin role
--              assignments receive unrestricted RLS access.
-- =============================================================================

-- 1. Sync all application screens into public.screens
WITH screen_seed (key, module_key, name, description, route_path, required_permission_key, display_order, is_nav_visible) AS (
  VALUES
    ('dashboard.overview', 'dashboard', 'Executive Overview', 'Executive dashboard with high-level operational statistics', '/', 'dashboard.analytics.view', 10, TRUE),
    ('inventory.balances', 'inventory', 'Stock Balances', 'Real-time stock on hand across all branches and warehouses', '/inventory', 'inventory.stock.view', 10, TRUE),
    ('inventory.movements', 'inventory', 'Stock Movements & Ledger', 'Chronological inventory movement transaction ledger', '/inventory/movements', 'inventory.movements.view', 20, TRUE),
    ('inventory.adjustments', 'inventory', 'Stock Adjustments', 'Physical inventory reconciliations and cycle counts', '/inventory/adjustments', 'inventory.adjustments.view', 30, TRUE),
    ('inventory.transfers', 'inventory', 'Inter-Warehouse Transfers', 'Dispatch and receipt of stock between warehouses', '/inventory/transfers', 'inventory.transfers.view', 40, TRUE),
    ('inventory.items_directory', 'inventory', 'Inventory Items Directory', 'Master directory of tracked inventory items, variants, and UOMs', '/inventory/items', 'inventory.items.view', 15, TRUE),
    ('inventory.item_detail', 'inventory', 'Item Detail Management', 'Detailed item governance for warehouses, reorder rules, constraints, batches, and serials', '/inventory/$itemId', 'inventory.items.view', 16, FALSE),
    ('inventory.batches', 'inventory', 'Central Batches & Lots', 'Enterprise batch registry, expiration monitoring, and quarantine control', '/inventory/batches', 'inventory.batches.manage', 50, TRUE),
    ('inventory.serials', 'inventory', 'Enterprise Serials', 'Company-wide serialized unit registry and warranty lifecycle tracking', '/inventory/serials', 'inventory.serials.manage', 60, TRUE),
    ('inventory.audit', 'inventory', 'Inventory Audit Trail', 'Immutable audit log of inventory item and policy changes', '/inventory/audit', 'inventory.audit.view', 70, FALSE),
    ('warehouses.facilities', 'warehouses', 'Warehouse Facilities', 'Manage physical storage facilities and status', '/warehouses', 'warehouses.warehouse.view', 10, TRUE),
    ('warehouses.zones', 'warehouses', 'Storage Zones', 'Zones within warehouse facilities (Dry, Cold, Bulk)', '/warehouses/zones', 'warehouses.zone.view', 20, TRUE),
    ('warehouses.locations', 'warehouses', 'Bin Locations', 'Exact aisle, rack, shelf, and bin location coordinates', '/warehouses/locations', 'warehouses.location.view', 30, TRUE),
    ('products.list', 'products', 'Product Catalog', 'Master list of items, SKUs, and retail pricing', '/products', 'products.product.view', 10, TRUE),
    ('products.categories', 'products', 'Product Categories', 'Hierarchical product classification and taxonomy', '/products/categories', 'products.category.view', 20, TRUE),
    ('products.brands', 'products', 'Brand Registry', 'Manufacturer and brand profile definitions', '/products/brands', 'products.category.manage', 30, TRUE),
    ('products.import', 'products', 'Catalog Import & Export', 'Bulk CSV/Excel catalog import and export wizard', '/products/import-export', 'products.product.import', 40, TRUE),
    ('products.new', 'products', 'New Product Wizard', 'Create new product master catalog entry', '/products/new', 'products.product.create', 50, FALSE),
    ('pos.terminal', 'pos', 'Cashier Checkout Workspace', 'Main POS retail checkout screen with scan, promotions, and tenders', '/pos', 'pos.sale.create', 360, TRUE),
    ('pos.sessions', 'pos', 'POS Sessions & Employee Shifts', 'Manage active POS session and cashier shift handover', '/pos/sessions', 'pos.session.view', 350, TRUE),
    ('restaurant.tables', 'restaurant', 'Table Floor Map', 'Visual dining room layout, table occupancy, and guest orders', '/restaurant/tables', 'restaurant.table.view', 10, TRUE),
    ('restaurant.menu', 'restaurant', 'Menu & Recipes', 'Restaurant food and beverage items with kitchen prep instructions', '/restaurant/menu', 'restaurant.menu.view', 20, TRUE),
    ('restaurant.pos', 'restaurant', 'Restaurant Quick POS', 'Waitstaff order taking and quick billing terminal', '/restaurant/pos', 'restaurant.order.view', 30, TRUE),
    ('employees.directory', 'employees', 'Staff Directory', 'Corporate staff directory and profile management', '/employees', 'employees.staff.view', 10, TRUE),
    ('employees.invite', 'employees', 'Invite Staff', 'Guided employee onboarding and Supabase Auth invitation', '/employees/invite', 'employees.staff.invite', 20, FALSE),
    ('security.dashboard', 'security', 'Security Overview', 'Security dashboard with access metrics and alerts', '/settings/security', 'security.overview.view', 10, TRUE),
    ('security.matrix', 'security', 'Role Permission Matrix', 'Interactive grid managing permissions across all roles', '/settings/security/role-matrix', 'security.matrix.view', 20, TRUE),
    ('security.roles', 'security', 'Roles Management', 'Manage Business and System role definitions', '/settings/security/roles', 'security.roles.view', 30, TRUE),
    ('security.permissions', 'security', 'Permission Catalog', 'Authoritative catalog of all system permissions', '/settings/security/permissions', 'security.permissions.view', 40, TRUE),
    ('security.assignments', 'security', 'Scoped Role Assignments', 'Assign roles with Company, Branch, or Warehouse boundaries', '/settings/security/assignments', 'security.assignments.view', 50, TRUE),
    ('security.overrides', 'security', 'Permission Overrides', 'Individual GRANT and DENY user permission exceptions', '/settings/security/overrides', 'security.overrides.view', 60, TRUE),
    ('security.approval_policies', 'security', 'Approval Policies', 'Multi-level approval thresholds and anti-self-approval rules', '/settings/security/approval-policies', 'security.approval_policies.view', 70, TRUE),
    ('security.audit_logs', 'security', 'Security Audit Logs', 'Immutable record of security modifications and events', '/settings/security/audit-logs', 'security.audit_logs.view', 80, TRUE),
    ('security.modules', 'security', 'Modules Catalog', 'Authoritative catalog of business modules', '/settings/security/modules', 'security.modules.view', 90, TRUE),
    ('security.screens', 'security', 'Screens Registry', 'Screen-to-permission mappings and navigation hierarchy', '/settings/security/screens', 'security.screens.view', 100, TRUE),
    ('organization.stores', 'organization', 'Stores Directory', 'Manage sales and physical stores by branch', '/lookups/organization/stores', 'organization.store.view', 40, TRUE),
    ('organization.stores.details', 'organization', 'Store Details & Warehouse Assignments', 'Configure operational capabilities and source routing', '/lookups/organization/stores/$storeId', 'organization.store.view_details', 41, FALSE),
    ('organization.stores.approvals', 'organization', 'Store Assignment Approvals', 'Review and approve cross-branch store warehouse assignments', '/lookups/organization/stores/approvals', 'organization.store.approve_assignment', 42, TRUE),
    ('warehouses.service_branches', 'warehouses', 'Central Warehouse Service Branches', 'Manage branches served by central warehouses', '/lookups/warehouse/service-branches', 'organization.warehouse.manage_service_branches', 40, TRUE),
    ('organization.stores.audit', 'organization', 'Store Audit History', 'Audit trail for store configurations and warehouse assignments', '/lookups/organization/stores/audit', 'organization.store.view_audit_logs', 43, FALSE),
    ('organization.stores.reports', 'organization', 'Store Performance & Reports', 'Operational store reports and analytics', '/lookups/organization/stores/reports', 'organization.store.view_reports', 44, FALSE),
    ('purchasing.dashboard', 'purchasing', 'Purchasing Dashboard', 'Procurement KPIs, pending orders, and dock receiving activities', '/purchasing/dashboard', 'purchasing.dashboard.view', 10, TRUE),
    ('purchasing.orders.list', 'purchasing', 'Purchase Orders', 'List and manage vendor purchase orders', '/purchasing/orders', 'purchasing.order.view', 20, TRUE),
    ('purchasing.orders.create', 'purchasing', 'Create Purchase Order', 'Draft new multi-line purchase order to approved suppliers', '/purchasing/orders/create', 'purchasing.order.create', 21, FALSE),
    ('purchasing.orders.detail', 'purchasing', 'Purchase Order Details', 'View and approve purchase orders, track line fulfillments', '/purchasing/orders/$orderId', 'purchasing.order.view', 22, FALSE),
    ('purchasing.receipts.list', 'purchasing', 'Goods Receipts', 'List and review dock goods receiving documents', '/purchasing/receipts', 'purchasing.receipt.view', 30, TRUE),
    ('purchasing.receipts.create', 'purchasing', 'Receive Goods', 'Record incoming vendor deliveries against approved purchase orders', '/purchasing/receipts/create', 'purchasing.receipt.create', 31, FALSE),
    ('purchasing.receipts.detail', 'purchasing', 'Goods Receipt Details', 'Quality inspection, defect classification, and atomic stock posting', '/purchasing/receipts/$receiptId', 'purchasing.receipt.view', 32, FALSE),
    ('purchasing.reports.price_variance', 'purchasing', 'Price Variance Report', 'Historical PO price vs actual supplier delivery price discrepancy audit', '/purchasing/reports/price-variance', 'purchasing.reports.view', 40, TRUE),
    ('purchasing.reports.index', 'purchasing', 'Purchasing Reports', 'Supplier performance scorecards and damaged goods reports', '/purchasing/reports', 'purchasing.reports.view', 41, TRUE),
    ('purchasing.settings', 'purchasing', 'Purchasing Settings', 'Document numbering, over-receiving tolerances, and approval policies', '/purchasing/settings', 'purchasing.settings.manage', 50, TRUE),
    ('suppliers.list', 'suppliers', 'Suppliers Catalog', 'Master vendor directory, lifecycle states, and commercial profiles', '/suppliers', 'suppliers.supplier.view', 10, TRUE),
    ('suppliers.new', 'suppliers', 'Register Supplier', 'New supplier onboarding wizard and commercial credential setup', '/suppliers/new', 'suppliers.supplier.create', 20, FALSE),
    ('suppliers.detail', 'suppliers', 'Supplier Profile & Governance', 'Comprehensive tabbed supplier profile, contacts, addresses, pricing, and compliance', '/suppliers/:id', 'suppliers.supplier.view', 30, FALSE),
    ('suppliers.reports', 'suppliers', 'Supplier Analytics & Compliance', 'Vendor spend analysis, compliance matrices, and performance rankings', '/suppliers/reports', 'suppliers.reports.view', 40, TRUE),
    ('transactions.dashboard', 'transactions', 'Unified Transactions Dashboard', 'Search, filter, and audit all enterprise transactions across modules', '/transactions', 'transactions.transaction.view', 10, TRUE),
    ('transactions.detail', 'transactions', 'Transaction Detail & Lineage', 'Chronological document lifecycle tree, inventory ledger, and reversal actions', '/transactions/$transactionId', 'transactions.transaction.view', 15, FALSE),
    ('transactions.reconciliation', 'transactions', 'Inventory & Financial Reconciliation', 'Automated drift detection between stock balances, ledgers, and payments', '/transactions/reconciliation', 'transactions.reconciliation.view', 20, TRUE),
    ('sales.invoices.detail', 'sales', 'Sales Invoice Details', 'View itemized sales invoice lines, payments, returns, and print layouts', '/sales/invoices/$invoiceId', 'sales.invoices.view', 651, FALSE),
    ('returns.sales.list', 'returns', 'Sales Returns', 'Customer sales returns, quality inspections, and credit note issuance', '/returns', 'return.sales.view', 10, TRUE),
    ('returns.sales.new', 'returns', 'New Sales Return & Inspection', 'Look up original invoice, inspect item condition, and assign restock disposition', '/returns/new', 'return.sales.create', 15, FALSE),
    ('returns.exchanges', 'returns', 'Product Exchanges', 'Linked return and replacement sales invoice processing with net differential settlement', '/returns/exchanges', 'return.exchange.manage', 20, TRUE),
    ('purchasing.returns', 'purchasing', 'Purchase Returns', 'Vendor purchase returns against goods receipts and supplier credit notes', '/purchasing/returns', 'return.purchase.view', 35, TRUE),
    ('payments.dashboard', 'payments', 'Payments & Allocations', 'Customer and supplier payments, multi-invoice allocations, and refunds', '/payments', 'payment.transaction.view', 10, TRUE),
    ('payments.balances', 'payments', 'Customer & Supplier Balances', 'Real-time accounts receivable/payable balances, credit limits, and store credits', '/payments/balances', 'payment.balance.view', 20, TRUE),
    ('documents.templates', 'documents', 'Invoice & Receipt Templates', 'Configure A4, A5, 80mm, and 58mm thermal print templates and branding', '/documents/templates', 'document.template.manage', 10, TRUE),
    ('documents.sequences', 'documents', 'Document Numbering Sequences', 'Manage concurrency-safe numbering prefixes, padding, and yearly resets', '/documents/sequences', 'document.sequence.manage', 20, TRUE),
    ('transfers.dashboard', 'transfers', 'Transfers Dashboard & List', 'Overview of active inter-warehouse transfers, KPIs, and filterable transfer registry', '/inventory/transfers', 'transfers.request.view', 10, TRUE),
    ('transfers.new', 'transfers', 'New Transfer Request', 'Create and submit multi-item inter-warehouse transfer requests with live stock checks', '/inventory/transfers/new', 'transfers.request.create', 15, FALSE),
    ('transfers.approvals', 'transfers', 'Transfer Approval Queue', 'Multi-tier transfer request review, stock reservation verification, and approval actions', '/inventory/transfers/approvals', 'transfers.approval.view', 20, TRUE),
    ('transfers.detail', 'transfers', 'Transfer Detail & Fulfillment', 'End-to-end transfer timeline, cumulative dispatches, receipts, and in-transit balances', '/inventory/transfers/$transferId', 'transfers.request.view', 25, FALSE),
    ('transfers.picking', 'transfers', 'Transfer Picking Workspace', 'Barcode-guided warehouse picking with batch expiration and serial verification', '/inventory/transfers/picking/$transferId', 'transfers.picking.view', 30, FALSE),
    ('transfers.dispatch', 'transfers', 'Transfer Dispatch Workspace', 'Shipment carrier recording, dispatch posting to Virtual Transit Warehouse, and waybill printing', '/inventory/transfers/dispatch/$transferId', 'transfers.dispatch.view', 35, FALSE),
    ('transfers.receiving', 'transfers', 'Transfer Receiving & Inspection', 'Destination shipment verification, damaged stock quarantine routing, and shortage logging', '/inventory/transfers/receive/$transferId', 'transfers.receiving.view', 40, FALSE),
    ('transfers.exceptions', 'transfers', 'Transit Exceptions & Investigations', 'Investigate and resolve transit shortages, damaged goods, and serial discrepancies', '/inventory/transfers/exceptions', 'transfers.exception.view', 50, TRUE),
    ('transfers.exception_detail', 'transfers', 'Exception Investigation Case', 'Detailed root-cause investigation and controller financial resolution for transit variances', '/inventory/transfers/exceptions/$exceptionId', 'transfers.exception.view', 55, FALSE),
    ('transfers.reports', 'transfers', 'Transfer & In-Transit Aging Reports', 'In-transit aging analysis, SLA breach monitoring, and inter-warehouse movement analytics', '/inventory/transfers/reports', 'transfers.reports.view', 60, TRUE),
    ('transfers.settings', 'transfers', 'Transfer & Transit Warehouse Settings', 'Configure Company-Wide Virtual Transit Warehouse, approval policies, and receiving controls', '/inventory/transfers/settings', 'transfers.settings.manage', 70, TRUE),
    ('products.price_lists', 'price_lists', 'Price Lists Dashboard', 'Master price lists management, type filtering, and version counts', '/products/price-lists', 'products.price_list.view', 10, TRUE),
    ('products.price_lists.details', 'price_lists', 'Price List Details & Versions', 'Price list details, version lifecycle, drafting, and cloning', '/products/price-lists/$priceListId', 'products.price_list.view', 20, FALSE),
    ('products.price_lists.items', 'price_lists', 'Price List Items & Tiers', 'Product and variant selling prices, UOM compatibility, and volume quantity tiers', '/products/price-lists/$priceListId/items', 'products.price_list.items.view', 30, FALSE),
    ('products.price_lists.assignments', 'price_lists', 'Scope Assignments Manager', 'Assign price lists to customers, customer groups, terminals, stores, branches, channels, and company', '/products/price-lists/assignments', 'products.price_list.assignment.view', 40, TRUE),
    ('products.price_lists.preview', 'price_lists', 'Pricing Preview Simulator', 'What-if pricing simulation workspace with diagnostic evaluation traces', '/products/price-lists/preview', 'products.pricing.preview', 50, TRUE),
    ('products.price_lists.settings', 'price_lists', 'Pricing Engine Settings', 'System-wide pricing configurations, fallback policies, and override controls', '/products/price-lists/settings', 'products.pricing.settings.view', 60, TRUE),
    ('promotions.catalog.list', 'promotions', 'Promotions Catalog', 'Searchable list of all promotions, statuses, channels, and versions', '/promotions', 'promotions.promotion.view', 10, TRUE),
    ('promotions.catalog.create', 'promotions', 'Create Promotion', '7-step commercial promotion builder wizard', '/promotions/create', 'promotions.promotion.create', 20, TRUE),
    ('promotions.catalog.detail', 'promotions', 'Promotion Detail & Versions', 'Version history, conditions, rewards, scope, coupons, and audit timeline', '/promotions/$promotionId', 'promotions.promotion.view', 25, FALSE),
    ('promotions.governance.approvals', 'promotions', 'Promotion Approvals Queue', 'Pending promotion approvals with immutable rule inspection', '/promotions/approvals', 'promotions.promotion.approve', 30, TRUE),
    ('promotions.coupons.campaigns', 'promotions', 'Coupon Campaigns', 'Manage coupon generation batches and redemption rules', '/promotions/coupon-campaigns', 'promotions.coupon_campaign.view', 40, TRUE),
    ('promotions.coupons.campaign_create', 'promotions', 'Create Coupon Campaign', 'Configure bulk or customer-specific coupon batches', '/promotions/coupon-campaigns/create', 'promotions.coupon_campaign.create', 45, TRUE),
    ('promotions.coupons.codes', 'promotions', 'Coupon Codes Registry', 'Search, reserve, release, assign, and disable coupon codes', '/promotions/coupons', 'promotions.coupon.view', 50, TRUE),
    ('promotions.coupons.detail', 'promotions', 'Coupon Detail & Ledger', 'Inspect individual coupon reservations and redemption ledger', '/promotions/coupons/$couponId', 'promotions.coupon.view', 55, FALSE),
    ('promotions.engine.simulator', 'promotions', 'Promotion Simulator', 'Side-effect-free cart dry-run calculation and stacking trace', '/promotions/simulator', 'promotions.simulator.run', 60, TRUE),
    ('promotions.analytics.dashboard', 'promotions', 'Promotions Dashboard', 'KPIs, active campaigns, discount ROI, and channel mix', '/promotions/dashboard', 'promotions.dashboard.view', 70, TRUE),
    ('promotions.analytics.reports', 'promotions', 'Promotions Reports', '10 analytical reports across discounts, coupons, gifts, and returns', '/promotions/reports', 'promotions.reports.view', 80, TRUE),
    ('promotions.governance.audit_logs', 'promotions', 'Promotion Audit Logs', 'Immutable log of promotion, approval, coupon, and override events', '/promotions/audit-logs', 'promotions.audit_log.view', 90, TRUE),
    ('promotions.governance.settings', 'promotions', 'Promotion Settings', 'Global stacking limits, fallback policies, gift rules, and return clawbacks', '/promotions/settings', 'promotions.settings.view', 100, TRUE),
    ('pos.admin.dashboard', 'pos', 'POS Control Center', 'Executive overview of terminals, sessions, variances, and conflicts', '/pos/admin', 'pos.admin.view', 100, TRUE),
    ('pos.admin.terminals.list', 'pos', 'POS Terminals List', 'Searchable inventory of POS terminals and status actions', '/pos/admin/terminals', 'pos.terminal.view', 110, TRUE),
    ('pos.admin.terminals.create', 'pos', 'Create POS Terminal', 'Register a new POS terminal linked to store and warehouses', '/pos/admin/terminals/create', 'pos.terminal.create', 120, FALSE),
    ('pos.admin.terminals.edit', 'pos', 'Edit POS Terminal', 'Update terminal capabilities and inventory policies', '/pos/admin/terminals/$terminalId/edit', 'pos.terminal.update', 125, FALSE),
    ('pos.admin.terminals.detail', 'pos', 'Terminal Detail & Activity', 'Inspect terminal configuration and immutable activity timeline', '/pos/admin/terminals/$terminalId', 'pos.terminal.view', 130, FALSE),
    ('pos.admin.terminals.warehouses', 'pos', 'Terminal Warehouses', 'Assign default and allowed fulfillment warehouses', '/pos/admin/terminals/$terminalId/warehouses', 'pos.terminal.warehouses.manage', 135, FALSE),
    ('pos.admin.terminals.employees', 'pos', 'Terminal Assigned Employees', 'Assign time-bounded operators and reset PIN lockouts', '/pos/admin/terminals/$terminalId/employees', 'pos.employee.view', 140, FALSE),
    ('pos.admin.roles', 'pos', 'POS Roles & Permission Matrix', 'Review and assign 7 specialized POS business roles', '/pos/admin/roles', 'pos.admin.roles.view', 150, TRUE),
    ('pos.admin.registers', 'pos', 'Cash Registers', 'Manage store cash registers and terminal pairings', '/pos/admin/registers', 'pos.register.view', 160, TRUE),
    ('pos.admin.register_sessions', 'pos', 'Register Sessions & Reconciliation', 'Monitor and reconcile financial drawer sessions', '/pos/admin/register-sessions', 'pos.register_session.view', 170, TRUE),
    ('pos.admin.approvals', 'pos', 'POS Approvals Queue', 'Approve or reject overrides, refunds, and register variances', '/pos/admin/approvals', 'pos.approval.view', 180, TRUE),
    ('pos.admin.devices', 'pos', 'POS Devices & Printers', 'Register hardware devices, monitor heartbeats, and configure printers', '/pos/admin/devices', 'pos.device.view', 190, TRUE),
    ('pos.admin.payment_methods', 'pos', 'Terminal Payment Methods', 'Configure payment methods, limits, and gateway metadata', '/pos/admin/payment-methods', 'pos.payment_method.view', 200, TRUE),
    ('pos.admin.settings.general', 'pos', 'POS General & Register Settings', 'Configure General and Cash Register settings by hierarchy scope', '/pos/admin/settings/general', 'pos.settings.view', 210, TRUE),
    ('pos.admin.settings.checkout', 'pos', 'POS Checkout & Payment Settings', 'Configure checkout, discount limits, and offline payment policies', '/pos/admin/settings/checkout', 'pos.settings.view', 220, FALSE),
    ('pos.admin.settings.inventory', 'pos', 'POS Inventory & Return Settings', 'Configure availability policies, returns, and warehouse defaults', '/pos/admin/settings/inventory', 'pos.settings.view', 230, FALSE),
    ('pos.admin.settings.receipt', 'pos', 'POS Receipt & Printing Settings', 'Configure thermal/A4 receipt layouts and auto-print rules', '/pos/admin/settings/receipt', 'pos.settings.view', 240, FALSE),
    ('pos.admin.reports', 'pos', 'POS Sales & Z-Reports', 'Daily sales, tender breakdown, and register settlement reports', '/pos/admin/reports', 'pos.reports.view', 250, TRUE),
    ('pos.admin.employee_performance', 'pos', 'Employee Performance Analytics', 'Cashier KPIs, voids, returns, and cash variance analysis', '/pos/admin/employee-performance', 'pos.reports.performance.view', 260, TRUE),
    ('pos.admin.audit_logs', 'pos', 'POS Security Audit Logs', 'Immutable ledger of POS configuration, PIN, override, and session events', '/pos/admin/audit-logs', 'pos.admin.audit.view', 270, TRUE),
    ('pos.ops.login', 'pos', 'POS Operator Login & Terminal Pick', 'Select assigned active terminal and unlock shift', '/pos/login', 'pos.terminal.view', 300, TRUE),
    ('pos.ops.pin', 'pos', 'POS PIN Switch & Lock', 'Lock screen or switch active cashier via PIN challenge', '/pos/pin', 'pos.pin.verify', 310, FALSE),
    ('pos.ops.open_register', 'pos', 'Open Cash Register', 'Count opening float and open store register session', '/pos/open-register', 'pos.register_session.open', 320, FALSE),
    ('pos.ops.close_register', 'pos', 'Close Cash Register', 'Count closing drawer cash and submit variance notes', '/pos/close-register', 'pos.register_session.close', 330, FALSE),
    ('pos.ops.cash_movements', 'pos', 'Drawer Cash Movements', 'Record Cash In / Cash Out paid-in/out drawer events', '/pos/cash-movements', 'pos.session.cash_movement', 340, FALSE),
    ('pos.ops.catalog', 'pos', 'POS Quick Product Search', 'Fast SKU, barcode, and attribute catalog lookup', '/pos/catalog', 'pos.product.lookup', 370, FALSE),
    ('pos.ops.barcode', 'pos', 'Barcode & Stock Check', 'Scan barcode and inspect multi-warehouse real-time stock', '/pos/barcode', 'pos.product.lookup', 380, FALSE),
    ('pos.ops.warehouses', 'pos', 'Checkout Fulfillment Warehouse', 'Switch line or order fulfillment warehouse per terminal policy', '/pos/warehouses', 'pos.warehouse.switch', 390, FALSE),
    ('pos.ops.customers', 'pos', 'POS Customer Selector', 'Search walk-in or credit customers and quick-create profiles', '/pos/customers', 'pos.customer.select', 400, FALSE),
    ('pos.ops.promotions', 'pos', 'Promotions & Coupon Drawer', 'Preview automatic offers and validate/reserve coupon codes', '/pos/promotions', 'pos.sale.create', 410, FALSE),
    ('pos.ops.discounts', 'pos', 'Line & Cart Discounts', 'Apply percentage/amount discounts with cap enforcement', '/pos/discounts', 'pos.discount.apply', 420, FALSE),
    ('pos.ops.price_override', 'pos', 'Manual Price Override', 'Authorize unit price override with supervisor PIN', '/pos/price-override', 'pos.price.override', 430, FALSE),
    ('pos.ops.hold_cart', 'pos', 'Suspend / Hold Cart', 'Park current customer basket with reference tag', '/pos/hold-cart', 'pos.cart.suspend', 440, FALSE),
    ('pos.ops.suspended_carts', 'pos', 'Suspended Carts Queue', 'Resume or cancel suspended store carts', '/pos/suspended-carts', 'pos.cart.resume', 450, TRUE),
    ('pos.ops.checkout', 'pos', 'Split-Tender Checkout Review', 'Apply multiple payment tenders including cash, card, and gift card', '/pos/checkout', 'pos.sale.create', 460, FALSE),
    ('pos.ops.receipt', 'pos', 'Receipt Preview & Reprint', 'Render and reprint thermal 80mm/58mm/A4 receipt', '/pos/receipt/$invoiceId', 'pos.receipt.print', 470, FALSE),
    ('pos.ops.returns', 'pos', 'POS Returns & Exchanges', 'Process returned items with inspection disposition and exchange checkout', '/pos/returns', 'pos.return.create', 480, TRUE),
    ('pos.ops.approvals', 'pos', 'Inline Supervisor PIN Override', 'Enter supervisor credentials inline to unlock restricted action', '/pos/approvals', 'pos.approval.request', 490, FALSE),
    ('pos.ops.history', 'pos', 'Cashier Order History', 'Inspect historical POS invoices and trigger reprints or returns', '/pos/history', 'pos.sale.history.view', 500, TRUE),
    ('pos.ops.offline_queue', 'pos', 'Offline Sync Queue', 'Monitor local offline queue, sync status, and resolve conflicts', '/pos/offline-queue', 'pos.offline.queue.view', 510, TRUE),
    ('pos.ops.terminal_checkout', 'pos', 'Terminal Counter Checkout', 'Direct terminal-scoped POS counter checkout screen', '/pos/terminal/$terminalId', 'pos.sale.create', 520, FALSE),
    ('sales_channels.dashboard', 'sales_channels', 'Sales Channels Overview', 'Executive dashboard, KPIs, and filterable omnichannel directory', '/sales-channels', 'sales_channels.view', 610, TRUE),
    ('sales_channels.create', 'sales_channels', 'Create Sales Channel', 'Multi-step wizard to register a new sales channel', '/sales-channels/create', 'sales_channels.create', 612, FALSE),
    ('sales_channels.edit', 'sales_channels', 'Edit Sales Channel', 'Modify sales channel identity, currency, and classification', '/sales-channels/$channelId/edit', 'sales_channels.update', 614, FALSE),
    ('sales_channels.detail', 'sales_channels', 'Channel Command Hub', '10-tab operational detail workspace for a sales channel', '/sales-channels/$channelId', 'sales_channels.view', 616, FALSE),
    ('sales_channels.listings', 'sales_channels', 'Channel Product Listings', 'Manage product and variant listings, overrides, and bulk publish operations', '/sales-channels/$channelId/listings', 'sales_channels.listings.view', 618, FALSE),
    ('sales_channels.pricing', 'sales_channels', 'Channel Pricing', 'Manage assigned currency-compatible price lists and priorities', '/sales-channels/$channelId/pricing', 'sales_channels.pricing.view', 620, FALSE),
    ('sales_channels.inventory', 'sales_channels', 'Channel Inventory Policies', 'Configure pooling, safety stock, buffers, and soft allocations', '/sales-channels/$channelId/inventory', 'sales_channels.inventory.view', 622, FALSE),
    ('sales_channels.fulfillment', 'sales_channels', 'Channel Fulfillment Locations', 'Manage authorized branches, warehouses, priorities, and defaults', '/sales-channels/$channelId/fulfillment', 'sales_channels.fulfillment.view', 624, FALSE),
    ('sales_channels.payments', 'sales_channels', 'Channel Payment Methods', 'Toggle and prioritize canonical tender options per channel', '/sales-channels/$channelId/payments', 'sales_channels.payments.view', 626, FALSE),
    ('sales_channels.integrations', 'sales_channels', 'External Integrations & Mappings', 'Manage masked credentials, connectivity tests, sync jobs, logs, and external mappings', '/sales-channels/$channelId/integrations', 'sales_channels.integrations.view', 628, FALSE),
    ('sales_channels.reports', 'sales_channels', 'Omnichannel Sales Reports', 'Cross-channel performance, AOV, return rates, and scoped exports', '/sales-channels/reports', 'sales_channels.reports.view', 630, TRUE),
    ('sales_channels.audit_logs', 'sales_channels', 'Channel Audit Trail & Approvals', 'Immutable actor/entity diff explorer and dual-control approvals log', '/sales-channels/audit-logs', 'sales_channels.audit_logs.view', 632, TRUE),
    ('sales.dashboard', 'sales', 'Sales Dashboard', 'Executive sales analytics, order volume, receivables, and fulfillment status', '/sales', 'sales.reports.view', 640, TRUE),
    ('sales.orders.list', 'sales', 'Sales Orders', 'Browse, filter, and manage commercial sales orders', '/sales/orders', 'sales.orders.view', 642, TRUE),
    ('sales.orders.create', 'sales', 'Create Sales Order', 'Guided commercial sales order drafting wizard', '/sales/orders/create', 'sales.orders.create', 644, FALSE),
    ('sales.orders.detail', 'sales', 'Sales Order Details', 'Order overview, timeline, fulfillments, invoices, and approvals', '/sales/orders/$orderId', 'sales.orders.view', 646, FALSE),
    ('sales.fulfillment.dashboard', 'sales', 'Fulfillment Dashboard', 'Warehouse picking, packing, and Goods Issue dispatch coordination', '/sales/fulfillment', 'sales.fulfillment.view', 648, TRUE),
    ('sales.invoices.list', 'sales', 'Sales Invoices', 'Manage draft and posted commercial tax invoices and payment allocations', '/sales/invoices', 'sales.invoices.view', 650, TRUE),
    ('sales.credit.management', 'sales', 'Customer Credit Control', 'Monitor B2B credit limits, exposure, holds, and override approvals', '/sales/credit', 'sales.credit.view', 652, TRUE),
    ('sales.settings', 'sales', 'Sales Policies & Settings', 'Configure sales types, invoice policies, reservation rules, and thresholds', '/sales/settings', 'sales.settings.view', 654, TRUE),
    ('refunds.dashboard', 'refunds', 'Refunds Overview', 'Refund operational command dashboard & KPIs', '/refunds', 'refunds.request.view', 660, TRUE),
    ('refunds.list', 'refunds', 'Refund Requests Queue', 'Searchable queue of refund requests filtered by branch and status tracks', '/refunds/list', 'refunds.request.view', 662, TRUE),
    ('refunds.create', 'refunds', 'New Refund Request', 'Initiate management refund, exchange, cancellation, or without-invoice exception', '/refunds/new', 'refunds.request.create', 664, TRUE),
    ('refunds.detail', 'refunds', 'Refund Request Detail', 'Full lifecycle view across calculation, approvals, inspection, and payments', '/refunds/$refundId', 'refunds.request.view_details', 666, FALSE),
    ('refunds.approve', 'refunds', 'Refund Approval Desk', 'Supervisor approval and rejection review workspace', '/refunds/$refundId/approve', 'refunds.approval.approve', 668, FALSE),
    ('refunds.inspect', 'refunds', 'Warehouse Inspection & Disposition', 'Receiving, QC inspection, and split stock disposition execution', '/refunds/$refundId/inspect', 'refunds.inspection.inspect_items', 670, FALSE),
    ('refunds.payment', 'refunds', 'Refund Payout & Reconciliation', 'Split tender payout execution, retries, and finance reconciliation', '/refunds/$refundId/payment', 'refunds.payment.process', 672, FALSE),
    ('refunds.reports', 'refunds', 'Refund Analytics & Reports', '15 scoped operational, financial, inspection, and risk reports', '/refunds/reports', 'refunds.reports.view', 674, TRUE),
    ('refunds.config', 'refunds', 'Refund Policies & Reasons', 'Configure refund reasons, scoped policies, and approval thresholds', '/refunds/config', 'refunds.config.manage_policies', 676, TRUE)
)
INSERT INTO public.screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
SELECT
  m.id,
  ss.key,
  ss.name,
  ss.description,
  ss.route_path,
  ss.required_permission_key,
  ss.display_order,
  TRUE,
  ss.is_nav_visible
FROM screen_seed ss
JOIN public.modules m ON m.key = ss.module_key
ON CONFLICT (key) DO UPDATE SET
  module_id = EXCLUDED.module_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  route_path = EXCLUDED.route_path,
  required_permission_key = EXCLUDED.required_permission_key,
  display_order = EXCLUDED.display_order,
  is_active = TRUE,
  is_nav_visible = EXCLUDED.is_nav_visible;

-- 2. Update public.has_permission() to treat active super_admin assignments as unrestricted
CREATE OR REPLACE FUNCTION public.has_permission(
  p_permission_key VARCHAR(100),
  p_branch_id BIGINT DEFAULT NULL,
  p_warehouse_id BIGINT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_employee_id BIGINT;
  v_permission_id UUID;
  v_is_super_admin BOOLEAN;
  v_is_denied BOOLEAN;
  v_is_granted_override BOOLEAN;
  v_is_role_granted BOOLEAN;
BEGIN
  v_employee_id := public.current_employee_id();
  IF v_employee_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Look up permission ID and verify permission is active
  SELECT id INTO v_permission_id
  FROM public.permissions
  WHERE key = p_permission_key
    AND is_active = TRUE;

  IF v_permission_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- STEP 0: Super Administrator root guarantee (unrestricted across active permissions)
  SELECT TRUE INTO v_is_super_admin
  FROM public.employee_role_assignments era
  JOIN public.roles r ON r.id = era.role_id AND r.is_active = TRUE
  WHERE era.employee_id = v_employee_id
    AND era.status = 'ACTIVE'
    AND r.key = 'super_admin'
    AND CURRENT_TIMESTAMP >= era.effective_from
    AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
  LIMIT 1;

  IF v_is_super_admin IS TRUE THEN
    RETURN TRUE;
  END IF;

  -- STEP 1: Strict DENY override check (EXPLICIT DENY ALWAYS WINS for non-super_admin)
  SELECT TRUE INTO v_is_denied
  FROM public.user_permission_overrides upo
  WHERE upo.employee_id = v_employee_id
    AND upo.permission_id = v_permission_id
    AND upo.effect = 'DENY'
    AND upo.status = 'ACTIVE'
    AND CURRENT_TIMESTAMP >= upo.effective_from
    AND (upo.effective_to IS NULL OR CURRENT_TIMESTAMP <= upo.effective_to)
    AND (
      upo.scope_type IS NULL
      OR upo.scope_type = 'COMPANY'
      OR (upo.scope_type = 'BRANCH' AND (p_branch_id IS NULL OR upo.branch_id = p_branch_id))
      OR (upo.scope_type = 'WAREHOUSE' AND (p_warehouse_id IS NULL OR upo.warehouse_id = p_warehouse_id))
    )
  LIMIT 1;

  IF v_is_denied IS TRUE THEN
    RETURN FALSE;
  END IF;

  -- STEP 2: GRANT override check
  SELECT TRUE INTO v_is_granted_override
  FROM public.user_permission_overrides upo
  WHERE upo.employee_id = v_employee_id
    AND upo.permission_id = v_permission_id
    AND upo.effect = 'GRANT'
    AND upo.status = 'ACTIVE'
    AND CURRENT_TIMESTAMP >= upo.effective_from
    AND (upo.effective_to IS NULL OR CURRENT_TIMESTAMP <= upo.effective_to)
    AND (
      upo.scope_type IS NULL
      OR upo.scope_type = 'COMPANY'
      OR (upo.scope_type = 'BRANCH' AND (p_branch_id IS NULL OR upo.branch_id = p_branch_id))
      OR (upo.scope_type = 'WAREHOUSE' AND (p_warehouse_id IS NULL OR upo.warehouse_id = p_warehouse_id))
    )
  LIMIT 1;

  IF v_is_granted_override IS TRUE THEN
    RETURN TRUE;
  END IF;

  -- STEP 3: Active role permission assignments check
  SELECT TRUE INTO v_is_role_granted
  FROM public.employee_role_assignments era
  JOIN public.roles r ON r.id = era.role_id AND r.is_active = TRUE
  JOIN public.role_permissions rp ON rp.role_id = r.id
  WHERE era.employee_id = v_employee_id
    AND era.status = 'ACTIVE'
    AND rp.permission_id = v_permission_id
    AND CURRENT_TIMESTAMP >= era.effective_from
    AND (era.effective_to IS NULL OR CURRENT_TIMESTAMP <= era.effective_to)
    AND (
      era.scope_type = 'COMPANY'
      OR (
        era.scope_type = 'BRANCH'
        AND (
          p_branch_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.assignment_scopes ascope
            WHERE ascope.assignment_id = era.id AND ascope.branch_id = p_branch_id
          )
        )
      )
      OR (
        era.scope_type = 'WAREHOUSE'
        AND (
          p_warehouse_id IS NULL
          OR EXISTS (
            SELECT 1 FROM public.assignment_scopes ascope
            WHERE ascope.assignment_id = era.id AND ascope.warehouse_id = p_warehouse_id
          )
        )
      )
    )
  LIMIT 1;

  IF v_is_role_granted IS TRUE THEN
    RETURN TRUE;
  END IF;

  -- Default deny
  RETURN FALSE;
END;
$$;
