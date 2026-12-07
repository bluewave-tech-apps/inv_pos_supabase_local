import 'dotenv/config'
import { Client } from 'pg'

const KEEP_BRANCH_IDS: readonly number[] = [1, 1537, 1935, 1936]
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
  keptBranchIds: string[]
  keptWarehouseCount: number
  keptStoreCount: number
  keptTerminalCount: number
  keptDepartmentCount: number
  keptEmployeeCount: number
  keptSalesOrderCount: number
  keptSalesInvoiceCount: number
  companyCount: number
}

interface GuardSpec {
  label: string
  sql: string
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
 * Captures baseline counts for kept branches and verifies all 4 kept branch IDs exist
 * without referencing any non-kept parent branch.
 */
async function captureBaseline(client: Client): Promise<BaselineMetrics> {
  const keptBranchesRes = await client.query<{
    id: string
    parent_branch_id: string | null
  }>(
    'SELECT id::text AS id, parent_branch_id::text AS parent_branch_id FROM public.branches WHERE id = ANY($1::bigint[]) ORDER BY id',
    [KEEP_BRANCH_IDS],
  )
  const keptBranchIds = keptBranchesRes.rows.map((r) => r.id)
  const expectedIds = [...KEEP_BRANCH_IDS].sort((a, b) => a - b).map(String)
  if (
    keptBranchIds.length !== expectedIds.length ||
    keptBranchIds.some((id, idx) => id !== expectedIds[idx])
  ) {
    throw new Error(
      `Baseline branch mismatch. Expected [${expectedIds.join(', ')}], found [${keptBranchIds.join(', ')}].`,
    )
  }

  const invalidParents = keptBranchesRes.rows.filter(
    (r) => r.parent_branch_id !== null && !expectedIds.includes(r.parent_branch_id),
  )
  if (invalidParents.length > 0) {
    throw new Error(
      `Baseline branch parent mismatch: kept branch(es) reference non-kept parent_branch_id: ${invalidParents.map((r) => `${r.id}->${r.parent_branch_id}`).join(', ')}.`,
    )
  }

  const countsRes = await client.query<{
    warehouses: number
    stores: number
    terminals: number
    departments: number
    employees: number
    sales_orders: number
    sales_invoices: number
    companies: number
  }>(
    `SELECT
      (SELECT count(*)::int FROM public.warehouses WHERE branch_id = ANY($1::bigint[])) AS warehouses,
      (SELECT count(*)::int FROM public.stores WHERE branch_id = ANY($1::bigint[])) AS stores,
      (SELECT count(*)::int FROM public.pos_terminals WHERE branch_id = ANY($1::bigint[])) AS terminals,
      (SELECT count(*)::int FROM public.departments WHERE branch_id = ANY($1::bigint[])) AS departments,
      (SELECT count(*)::int FROM public.employees WHERE primary_branch_id = ANY($1::bigint[])) AS employees,
      (SELECT count(*)::int FROM public.sales_orders WHERE branch_id = ANY($1::bigint[])) AS sales_orders,
      (SELECT count(*)::int FROM public.sales_invoices WHERE branch_id = ANY($1::bigint[])) AS sales_invoices,
      (SELECT count(*)::int FROM public.companies) AS companies`,
    [KEEP_BRANCH_IDS],
  )
  const row = countsRes.rows[0]

  return {
    keptBranchIds,
    keptWarehouseCount: row?.warehouses ?? 0,
    keptStoreCount: row?.stores ?? 0,
    keptTerminalCount: row?.terminals ?? 0,
    keptDepartmentCount: row?.departments ?? 0,
    keptEmployeeCount: row?.employees ?? 0,
    keptSalesOrderCount: row?.sales_orders ?? 0,
    keptSalesInvoiceCount: row?.sales_invoices ?? 0,
    companyCount: row?.companies ?? 0,
  }
}

/**
 * Materializes ON COMMIT DROP temporary tables for target IDs and aborts if any
 * cross-link or protected operational entity references a non-kept branch/store/warehouse.
 */
async function prepareTargetTempTables(client: Client): Promise<void> {
  await client.query(
    `CREATE TEMP TABLE tmp_del_branches ON COMMIT DROP AS
     SELECT id FROM public.branches WHERE id <> ALL($1::bigint[])`,
    [KEEP_BRANCH_IDS],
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
  await client.query(`
    CREATE TEMP TABLE tmp_del_pos_cash_registers ON COMMIT DROP AS
    SELECT id FROM public.pos_cash_registers
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
       OR store_id IN (SELECT id FROM tmp_del_stores)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_sales_invoices ON COMMIT DROP AS
    SELECT id FROM public.sales_invoices
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
       OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_refund_requests ON COMMIT DROP AS
    SELECT id FROM public.refund_requests
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
       OR sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_purchase_orders ON COMMIT DROP AS
    SELECT id FROM public.purchase_orders
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
       OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)
  `)
  await client.query(`
    CREATE TEMP TABLE tmp_del_payment_transactions ON COMMIT DROP AS
    SELECT id FROM public.payment_transactions
    WHERE branch_id IN (SELECT id FROM tmp_del_branches)
  `)

  const guards: GuardSpec[] = [
    {
      label: 'store_warehouses mixing kept and deleted stores/warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.store_warehouses sw
            WHERE (sw.store_id NOT IN (SELECT id FROM tmp_del_stores) AND sw.warehouse_id IN (SELECT id FROM tmp_del_warehouses))
               OR (sw.store_id IN (SELECT id FROM tmp_del_stores) AND sw.warehouse_id NOT IN (SELECT id FROM tmp_del_warehouses))`,
    },
    {
      label: 'sales_invoices mixing kept and deleted branches/warehouses',
      sql: `SELECT count(*)::int AS cnt
            FROM public.sales_invoices si
            WHERE (si.branch_id NOT IN (SELECT id FROM tmp_del_branches) AND si.warehouse_id IN (SELECT id FROM tmp_del_warehouses))
               OR (si.branch_id IN (SELECT id FROM tmp_del_branches) AND si.warehouse_id NOT IN (SELECT id FROM tmp_del_warehouses))`,
    },
    {
      label: 'refund_requests mixing kept and deleted branches/invoices',
      sql: `SELECT count(*)::int AS cnt
            FROM public.refund_requests rr
            WHERE (rr.branch_id NOT IN (SELECT id FROM tmp_del_branches) AND rr.sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices))
               OR (rr.branch_id IN (SELECT id FROM tmp_del_branches) AND rr.sales_invoice_id IS NOT NULL AND rr.sales_invoice_id NOT IN (SELECT id FROM tmp_del_sales_invoices))`,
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
      label: 'sales_orders referencing deleted branches',
      sql: `SELECT count(*)::int AS cnt
            FROM public.sales_orders
            WHERE branch_id IN (SELECT id FROM tmp_del_branches)`,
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
  ]

  for (const guard of guards) {
    const res = await client.query<{ cnt: number }>(guard.sql)
    const cnt = res.rows[0]?.cnt ?? 0
    if (cnt > 0) {
      throw new Error(`Safety abort: found ${cnt} row(s) in ${guard.label}.`)
    }
  }
}

/**
 * Builds the 5-phase leaf-to-root FK-ordered cleanup steps using the materialized temp tables.
 */
function buildCleanupSteps(): CleanupStep[] {
  return [
    // Phase 1: Refund & Invoice Leaves
    {
      table: 'refund_approvals',
      sql: `DELETE FROM public.refund_approvals
            WHERE refund_id IN (SELECT id FROM tmp_del_refund_requests)
               OR policy_rule_id IN (
                 SELECT id FROM public.refund_policy_rules
                 WHERE branch_id IN (SELECT id FROM tmp_del_branches)
               )`,
    },
    {
      table: 'refund_items',
      sql: `DELETE FROM public.refund_items
            WHERE refund_id IN (SELECT id FROM tmp_del_refund_requests)
               OR sales_item_id IN (
                 SELECT id FROM public.sales_invoice_lines
                 WHERE sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
                    OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)
               )`,
    },
    {
      table: 'refund_status_history',
      sql: 'DELETE FROM public.refund_status_history WHERE refund_id IN (SELECT id FROM tmp_del_refund_requests)',
    },

    // Phase 2: Financial & Operational Documents
    {
      table: 'refund_requests',
      sql: 'DELETE FROM public.refund_requests WHERE id IN (SELECT id FROM tmp_del_refund_requests)',
    },
    {
      table: 'payment_allocations',
      sql: `DELETE FROM public.payment_allocations
            WHERE sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
               OR payment_transaction_id IN (SELECT id FROM tmp_del_payment_transactions)`,
    },
    {
      table: 'sales_invoice_allocations',
      sql: 'DELETE FROM public.sales_invoice_allocations WHERE sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)',
    },
    {
      table: 'sales_invoice_lines',
      sql: `DELETE FROM public.sales_invoice_lines
            WHERE sales_invoice_id IN (SELECT id FROM tmp_del_sales_invoices)
               OR warehouse_id IN (SELECT id FROM tmp_del_warehouses)`,
    },
    {
      table: 'sales_invoices',
      sql: 'DELETE FROM public.sales_invoices WHERE id IN (SELECT id FROM tmp_del_sales_invoices)',
    },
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

    // Phase 3: Branch Rules, Logs & Sequences
    {
      table: 'refund_policy_rules',
      sql: 'DELETE FROM public.refund_policy_rules WHERE branch_id IN (SELECT id FROM tmp_del_branches)',
    },
    {
      table: 'document_sequences',
      sql: 'DELETE FROM public.document_sequences WHERE branch_id IN (SELECT id FROM tmp_del_branches)',
    },
    {
      table: 'app_notifications',
      sql: 'DELETE FROM public.app_notifications WHERE branch_id IN (SELECT id FROM tmp_del_branches)',
    },
    {
      table: 'promotion_calculation_logs',
      sql: 'DELETE FROM public.promotion_calculation_logs WHERE branch_id IN (SELECT id FROM tmp_del_branches)',
    },
    {
      table: 'sales_channel_approval_requests',
      sql: 'DELETE FROM public.sales_channel_approval_requests WHERE branch_id IN (SELECT id FROM tmp_del_branches)',
    },
    {
      table: 'sales_channel_audit_logs',
      sql: 'DELETE FROM public.sales_channel_audit_logs WHERE branch_id IN (SELECT id FROM tmp_del_branches)',
    },

    // Phase 4: POS Registers, Stores, Warehouses & Departments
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
      table: 'warehouse_locations',
      sql: 'DELETE FROM public.warehouse_locations WHERE warehouse_id IN (SELECT id FROM tmp_del_warehouses)',
    },
    {
      table: 'inventory_transfer_settings',
      sql: 'DELETE FROM public.inventory_transfer_settings WHERE transit_warehouse_id IN (SELECT id FROM tmp_del_warehouses)',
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

    // Phase 5: Branches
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
async function assertPostCleanupState(client: Client, baseline: BaselineMetrics): Promise<void> {
  const remainingBranches = await client.query<{ id: string }>(
    'SELECT id::text AS id FROM public.branches ORDER BY id',
  )
  const remainingIds = remainingBranches.rows.map((r) => r.id)
  if (
    remainingIds.length !== baseline.keptBranchIds.length ||
    remainingIds.some((id, idx) => id !== baseline.keptBranchIds[idx])
  ) {
    throw new Error(
      `Post-cleanup assertion failed: branches=[${remainingIds.join(', ')}], expected=[${baseline.keptBranchIds.join(', ')}].`,
    )
  }

  const countsRes = await client.query<{
    warehouses: number
    stores: number
    terminals: number
    departments: number
    employees: number
    sales_orders: number
    sales_invoices: number
    companies: number
  }>(
    `SELECT
      (SELECT count(*)::int FROM public.warehouses) AS warehouses,
      (SELECT count(*)::int FROM public.stores) AS stores,
      (SELECT count(*)::int FROM public.pos_terminals) AS terminals,
      (SELECT count(*)::int FROM public.departments) AS departments,
      (SELECT count(*)::int FROM public.employees) AS employees,
      (SELECT count(*)::int FROM public.sales_orders) AS sales_orders,
      (SELECT count(*)::int FROM public.sales_invoices) AS sales_invoices,
      (SELECT count(*)::int FROM public.companies) AS companies`,
  )
  const row = countsRes.rows[0]
  if (
    !row ||
    row.warehouses !== baseline.keptWarehouseCount ||
    row.stores !== baseline.keptStoreCount ||
    row.terminals !== baseline.keptTerminalCount ||
    row.departments !== baseline.keptDepartmentCount ||
    row.employees !== baseline.keptEmployeeCount ||
    row.sales_orders !== baseline.keptSalesOrderCount ||
    row.sales_invoices !== baseline.keptSalesInvoiceCount ||
    row.companies !== baseline.companyCount
  ) {
    throw new Error(
      `Post-cleanup count assertion failed: got ${JSON.stringify(row)}, expected=${JSON.stringify(baseline)}.`,
    )
  }

  const directTables = [
    'warehouses',
    'stores',
    'departments',
    'sales_invoices',
    'refund_requests',
    'payment_transactions',
    'purchase_orders',
    'pos_cash_registers',
    'document_sequences',
    'refund_policy_rules',
    'app_notifications',
    'promotion_calculation_logs',
  ]
  for (const tbl of directTables) {
    const res = await client.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM public."${tbl}" WHERE branch_id <> ALL($1::bigint[])`,
      [KEEP_BRANCH_IDS],
    )
    const cnt = res.rows[0]?.cnt ?? -1
    if (cnt !== 0) {
      throw new Error(
        `Post-cleanup assertion failed: ${tbl} still has ${cnt} row(s) with non-kept branch_id.`,
      )
    }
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
    console.log('Baseline snapshot (kept branches):', baseline)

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
