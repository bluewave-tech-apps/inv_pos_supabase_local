import 'dotenv/config'
import { Client } from 'pg'

const KEEP_COMPANY_IDS: readonly number[] = [336, 365]
const MIGRATE_FROM_COMPANY_ID = 1
const MIGRATE_TO_COMPANY_ID = 336
const PRESERVED_SOURCE_IDS: readonly number[] = [1, 336, 365]

const isDryRun = process.argv.includes('--dry-run')
const allowNonLocal = process.argv.includes('--allow-non-local')

interface CompanyFkColumn {
  table_name: string
  column_name: string
}

interface CompositeCompanyFk {
  table_name: string
  constraint_name: string
}

interface CleanupStep {
  table: string
  sql: string
  params?: unknown[]
  op?: 'DELETE' | 'UPDATE'
}

interface SummaryEntry {
  table: string
  op: 'DELETE' | 'UPDATE'
  affected: number
}

interface GuardSpec {
  label: string
  sql: string
  params?: unknown[]
}

interface BaselineMetrics {
  branchCount: number
  warehouseCount: number
  storeCount: number
  departmentCount: number
  employeeCount: number
  productCount: number
  productVariantCount: number
  inventoryItemCount: number
  stockBalanceCount: number
  onHandSum: string
  reservedSum: string
  posTerminalCount: number
  salesOrderCount: number
  salesInvoiceCount: number
  brandCount: number
  productCategoryCount: number
  salesChannelCount: number
  customerCount: number
  supplierCount: number
  company1PricingDefaultPriceListId: string | null
  company1PricingMissingBehavior: string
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
 * Lists all `(table_name, column_name)` pairs in `public` with a foreign key to `public.companies(id)`.
 */
async function getCompanyFkColumns(client: Client): Promise<CompanyFkColumn[]> {
  const res = await client.query<CompanyFkColumn>(`
    SELECT DISTINCT c_child.relname AS table_name, a_child.attname AS column_name
    FROM pg_constraint con
    JOIN pg_class c_child ON c_child.oid = con.conrelid
    JOIN pg_namespace n_child ON n_child.oid = c_child.relnamespace
    JOIN pg_class c_parent ON c_parent.oid = con.confrelid
    JOIN pg_namespace n_parent ON n_parent.oid = c_parent.relnamespace
    JOIN LATERAL unnest(con.conkey, con.confkey) AS k(child_attnum, parent_attnum) ON true
    JOIN pg_attribute a_child ON a_child.attrelid = c_child.oid AND a_child.attnum = k.child_attnum
    WHERE con.contype = 'f'
      AND n_child.nspname = 'public'
      AND n_parent.nspname = 'public'
      AND c_parent.relname = 'companies'
    ORDER BY c_child.relname, a_child.attname
  `)
  return res.rows
}

/**
 * Finds all non-deferrable multi-column foreign keys in `public` whose definition references `company_id`.
 */
async function getCompositeCompanyFks(client: Client): Promise<CompositeCompanyFk[]> {
  const res = await client.query<CompositeCompanyFk>(`
    SELECT c_child.relname AS table_name, con.conname AS constraint_name
    FROM pg_constraint con
    JOIN pg_class c_child ON c_child.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c_child.relnamespace
    WHERE con.contype = 'f'
      AND n.nspname = 'public'
      AND array_length(con.conkey, 1) > 1
      AND NOT con.condeferrable
      AND pg_get_constraintdef(con.oid) ILIKE '%company_id%'
    ORDER BY c_child.relname, con.conname
  `)
  return res.rows
}

/**
 * Verifies preserved/migrated companies exist with zero branch_code collisions and
 * captures baseline counts and stock sums for post-cleanup verification.
 */
async function captureBaseline(client: Client): Promise<BaselineMetrics> {
  const compRes = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM public.companies WHERE id = ANY($1::bigint[]) ORDER BY id',
    [PRESERVED_SOURCE_IDS],
  )
  const foundIds = compRes.rows.map((r) => r.id)
  const expectedIds = [...PRESERVED_SOURCE_IDS].sort((a, b) => a - b).map(String)
  if (
    foundIds.length !== expectedIds.length ||
    foundIds.some((id, idx) => id !== expectedIds[idx])
  ) {
    throw new Error(
      `Baseline company mismatch. Expected [${expectedIds.join(', ')}], found [${foundIds.join(', ')}].`,
    )
  }

  const branchCollisionRes = await client.query<{ branch_code: string }>(
    `SELECT a.branch_code
     FROM public.branches a
     JOIN public.branches b ON a.branch_code = b.branch_code
     WHERE a.company_id = $1::bigint
       AND b.company_id = $2::bigint`,
    [MIGRATE_FROM_COMPANY_ID, MIGRATE_TO_COMPANY_ID],
  )
  if (branchCollisionRes.rows.length > 0) {
    throw new Error(
      `Branch code collision between company ${MIGRATE_FROM_COMPANY_ID} and ${MIGRATE_TO_COMPANY_ID}: ${branchCollisionRes.rows.map((r) => r.branch_code).join(', ')}.`,
    )
  }

  const pricingRes = await client.query<{
    default_price_list_id: string | null
    missing_price_behavior: string
  }>(
    `SELECT default_price_list_id::text AS default_price_list_id, missing_price_behavior
     FROM public.pricing_settings
     WHERE company_id = $1::bigint`,
    [MIGRATE_FROM_COMPANY_ID],
  )
  const pricingRow = pricingRes.rows[0]
  if (!pricingRow) {
    throw new Error(`Missing pricing_settings row for source company ${MIGRATE_FROM_COMPANY_ID}.`)
  }

  const countsRes = await client.query<{
    branches: number
    warehouses: number
    stores: number
    departments: number
    employees: number
    products: number
    product_variants: number
    inventory_items: number
    stock_balances: number
    on_hand_sum: string
    reserved_sum: string
    pos_terminals: number
    sales_orders: number
    sales_invoices: number
    brands: number
    product_categories: number
    sales_channels: number
    customers: number
    suppliers: number
  }>(
    `SELECT
      (SELECT count(*)::int FROM public.branches WHERE company_id = ANY($1::bigint[])) AS branches,
      (SELECT count(*)::int FROM public.warehouses w JOIN public.branches b ON b.id = w.branch_id WHERE b.company_id = ANY($1::bigint[])) AS warehouses,
      (SELECT count(*)::int FROM public.stores s JOIN public.branches b ON b.id = s.branch_id WHERE b.company_id = ANY($1::bigint[])) AS stores,
      (SELECT count(*)::int FROM public.departments d JOIN public.branches b ON b.id = d.branch_id WHERE b.company_id = ANY($1::bigint[])) AS departments,
      (SELECT count(*)::int FROM public.employees) AS employees,
      (SELECT count(*)::int FROM public.products WHERE company_id = ANY($1::bigint[])) AS products,
      (SELECT count(*)::int FROM public.product_variants WHERE company_id = ANY($1::bigint[])) AS product_variants,
      (SELECT count(*)::int FROM public.inventory_items WHERE company_id = ANY($1::bigint[])) AS inventory_items,
      (SELECT count(*)::int FROM public.stock_balances WHERE company_id = ANY($1::bigint[])) AS stock_balances,
      (SELECT COALESCE(SUM(quantity_on_hand), 0)::text FROM public.stock_balances WHERE company_id = ANY($1::bigint[])) AS on_hand_sum,
      (SELECT COALESCE(SUM(quantity_reserved), 0)::text FROM public.stock_balances WHERE company_id = ANY($1::bigint[])) AS reserved_sum,
      (SELECT count(*)::int FROM public.pos_terminals WHERE company_id = ANY($1::bigint[])) AS pos_terminals,
      (SELECT count(*)::int FROM public.sales_orders WHERE company_id = ANY($1::bigint[])) AS sales_orders,
      (SELECT count(*)::int FROM public.sales_invoices WHERE company_id = ANY($1::bigint[])) AS sales_invoices,
      (SELECT count(*)::int FROM public.brands WHERE company_id = ANY($1::bigint[])) AS brands,
      (SELECT count(*)::int FROM public.product_categories WHERE company_id = ANY($1::bigint[])) AS product_categories,
      (SELECT count(*)::int FROM public.sales_channels WHERE company_id = ANY($1::bigint[])) AS sales_channels,
      (SELECT count(*)::int FROM public.customers WHERE company_id = ANY($1::bigint[])) AS customers,
      (SELECT count(*)::int FROM public.suppliers WHERE company_id = ANY($1::bigint[])) AS suppliers`,
    [PRESERVED_SOURCE_IDS],
  )
  const row = countsRes.rows[0]
  if (!row) {
    throw new Error('Failed to capture baseline counts.')
  }

  return {
    branchCount: row.branches,
    warehouseCount: row.warehouses,
    storeCount: row.stores,
    departmentCount: row.departments,
    employeeCount: row.employees,
    productCount: row.products,
    productVariantCount: row.product_variants,
    inventoryItemCount: row.inventory_items,
    stockBalanceCount: row.stock_balances,
    onHandSum: row.on_hand_sum,
    reservedSum: row.reserved_sum,
    posTerminalCount: row.pos_terminals,
    salesOrderCount: row.sales_orders,
    salesInvoiceCount: row.sales_invoices,
    brandCount: row.brands,
    productCategoryCount: row.product_categories,
    salesChannelCount: row.sales_channels,
    customerCount: row.customers,
    supplierCount: row.suppliers,
    company1PricingDefaultPriceListId: pricingRow.default_price_list_id,
    company1PricingMissingBehavior: pricingRow.missing_price_behavior,
  }
}

/**
 * Materializes ON COMMIT DROP temp tables for test-company and orphan rows before Phase A
 * migration, and aborts if any preserved/migrated row references a target slated for deletion.
 */
async function prepareTargetTempTables(client: Client): Promise<void> {
  await client.query(
    `CREATE TEMP TABLE tmp_del_branches ON COMMIT DROP AS
     SELECT id FROM public.branches WHERE company_id <> ALL($1::bigint[])`,
    [PRESERVED_SOURCE_IDS],
  )
  await client.query(`
    CREATE TEMP TABLE tmp_del_warehouses ON COMMIT DROP AS
    SELECT id FROM public.warehouses
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_stores ON COMMIT DROP AS
    SELECT id FROM public.stores
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_departments ON COMMIT DROP AS
    SELECT id FROM public.departments
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
  `)
  await client.query(
    `CREATE TEMP TABLE tmp_del_customers ON COMMIT DROP AS
     SELECT id FROM public.customers WHERE company_id <> ALL($1::bigint[])`,
    [PRESERVED_SOURCE_IDS],
  )
  await client.query(
    `CREATE TEMP TABLE tmp_del_suppliers ON COMMIT DROP AS
     SELECT id FROM public.suppliers WHERE company_id <> ALL($1::bigint[])`,
    [PRESERVED_SOURCE_IDS],
  )
  await client.query(`
    CREATE TEMP TABLE tmp_del_supplier_documents ON COMMIT DROP AS
    SELECT id FROM public.supplier_documents
    WHERE supplier_id IN (SELECT id FROM tmp_del_suppliers)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_supplier_evaluations ON COMMIT DROP AS
    SELECT id FROM public.supplier_evaluations
    WHERE supplier_id IN (SELECT id FROM tmp_del_suppliers)
  `)
  await client.query(
    `CREATE TEMP TABLE tmp_del_purchase_orders ON COMMIT DROP AS
     SELECT id FROM public.purchase_orders
     WHERE company_id <> ALL($1::bigint[])
        OR branch_id IN (SELECT id FROM tmp_del_branches)
        OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)
        OR supplier_id IN (SELECT id FROM tmp_del_suppliers)`,
    [PRESERVED_SOURCE_IDS],
  )
  await client.query(
    `CREATE TEMP TABLE tmp_del_payment_transactions ON COMMIT DROP AS
     SELECT id FROM public.payment_transactions
     WHERE company_id <> ALL($1::bigint[])
        OR branch_id IN (SELECT id FROM tmp_del_branches)
        OR customer_id IN (SELECT id FROM tmp_del_customers)`,
    [PRESERVED_SOURCE_IDS],
  )
  await client.query(
    `CREATE TEMP TABLE tmp_del_pos_cash_registers ON COMMIT DROP AS
     SELECT id FROM public.pos_cash_registers
     WHERE company_id <> ALL($1::bigint[])
        OR branch_id IN (SELECT id FROM tmp_del_branches)
        OR store_id IN (SELECT id FROM tmp_del_stores)`,
    [PRESERVED_SOURCE_IDS],
  )

  const guards: GuardSpec[] = [
    {
      label: 'store_warehouses mixing preserved and deleted stores/warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.store_warehouses sw
            WHERE (sw.store_id NOT IN (SELECT id FROM tmp_del_stores) AND sw.warehouse_id IN (SELECT id FROM tmp_del_warehouses))
               OR (sw.store_id IN (SELECT id FROM tmp_del_stores) AND sw.warehouse_id NOT IN (SELECT id FROM tmp_del_warehouses))`,
    },
    {
      label: 'employees referencing deleted branches or departments',
      sql: `SELECT count(*)::int AS cnt
            FROM public.employees
            WHERE primary_branch_id IN (SELECT id FROM tmp_del_branches)
               OR department_id IN (SELECT id FROM tmp_del_departments)`,
    },
    {
      label: 'pos_terminals referencing deleted branches, stores, or warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.pos_terminals
            WHERE branch_id IN (SELECT id FROM tmp_del_branches)
               OR store_id IN (SELECT id FROM tmp_del_stores)
               OR assigned_warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      label: 'preserved sales_orders referencing deleted branches or customers',
      sql: `SELECT count(*)::int AS cnt
            FROM public.sales_orders
            WHERE company_id = ANY($1::bigint[])
              AND (
                branch_id IN (SELECT id FROM tmp_del_branches)
                OR customer_id IN (SELECT id FROM tmp_del_customers)
              )`,
      params: [PRESERVED_SOURCE_IDS],
    },
    {
      label: 'preserved sales_invoices referencing deleted branches, warehouses, or customers',
      sql: `SELECT count(*)::int AS cnt
            FROM public.sales_invoices
            WHERE company_id = ANY($1::bigint[])
              AND (
                branch_id IN (SELECT id FROM tmp_del_branches)
                OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)
                OR customer_id IN (SELECT id FROM tmp_del_customers)
              )`,
      params: [PRESERVED_SOURCE_IDS],
    },
    {
      label: 'fulfillments referencing deleted branches or warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.fulfillments
            WHERE branch_id IN (SELECT id FROM tmp_del_branches)
               OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      label: 'shipments referencing deleted branches',
      sql: `SELECT count(*)::int AS cnt
            FROM public.shipments
            WHERE branch_id IN (SELECT id FROM tmp_del_branches)`,
    },
    {
      label: 'stock_balances referencing deleted warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.stock_balances
            WHERE warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      label: 'inventory_transactions referencing deleted warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.inventory_transactions
            WHERE warehouse_id IN (SELECT id FROM tmp_del_warehouses)
               OR destination_warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      label: 'inventory_transfers referencing deleted warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.inventory_transfers
            WHERE source_warehouse_id IN (SELECT id FROM tmp_del_warehouses)
               OR destination_warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      label:
        'purchase_orders mixing preserved company_id with deleted branch, warehouse, or supplier',
      sql: `SELECT count(*)::int AS cnt
            FROM public.purchase_orders
            WHERE company_id = ANY($1::bigint[])
              AND (
                branch_id IN (SELECT id FROM tmp_del_branches)
                OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)
                OR supplier_id IN (SELECT id FROM tmp_del_suppliers)
              )`,
      params: [PRESERVED_SOURCE_IDS],
    },
  ]

  for (const guard of guards) {
    const res = await client.query<{ cnt: number }>(guard.sql, guard.params)
    const cnt = res.rows[0]?.cnt ?? 0
    if (cnt > 0) {
      throw new Error(`Safety abort: found ${cnt} row(s) in ${guard.label}.`)
    }
  }
}

/**
 * Builds leaf-to-root FK-ordered cleanup steps for test companies and orphaned company_id=358 rows.
 */
function buildDeletionSteps(): CleanupStep[] {
  return [
    // 1. Supplier leaves
    {
      table: 'supplier_document_alerts',
      sql: 'DELETE FROM public.supplier_document_alerts WHERE document_id IN (SELECT id FROM tmp_del_supplier_documents)',
    },
    {
      table: 'supplier_documents',
      sql: 'DELETE FROM public.supplier_documents WHERE id IN (SELECT id FROM tmp_del_supplier_documents)',
    },
    {
      table: 'supplier_evaluation_items',
      sql: 'DELETE FROM public.supplier_evaluation_items WHERE evaluation_id IN (SELECT id FROM tmp_del_supplier_evaluations)',
    },
    {
      table: 'supplier_evaluations',
      sql: 'DELETE FROM public.supplier_evaluations WHERE id IN (SELECT id FROM tmp_del_supplier_evaluations)',
    },
    {
      table: 'supplier_addresses',
      sql: 'DELETE FROM public.supplier_addresses WHERE supplier_id IN (SELECT id FROM tmp_del_suppliers)',
    },
    {
      table: 'supplier_bank_accounts',
      sql: 'DELETE FROM public.supplier_bank_accounts WHERE supplier_id IN (SELECT id FROM tmp_del_suppliers)',
    },
    {
      table: 'supplier_contacts',
      sql: 'DELETE FROM public.supplier_contacts WHERE supplier_id IN (SELECT id FROM tmp_del_suppliers)',
    },
    {
      table: 'supplier_status_history',
      sql: 'DELETE FROM public.supplier_status_history WHERE supplier_id IN (SELECT id FROM tmp_del_suppliers)',
    },

    // 2. Purchase & Payment leaves
    {
      table: 'purchase_order_approvals',
      sql: 'DELETE FROM public.purchase_order_approvals WHERE purchase_order_id IN (SELECT id FROM tmp_del_purchase_orders)',
    },
    {
      table: 'purchase_order_lines',
      sql: 'DELETE FROM public.purchase_order_lines WHERE purchase_order_id IN (SELECT id FROM tmp_del_purchase_orders)',
    },
    {
      table: 'purchase_orders',
      sql: 'DELETE FROM public.purchase_orders WHERE id IN (SELECT id FROM tmp_del_purchase_orders)',
    },
    {
      table: 'payment_allocations',
      sql: 'DELETE FROM public.payment_allocations WHERE payment_transaction_id IN (SELECT id FROM tmp_del_payment_transactions)',
    },
    {
      table: 'payment_transactions (clear self-FK)',
      sql: `UPDATE public.payment_transactions
            SET reversed_payment_id = NULL
            WHERE id IN (SELECT id FROM tmp_del_payment_transactions)
              AND reversed_payment_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'payment_transactions',
      sql: 'DELETE FROM public.payment_transactions WHERE id IN (SELECT id FROM tmp_del_payment_transactions)',
    },

    // 3. Customer leaves
    {
      table: 'customer_individual_details',
      sql: 'DELETE FROM public.customer_individual_details WHERE customer_id IN (SELECT id FROM tmp_del_customers)',
    },
    {
      table: 'customer_addresses',
      sql: 'DELETE FROM public.customer_addresses WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_contacts',
      sql: 'DELETE FROM public.customer_contacts WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_audit_logs',
      sql: 'DELETE FROM public.customer_audit_logs WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_credit_holds',
      sql: 'DELETE FROM public.customer_credit_holds WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_credit_limit_history',
      sql: 'DELETE FROM public.customer_credit_limit_history WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_credit_profiles',
      sql: 'DELETE FROM public.customer_credit_profiles WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_credits',
      sql: 'DELETE FROM public.customer_credits WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_documents',
      sql: 'DELETE FROM public.customer_documents WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_external_references',
      sql: 'DELETE FROM public.customer_external_references WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_group_history',
      sql: 'DELETE FROM public.customer_group_history WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_merge_history',
      sql: 'DELETE FROM public.customer_merge_history WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customer_notes',
      sql: 'DELETE FROM public.customer_notes WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'customers (clear self-FK)',
      sql: `UPDATE public.customers
            SET merged_into_customer_id = NULL
            WHERE id IN (SELECT id FROM tmp_del_customers)
              AND merged_into_customer_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'customers',
      sql: 'DELETE FROM public.customers WHERE id IN (SELECT id FROM tmp_del_customers)',
    },

    // 4. POS / Store / Warehouse / Department leaves
    {
      table: 'pos_cash_registers',
      sql: 'DELETE FROM public.pos_cash_registers WHERE id IN (SELECT id FROM tmp_del_pos_cash_registers)',
    },
    {
      table: 'store_warehouses',
      sql: `DELETE FROM public.store_warehouses
            WHERE store_id IN (SELECT id FROM tmp_del_stores)
               OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      table: 'warehouse_locations (clear self-FK)',
      sql: `UPDATE public.warehouse_locations
            SET parent_location_id = NULL
            WHERE warehouse_id IN (SELECT id FROM tmp_del_warehouses)
              AND parent_location_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'warehouse_locations',
      sql: 'DELETE FROM public.warehouse_locations WHERE warehouse_id IN (SELECT id FROM tmp_del_warehouses)',
    },
    {
      table: 'inventory_transfer_settings',
      sql: `DELETE FROM public.inventory_transfer_settings
            WHERE company_id <> ALL($1::bigint[])
               OR transit_warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'stores',
      sql: 'DELETE FROM public.stores WHERE id IN (SELECT id FROM tmp_del_stores)',
    },
    {
      table: 'warehouses',
      sql: 'DELETE FROM public.warehouses WHERE id IN (SELECT id FROM tmp_del_warehouses)',
    },
    {
      table: 'departments (clear self-FK)',
      sql: `UPDATE public.departments
            SET parent_department_id = NULL
            WHERE id IN (SELECT id FROM tmp_del_departments)
              AND parent_department_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'departments',
      sql: 'DELETE FROM public.departments WHERE id IN (SELECT id FROM tmp_del_departments)',
    },

    // 5. Direct company-scoped settings, logs, and master data
    {
      table: 'document_print_logs',
      sql: 'DELETE FROM public.document_print_logs WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'invoice_templates',
      sql: 'DELETE FROM public.invoice_templates WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'document_sequences',
      sql: 'DELETE FROM public.document_sequences WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'app_notifications',
      sql: 'DELETE FROM public.app_notifications WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'inventory_item_audit_logs',
      sql: 'DELETE FROM public.inventory_item_audit_logs WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'promotion_calculation_logs',
      sql: 'DELETE FROM public.promotion_calculation_logs WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'promotion_settings',
      sql: 'DELETE FROM public.promotion_settings WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'sales_audit_logs',
      sql: 'DELETE FROM public.sales_audit_logs WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'pricing_settings',
      sql: 'DELETE FROM public.pricing_settings WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'product_categories (clear self-FK)',
      sql: `UPDATE public.product_categories
            SET parent_category_id = NULL
            WHERE company_id <> ALL($1::bigint[])
              AND parent_category_id IS NOT NULL`,
      params: [KEEP_COMPANY_IDS],
      op: 'UPDATE',
    },
    {
      table: 'product_categories',
      sql: 'DELETE FROM public.product_categories WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'suppliers',
      sql: 'DELETE FROM public.suppliers WHERE id IN (SELECT id FROM tmp_del_suppliers)',
    },
    {
      table: 'supplier_categories',
      sql: 'DELETE FROM public.supplier_categories WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },
    {
      table: 'company_business_activities',
      sql: 'DELETE FROM public.company_business_activities WHERE company_id <> ALL($1::bigint[])',
      params: [KEEP_COMPANY_IDS],
    },

    // 6. Branches
    {
      table: 'branches (clear self-FK)',
      sql: `UPDATE public.branches
            SET parent_branch_id = NULL
            WHERE id IN (SELECT id FROM tmp_del_branches)
              AND parent_branch_id IS NOT NULL`,
      op: 'UPDATE',
    },
    {
      table: 'branches',
      sql: 'DELETE FROM public.branches WHERE id IN (SELECT id FROM tmp_del_branches)',
    },
  ]
}

/**
 * Verifies post-cleanup state inside the same transaction against the pre-cleanup baseline.
 */
async function assertPostCleanupState(
  client: Client,
  baseline: BaselineMetrics,
  companyFkCols: CompanyFkColumn[],
  compositeFks: CompositeCompanyFk[],
): Promise<void> {
  const remainingCompanies = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM public.companies ORDER BY id',
  )
  const remainingIds = remainingCompanies.rows.map((r) => r.id)
  const expectedIds = [...KEEP_COMPANY_IDS].sort((a, b) => a - b).map(String)
  if (
    remainingIds.length !== expectedIds.length ||
    remainingIds.some((id, idx) => id !== expectedIds[idx])
  ) {
    throw new Error(
      `Post-cleanup assertion failed: companies=[${remainingIds.join(', ')}], expected=[${expectedIds.join(', ')}].`,
    )
  }

  for (const fk of companyFkCols) {
    const res = await client.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt
       FROM public."${fk.table_name}"
       WHERE "${fk.column_name}" IS NOT NULL
         AND "${fk.column_name}" <> ALL($1::bigint[])`,
      [KEEP_COMPANY_IDS],
    )
    const cnt = res.rows[0]?.cnt ?? -1
    if (cnt !== 0) {
      throw new Error(
        `Post-cleanup assertion failed: ${fk.table_name}.${fk.column_name} still has ${cnt} row(s) with non-kept company_id.`,
      )
    }
  }

  const countsRes = await client.query<{
    branches: number
    warehouses: number
    stores: number
    departments: number
    employees: number
    products: number
    product_variants: number
    inventory_items: number
    stock_balances: number
    on_hand_sum: string
    reserved_sum: string
    pos_terminals: number
    sales_orders: number
    sales_invoices: number
    brands: number
    product_categories: number
    sales_channels: number
    customers: number
    suppliers: number
  }>(`
    SELECT
      (SELECT count(*)::int FROM public.branches) AS branches,
      (SELECT count(*)::int FROM public.warehouses) AS warehouses,
      (SELECT count(*)::int FROM public.stores) AS stores,
      (SELECT count(*)::int FROM public.departments) AS departments,
      (SELECT count(*)::int FROM public.employees) AS employees,
      (SELECT count(*)::int FROM public.products) AS products,
      (SELECT count(*)::int FROM public.product_variants) AS product_variants,
      (SELECT count(*)::int FROM public.inventory_items) AS inventory_items,
      (SELECT count(*)::int FROM public.stock_balances) AS stock_balances,
      (SELECT COALESCE(SUM(quantity_on_hand), 0)::text FROM public.stock_balances) AS on_hand_sum,
      (SELECT COALESCE(SUM(quantity_reserved), 0)::text FROM public.stock_balances) AS reserved_sum,
      (SELECT count(*)::int FROM public.pos_terminals) AS pos_terminals,
      (SELECT count(*)::int FROM public.sales_orders) AS sales_orders,
      (SELECT count(*)::int FROM public.sales_invoices) AS sales_invoices,
      (SELECT count(*)::int FROM public.brands) AS brands,
      (SELECT count(*)::int FROM public.product_categories) AS product_categories,
      (SELECT count(*)::int FROM public.sales_channels) AS sales_channels,
      (SELECT count(*)::int FROM public.customers) AS customers,
      (SELECT count(*)::int FROM public.suppliers) AS suppliers
  `)
  const row = countsRes.rows[0]
  if (
    !row ||
    row.branches !== baseline.branchCount ||
    row.warehouses !== baseline.warehouseCount ||
    row.stores !== baseline.storeCount ||
    row.departments !== baseline.departmentCount ||
    row.employees !== baseline.employeeCount ||
    row.products !== baseline.productCount ||
    row.product_variants !== baseline.productVariantCount ||
    row.inventory_items !== baseline.inventoryItemCount ||
    row.stock_balances !== baseline.stockBalanceCount ||
    row.on_hand_sum !== baseline.onHandSum ||
    row.reserved_sum !== baseline.reservedSum ||
    row.pos_terminals !== baseline.posTerminalCount ||
    row.sales_orders !== baseline.salesOrderCount ||
    row.sales_invoices !== baseline.salesInvoiceCount ||
    row.brands !== baseline.brandCount ||
    row.product_categories !== baseline.productCategoryCount ||
    row.sales_channels !== baseline.salesChannelCount ||
    row.customers !== baseline.customerCount ||
    row.suppliers !== baseline.supplierCount
  ) {
    throw new Error(
      `Post-cleanup count assertion failed: got ${JSON.stringify(row)}, expected=${JSON.stringify(baseline)}.`,
    )
  }

  const pricingRes = await client.query<{
    default_price_list_id: string | null
    missing_price_behavior: string
  }>(
    `SELECT default_price_list_id::text AS default_price_list_id, missing_price_behavior
     FROM public.pricing_settings
     WHERE company_id = $1::bigint`,
    [MIGRATE_TO_COMPANY_ID],
  )
  const pRow = pricingRes.rows[0]
  if (
    !pRow ||
    pRow.default_price_list_id !== baseline.company1PricingDefaultPriceListId ||
    pRow.missing_price_behavior !== baseline.company1PricingMissingBehavior
  ) {
    throw new Error(
      `Post-cleanup pricing_settings assertion failed for company ${MIGRATE_TO_COMPANY_ID}: got ${JSON.stringify(pRow)}.`,
    )
  }

  const channelRes = await client.query<{
    default_sales_channel_id: string | null
    channel_company_id: string | null
  }>(
    `SELECT c.default_sales_channel_id::text AS default_sales_channel_id,
            sc.company_id::text AS channel_company_id
     FROM public.companies c
     LEFT JOIN public.sales_channels sc ON sc.id = c.default_sales_channel_id
     WHERE c.id = $1::bigint`,
    [MIGRATE_TO_COMPANY_ID],
  )
  const chRow = channelRes.rows[0]
  if (
    !chRow ||
    (chRow.default_sales_channel_id !== null &&
      chRow.channel_company_id !== String(MIGRATE_TO_COMPANY_ID))
  ) {
    throw new Error(
      `Post-cleanup default_sales_channel_id assertion failed for company ${MIGRATE_TO_COMPANY_ID}: ${JSON.stringify(chRow)}.`,
    )
  }

  if (compositeFks.length > 0) {
    const fkNames = compositeFks.map((fk) => fk.constraint_name)
    const deferCheckRes = await client.query<{ conname: string }>(
      `SELECT con.conname
       FROM pg_constraint con
       JOIN pg_namespace n ON n.oid = con.connamespace
       WHERE n.nspname = 'public'
         AND con.conname = ANY($1::text[])
         AND con.condeferrable = true`,
      [fkNames],
    )
    if (deferCheckRes.rows.length > 0) {
      throw new Error(
        `Post-cleanup assertion failed: composite FK(s) still deferrable: ${deferCheckRes.rows.map((r) => r.conname).join(', ')}.`,
      )
    }
  }

  const disabledTrigRes = await client.query<{ relname: string; tgname: string }>(
    `SELECT c.relname, t.tgname
     FROM pg_trigger t
     JOIN pg_class c ON c.oid = t.tgrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND NOT t.tgisinternal
       AND t.tgenabled <> 'O'`,
  )
  if (disabledTrigRes.rows.length > 0) {
    throw new Error(
      `Post-cleanup assertion failed: trigger(s) not enabled ('O'): ${disabledTrigRes.rows.map((r) => `${r.relname}.${r.tgname}`).join(', ')}.`,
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

  const migrationSummary: SummaryEntry[] = []
  const deletionSummary: SummaryEntry[] = []

  try {
    await client.query('BEGIN')

    const baseline = await captureBaseline(client)
    console.log('Baseline snapshot (companies 1 + 336 + 365):', baseline)

    await prepareTargetTempTables(client)

    const triggerTables = await getPublicTriggerTables(client)
    const companyFkCols = await getCompanyFkColumns(client)
    const compositeFks = await getCompositeCompanyFks(client)

    console.log(`Disabling USER triggers on ${triggerTables.length} public tables...`)
    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" DISABLE TRIGGER USER`)
    }

    console.log(`Deferring ${compositeFks.length} composite company_id FKs...`)
    for (const fk of compositeFks) {
      await client.query(
        `ALTER TABLE public."${fk.table_name}" ALTER CONSTRAINT "${fk.constraint_name}" DEFERRABLE INITIALLY DEFERRED`,
      )
    }

    // Phase A: Migrate Company 1 -> Company 336
    const delPricingRes = await client.query(
      'DELETE FROM public.pricing_settings WHERE company_id = $1::bigint',
      [MIGRATE_TO_COMPANY_ID],
    )
    deletionSummary.push({
      table: 'pricing_settings (clear 336 default before migration)',
      op: 'DELETE',
      affected: delPricingRes.rowCount ?? 0,
    })

    for (const fk of companyFkCols) {
      const res = await client.query(
        `UPDATE public."${fk.table_name}"
         SET "${fk.column_name}" = $1::bigint
         WHERE "${fk.column_name}" = $2::bigint`,
        [MIGRATE_TO_COMPANY_ID, MIGRATE_FROM_COMPANY_ID],
      )
      migrationSummary.push({
        table: `${fk.table_name}.${fk.column_name}`,
        op: 'UPDATE',
        affected: res.rowCount ?? 0,
      })
    }

    await client.query('SET CONSTRAINTS ALL IMMEDIATE')

    // Phase B: Leaf-to-root deletion of test companies & orphan company_id=358 rows
    for (const step of buildDeletionSteps()) {
      try {
        const res = await client.query(step.sql, step.params)
        deletionSummary.push({
          table: step.table,
          op: step.op ?? 'DELETE',
          affected: res.rowCount ?? 0,
        })
      } catch (stepErr) {
        console.error(`Failed on step "${step.table}":`, stepErr)
        throw stepErr
      }
    }

    // Phase C: Delete non-kept companies
    const delCompaniesRes = await client.query(
      'DELETE FROM public.companies WHERE id <> ALL($1::bigint[])',
      [KEEP_COMPANY_IDS],
    )
    deletionSummary.push({
      table: 'companies',
      op: 'DELETE',
      affected: delCompaniesRes.rowCount ?? 0,
    })

    // Restore constraints and triggers
    for (const fk of compositeFks) {
      await client.query(
        `ALTER TABLE public."${fk.table_name}" ALTER CONSTRAINT "${fk.constraint_name}" NOT DEFERRABLE`,
      )
    }
    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" ENABLE TRIGGER USER`)
    }

    await assertPostCleanupState(client, baseline, companyFkCols, compositeFks)

    const remainingCompaniesRes = await client.query<{
      id: string
      code: string
      legal_name: string
      is_active: boolean
      default_sales_channel_id: string | null
    }>(
      'SELECT id::text AS id, code, legal_name, is_active, default_sales_channel_id::text AS default_sales_channel_id FROM public.companies ORDER BY id',
    )

    if (isDryRun) {
      await client.query('ROLLBACK')
      console.log(
        '\n[DRY RUN] Transaction rolled back cleanly (0 FK/trigger errors, assertions passed).',
      )
    } else {
      await client.query('COMMIT')
      console.log('\n[EXECUTED] Cleanup transaction committed.')
    }

    console.log('\n=== MIGRATION SUMMARY (company_id 1 -> 336) ===')
    console.table(migrationSummary.filter((s) => s.affected > 0))
    const totalMigrated = migrationSummary.reduce((acc, s) => acc + s.affected, 0)
    console.log(
      `Total rows ${isDryRun ? 'would be migrated' : 'migrated'} (1 -> 336): ${totalMigrated}`,
    )

    console.log('\n=== DELETION SUMMARY (test companies + orphan 358 + company 1) ===')
    console.table(deletionSummary.filter((s) => s.affected > 0))
    const totalDeleted = deletionSummary
      .filter((s) => s.op === 'DELETE')
      .reduce((acc, s) => acc + s.affected, 0)
    console.log(`Total rows ${isDryRun ? 'would be deleted' : 'deleted'}: ${totalDeleted}`)

    console.log('\n=== REMAINING COMPANIES ===')
    console.table(remainingCompaniesRes.rows)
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
