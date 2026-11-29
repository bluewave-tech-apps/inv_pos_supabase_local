import 'dotenv/config';
import { Client } from 'pg';

const isDryRun = process.argv.includes('--dry-run');

// ============================================================================
// KEEP WHITELISTS (ORIGINAL & SYSTEM ANCHOR IDS)
// ============================================================================
const KEEP_COMPANIES = [1, 310];
const KEEP_PRODUCTS = [3677, 3678];
const KEEP_INVENTORY_ITEMS = [1, 2, 3, 4, 5, 6];
const KEEP_BRANCHES = [1, 1537];
const KEEP_WAREHOUSES = [1267, 1268, 1269, 1354];
const KEEP_STORES = [
  '9f37aee6-5720-49b8-a340-b36355d7734a', // store portawfiq
  'a0878c8c-eb0e-4def-a53f-57eab6603186', // elsalam store
];
const KEEP_POS_TERMINALS = [
  '772e0f3f-c8e5-4a4b-917b-63f7f660503b', // portawfiq pos terminal 2
  '10c14df5-9449-4130-8038-be21684433fc', // suez elsalam - terminal 1
];
const KEEP_POS_REGISTERS = [
  '9c08e7ce-75ac-4c32-894d-68c49599e6b4', // Elsalam pos counter 1 - drawer 1
  '95542464-0674-48b8-8656-0bf7b9a28719', // suez portawfiq drawer 1 - cash
];
const KEEP_EMPLOYEES = [2, 1465];
const KEEP_AUTH_EMAILS = ['ahmedmedodev@gmail.com', 'nourmandodev@gmail.com'];
const KEEP_SUPPLIERS = [179, 316];
const KEEP_CUSTOMERS = [553, 554];
const KEEP_PRICE_LISTS = [67, 68, 70];
const KEEP_POS_SESSIONS = [1, 2, 16];
const KEEP_SALES_INVOICES = [1, 2, 36, 37, 48, 110, 111];
const KEEP_SALES_ORDERS = [1, 5, 6, 9, 10, 11, 13, 14];
const KEEP_REFUND_REQUESTS = [1, 2];
const KEEP_REFUND_REASONS = [1, 2];
const KEEP_SALES_RETURNS = [1];
const KEEP_PAYMENT_TRANSACTIONS = [1, 2, 3, 29, 30, 45, 102, 103];
const KEEP_INVENTORY_TRANSACTIONS = [1, 2, 3, 4, 20, 23, 24, 44, 45, 79, 99, 200, 201];
const KEEP_STOCK_RESERVATIONS = [838];
const KEEP_DOCUMENT_SEQUENCES = [768, 771, 772, 773, 774, 775, 813, 814];

const IMMUTABLE_TABLES = [
  'coupon_redemptions',
  'customer_addresses',
  'customer_audit_logs',
  'customer_credit_limit_history',
  'customer_group_history',
  'customer_merge_history',
  'customers',
  'document_print_logs',
  'inventory_item_audit_logs',
  'inventory_ledger_entries',
  'inventory_reorder_policy_history',
  'inventory_transfer_dispatches',
  'inventory_transfer_receipts',
  'inventory_transfer_status_history',
  'pos_session_cash_movements',
  'price_list_items',
  'price_list_quantity_tiers',
  'promotion_application_lines',
  'promotion_applications',
  'promotion_audit_logs',
  'promotion_channels',
  'promotion_condition_groups',
  'promotion_conditions',
  'promotion_rewards',
  'promotion_schedules',
  'promotion_scopes',
  'promotion_versions',
  'purchase_receipts',
  'refund_approvals',
  'refund_inspections',
  'refund_item_dispositions',
  'refund_items',
  'refund_payment_attempts',
  'refund_payments',
  'refund_requests',
  'refund_status_history',
  'sales_audit_logs',
  'sales_channel_audit_logs',
  'sales_channel_types',
  'sales_channels',
  'sales_invoices',
  'supplier_status_history',
];

interface DeleteStep {
  table: string;
  sql: string;
  params?: unknown[];
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not set.');
  }

  const client = new Client({ connectionString });
  await client.connect();
  console.log(`Connected to database. Mode: ${isDryRun ? 'DRY RUN (will ROLLBACK)' : 'EXECUTE (will COMMIT)'}`);

  const deleteSteps: DeleteStep[] = [
    // Phase 1: Notifications, Print Logs, Refund & Return Subtrees
    { table: 'app_notifications', sql: 'DELETE FROM public.app_notifications' },
    {
      table: 'document_print_logs',
      sql: 'DELETE FROM public.document_print_logs WHERE document_id <> ALL($1::bigint[])',
      params: [KEEP_SALES_INVOICES],
    },
    {
      table: 'refund_payment_attempts',
      sql: 'DELETE FROM public.refund_payment_attempts WHERE refund_payment_id IN (SELECT id FROM public.refund_payments WHERE refund_id <> ALL($1::bigint[]))',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'refund_payments',
      sql: 'DELETE FROM public.refund_payments WHERE refund_id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'refund_transactions',
      sql: 'DELETE FROM public.refund_transactions WHERE company_id <> 1 OR payment_transaction_id <> ALL($1::bigint[])',
      params: [KEEP_PAYMENT_TRANSACTIONS],
    },
    {
      table: 'refund_item_dispositions',
      sql: 'DELETE FROM public.refund_item_dispositions WHERE refund_id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'refund_inspections',
      sql: 'DELETE FROM public.refund_inspections WHERE refund_id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'refund_approvals',
      sql: 'DELETE FROM public.refund_approvals WHERE refund_id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'refund_status_history',
      sql: 'DELETE FROM public.refund_status_history WHERE refund_id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'refund_items',
      sql: 'DELETE FROM public.refund_items WHERE refund_id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    {
      table: 'customer_credits',
      sql: 'DELETE FROM public.customer_credits WHERE customer_id <> ALL($1::bigint[])',
      params: [KEEP_CUSTOMERS],
    },
    {
      table: 'refund_requests',
      sql: 'DELETE FROM public.refund_requests WHERE id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REQUESTS],
    },
    { table: 'sales_exchanges', sql: 'DELETE FROM public.sales_exchanges' },
    { table: 'refund_policy_rules', sql: 'DELETE FROM public.refund_policy_rules' },
    { table: 'refund_policies', sql: 'DELETE FROM public.refund_policies' },
    {
      table: 'refund_reasons',
      sql: 'DELETE FROM public.refund_reasons WHERE id <> ALL($1::bigint[])',
      params: [KEEP_REFUND_REASONS],
    },
    {
      table: 'sales_return_inspections',
      sql: 'DELETE FROM public.sales_return_inspections WHERE sales_return_id <> ALL($1::bigint[])',
      params: [KEEP_SALES_RETURNS],
    },
    {
      table: 'sales_return_lines',
      sql: 'DELETE FROM public.sales_return_lines WHERE sales_return_id <> ALL($1::bigint[])',
      params: [KEEP_SALES_RETURNS],
    },
    {
      table: 'sales_returns',
      sql: 'DELETE FROM public.sales_returns WHERE id <> ALL($1::bigint[])',
      params: [KEEP_SALES_RETURNS],
    },

    // Phase 2: Payments, Sales Invoices, Sales Orders & POS Fixtures
    {
      table: 'payment_allocations',
      sql: 'DELETE FROM public.payment_allocations WHERE sales_invoice_id <> ALL($1::bigint[]) OR payment_transaction_id <> ALL($2::bigint[])',
      params: [KEEP_SALES_INVOICES, KEEP_PAYMENT_TRANSACTIONS],
    },
    {
      table: 'pos_session_cash_movements',
      sql: 'DELETE FROM public.pos_session_cash_movements WHERE pos_session_id IS NULL OR pos_session_id <> ALL($1::bigint[])',
      params: [KEEP_POS_SESSIONS],
    },
    {
      table: 'payment_transactions',
      sql: 'DELETE FROM public.payment_transactions WHERE id <> ALL($1::bigint[])',
      params: [KEEP_PAYMENT_TRANSACTIONS],
    },
    {
      table: 'sales_invoice_allocations',
      sql: 'DELETE FROM public.sales_invoice_allocations WHERE sales_invoice_id <> ALL($1::bigint[])',
      params: [KEEP_SALES_INVOICES],
    },
    {
      table: 'sales_invoice_lines',
      sql: 'DELETE FROM public.sales_invoice_lines WHERE sales_invoice_id <> ALL($1::bigint[])',
      params: [KEEP_SALES_INVOICES],
    },
    {
      table: 'sales_invoices',
      sql: 'DELETE FROM public.sales_invoices WHERE id <> ALL($1::bigint[])',
      params: [KEEP_SALES_INVOICES],
    },
    {
      table: 'sales_order_lines',
      sql: 'DELETE FROM public.sales_order_lines WHERE sales_order_id <> ALL($1::bigint[])',
      params: [KEEP_SALES_ORDERS],
    },
    {
      table: 'sales_orders',
      sql: 'DELETE FROM public.sales_orders WHERE id <> ALL($1::bigint[])',
      params: [KEEP_SALES_ORDERS],
    },
    { table: 'pos_suspended_cart_lines', sql: 'DELETE FROM public.pos_suspended_cart_lines' },
    { table: 'pos_suspended_carts', sql: 'DELETE FROM public.pos_suspended_carts' },
    { table: 'pos_employee_shifts', sql: 'DELETE FROM public.pos_employee_shifts' },
    {
      table: 'pos_action_approvals',
      sql: 'DELETE FROM public.pos_action_approvals WHERE pos_session_id IS NULL OR pos_session_id <> ALL($1::bigint[])',
      params: [KEEP_POS_SESSIONS],
    },
    {
      table: 'pos_sessions',
      sql: 'DELETE FROM public.pos_sessions WHERE id <> ALL($1::bigint[])',
      params: [KEEP_POS_SESSIONS],
    },
    { table: 'pos_register_sessions', sql: 'DELETE FROM public.pos_register_sessions' },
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
      table: 'document_sequences',
      sql: 'DELETE FROM public.document_sequences WHERE id <> ALL($1::bigint[])',
      params: [KEEP_DOCUMENT_SEQUENCES],
    },
    {
      table: 'pos_settings',
      sql: 'DELETE FROM public.pos_settings WHERE company_id <> 1 OR (pos_terminal_id IS NOT NULL AND pos_terminal_id::text <> ALL($1::text[]))',
      params: [KEEP_POS_TERMINALS],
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

    // Phase 3: Inventory Transfers, Transactions, Ledger, Reservations & Stock Balances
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
    { table: 'inventory_transfer_settings', sql: 'DELETE FROM public.inventory_transfer_settings WHERE company_id <> 1' },
    {
      table: 'inventory_ledger_entries',
      sql: 'DELETE FROM public.inventory_ledger_entries WHERE transaction_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_TRANSACTIONS],
    },
    {
      table: 'inventory_transaction_lines',
      sql: 'DELETE FROM public.inventory_transaction_lines WHERE transaction_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_TRANSACTIONS],
    },
    {
      table: 'inventory_transactions',
      sql: 'DELETE FROM public.inventory_transactions WHERE id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_TRANSACTIONS],
    },
    {
      table: 'stock_reservation_lines',
      sql: 'DELETE FROM public.stock_reservation_lines WHERE reservation_id <> ALL($1::bigint[])',
      params: [KEEP_STOCK_RESERVATIONS],
    },
    {
      table: 'stock_reservations',
      sql: 'DELETE FROM public.stock_reservations WHERE id <> ALL($1::bigint[])',
      params: [KEEP_STOCK_RESERVATIONS],
    },
    {
      table: 'stock_balances',
      sql: 'DELETE FROM public.stock_balances WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },

    // Phase 4: Price Lists, Catalog & Inventory Items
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
    {
      table: 'inventory_item_audit_logs',
      sql: `DELETE FROM public.inventory_item_audit_logs
            WHERE company_id <> 1
               OR (entity_type = 'InventoryItem' AND entity_id <> ALL($1::text[]))`,
      params: [KEEP_INVENTORY_ITEMS.map(String)],
    },
    {
      table: 'inventory_item_tracking_policies',
      sql: 'DELETE FROM public.inventory_item_tracking_policies WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
    {
      table: 'inventory_batches',
      sql: 'DELETE FROM public.inventory_batches WHERE inventory_item_id <> ALL($1::bigint[])',
      params: [KEEP_INVENTORY_ITEMS],
    },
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
      table: 'product_categories',
      sql: 'DELETE FROM public.product_categories WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },

    // Phase 5: Org, Partners, Staff, Approvals & Test Companies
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
      table: 'supplier_status_history',
      sql: 'DELETE FROM public.supplier_status_history WHERE supplier_id <> ALL($1::bigint[])',
      params: [KEEP_SUPPLIERS],
    },
    {
      table: 'suppliers',
      sql: 'DELETE FROM public.suppliers WHERE id <> ALL($1::bigint[])',
      params: [KEEP_SUPPLIERS],
    },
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
      table: 'approval_actions',
      sql: `DELETE FROM public.approval_actions
            WHERE NOT (document_type = 'SUPPLIER_ONBOARDING' AND document_id = ANY($1::text[]))`,
      params: [KEEP_SUPPLIERS.map(String)],
    },
    { table: 'approval_policies', sql: 'DELETE FROM public.approval_policies' },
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
      table: 'branches',
      sql: 'DELETE FROM public.branches WHERE id <> ALL($1::bigint[])',
      params: [KEEP_BRANCHES],
    },
    {
      table: 'promotion_calculation_logs',
      sql: 'DELETE FROM public.promotion_calculation_logs WHERE company_id <> 1',
    },
    {
      table: 'promotion_settings',
      sql: 'DELETE FROM public.promotion_settings WHERE company_id <> 1',
    },
    {
      table: 'sales_audit_logs',
      sql: 'DELETE FROM public.sales_audit_logs WHERE company_id <> 1',
    },
    {
      table: 'companies',
      sql: 'DELETE FROM public.companies WHERE id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },

    // Phase 6: Test RBAC Roles, Logs & Orphaned Addresses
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
      table: 'security_audit_logs',
      sql: `DELETE FROM public.security_audit_logs
            WHERE actor_employee_id IS NULL
               OR actor_employee_id <> ALL($1::bigint[])
               OR created_at < '2026-11-27T00:00:00Z'`,
      params: [KEEP_EMPLOYEES],
    },
    {
      table: 'event_outbox',
      sql: `DELETE FROM public.event_outbox
            WHERE created_at < '2026-11-28T00:00:00Z'
               OR (aggregate_type = 'SalesInvoice' AND aggregate_id <> ALL($1::text[]))
               OR (aggregate_type = 'SalesOrder' AND aggregate_id <> ALL($2::text[]))
               OR (aggregate_type = 'RefundRequest' AND aggregate_id <> ALL($3::text[]))
               OR (aggregate_type = 'SalesReturn' AND aggregate_id <> ALL($4::text[]))
               OR aggregate_type IN ('PosSuspendedCart', 'POS_REGISTER_SESSION')`,
      params: [
        KEEP_SALES_INVOICES.map(String),
        KEEP_SALES_ORDERS.map(String),
        KEEP_REFUND_REQUESTS.map(String),
        KEEP_SALES_RETURNS.map(String),
      ],
    },
    {
      table: 'addresses',
      sql: 'DELETE FROM public.addresses WHERE id NOT IN (SELECT address_id FROM public.customer_addresses WHERE address_id IS NOT NULL)',
    },
  ];

  const summary: Array<{ table: string; deleted: number }> = [];

  try {
    await client.query('BEGIN');

    for (const tbl of IMMUTABLE_TABLES) {
      await client.query(`ALTER TABLE public."${tbl}" DISABLE TRIGGER USER`);
    }

    for (const step of deleteSteps) {
      try {
        const res = await client.query(step.sql, step.params);
        summary.push({ table: step.table, deleted: res.rowCount ?? 0 });
      } catch (stepErr) {
        console.error(`Failed on table "${step.table}":`, stepErr);
        throw stepErr;
      }
    }

    for (const tbl of IMMUTABLE_TABLES) {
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

  // Clean test auth.users in a separate transaction
  if (isDryRun) {
    const authRes = await client.query(
      `SELECT count(*)::int AS cnt FROM auth.users WHERE email <> ALL($1::text[])`,
      [KEEP_AUTH_EMAILS],
    );
    summary.push({ table: 'auth.users', deleted: authRes.rows[0].cnt });
    console.log(`[DRY RUN] auth.users (non-original) to delete: ${authRes.rows[0].cnt}`);
  } else {
    try {
      await client.query('BEGIN');
      const authRes = await client.query(
        `DELETE FROM auth.users WHERE email <> ALL($1::text[])`,
        [KEEP_AUTH_EMAILS],
      );
      await client.query('COMMIT');
      summary.push({ table: 'auth.users', deleted: authRes.rowCount ?? 0 });
      console.log(`[EXECUTED] auth.users deleted: ${authRes.rowCount ?? 0}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    }
  }

  console.log('\n=== CLEANUP SUMMARY ===');
  console.table(summary.filter((s) => s.deleted > 0));
  const totalDeleted = summary.reduce((acc, s) => acc + s.deleted, 0);
  console.log(`Total rows ${isDryRun ? 'would be deleted' : 'deleted'}: ${totalDeleted}`);

  await client.end();
}

main().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
