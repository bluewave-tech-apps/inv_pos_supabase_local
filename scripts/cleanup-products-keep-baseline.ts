import 'dotenv/config'
import { Client } from 'pg'

const KEEP_PRODUCT_IDS: readonly number[] = [4386, 4387, 4388]
const isDryRun = process.argv.includes('--dry-run')
const allowNonLocal = process.argv.includes('--allow-non-local')

interface CleanupStep {
  table: string
  sql: string
  op?: 'DELETE' | 'UPDATE'
}

interface SummaryEntry {
  table: string
  op: 'DELETE' | 'UPDATE'
  affected: number
}

interface BaselineMetrics {
  keptProductIds: string[]
  keptVariantCount: number
  keptInventoryItemCount: number
  keptStockBalanceCount: number
  keptOnHandSum: string
  keptReservedSum: string
}

interface ParentMixSpec {
  parentTable: string
  childTable: string
  fkColumn: string
  isKeptPredicate: string
  isDeletedPredicate: string
  tempTable: string
}

/**
 * Ensures the target connection string points to localhost unless --allow-non-local is passed.
 */
function assertLocalDatabase(connectionString: string): URL {
  const parsed = new URL(connectionString)
  if (!allowNonLocal && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
    throw new Error(
      `Refusing to run against non-local host "${parsed.hostname}". Pass --allow-non-local to override.`,
    )
  }
  return parsed
}

/**
 * Discovers all tables in the `public` schema with non-internal triggers so
 * audit/immutability/validation triggers can be disabled and restored atomically.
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
  `)
  return res.rows.map((row) => row.table_name)
}

/**
 * Captures baseline counts and stock sums for the kept products and verifies all
 * requested baseline product IDs exist.
 */
async function captureBaseline(client: Client): Promise<BaselineMetrics> {
  const keptProductsRes = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM public.products WHERE id = ANY($1::bigint[]) ORDER BY id',
    [KEEP_PRODUCT_IDS],
  )
  const keptProductIds = keptProductsRes.rows.map((r) => r.id)
  const expectedIds = [...KEEP_PRODUCT_IDS].sort((a, b) => a - b).map(String)
  if (
    keptProductIds.length !== expectedIds.length ||
    keptProductIds.some((id, idx) => id !== expectedIds[idx])
  ) {
    throw new Error(
      `Baseline product mismatch. Expected [${expectedIds.join(', ')}], found [${keptProductIds.join(', ')}].`,
    )
  }

  const variantRes = await client.query<{ cnt: number }>(
    'SELECT count(*)::int AS cnt FROM public.product_variants WHERE product_id = ANY($1::bigint[])',
    [KEEP_PRODUCT_IDS],
  )
  const iiRes = await client.query<{ cnt: number }>(
    `SELECT count(*)::int AS cnt
     FROM public.inventory_items ii
     JOIN public.product_variants pv ON pv.id = ii.product_variant_id
     WHERE pv.product_id = ANY($1::bigint[])`,
    [KEEP_PRODUCT_IDS],
  )
  const sbRes = await client.query<{ cnt: number; on_hand: string; reserved: string }>(
    `SELECT count(*)::int AS cnt,
            COALESCE(SUM(sb.quantity_on_hand), 0)::text AS on_hand,
            COALESCE(SUM(sb.quantity_reserved), 0)::text AS reserved
     FROM public.stock_balances sb
     JOIN public.inventory_items ii ON ii.id = sb.inventory_item_id
     JOIN public.product_variants pv ON pv.id = ii.product_variant_id
     WHERE pv.product_id = ANY($1::bigint[])`,
    [KEEP_PRODUCT_IDS],
  )

  return {
    keptProductIds,
    keptVariantCount: variantRes.rows[0]?.cnt ?? 0,
    keptInventoryItemCount: iiRes.rows[0]?.cnt ?? 0,
    keptStockBalanceCount: sbRes.rows[0]?.cnt ?? 0,
    keptOnHandSum: sbRes.rows[0]?.on_hand ?? '0',
    keptReservedSum: sbRes.rows[0]?.reserved ?? '0',
  }
}

/**
 * Materializes ON COMMIT DROP temporary tables for target IDs and asserts that no
 * parent document mixes kept and non-kept products.
 */
async function prepareTargetTempTables(client: Client): Promise<void> {
  await client.query(
    `CREATE TEMP TABLE tmp_del_products ON COMMIT DROP AS
     SELECT id FROM public.products WHERE id <> ALL($1::bigint[])`,
    [KEEP_PRODUCT_IDS],
  )
  await client.query(`
    CREATE TEMP TABLE tmp_del_variants ON COMMIT DROP AS
    SELECT id FROM public.product_variants
    WHERE product_id IN (SELECT id FROM tmp_del_products)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_inventory_items ON COMMIT DROP AS
    SELECT id FROM public.inventory_items
    WHERE product_variant_id IN (SELECT id FROM tmp_del_variants)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_batches ON COMMIT DROP AS
    SELECT id FROM public.inventory_batches
    WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_serials ON COMMIT DROP AS
    SELECT id FROM public.inventory_serial_numbers
    WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_price_list_items ON COMMIT DROP AS
    SELECT id FROM public.price_list_items
    WHERE product_id IN (SELECT id FROM tmp_del_products)
       OR product_variant_id IN (SELECT id FROM tmp_del_variants)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_supplier_products ON COMMIT DROP AS
    SELECT id FROM public.supplier_products
    WHERE product_id IN (SELECT id FROM tmp_del_products)
       OR variant_id IN (SELECT id FROM tmp_del_variants)
  `)

  const keptIiSubquery = `
    SELECT ii.id
    FROM public.inventory_items ii
    JOIN public.product_variants pv ON pv.id = ii.product_variant_id
    WHERE pv.product_id = ANY($1::bigint[])
  `
  const delIiSubquery = 'SELECT id FROM tmp_del_inventory_items'
  const delProdSubquery = 'SELECT id FROM tmp_del_products'
  const delVarSubquery = 'SELECT id FROM tmp_del_variants'

  const parentSpecs: ParentMixSpec[] = [
    {
      parentTable: 'sales_orders',
      childTable: 'sales_order_lines',
      fkColumn: 'sales_order_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_sales_orders',
    },
    {
      parentTable: 'sales_invoices',
      childTable: 'sales_invoice_lines',
      fkColumn: 'sales_invoice_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_sales_invoices',
    },
    {
      parentTable: 'sales_returns',
      childTable: 'sales_return_lines',
      fkColumn: 'sales_return_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_sales_returns',
    },
    {
      parentTable: 'purchase_orders',
      childTable: 'purchase_order_lines',
      fkColumn: 'purchase_order_id',
      isKeptPredicate: 'product_id = ANY($1::bigint[])',
      isDeletedPredicate: `product_id IN (${delProdSubquery})`,
      tempTable: 'tmp_del_purchase_orders',
    },
    {
      parentTable: 'purchase_receipts',
      childTable: 'purchase_receipt_lines',
      fkColumn: 'purchase_receipt_id',
      isKeptPredicate: 'product_id = ANY($1::bigint[])',
      isDeletedPredicate: `product_id IN (${delProdSubquery})`,
      tempTable: 'tmp_del_purchase_receipts',
    },
    {
      parentTable: 'purchase_returns',
      childTable: 'purchase_return_lines',
      fkColumn: 'purchase_return_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_purchase_returns',
    },
    {
      parentTable: 'inventory_transactions',
      childTable: 'inventory_transaction_lines',
      fkColumn: 'transaction_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_inventory_transactions',
    },
    {
      parentTable: 'stock_reservations',
      childTable: 'stock_reservation_lines',
      fkColumn: 'reservation_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_stock_reservations',
    },
    {
      parentTable: 'stock_reconciliations',
      childTable: 'stock_reconciliation_lines',
      fkColumn: 'reconciliation_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_stock_reconciliations',
    },
    {
      parentTable: 'inventory_transfers',
      childTable: 'inventory_transfer_items',
      fkColumn: 'transfer_id',
      isKeptPredicate: `(inventory_item_id IN (${keptIiSubquery}) OR product_variant_id IN (SELECT id FROM public.product_variants WHERE product_id = ANY($1::bigint[])))`,
      isDeletedPredicate: `(inventory_item_id IN (${delIiSubquery}) OR product_variant_id IN (${delVarSubquery}))`,
      tempTable: 'tmp_del_inventory_transfers',
    },
    {
      parentTable: 'pos_suspended_carts',
      childTable: 'pos_suspended_cart_lines',
      fkColumn: 'suspended_cart_id',
      isKeptPredicate: `inventory_item_id IN (${keptIiSubquery})`,
      isDeletedPredicate: `inventory_item_id IN (${delIiSubquery})`,
      tempTable: 'tmp_del_pos_suspended_carts',
    },
  ]

  for (const spec of parentSpecs) {
    const mixRes = await client.query<{ mixed_count: number }>(
      `SELECT count(*)::int AS mixed_count
       FROM (
         SELECT "${spec.fkColumn}" AS header_id
         FROM public."${spec.childTable}"
         GROUP BY "${spec.fkColumn}"
         HAVING bool_or(${spec.isKeptPredicate}) AND bool_or(${spec.isDeletedPredicate})
       ) mixed`,
      [KEEP_PRODUCT_IDS],
    )
    const mixedCount = mixRes.rows[0]?.mixed_count ?? 0
    if (mixedCount > 0) {
      throw new Error(
        `Safety abort: ${mixedCount} row(s) in "${spec.parentTable}" mix kept and non-kept products.`,
      )
    }

    await client.query(`
      CREATE TEMP TABLE "${spec.tempTable}" ON COMMIT DROP AS
      SELECT DISTINCT "${spec.fkColumn}" AS id
      FROM public."${spec.childTable}"
      WHERE ${spec.isDeletedPredicate}
    `)
  }
}

/**
 * Builds the 6-phase FK-ordered cleanup steps using the materialized temp tables.
 */
function buildCleanupSteps(): CleanupStep[] {
  return [
    // Phase 1: Audit, Approvals, POS Suspended Carts & Promotions
    {
      table: 'price_change_audit_logs',
      sql: `DELETE FROM public.price_change_audit_logs
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR product_variant_id IN (SELECT id FROM tmp_del_variants)
               OR sales_order_id IN (SELECT id FROM tmp_del_sales_orders)
               OR sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
               OR sales_order_line_id IN (
                 SELECT id FROM public.sales_order_lines
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )`,
    },
    {
      table: 'pos_action_approvals',
      sql: `DELETE FROM public.pos_action_approvals
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)`,
    },
    {
      table: 'pos_suspended_cart_lines',
      sql: `DELETE FROM public.pos_suspended_cart_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR suspended_cart_id IN (SELECT id FROM tmp_del_pos_suspended_carts)`,
    },
    {
      table: 'pos_suspended_carts',
      sql: 'DELETE FROM public.pos_suspended_carts WHERE id IN (SELECT id FROM tmp_del_pos_suspended_carts)',
    },
    {
      table: 'promotion_application_lines',
      sql: `DELETE FROM public.promotion_application_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)`,
    },
    {
      table: 'promotion_conditions',
      sql: `DELETE FROM public.promotion_conditions
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR variant_id IN (SELECT id FROM tmp_del_variants)
               OR inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)`,
    },
    {
      table: 'promotion_rewards',
      sql: `DELETE FROM public.promotion_rewards
            WHERE target_product_id IN (SELECT id FROM tmp_del_products)
               OR gift_product_id IN (SELECT id FROM tmp_del_products)
               OR target_variant_id IN (SELECT id FROM tmp_del_variants)
               OR gift_variant_id IN (SELECT id FROM tmp_del_variants)
               OR gift_inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)`,
    },

    // Phase 2: Sales, Returns & Payment Allocations
    {
      table: 'payment_allocations',
      sql: `DELETE FROM public.payment_allocations
            WHERE sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
               OR purchase_return_id IN (SELECT id FROM tmp_del_purchase_returns)`,
    },
    {
      table: 'sales_return_inspections',
      sql: `DELETE FROM public.sales_return_inspections
            WHERE sales_return_id IN (SELECT id FROM tmp_del_sales_returns)
               OR sales_return_line_id IN (
                 SELECT id FROM public.sales_return_lines
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )`,
    },
    {
      table: 'sales_return_lines',
      sql: `DELETE FROM public.sales_return_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR sales_return_id IN (SELECT id FROM tmp_del_sales_returns)`,
    },
    {
      table: 'sales_returns',
      sql: 'DELETE FROM public.sales_returns WHERE id IN (SELECT id FROM tmp_del_sales_returns)',
    },
    {
      table: 'sales_invoice_allocations',
      sql: `DELETE FROM public.sales_invoice_allocations
            WHERE sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
               OR sales_order_id IN (SELECT id FROM tmp_del_sales_orders)
               OR sales_invoice_line_id IN (
                 SELECT id FROM public.sales_invoice_lines
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )
               OR sales_order_line_id IN (
                 SELECT id FROM public.sales_order_lines
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )`,
    },
    {
      table: 'sales_invoice_lines',
      sql: `DELETE FROM public.sales_invoice_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)`,
    },
    {
      table: 'sales_invoices',
      sql: 'DELETE FROM public.sales_invoices WHERE id IN (SELECT id FROM tmp_del_sales_invoices)',
    },
    {
      table: 'sales_order_approvals',
      sql: `DELETE FROM public.sales_order_approvals
            WHERE sales_order_id IN (SELECT id FROM tmp_del_sales_orders)
               OR sales_order_line_id IN (
                 SELECT id FROM public.sales_order_lines
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )`,
    },
    {
      table: 'sales_order_lines',
      sql: `DELETE FROM public.sales_order_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR sales_order_id IN (SELECT id FROM tmp_del_sales_orders)`,
    },
    {
      table: 'sales_orders',
      sql: 'DELETE FROM public.sales_orders WHERE id IN (SELECT id FROM tmp_del_sales_orders)',
    },

    // Phase 3: Purchasing & Supplier Links
    {
      table: 'purchase_return_lines',
      sql: `DELETE FROM public.purchase_return_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR purchase_return_id IN (SELECT id FROM tmp_del_purchase_returns)`,
    },
    {
      table: 'purchase_returns',
      sql: 'DELETE FROM public.purchase_returns WHERE id IN (SELECT id FROM tmp_del_purchase_returns)',
    },
    {
      table: 'purchase_price_variances',
      sql: `DELETE FROM public.purchase_price_variances
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR variant_id IN (SELECT id FROM tmp_del_variants)`,
    },
    {
      table: 'purchase_receipt_tracking_items',
      sql: `DELETE FROM public.purchase_receipt_tracking_items
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR purchase_receipt_line_id IN (
                 SELECT id FROM public.purchase_receipt_lines
                 WHERE product_id IN (SELECT id FROM tmp_del_products)
               )`,
    },
    {
      table: 'purchase_receipt_lines',
      sql: `DELETE FROM public.purchase_receipt_lines
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR purchase_receipt_id IN (SELECT id FROM tmp_del_purchase_receipts)`,
    },
    {
      table: 'purchase_receipts',
      sql: 'DELETE FROM public.purchase_receipts WHERE id IN (SELECT id FROM tmp_del_purchase_receipts)',
    },
    {
      table: 'purchase_order_approvals',
      sql: 'DELETE FROM public.purchase_order_approvals WHERE purchase_order_id IN (SELECT id FROM tmp_del_purchase_orders)',
    },
    {
      table: 'purchase_order_lines',
      sql: `DELETE FROM public.purchase_order_lines
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR purchase_order_id IN (SELECT id FROM tmp_del_purchase_orders)`,
    },
    {
      table: 'purchase_orders',
      sql: 'DELETE FROM public.purchase_orders WHERE id IN (SELECT id FROM tmp_del_purchase_orders)',
    },
    {
      table: 'supplier_price_breaks',
      sql: `DELETE FROM public.supplier_price_breaks
            WHERE price_id IN (
              SELECT id FROM public.supplier_product_prices
              WHERE supplier_product_id IN (SELECT id FROM tmp_del_supplier_products)
            )`,
    },
    {
      table: 'supplier_product_prices',
      sql: 'DELETE FROM public.supplier_product_prices WHERE supplier_product_id IN (SELECT id FROM tmp_del_supplier_products)',
    },
    {
      table: 'supplier_products',
      sql: 'DELETE FROM public.supplier_products WHERE id IN (SELECT id FROM tmp_del_supplier_products)',
    },
    {
      table: 'supplier_product_pricing',
      sql: `DELETE FROM public.supplier_product_pricing
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR variant_id IN (SELECT id FROM tmp_del_variants)`,
    },

    // Phase 4: Transfers, Reconciliations, Reservations, Ledger, Transactions & Stock Balances
    {
      table: 'inventory_transfer_exceptions',
      sql: 'DELETE FROM public.inventory_transfer_exceptions WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)',
    },
    {
      table: 'inventory_transfer_receipt_items',
      sql: `DELETE FROM public.inventory_transfer_receipt_items
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR transfer_item_id IN (
                 SELECT id FROM public.inventory_transfer_items
                 WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)
               )`,
    },
    {
      table: 'inventory_transfer_receipts',
      sql: 'DELETE FROM public.inventory_transfer_receipts WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)',
    },
    {
      table: 'inventory_transfer_dispatch_items',
      sql: `DELETE FROM public.inventory_transfer_dispatch_items
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR transfer_item_id IN (
                 SELECT id FROM public.inventory_transfer_items
                 WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)
               )`,
    },
    {
      table: 'inventory_transfer_dispatches',
      sql: 'DELETE FROM public.inventory_transfer_dispatches WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)',
    },
    {
      table: 'inventory_transfer_picking_items',
      sql: `DELETE FROM public.inventory_transfer_picking_items
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR transfer_item_id IN (
                 SELECT id FROM public.inventory_transfer_items
                 WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)
               )`,
    },
    {
      table: 'inventory_transfer_pickings',
      sql: 'DELETE FROM public.inventory_transfer_pickings WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)',
    },
    {
      table: 'inventory_transfer_status_history',
      sql: 'DELETE FROM public.inventory_transfer_status_history WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)',
    },
    {
      table: 'inventory_transfer_items',
      sql: `DELETE FROM public.inventory_transfer_items
            WHERE transfer_id IN (SELECT id FROM tmp_del_inventory_transfers)
               OR inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR product_variant_id IN (SELECT id FROM tmp_del_variants)`,
    },
    {
      table: 'inventory_transfers',
      sql: 'DELETE FROM public.inventory_transfers WHERE id IN (SELECT id FROM tmp_del_inventory_transfers)',
    },
    {
      table: 'stock_reconciliation_lines',
      sql: `DELETE FROM public.stock_reconciliation_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR reconciliation_id IN (SELECT id FROM tmp_del_stock_reconciliations)`,
    },
    {
      table: 'stock_reconciliations',
      sql: 'DELETE FROM public.stock_reconciliations WHERE id IN (SELECT id FROM tmp_del_stock_reconciliations)',
    },
    {
      table: 'stock_reservation_lines',
      sql: `DELETE FROM public.stock_reservation_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR reservation_id IN (SELECT id FROM tmp_del_stock_reservations)`,
    },
    {
      table: 'stock_reservations',
      sql: 'DELETE FROM public.stock_reservations WHERE id IN (SELECT id FROM tmp_del_stock_reservations)',
    },
    {
      table: 'inventory_ledger_entries',
      sql: `DELETE FROM public.inventory_ledger_entries
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR batch_id IN (SELECT id FROM tmp_del_batches)
               OR transaction_id IN (SELECT id FROM tmp_del_inventory_transactions)`,
    },
    {
      table: 'inventory_transaction_line_serials',
      sql: `DELETE FROM public.inventory_transaction_line_serials
            WHERE serial_number_id IN (SELECT id FROM tmp_del_serials)
               OR transaction_line_id IN (
                 SELECT id FROM public.inventory_transaction_lines
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )`,
    },
    {
      table: 'inventory_transaction_lines',
      sql: `DELETE FROM public.inventory_transaction_lines
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR batch_id IN (SELECT id FROM tmp_del_batches)
               OR transaction_id IN (SELECT id FROM tmp_del_inventory_transactions)`,
    },
    {
      table: 'inventory_transactions (clear self-FK)',
      sql: `UPDATE public.inventory_transactions
            SET reversed_transaction_id = NULL
            WHERE id IN (SELECT id FROM tmp_del_inventory_transactions)
              AND reversed_transaction_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'inventory_transactions',
      sql: 'DELETE FROM public.inventory_transactions WHERE id IN (SELECT id FROM tmp_del_inventory_transactions)',
    },
    {
      table: 'stock_balances',
      sql: `DELETE FROM public.stock_balances
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR batch_id IN (SELECT id FROM tmp_del_batches)`,
    },
    {
      table: 'inventory_serial_numbers',
      sql: 'DELETE FROM public.inventory_serial_numbers WHERE id IN (SELECT id FROM tmp_del_serials)',
    },
    {
      table: 'inventory_batches',
      sql: 'DELETE FROM public.inventory_batches WHERE id IN (SELECT id FROM tmp_del_batches)',
    },

    // Phase 5: Pricing & Inventory Item Metadata
    {
      table: 'price_override_policies',
      sql: `DELETE FROM public.price_override_policies
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR product_variant_id IN (SELECT id FROM tmp_del_variants)`,
    },
    {
      table: 'price_list_quantity_tiers',
      sql: 'DELETE FROM public.price_list_quantity_tiers WHERE price_list_item_id IN (SELECT id FROM tmp_del_price_list_items)',
    },
    {
      table: 'price_list_items',
      sql: 'DELETE FROM public.price_list_items WHERE id IN (SELECT id FROM tmp_del_price_list_items)',
    },
    {
      table: 'inventory_item_audit_logs',
      sql: `DELETE FROM public.inventory_item_audit_logs
            WHERE (entity_type = 'InventoryItem' AND entity_id IN (SELECT id::text FROM tmp_del_inventory_items))
               OR (entity_type = 'Batch' AND entity_id IN (SELECT id::text FROM tmp_del_batches))
               OR (entity_type = 'SerialNumber' AND entity_id IN (SELECT id::text FROM tmp_del_serials))
               OR (entity_type = 'ReorderPolicy' AND entity_id IN (
                 SELECT id::text FROM public.inventory_reorder_policies
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               ))
               OR (entity_type = 'Document' AND entity_id IN (
                 SELECT id::text FROM public.inventory_item_documents
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               ))
               OR (entity_type = 'TrackingPolicy' AND entity_id IN (
                 SELECT id::text FROM public.inventory_item_tracking_policies
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               ))
               OR (entity_type = 'WarehouseSetting' AND entity_id IN (
                 SELECT id::text FROM public.inventory_item_warehouse_settings
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               ))
               OR (new_data->>'inventoryItemId' IN (SELECT id::text FROM tmp_del_inventory_items))`,
    },
    {
      table: 'inventory_reorder_policy_history',
      sql: `DELETE FROM public.inventory_reorder_policy_history
            WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               OR policy_id IN (
                 SELECT id FROM public.inventory_reorder_policies
                 WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)
               )`,
    },
    {
      table: 'inventory_reorder_policies',
      sql: 'DELETE FROM public.inventory_reorder_policies WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)',
    },
    {
      table: 'inventory_item_documents',
      sql: 'DELETE FROM public.inventory_item_documents WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)',
    },
    {
      table: 'inventory_item_storage_constraints',
      sql: 'DELETE FROM public.inventory_item_storage_constraints WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)',
    },
    {
      table: 'inventory_item_tracking_policies',
      sql: 'DELETE FROM public.inventory_item_tracking_policies WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)',
    },
    {
      table: 'inventory_item_warehouse_settings',
      sql: 'DELETE FROM public.inventory_item_warehouse_settings WHERE inventory_item_id IN (SELECT id FROM tmp_del_inventory_items)',
    },
    {
      table: 'inventory_items',
      sql: 'DELETE FROM public.inventory_items WHERE id IN (SELECT id FROM tmp_del_inventory_items)',
    },

    // Phase 6: Product Metadata, Variants & Products
    {
      table: 'product_images',
      sql: 'DELETE FROM public.product_images WHERE product_id IN (SELECT id FROM tmp_del_products)',
    },
    {
      table: 'product_barcodes',
      sql: `DELETE FROM public.product_barcodes
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR variant_id IN (SELECT id FROM tmp_del_variants)`,
    },
    {
      table: 'product_approval_history',
      sql: 'DELETE FROM public.product_approval_history WHERE product_id IN (SELECT id FROM tmp_del_products)',
    },
    {
      table: 'product_sku_history',
      sql: `DELETE FROM public.product_sku_history
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR variant_id IN (SELECT id FROM tmp_del_variants)`,
    },
    {
      table: 'product_unit_conversions',
      sql: `DELETE FROM public.product_unit_conversions
            WHERE product_id IN (SELECT id FROM tmp_del_products)
               OR variant_id IN (SELECT id FROM tmp_del_variants)`,
    },
    {
      table: 'product_configured_attribute_values',
      sql: `DELETE FROM public.product_configured_attribute_values
            WHERE configured_attribute_id IN (
              SELECT id FROM public.product_configured_attributes
              WHERE product_id IN (SELECT id FROM tmp_del_products)
            )`,
    },
    {
      table: 'product_configured_attributes',
      sql: 'DELETE FROM public.product_configured_attributes WHERE product_id IN (SELECT id FROM tmp_del_products)',
    },
    {
      table: 'product_variant_attribute_values',
      sql: 'DELETE FROM public.product_variant_attribute_values WHERE variant_id IN (SELECT id FROM tmp_del_variants)',
    },
    {
      table: 'product_variants',
      sql: 'DELETE FROM public.product_variants WHERE id IN (SELECT id FROM tmp_del_variants)',
    },
    {
      table: 'products',
      sql: 'DELETE FROM public.products WHERE id IN (SELECT id FROM tmp_del_products)',
    },
  ]
}

/**
 * Verifies post-cleanup state inside the same transaction against the pre-cleanup baseline.
 */
async function assertPostCleanupState(client: Client, baseline: BaselineMetrics): Promise<void> {
  const remainingProducts = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM public.products ORDER BY id',
  )
  const remainingIds = remainingProducts.rows.map((r) => r.id)
  if (
    remainingIds.length !== baseline.keptProductIds.length ||
    remainingIds.some((id, idx) => id !== baseline.keptProductIds[idx])
  ) {
    throw new Error(
      `Post-cleanup assertion failed: products=[${remainingIds.join(', ')}], expected=[${baseline.keptProductIds.join(', ')}].`,
    )
  }

  const variantsRes = await client.query<{ total: number; non_kept: number }>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE product_id <> ALL($1::bigint[]))::int AS non_kept
     FROM public.product_variants`,
    [KEEP_PRODUCT_IDS],
  )
  const vRow = variantsRes.rows[0]
  if (!vRow || vRow.total !== baseline.keptVariantCount || vRow.non_kept !== 0) {
    throw new Error(
      `Post-cleanup assertion failed on product_variants: total=${vRow?.total}, non_kept=${vRow?.non_kept}, expected=${baseline.keptVariantCount}.`,
    )
  }

  const iiRes = await client.query<{ total: number }>(
    'SELECT count(*)::int AS total FROM public.inventory_items',
  )
  const iiTotal = iiRes.rows[0]?.total ?? -1
  if (iiTotal !== baseline.keptInventoryItemCount) {
    throw new Error(
      `Post-cleanup assertion failed on inventory_items: total=${iiTotal}, expected=${baseline.keptInventoryItemCount}.`,
    )
  }

  const sbRes = await client.query<{ total: number; on_hand: string; reserved: string }>(
    `SELECT count(*)::int AS total,
            COALESCE(SUM(quantity_on_hand), 0)::text AS on_hand,
            COALESCE(SUM(quantity_reserved), 0)::text AS reserved
     FROM public.stock_balances`,
  )
  const sbRow = sbRes.rows[0]
  if (
    !sbRow ||
    sbRow.total !== baseline.keptStockBalanceCount ||
    sbRow.on_hand !== baseline.keptOnHandSum ||
    sbRow.reserved !== baseline.keptReservedSum
  ) {
    throw new Error(
      `Post-cleanup assertion failed on stock_balances: got total=${sbRow?.total} on_hand=${sbRow?.on_hand} reserved=${sbRow?.reserved}, expected total=${baseline.keptStockBalanceCount} on_hand=${baseline.keptOnHandSum} reserved=${baseline.keptReservedSum}.`,
    )
  }
}

async function main(): Promise<void> {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DIRECT_URL or DATABASE_URL environment variable is not set.')
  }

  const parsedUrl = assertLocalDatabase(connectionString)
  console.log(
    `Target DB: ${parsedUrl.hostname}:${parsedUrl.port || '5432'}${parsedUrl.pathname} | Mode: ${isDryRun ? 'DRY RUN (will ROLLBACK)' : 'EXECUTE (will COMMIT)'}`,
  )

  const client = new Client({ connectionString })
  await client.connect()

  const summary: SummaryEntry[] = []

  try {
    await client.query('BEGIN')

    const baseline = await captureBaseline(client)
    console.log('Baseline snapshot (kept products):', baseline)

    await prepareTargetTempTables(client)

    const triggerTables = await getPublicTriggerTables(client)
    console.log(`Disabling USER triggers on ${triggerTables.length} public tables...`)
    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" DISABLE TRIGGER USER`)
    }

    for (const step of buildCleanupSteps()) {
      try {
        const res = await client.query(step.sql)
        summary.push({
          table: step.table,
          op: step.op ?? 'DELETE',
          affected: res.rowCount ?? 0,
        })
      } catch (stepErr) {
        console.error(`Failed on step "${step.table}":`, stepErr)
        throw stepErr
      }
    }

    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" ENABLE TRIGGER USER`)
    }

    await assertPostCleanupState(client, baseline)

    if (isDryRun) {
      await client.query('ROLLBACK')
      console.log(
        '\n[DRY RUN] Transaction rolled back cleanly (0 FK/trigger errors, assertions passed).',
      )
    } else {
      await client.query('COMMIT')
      console.log('\n[EXECUTED] Cleanup transaction committed.')
    }

    console.log('\n=== CLEANUP SUMMARY ===')
    console.table(summary.filter((s) => s.affected > 0))
    const totalDeleted = summary
      .filter((s) => s.op === 'DELETE')
      .reduce((acc, s) => acc + s.affected, 0)
    console.log(`Total rows ${isDryRun ? 'would be deleted' : 'deleted'}: ${totalDeleted}`)
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error('Cleanup failed:', err)
  process.exit(1)
})
