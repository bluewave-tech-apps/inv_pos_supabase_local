import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { Client } from 'pg';

const isDryRun = process.argv.includes('--dry-run');

// ============================================================================
// KEEP WHITELISTS (COMPANY 1 ORG/POS/WAREHOUSE BASELINE & SYSTEM ANCHORS)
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
const KEEP_CUSTOMERS = [553]; // Walk-in Customer ONLY
const KEEP_STANDARD_CHANNEL_TYPE_CODES = [
  'B2B',
  'CALL_CENTER',
  'DIRECT_SALES',
  'E_COMMERCE',
  'MARKETPLACE',
  'MOBILE_APP',
  'POS',
  'SOCIAL_COMMERCE',
];
const KEEP_REFUND_REASONS = [1, 2];
const KEEP_TAX_RATES = [429];

const TEST_BW_TENANT_PREDICATE =
  "(company_name LIKE '__t068%' OR tenant_code LIKE 'BW-T068-%')";
const TEST_BW_USER_PREDICATE =
  "(email LIKE '%@bluewave-e2e.local' OR email LIKE '__t068_%@example.com')";

interface CleanupStep {
  table: string;
  sql: string;
  params?: unknown[];
  op?: 'DELETE' | 'UPDATE';
}

interface SummaryEntry {
  table: string;
  op: 'DELETE' | 'UPDATE';
  affected: number;
}

/**
 * Discovers all tables in the target schema that have non-internal triggers
 * so immutability/audit/validation triggers can be safely disabled and restored
 * within the same transaction.
 */
async function getSchemaTriggerTables(
  client: Client,
  schema: 'public' | 'bluewave_core',
): Promise<string[]> {
  const res = await client.query<{ table_name: string }>(
    `
    SELECT DISTINCT c.relname AS table_name
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = $1
      AND NOT t.tgisinternal
    ORDER BY c.relname
    `,
    [schema],
  );
  return res.rows.map((row) => row.table_name);
}

/**
 * Executes a list of SQL steps inside a single transaction on the given schema,
 * disabling and re-enabling USER triggers around the statements and rolling back
 * cleanly when running in dry-run mode.
 */
async function runSchemaCleanupTransaction(
  client: Client,
  schema: 'public' | 'bluewave_core',
  steps: CleanupStep[],
  summary: SummaryEntry[],
): Promise<void> {
  try {
    await client.query('BEGIN');

    const triggerTables = await getSchemaTriggerTables(client, schema);
    console.log(
      `Disabling USER triggers on ${triggerTables.length} ${schema} tables inside transaction...`,
    );
    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE ${schema}."${tbl}" DISABLE TRIGGER USER`);
    }

    for (const step of steps) {
      try {
        const res = await client.query(step.sql, step.params);
        summary.push({
          table: step.table,
          op: step.op ?? 'DELETE',
          affected: res.rowCount ?? 0,
        });
      } catch (stepErr) {
        console.error(`Failed on step "${step.table}" (${schema}):`, stepErr);
        throw stepErr;
      }
    }

    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE ${schema}."${tbl}" ENABLE TRIGGER USER`);
    }

    if (isDryRun) {
      await client.query('ROLLBACK');
      console.log(
        `\n[DRY RUN] ${schema} schema transaction rolled back cleanly (0 FK/trigger errors).`,
      );
    } else {
      await client.query('COMMIT');
      console.log(`\n[EXECUTED] ${schema} schema cleanup transaction committed.`);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}

/**
 * Builds the FK-ordered cleanup steps for the `public` schema, wiping all
 * transactional history, products, inventory items, stock balances, sales
 * channels, price lists, promotions, suppliers, customer groups/tags, and
 * non-Company-1 tenants while preserving Company 1 org/warehouse/POS baseline
 * and system/RBAC/catalog taxonomy tables.
 */
function buildPublicCleanupSteps(): CleanupStep[] {
  return [
    // Phase 1: Audit Logs, Outbox, Notifications, Print Logs & Approvals (Full Wipe)
    { table: 'app_notifications', sql: 'DELETE FROM public.app_notifications' },
    { table: 'document_print_logs', sql: 'DELETE FROM public.document_print_logs' },
    { table: 'event_outbox', sql: 'DELETE FROM public.event_outbox' },
    { table: 'approval_actions', sql: 'DELETE FROM public.approval_actions' },
    { table: 'approval_policies', sql: 'DELETE FROM public.approval_policies' },
    { table: 'sales_audit_logs', sql: 'DELETE FROM public.sales_audit_logs' },
    { table: 'sales_channel_audit_logs', sql: 'DELETE FROM public.sales_channel_audit_logs' },
    { table: 'security_audit_logs', sql: 'DELETE FROM public.security_audit_logs' },
    { table: 'price_change_audit_logs', sql: 'DELETE FROM public.price_change_audit_logs' },
    { table: 'promotion_audit_logs', sql: 'DELETE FROM public.promotion_audit_logs' },
    { table: 'customer_audit_logs', sql: 'DELETE FROM public.customer_audit_logs' },

    // Phase 2: Promotions & Coupons (Full Wipe)
    { table: 'promotion_return_adjustments', sql: 'DELETE FROM public.promotion_return_adjustments' },
    { table: 'promotion_application_lines', sql: 'DELETE FROM public.promotion_application_lines' },
    { table: 'promotion_applications', sql: 'DELETE FROM public.promotion_applications' },
    { table: 'promotion_usages', sql: 'DELETE FROM public.promotion_usages' },
    { table: 'promotion_calculation_logs', sql: 'DELETE FROM public.promotion_calculation_logs' },
    { table: 'coupon_redemptions', sql: 'DELETE FROM public.coupon_redemptions' },
    { table: 'coupons', sql: 'DELETE FROM public.coupons' },
    { table: 'coupon_campaigns', sql: 'DELETE FROM public.coupon_campaigns' },
    { table: 'promotion_exclusions', sql: 'DELETE FROM public.promotion_exclusions' },
    { table: 'promotion_stacking_rules', sql: 'DELETE FROM public.promotion_stacking_rules' },
    { table: 'promotion_scopes', sql: 'DELETE FROM public.promotion_scopes' },
    { table: 'promotion_channels', sql: 'DELETE FROM public.promotion_channels' },
    { table: 'promotion_conditions', sql: 'DELETE FROM public.promotion_conditions' },
    { table: 'promotion_condition_groups', sql: 'DELETE FROM public.promotion_condition_groups' },
    { table: 'promotion_rewards', sql: 'DELETE FROM public.promotion_rewards' },
    { table: 'promotion_versions', sql: 'DELETE FROM public.promotion_versions' },
    { table: 'promotions', sql: 'DELETE FROM public.promotions' },

    // Phase 3: Refunds, Sales Returns & Exchanges (Full Wipe)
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

    // Phase 4: Fulfillments, Payments, Invoices, Sales Orders, POS Sessions & Document Sequences
    { table: 'fulfillment_exceptions', sql: 'DELETE FROM public.fulfillment_exceptions' },
    { table: 'fulfillment_status_histories', sql: 'DELETE FROM public.fulfillment_status_histories' },
    { table: 'fulfillment_line_items', sql: 'DELETE FROM public.fulfillment_line_items' },
    { table: 'packages', sql: 'DELETE FROM public.packages' },
    { table: 'picking_tasks', sql: 'DELETE FROM public.picking_tasks' },
    { table: 'quality_inspection_records', sql: 'DELETE FROM public.quality_inspection_records' },
    { table: 'shipments', sql: 'DELETE FROM public.shipments' },
    { table: 'fulfillments', sql: 'DELETE FROM public.fulfillments' },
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
    { table: 'pos_offline_operations', sql: 'DELETE FROM public.pos_offline_operations' },
    { table: 'pos_sessions', sql: 'DELETE FROM public.pos_sessions' },
    { table: 'pos_register_sessions', sql: 'DELETE FROM public.pos_register_sessions' },
    { table: 'document_sequences', sql: 'DELETE FROM public.document_sequences' },

    // Phase 5: Purchasing, Counts, Transfers, Reconciliations, Inventory Transactions, Ledger & Stock
    { table: 'purchase_receipt_tracking_items', sql: 'DELETE FROM public.purchase_receipt_tracking_items' },
    { table: 'purchase_receipt_inspections', sql: 'DELETE FROM public.purchase_receipt_inspections' },
    { table: 'purchase_receipt_reversals', sql: 'DELETE FROM public.purchase_receipt_reversals' },
    { table: 'purchase_receipt_lines', sql: 'DELETE FROM public.purchase_receipt_lines' },
    { table: 'purchase_receipts', sql: 'DELETE FROM public.purchase_receipts' },
    { table: 'purchase_return_lines', sql: 'DELETE FROM public.purchase_return_lines' },
    { table: 'purchase_returns', sql: 'DELETE FROM public.purchase_returns' },
    { table: 'purchase_order_approvals', sql: 'DELETE FROM public.purchase_order_approvals' },
    { table: 'purchase_order_lines', sql: 'DELETE FROM public.purchase_order_lines' },
    { table: 'purchase_orders', sql: 'DELETE FROM public.purchase_orders' },
    { table: 'inventory_count_variances', sql: 'DELETE FROM public.inventory_count_variances' },
    { table: 'inventory_count_recounts', sql: 'DELETE FROM public.inventory_count_recounts' },
    { table: 'inventory_count_entries', sql: 'DELETE FROM public.inventory_count_entries' },
    { table: 'inventory_count_snapshot_items', sql: 'DELETE FROM public.inventory_count_snapshot_items' },
    { table: 'inventory_count_assignments', sql: 'DELETE FROM public.inventory_count_assignments' },
    { table: 'inventory_count_session_scopes', sql: 'DELETE FROM public.inventory_count_session_scopes' },
    { table: 'inventory_count_operational_locks', sql: 'DELETE FROM public.inventory_count_operational_locks' },
    { table: 'inventory_count_sessions', sql: 'DELETE FROM public.inventory_count_sessions' },
    { table: 'inventory_count_plan_scopes', sql: 'DELETE FROM public.inventory_count_plan_scopes' },
    { table: 'inventory_count_plans', sql: 'DELETE FROM public.inventory_count_plans' },
    { table: 'inventory_count_automation_logs', sql: 'DELETE FROM public.inventory_count_automation_logs' },
    { table: 'inventory_count_automation_rules', sql: 'DELETE FROM public.inventory_count_automation_rules' },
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

    // Phase 6: Sales Channels, Price Lists & Full Products/Inventory Catalog Wipe
    {
      table: 'pos_terminals (clear channel/price-list/template FKs)',
      sql: `UPDATE public.pos_terminals
            SET sales_channel_id = NULL,
                default_price_list_id = NULL,
                receipt_template_id = NULL
            WHERE sales_channel_id IS NOT NULL
               OR default_price_list_id IS NOT NULL
               OR receipt_template_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'companies (clear default_sales_channel_id)',
      sql: 'UPDATE public.companies SET default_sales_channel_id = NULL WHERE default_sales_channel_id IS NOT NULL',
      op: 'UPDATE',
    },
    {
      table: 'employees (clear default_sales_channel_id)',
      sql: 'UPDATE public.employees SET default_sales_channel_id = NULL WHERE default_sales_channel_id IS NOT NULL',
      op: 'UPDATE',
    },
    {
      table: 'roles (clear default_sales_channel_id)',
      sql: 'UPDATE public.roles SET default_sales_channel_id = NULL WHERE default_sales_channel_id IS NOT NULL',
      op: 'UPDATE',
    },
    {
      table: 'pricing_settings (clear default_price_list_id)',
      sql: 'UPDATE public.pricing_settings SET default_price_list_id = NULL WHERE default_price_list_id IS NOT NULL',
      op: 'UPDATE',
    },
    { table: 'sales_channel_listings', sql: 'DELETE FROM public.sales_channel_listings' },
    { table: 'sales_channel_approval_requests', sql: 'DELETE FROM public.sales_channel_approval_requests' },
    { table: 'sales_channel_external_mappings', sql: 'DELETE FROM public.sales_channel_external_mappings' },
    { table: 'sales_channel_fulfillment_locations', sql: 'DELETE FROM public.sales_channel_fulfillment_locations' },
    { table: 'sales_channel_integrations', sql: 'DELETE FROM public.sales_channel_integrations' },
    { table: 'sales_channel_inventory_allocations', sql: 'DELETE FROM public.sales_channel_inventory_allocations' },
    { table: 'sales_channel_inventory_policies', sql: 'DELETE FROM public.sales_channel_inventory_policies' },
    { table: 'sales_channel_order_settings', sql: 'DELETE FROM public.sales_channel_order_settings' },
    { table: 'sales_channel_payment_methods', sql: 'DELETE FROM public.sales_channel_payment_methods' },
    { table: 'sales_channel_settings', sql: 'DELETE FROM public.sales_channel_settings' },
    { table: 'customer_external_references', sql: 'DELETE FROM public.customer_external_references' },
    { table: 'employee_sales_channels', sql: 'DELETE FROM public.employee_sales_channels' },
    { table: 'role_sales_channels', sql: 'DELETE FROM public.role_sales_channels' },
    { table: 'minimum_selling_prices', sql: 'DELETE FROM public.minimum_selling_prices' },
    { table: 'price_override_policies', sql: 'DELETE FROM public.price_override_policies' },
    { table: 'sales_policies', sql: 'DELETE FROM public.sales_policies' },
    { table: 'customer_pricing_rules', sql: 'DELETE FROM public.customer_pricing_rules' },
    { table: 'price_list_assignments', sql: 'DELETE FROM public.price_list_assignments' },
    { table: 'price_list_quantity_tiers', sql: 'DELETE FROM public.price_list_quantity_tiers' },
    { table: 'price_list_items', sql: 'DELETE FROM public.price_list_items' },
    { table: 'price_list_version_history', sql: 'DELETE FROM public.price_list_version_history' },
    { table: 'price_list_versions', sql: 'DELETE FROM public.price_list_versions' },
    { table: 'price_lists', sql: 'DELETE FROM public.price_lists' },
    { table: 'sales_channels', sql: 'DELETE FROM public.sales_channels' },
    {
      table: 'sales_channel_types',
      sql: 'DELETE FROM public.sales_channel_types WHERE company_id <> ALL($1::bigint[]) OR code <> ALL($2::text[])',
      params: [KEEP_COMPANIES, KEEP_STANDARD_CHANNEL_TYPE_CODES],
    },
    { table: 'supplier_price_breaks', sql: 'DELETE FROM public.supplier_price_breaks' },
    { table: 'supplier_product_prices', sql: 'DELETE FROM public.supplier_product_prices' },
    { table: 'supplier_product_pricing', sql: 'DELETE FROM public.supplier_product_pricing' },
    { table: 'supplier_products', sql: 'DELETE FROM public.supplier_products' },
    { table: 'inventory_reorder_policy_history', sql: 'DELETE FROM public.inventory_reorder_policy_history' },
    { table: 'inventory_reorder_policies', sql: 'DELETE FROM public.inventory_reorder_policies' },
    { table: 'inventory_item_audit_logs', sql: 'DELETE FROM public.inventory_item_audit_logs' },
    { table: 'inventory_item_storage_constraints', sql: 'DELETE FROM public.inventory_item_storage_constraints' },
    { table: 'inventory_item_tracking_policies', sql: 'DELETE FROM public.inventory_item_tracking_policies' },
    { table: 'inventory_item_warehouse_settings', sql: 'DELETE FROM public.inventory_item_warehouse_settings' },
    { table: 'inventory_serial_numbers', sql: 'DELETE FROM public.inventory_serial_numbers' },
    { table: 'inventory_batches', sql: 'DELETE FROM public.inventory_batches' },
    { table: 'inventory_items', sql: 'DELETE FROM public.inventory_items' },
    { table: 'product_barcodes', sql: 'DELETE FROM public.product_barcodes' },
    { table: 'product_approval_history', sql: 'DELETE FROM public.product_approval_history' },
    { table: 'product_sku_history', sql: 'DELETE FROM public.product_sku_history' },
    { table: 'product_unit_conversions', sql: 'DELETE FROM public.product_unit_conversions' },
    { table: 'product_variant_attribute_values', sql: 'DELETE FROM public.product_variant_attribute_values' },
    { table: 'product_variants', sql: 'DELETE FROM public.product_variants' },
    { table: 'products', sql: 'DELETE FROM public.products' },
    { table: 'product_attribute_values', sql: 'DELETE FROM public.product_attribute_values' },
    { table: 'product_attributes', sql: 'DELETE FROM public.product_attributes' },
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

    // Phase 7: Suppliers (Full Wipe), Customers (Walk-in #553 Only), Customer Groups/Tags & Test POS/Stores/Warehouses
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
      table: 'customer_settings (clear default_group_id)',
      sql: 'UPDATE public.customer_settings SET default_group_id = NULL WHERE default_group_id IS NOT NULL',
      op: 'UPDATE',
    },
    {
      table: 'customers (clear customer_group_id)',
      sql: 'UPDATE public.customers SET customer_group_id = NULL WHERE customer_group_id IS NOT NULL',
      op: 'UPDATE',
    },
    { table: 'customer_tag_assignments', sql: 'DELETE FROM public.customer_tag_assignments' },
    { table: 'customer_tags', sql: 'DELETE FROM public.customer_tags' },
    { table: 'customer_credit_limit_history', sql: 'DELETE FROM public.customer_credit_limit_history' },
    { table: 'customer_group_history', sql: 'DELETE FROM public.customer_group_history' },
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
    { table: 'customer_groups', sql: 'DELETE FROM public.customer_groups' },
    {
      table: 'customer_settings',
      sql: 'DELETE FROM public.customer_settings WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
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

    // Phase 8: Test Staff, RBAC Roles, Branches, Companies & Misc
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
      table: 'pricing_settings',
      sql: 'DELETE FROM public.pricing_settings WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
    {
      table: 'fulfillment_configurations',
      sql: 'DELETE FROM public.fulfillment_configurations WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANIES],
    },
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
}

/**
 * Builds the FK-ordered cleanup steps for test records in `bluewave_core`,
 * removing __t068 test tenants, their billing/invoice/subscription/entitlement
 * children, test platform users, and test audit logs while preserving the
 * 5 seeded demo tenants (BW-T-1001..1005), 11 background jobs, and WELCOME20 coupon.
 */
function buildBluewaveCoreCleanupSteps(): CleanupStep[] {
  const testTenantIdsSubquery = `SELECT id FROM bluewave_core.tenants WHERE ${TEST_BW_TENANT_PREDICATE}`;
  const testUserIdsSubquery = `SELECT id FROM bluewave_core.platform_users WHERE ${TEST_BW_USER_PREDICATE}`;
  const testInvoiceIdsSubquery = `SELECT id FROM bluewave_core.invoices WHERE tenant_id IN (${testTenantIdsSubquery})`;
  const testPaymentIdsSubquery = `SELECT id FROM bluewave_core.payments WHERE tenant_id IN (${testTenantIdsSubquery})`;
  const testSubscriptionIdsSubquery = `SELECT id FROM bluewave_core.subscriptions WHERE tenant_id IN (${testTenantIdsSubquery})`;

  return [
    {
      table: 'bluewave_core.credit_note_lines',
      sql: `DELETE FROM bluewave_core.credit_note_lines
            WHERE credit_note_id IN (
              SELECT id FROM bluewave_core.credit_notes WHERE tenant_id IN (${testTenantIdsSubquery})
            )`,
    },
    {
      table: 'bluewave_core.credit_notes',
      sql: `DELETE FROM bluewave_core.credit_notes WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.payment_allocations',
      sql: `DELETE FROM bluewave_core.payment_allocations
            WHERE invoice_id IN (${testInvoiceIdsSubquery})
               OR payment_id IN (${testPaymentIdsSubquery})`,
    },
    {
      table: 'bluewave_core.refunds',
      sql: `DELETE FROM bluewave_core.refunds
            WHERE invoice_id IN (${testInvoiceIdsSubquery})
               OR payment_id IN (${testPaymentIdsSubquery})`,
    },
    {
      table: 'bluewave_core.payment_transactions',
      sql: `DELETE FROM bluewave_core.payment_transactions
            WHERE payment_id IN (${testPaymentIdsSubquery})`,
    },
    {
      table: 'bluewave_core.payment_webhook_events',
      sql: `DELETE FROM bluewave_core.payment_webhook_events WHERE created_at >= '2026-12-01T00:00:00Z'`,
    },
    {
      table: 'bluewave_core.payments',
      sql: `DELETE FROM bluewave_core.payments WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.billing_documents',
      sql: `DELETE FROM bluewave_core.billing_documents WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.invoice_events',
      sql: `DELETE FROM bluewave_core.invoice_events WHERE invoice_id IN (${testInvoiceIdsSubquery})`,
    },
    {
      table: 'bluewave_core.invoice_lines',
      sql: `DELETE FROM bluewave_core.invoice_lines WHERE invoice_id IN (${testInvoiceIdsSubquery})`,
    },
    {
      table: 'bluewave_core.invoice_taxes',
      sql: `DELETE FROM bluewave_core.invoice_taxes WHERE invoice_id IN (${testInvoiceIdsSubquery})`,
    },
    {
      table: 'bluewave_core.coupon_redemptions',
      sql: `DELETE FROM bluewave_core.coupon_redemptions WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.invoices',
      sql: `DELETE FROM bluewave_core.invoices WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscription_cancellations',
      sql: `DELETE FROM bluewave_core.subscription_cancellations WHERE subscription_id IN (${testSubscriptionIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscription_changes',
      sql: `DELETE FROM bluewave_core.subscription_changes WHERE subscription_id IN (${testSubscriptionIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscription_history',
      sql: `DELETE FROM bluewave_core.subscription_history WHERE subscription_id IN (${testSubscriptionIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscription_items',
      sql: `DELETE FROM bluewave_core.subscription_items WHERE subscription_id IN (${testSubscriptionIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscription_pauses',
      sql: `DELETE FROM bluewave_core.subscription_pauses WHERE subscription_id IN (${testSubscriptionIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscription_trials',
      sql: `DELETE FROM bluewave_core.subscription_trials WHERE subscription_id IN (${testSubscriptionIdsSubquery})`,
    },
    {
      table: 'bluewave_core.subscriptions',
      sql: `DELETE FROM bluewave_core.subscriptions WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.billing_profiles',
      sql: `DELETE FROM bluewave_core.billing_profiles
            WHERE billing_customer_id IN (
              SELECT id FROM bluewave_core.billing_customers WHERE tenant_id IN (${testTenantIdsSubquery})
            )`,
    },
    {
      table: 'bluewave_core.billing_customers',
      sql: `DELETE FROM bluewave_core.billing_customers WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.tenant_entitlements',
      sql: `DELETE FROM bluewave_core.tenant_entitlements WHERE tenant_id IN (${testTenantIdsSubquery})`,
    },
    {
      table: 'bluewave_core.tenants',
      sql: `DELETE FROM bluewave_core.tenants WHERE ${TEST_BW_TENANT_PREDICATE}`,
    },
    {
      table: 'bluewave_core.invoice_sequences (reset last_number)',
      sql: `UPDATE bluewave_core.invoice_sequences
            SET last_number = 0
            WHERE prefix = 'BW-INV-' AND fiscal_year = 2026 AND last_number <> 0`,
      op: 'UPDATE',
    },
    {
      table: 'bluewave_core.platform_audit_logs',
      sql: `DELETE FROM bluewave_core.platform_audit_logs
            WHERE actor_platform_user_id IN (${testUserIdsSubquery})
               OR created_at >= '2026-12-01T00:00:00Z'`,
    },
    {
      table: 'bluewave_core.platform_user_roles',
      sql: `DELETE FROM bluewave_core.platform_user_roles WHERE platform_user_id IN (${testUserIdsSubquery})`,
    },
    {
      table: 'bluewave_core.platform_users',
      sql: `DELETE FROM bluewave_core.platform_users WHERE ${TEST_BW_USER_PREDICATE}`,
    },
    // Run after bluewave_core.platform_users because platform_users.auth_user_id references auth.users
    {
      table: 'auth.users',
      sql: 'DELETE FROM auth.users WHERE email <> ALL($1::text[])',
      params: [KEEP_AUTH_EMAILS],
    },
  ];
}

/**
 * Removes test invoice PDFs from Supabase Storage via the Storage API
 * (Supabase's storage.protect_delete() trigger blocks direct SQL deletes on storage.objects).
 */
async function cleanupTestStorageObjects(
  client: Client,
  summary: SummaryEntry[],
): Promise<void> {
  const res = await client.query<{ name: string }>(
    `SELECT name
     FROM storage.objects
     WHERE bucket_id = 'bluewave-private-docs'
       AND name LIKE 'invoices/%/BW-INV-2026-%.pdf'
     ORDER BY name`,
  );
  const paths = res.rows.map((r) => r.name);

  if (paths.length === 0) {
    summary.push({ table: 'storage.objects', op: 'DELETE', affected: 0 });
    return;
  }

  if (isDryRun) {
    console.log(`[DRY RUN] storage.objects would remove ${paths.length} test PDF(s) via Storage API.`);
    summary.push({ table: 'storage.objects', op: 'DELETE', affected: paths.length });
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.VITE_SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      'Missing VITE_SUPABASE_URL/SUPABASE_URL or VITE_SUPABASE_SECRET_KEY/SUPABASE_SERVICE_ROLE_KEY for Storage API cleanup.',
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.storage
    .from('bluewave-private-docs')
    .remove(paths);

  if (error) {
    throw new Error(`Storage API remove failed: ${error.message}`);
  }

  const removedCount = data?.length ?? paths.length;
  console.log(`[EXECUTED] storage.objects removed via Storage API: ${removedCount}`);
  summary.push({ table: 'storage.objects', op: 'DELETE', affected: removedCount });
}

/**
 * Entry point: cleans `public`, (`bluewave_core` + `auth.users`), and `storage.objects`
 * in FK-safe order with full --dry-run rollback validation.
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

  const summary: SummaryEntry[] = [];

  try {
    // Phases 1–8: public schema
    await runSchemaCleanupTransaction(client, 'public', buildPublicCleanupSteps(), summary);

    // Phases 9–10: bluewave_core test data -> auth.users in one atomic TX
    await runSchemaCleanupTransaction(
      client,
      'bluewave_core',
      buildBluewaveCoreCleanupSteps(),
      summary,
    );

    // Phase 11: storage.objects test invoice PDFs via Supabase Storage API
    await cleanupTestStorageObjects(client, summary);

    console.log('\n=== CLEANUP SUMMARY ===');
    console.table(summary.filter((s) => s.affected > 0));
    const totalDeleted = summary
      .filter((s) => s.op === 'DELETE')
      .reduce((acc, s) => acc + s.affected, 0);
    console.log(`Total rows ${isDryRun ? 'would be deleted' : 'deleted'}: ${totalDeleted}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
