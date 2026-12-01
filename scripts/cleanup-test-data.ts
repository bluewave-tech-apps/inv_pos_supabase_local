import 'dotenv/config';
import { Client } from 'pg';

const isDryRun = process.argv.includes('--dry-run');

// ============================================================================
// KEEP WHITELISTS (COMPANY 1 ORG/POS/CATALOG MASTER DATA & SYSTEM ANCHORS)
// ============================================================================
const KEEP_COMPANIES = [1];
const KEEP_BRANCHES = [1, 1537];
const KEEP_DEPARTMENTS = [203, 204];
const KEEP_WAREHOUSES = [1267, 1268, 1269, 1354];
const KEEP_STORES = [
  '9f37aee6-5720-49b8-a340-b36355d7734a', // store portawfiq
  'a0878c8c-eb0e-4def-a53f-57eab6603186', // elsalam store
];
const KEEP_POS_TERMINALS = [
  '10c14df5-9449-4130-8038-be21684433fc', // suez elsalam - terminal 1
  '772e0f3f-c8e5-4a4b-917b-63f7f660503b', // portawfiq pos terminal 2
];
const KEEP_POS_REGISTERS = [
  '9c08e7ce-75ac-4c32-894d-68c49599e6b4', // Elsalam pos counter 1 - drawer 1
  '95542464-0674-48b8-8656-0bf7b9a28719', // suez portawfiq drawer 1 - cash
];
const KEEP_EMPLOYEES = [2, 1465];
const KEEP_AUTH_EMAILS = ['ahmedmedodev@gmail.com', 'nourmandodev@gmail.com'];
const KEEP_CUSTOMERS = [553, 554];
const KEEP_PRICE_LISTS = [67, 68, 70, 106];
const KEEP_PRODUCTS = [3677, 3678];
const KEEP_INVENTORY_ITEMS = [1, 2, 3, 4, 5, 6];
const KEEP_PRODUCT_ATTRIBUTES = [112, 113];
const KEEP_REFUND_REASONS = [1, 2];
const KEEP_TAX_RATES = [429];

interface CleanupStep {
  table: string;
  sql: string;
  params?: unknown[];
  op?: 'DELETE' | 'UPDATE';
}

/**
 * Discovers all tables in the `public` schema that have non-internal triggers
 * so immutability/audit/validation triggers can be safely disabled and restored
 * within the same transaction.
 */
async function getPublicTriggerTables(client: Client): Promise<string[]> {
  const res = await client.query<{ table_name: string }>(`
    SELECT DISTINCT c.relname AS table_name
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND NOT t.tgisinternal
    ORDER BY c.relname
  `);
  return res.rows.map((row) => row.table_name);
}

/**
 * Executes an FK-ordered cleanup of all products, inventory items, transactional
 * history, non-Company-1 tenants, and test fixtures while preserving Company 1
 * configuration and system/RBAC reference tables.
 */
async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  const client = new Client({ connectionString });
  await client.connect();
  console.log(
    `Connected to database. Mode: ${isDryRun ? 'DRY RUN (will ROLLBACK)' : 'EXECUTE (will COMMIT)'}`,
  );

  const cleanupSteps: CleanupStep[] = [
    // Phase 1: Notifications, Print Logs, Outbox, Approvals, Promo Usage & Audit Logs
    { table: 'app_notifications', sql: 'DELETE FROM public.app_notifications' },
    { table: 'document_print_logs', sql: 'DELETE FROM public.document_print_logs' },
    { table: 'event_outbox', sql: 'DELETE FROM public.event_outbox' },
    { table: 'approval_actions', sql: 'DELETE FROM public.approval_actions' },
    { table: 'approval_policies', sql: 'DELETE FROM public.approval_policies' },
    { table: 'promotion_return_adjustments', sql: 'DELETE FROM public.promotion_return_adjustments' },
    { table: 'promotion_application_lines', sql: 'DELETE FROM public.promotion_application_lines' },
    { table: 'promotion_applications', sql: 'DELETE FROM public.promotion_applications' },
    { table: 'promotion_usages', sql: 'DELETE FROM public.promotion_usages' },
    { table: 'promotion_calculation_logs', sql: 'DELETE FROM public.promotion_calculation_logs' },
    { table: 'coupon_redemptions', sql: 'DELETE FROM public.coupon_redemptions' },
    { table: 'sales_audit_logs', sql: 'DELETE FROM public.sales_audit_logs' },
    { table: 'security_audit_logs', sql: 'DELETE FROM public.security_audit_logs' },
    {
      table: 'customer_audit_logs',
      sql: `DELETE FROM public.customer_audit_logs
            WHERE created_at >= '2026-11-30T00:00:00Z'
               OR (customer_id IS NOT NULL AND customer_id <> ALL($1::bigint[]))`,
      params: [KEEP_CUSTOMERS],
    },

    // Phase 2: Refunds, Sales Returns & Exchanges (Full Wipe)
    { table: 'refund_payment_attempts', sql: 'DELETE FROM public.refund_payment_attempts' },
    { table: 'refund_payments', sql: 'DELETE FROM public.refund_payments' },
    { table: 'refund_transactions', sql: 'DELETE FROM public.refund_transactions' },
    { table: 'refund_item_dispositions', sql: 'DELETE FROM public.refund_item_dispositions' },
    { table: 'refund_inspections', sql: 'DELETE FROM public.refund_inspections' },
    { table: 'refund_approvals', sql: 'DELETE FROM public.refund_approvals' },
    { table: 'refund_status_history', sql: 'DELETE FROM public.refund_status_history' },
    { table: 'refund_items', sql: 'DELETE FROM public.refund_items' },
    { table: 'customer_credits', sql: 'DELETE FROM public.customer_credits' },
    { table: 'refund_requests', sql: 'DELETE FROM public.refund_requests' },
    { table: 'sales_exchanges', sql: 'DELETE FROM public.sales_exchanges' },
    { table: 'refund_policy_rules', sql: 'DELETE FROM public.refund_policy_rules' },
    { table: 'refund_policies', sql: 'DELETE FROM public.refund_policies' },
    {
      table: 'refund_reasons',
      sql: 'DELETE FROM public.refund_reasons WHERE id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REASONS],
    },
    { table: 'sales_return_inspections', sql: 'DELETE FROM public.sales_return_inspections' },
    { table: 'sales_return_lines', sql: 'DELETE FROM public.sales_return_lines' },
    { table: 'sales_returns', sql: 'DELETE FROM public.sales_returns' },

    // Phase 3: Payments, Sales Invoices, Fulfillments, Sales Orders & POS Sessions (Full Wipe)
    { table: 'payment_allocations', sql: 'DELETE FROM public.payment_allocations' },
    { table: 'pos_session_cash_movements', sql: 'DELETE FROM public.pos_session_cash_movements' },
    { table: 'payment_transactions', sql: 'DELETE FROM public.payment_transactions' },
    { table: 'sales_invoice_allocations', sql: 'DELETE FROM public.sales_invoice_allocations' },
    { table: 'sales_invoice_lines', sql: 'DELETE FROM public.sales_invoice_lines' },
    { table: 'sales_invoices', sql: 'DELETE FROM public.sales_invoices' },
    { table: 'sales_fulfillment_lines', sql: 'DELETE FROM public.sales_fulfillment_lines' },
    { table: 'sales_fulfillments', sql: 'DELETE FROM public.sales_fulfillments' },
    { table: 'sales_order_approvals', sql: 'DELETE FROM public.sales_order_approvals' },
    { table: 'sales_order_lines', sql: 'DELETE FROM public.sales_order_lines' },
    { table: 'customer_credit_holds', sql: 'DELETE FROM public.customer_credit_holds' },
    { table: 'sales_orders', sql: 'DELETE FROM public.sales_orders' },
    { table: 'pos_suspended_cart_lines', sql: 'DELETE FROM public.pos_suspended_cart_lines' },
    { table: 'pos_suspended_carts', sql: 'DELETE FROM public.pos_suspended_carts' },
    { table: 'pos_employee_shifts', sql: 'DELETE FROM public.pos_employee_shifts' },
    { table: 'pos_action_approvals', sql: 'DELETE FROM public.pos_action_approvals' },
    { table: 'pos_sessions', sql: 'DELETE FROM public.pos_sessions' },
    { table: 'pos_register_sessions', sql: 'DELETE FROM public.pos_register_sessions' },
    { table: 'document_sequences', sql: 'DELETE FROM public.document_sequences' },

    // Phase 4: Purchasing, Inventory Transfers, Reconciliations, Transactions, Ledger & Stock (Full Wipe)
    { table: 'purchase_receipt_tracking_items', sql: 'DELETE FROM public.purchase_receipt_tracking_items' },
    { table: 'purchase_receipt_inspections', sql: 'DELETE FROM public.purchase_receipt_inspections' },
    { table: 'purchase_receipt_lines', sql: 'DELETE FROM public.purchase_receipt_lines' },
    { table: 'purchase_receipts', sql: 'DELETE FROM public.purchase_receipts' },
    { table: 'purchase_order_approvals', sql: 'DELETE FROM public.purchase_order_approvals' },
    { table: 'purchase_order_lines', sql: 'DELETE FROM public.purchase_order_lines' },
    { table: 'purchase_orders', sql: 'DELETE FROM public.purchase_orders' },
    { table: 'inventory_transfer_exceptions', sql: 'DELETE FROM public.inventory_transfer_exceptions' },
    { table: 'inventory_transfer_receipt_items', sql: 'DELETE FROM public.inventory_transfer_receipt_items' },
    { table: 'inventory_transfer_receipts', sql: 'DELETE FROM public.inventory_transfer_receipts' },
    { table: 'inventory_transfer_dispatch_items', sql: 'DELETE FROM public.inventory_transfer_dispatch_items' },
    { table: 'inventory_transfer_dispatches', sql: 'DELETE FROM public.inventory_transfer_dispatches' },
    { table: 'inventory_transfer_picking_items', sql: 'DELETE FROM public.inventory_transfer_picking_items' },
    { table: 'inventory_transfer_pickings', sql: 'DELETE FROM public.inventory_transfer_pickings' },
    { table: 'inventory_transfer_status_history', sql: 'DELETE FROM public.inventory_transfer_status_history' },
    { table: 'inventory_transfer_items', sql: 'DELETE FROM public.inventory_transfer_items' },
    { table: 'inventory_transfers', sql: 'DELETE FROM public.inventory_transfers' },
    {
      table: 'inventory_transfer_settings',
      sql: 'DELETE FROM public.inventory_transfer_settings WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    { table: 'stock_reconciliation_lines', sql: 'DELETE FROM public.stock_reconciliation_lines' },
    { table: 'stock_reconciliations', sql: 'DELETE FROM public.stock_reconciliations' },
    { table: 'inventory_ledger_entries', sql: 'DELETE FROM public.inventory_ledger_entries' },
    { table: 'inventory_transaction_line_serials', sql: 'DELETE FROM public.inventory_transaction_line_serials' },
    { table: 'inventory_transaction_lines', sql: 'DELETE FROM public.inventory_transaction_lines' },
    {
      table: 'inventory_transactions (clear self-FK)',
      sql: 'UPDATE public.inventory_transactions SET reversed_transaction_id = NULL WHERE reversed_transaction_id IS NOT NULL',
      op: 'UPDATE',
    },
    { table: 'inventory_transactions', sql: 'DELETE FROM public.inventory_transactions' },
    { table: 'stock_reservation_lines', sql: 'DELETE FROM public.stock_reservation_lines' },
    { table: 'stock_reservations', sql: 'DELETE FROM public.stock_reservations' },
    { table: 'stock_balances', sql: 'DELETE FROM public.stock_balances' },

    // Phase 5: Non-Kept Products, Variants, Inventory Items, Listings, Price List Items & Non-Co1 Catalog
    {
      table: 'sales_channel_listings',
      sql: 'DELETE FROM public.sales_channel_listings WHERE product_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'price_list_assignments',
      sql: 'DELETE FROM public.price_list_assignments WHERE price_list_id <> ALL($1::bigint[])',
      params: [KEEP_PRICE_LISTS],
    },
    {
      table: 'price_list_quantity_tiers',
      sql: `DELETE FROM public.price_list_quantity_tiers
            WHERE price_list_item_id IN (
              SELECT id FROM public.price_list_items
              WHERE product_id <> ALL($1::bigint[])
                 OR price_list_version_id IN (
                   SELECT id FROM public.price_list_versions WHERE price_list_id <> ALL($2::bigint[])
                 )
            )`,
      params: [KEEP_PRODUCTS, KEEP_PRICE_LISTS],
    },
    {
      table: 'price_list_items',
      sql: `DELETE FROM public.price_list_items
            WHERE product_id <> ALL($1::bigint[])
               OR price_list_version_id IN (
                 SELECT id FROM public.price_list_versions WHERE price_list_id <> ALL($2::bigint[])
               )`,
      params: [KEEP_PRODUCTS, KEEP_PRICE_LISTS],
    },
    {
      table: 'price_list_version_history',
      sql: 'DELETE FROM public.price_list_version_history WHERE price_list_id <> ALL($1::bigint[])',
      params: [KEEP_PRICE_LISTS],
    },
    {
      table: 'price_list_versions',
      sql: 'DELETE FROM public.price_list_versions WHERE price_list_id <> ALL($1::bigint[])',
      params: [KEEP_PRICE_LISTS],
    },
    {
      table: 'price_lists',
      sql: 'DELETE FROM public.price_lists WHERE id <> ALL($1::bigint[])',
      params: [KEEP_PRICE_LISTS],
    },
    { table: 'supplier_price_breaks', sql: 'DELETE FROM public.supplier_price_breaks' },
    { table: 'supplier_product_prices', sql: 'DELETE FROM public.supplier_product_prices' },
    { table: 'supplier_product_pricing', sql: 'DELETE FROM public.supplier_product_pricing' },
    { table: 'supplier_products', sql: 'DELETE FROM public.supplier_products' },
    {
      table: 'inventory_reorder_policy_history',
      sql: 'DELETE FROM public.inventory_reorder_policy_history WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    {
      table: 'inventory_reorder_policies',
      sql: 'DELETE FROM public.inventory_reorder_policies WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    { table: 'inventory_item_audit_logs', sql: 'DELETE FROM public.inventory_item_audit_logs' },
    {
      table: 'inventory_item_storage_constraints',
      sql: 'DELETE FROM public.inventory_item_storage_constraints WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    {
      table: 'inventory_item_tracking_policies',
      sql: 'DELETE FROM public.inventory_item_tracking_policies WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    {
      table: 'inventory_item_warehouse_settings',
      sql: 'DELETE FROM public.inventory_item_warehouse_settings WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    { table: 'inventory_serial_numbers', sql: 'DELETE FROM public.inventory_serial_numbers' },
    { table: 'inventory_batches', sql: 'DELETE FROM public.inventory_batches' },
    {
      table: 'inventory_items',
      sql: 'DELETE FROM public.inventory_items WHERE id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    {
      table: 'product_barcodes',
      sql: 'DELETE FROM public.product_barcodes WHERE product_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'product_approval_history',
      sql: 'DELETE FROM public.product_approval_history WHERE product_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'product_sku_history',
      sql: 'DELETE FROM public.product_sku_history WHERE product_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'product_unit_conversions',
      sql: 'DELETE FROM public.product_unit_conversions WHERE product_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'product_variant_attribute_values',
      sql: `DELETE FROM public.product_variant_attribute_values
            WHERE variant_id IN (
              SELECT id FROM public.product_variants WHERE product_id <> ALL($1::bigint[])
            )`,
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'product_variants',
      sql: 'DELETE FROM public.product_variants WHERE product_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'products',
      sql: 'DELETE FROM public.products WHERE id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCTS],
    },
    {
      table: 'product_attribute_values',
      sql: 'DELETE FROM public.product_attribute_values WHERE attribute_id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCT_ATTRIBUTES],
    },
    {
      table: 'product_attributes',
      sql: 'DELETE FROM public.product_attributes WHERE id <> ALL($1::bigint[])',
      params: [KEEP_PRODUCT_ATTRIBUTES],
    },
    {
      table: 'product_categories (clear self-FK)',
      sql: 'UPDATE public.product_categories SET parent_category_id = NULL WHERE company_id <> ALL($1::bigint[]) AND parent_category_id IS NOT NULL',
      params: [KEEP_COMPANIES],
      op: 'UPDATE',
    },
    {
      table: 'product_categories',
      sql: 'DELETE FROM public.product_categories WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    {
      table: 'brands',
      sql: 'DELETE FROM public.brands WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },

    // Phase 6: Suppliers (Full Wipe), Test Customers, Test POS Fixtures, Stores & Warehouses
    { table: 'supplier_evaluation_items', sql: 'DELETE FROM public.supplier_evaluation_items' },
    { table: 'supplier_evaluations', sql: 'DELETE FROM public.supplier_evaluations' },
    { table: 'supplier_documents', sql: 'DELETE FROM public.supplier_documents' },
    { table: 'supplier_bank_accounts', sql: 'DELETE FROM public.supplier_bank_accounts' },
    { table: 'supplier_contacts', sql: 'DELETE FROM public.supplier_contacts' },
    { table: 'supplier_addresses', sql: 'DELETE FROM public.supplier_addresses' },
    { table: 'supplier_status_history', sql: 'DELETE FROM public.supplier_status_history' },
    { table: 'suppliers', sql: 'DELETE FROM public.suppliers' },
    { table: 'supplier_categories', sql: 'DELETE FROM public.supplier_categories' },
    {
      table: 'customer_tag_assignments',
      sql: 'DELETE FROM public.customer_tag_assignments WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customer_credit_limit_history',
      sql: 'DELETE FROM public.customer_credit_limit_history WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customer_group_history',
      sql: 'DELETE FROM public.customer_group_history WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customer_credit_profiles',
      sql: 'DELETE FROM public.customer_credit_profiles WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customer_contacts',
      sql: 'DELETE FROM public.customer_contacts WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customer_addresses',
      sql: 'DELETE FROM public.customer_addresses WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customer_individual_details',
      sql: 'DELETE FROM public.customer_individual_details WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'customers',
      sql: 'DELETE FROM public.customers WHERE id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'pos_terminal_printers',
      sql: 'DELETE FROM public.pos_terminal_printers WHERE pos_terminal_id::text <> ALL($1::text[])',
      params: [KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_devices',
      sql: 'DELETE FROM public.pos_devices WHERE pos_terminal_id::text <> ALL($1::text[])',
      params: [KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_terminal_employees',
      sql: 'DELETE FROM public.pos_terminal_employees WHERE pos_terminal_id::text <> ALL($1::text[]) OR employee_id <> ALL($2::bigint[])',
      params: [KEEP_POS_TERMINALS, KEEP_EMPLOYEES],
    },
    {
      table: 'pos_terminal_payment_methods',
      sql: 'DELETE FROM public.pos_terminal_payment_methods WHERE pos_terminal_id::text <> ALL($1::text[])',
      params: [KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_terminal_registers',
      sql: 'DELETE FROM public.pos_terminal_registers WHERE pos_terminal_id::text <> ALL($1::text[])',
      params: [KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_terminal_warehouses',
      sql: 'DELETE FROM public.pos_terminal_warehouses WHERE pos_terminal_id::text <> ALL($1::text[])',
      params: [KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_settings',
      sql: 'DELETE FROM public.pos_settings WHERE company_id <> ALL($1::bigint[]) OR (pos_terminal_id IS NOT NULL AND pos_terminal_id::text <> ALL($2::text[]))',
      params: [KEEP_COMPANIES, KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_terminals',
      sql: 'DELETE FROM public.pos_terminals WHERE id::text <> ALL($1::text[])',
      params: [KEEP_POS_TERMINALS],
    },
    {
      table: 'pos_cash_registers',
      sql: 'DELETE FROM public.pos_cash_registers WHERE id::text <> ALL($1::text[])',
      params: [KEEP_POS_REGISTERS],
    },
    {
      table: 'store_warehouses',
      sql: 'DELETE FROM public.store_warehouses WHERE store_id::text <> ALL($1::text[]) OR warehouse_id <> ALL($2::bigint[])',
      params: [KEEP_STORES, KEEP_WAREHOUSES],
    },
    {
      table: 'stores',
      sql: 'DELETE FROM public.stores WHERE id::text <> ALL($1::text[])',
      params: [KEEP_STORES],
    },
    { table: 'warehouse_locations', sql: 'DELETE FROM public.warehouse_locations' },
    {
      table: 'warehouse_storage_conditions',
      sql: 'DELETE FROM public.warehouse_storage_conditions WHERE warehouse_id <> ALL($1::bigint[])',
      params: [KEEP_WAREHOUSES],
    },
    {
      table: 'warehouse_zones',
      sql: 'DELETE FROM public.warehouse_zones WHERE warehouse_id <> ALL($1::bigint[])',
      params: [KEEP_WAREHOUSES],
    },
    {
      table: 'warehouses',
      sql: 'DELETE FROM public.warehouses WHERE id <> ALL($1::bigint[])',
      params: [KEEP_WAREHOUSES],
    },

    // Phase 7: Test Staff, RBAC Roles, Branches, Companies & Misc Test Data
    {
      table: 'user_permission_overrides',
      sql: 'DELETE FROM public.user_permission_overrides WHERE employee_id <> ALL($1::bigint[])',
      params: [KEEP_EMPLOYEES],
    },
    {
      table: 'assignment_scopes',
      sql: 'DELETE FROM public.assignment_scopes WHERE assignment_id IN (SELECT id FROM public.employee_role_assignments WHERE employee_id <> ALL($1::bigint[]))',
      params: [KEEP_EMPLOYEES],
    },
    {
      table: 'employee_role_assignments',
      sql: 'DELETE FROM public.employee_role_assignments WHERE employee_id <> ALL($1::bigint[])',
      params: [KEEP_EMPLOYEES],
    },
    {
      table: 'employee_pos_credentials',
      sql: 'DELETE FROM public.employee_pos_credentials WHERE employee_id <> ALL($1::bigint[])',
      params: [KEEP_EMPLOYEES],
    },
    {
      table: 'employees',
      sql: 'DELETE FROM public.employees WHERE id <> ALL($1::bigint[])',
      params: [KEEP_EMPLOYEES],
    },
    {
      table: 'departments',
      sql: 'DELETE FROM public.departments WHERE id <> ALL($1::bigint[])',
      params: [KEEP_DEPARTMENTS],
    },
    { table: 'branch_addresses', sql: 'DELETE FROM public.branch_addresses' },
    {
      table: 'branches (clear self-FK)',
      sql: 'UPDATE public.branches SET parent_branch_id = NULL WHERE id <> ALL($1::bigint[]) AND parent_branch_id IS NOT NULL',
      params: [KEEP_BRANCHES],
      op: 'UPDATE',
    },
    {
      table: 'branches',
      sql: 'DELETE FROM public.branches WHERE id <> ALL($1::bigint[])',
      params: [KEEP_BRANCHES],
    },
    { table: 'invoice_templates', sql: 'DELETE FROM public.invoice_templates' },
    {
      table: 'promotion_settings',
      sql: 'DELETE FROM public.promotion_settings WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    {
      table: 'transaction_types',
      sql: 'DELETE FROM public.transaction_types WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    {
      table: 'company_business_activities',
      sql: 'DELETE FROM public.company_business_activities WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    {
      table: 'companies',
      sql: 'DELETE FROM public.companies WHERE id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    {
      table: 'role_permissions',
      sql: `DELETE FROM public.role_permissions
            WHERE role_id IN (
              SELECT id FROM public.roles
              WHERE name IN ('POS Global Supervisor', 'Report Branch Manager', 'POS Auditor ReadOnly', 'Report Test Cashier')
                 OR name LIKE 'Scoped Sales Clerk %'
            )`,
    },
    {
      table: 'roles',
      sql: `DELETE FROM public.roles
            WHERE name IN ('POS Global Supervisor', 'Report Branch Manager', 'POS Auditor ReadOnly', 'Report Test Cashier')
               OR name LIKE 'Scoped Sales Clerk %'`,
    },
    {
      table: 'addresses',
      sql: 'DELETE FROM public.addresses WHERE id NOT IN (SELECT address_id FROM public.customer_addresses WHERE address_id IS NOT NULL)',
    },
    { table: 'currency_rates', sql: 'DELETE FROM public.currency_rates' },
    {
      table: 'tax_rates',
      sql: 'DELETE FROM public.tax_rates WHERE id <> ALL($1::bigint[])',
      params: [KEEP_TAX_RATES],
    },
  ];

  const summary: Array<{ table: string; op: 'DELETE' | 'UPDATE'; affected: number }> = [];

  try {
    await client.query('BEGIN');

    const triggerTables = await getPublicTriggerTables(client);
    console.log(`Disabling USER triggers on ${triggerTables.length} public tables inside transaction...`);
    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" DISABLE TRIGGER USER`);
    }

    for (const step of cleanupSteps) {
      try {
        const res = await client.query(step.sql, step.params);
        summary.push({
          table: step.table,
          op: step.op ?? 'DELETE',
          affected: res.rowCount ?? 0,
        });
      } catch (stepErr) {
        console.error(`Failed on step "${step.table}":`, stepErr);
        throw stepErr;
      }
    }

    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" ENABLE TRIGGER USER`);
    }

    if (isDryRun) {
      await client.query('ROLLBACK');
      console.log('\n[DRY RUN] Public schema transaction rolled back cleanly (0 FK/trigger errors).');
    } else {
      await client.query('COMMIT');
      console.log('\n[EXECUTED] Public schema cleanup transaction committed.');
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }

  // Phase 8: Clean test auth.users in a separate transaction
  if (isDryRun) {
    const authRes = await client.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM auth.users WHERE email <> ALL($1::text[])`,
      [KEEP_AUTH_EMAILS],
    );
    summary.push({ table: 'auth.users', op: 'DELETE', affected: authRes.rows[0].cnt });
    console.log(`[DRY RUN] auth.users (non-original) to delete: ${authRes.rows[0].cnt}`);
  } else {
    try {
      await client.query('BEGIN');
      const authRes = await client.query(
        `DELETE FROM auth.users WHERE email <> ALL($1::text[])`,
        [KEEP_AUTH_EMAILS],
      );
      await client.query('COMMIT');
      summary.push({ table: 'auth.users', op: 'DELETE', affected: authRes.rowCount ?? 0 });
      console.log(`[EXECUTED] auth.users deleted: ${authRes.rowCount ?? 0}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    }
  }

  console.log('\n=== CLEANUP SUMMARY ===');
  console.table(summary.filter((s) => s.affected > 0));
  const totalDeleted = summary
    .filter((s) => s.op === 'DELETE')
    .reduce((acc, s) => acc + s.affected, 0);
  console.log(`Total rows ${isDryRun ? 'would be deleted' : 'deleted'}: ${totalDeleted}`);

  await client.end();
}

main().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
