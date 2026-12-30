import 'dotenv/config'
import { Client } from 'pg'

const isDryRun = process.argv.includes('--dry-run')

const KEEP_TERMINAL_CODES = ['POS_SUEZ_TERM_1', 'POS_SUEZ_TERM_2']
const KEEP_EMPLOYEE_NUMBERS = ['EMP-ADM-001', 'EMP_00002']
const KEEP_AUTH_EMAILS = [
  'ahmedmedodev@gmail.com',
  'nourmandodev@gmail.com',
  'admin@bluewavetech.io',
]

interface SummaryEntry {
  step: string
  op: 'DELETE' | 'UPDATE'
  affected: number
}

async function getSchemaTriggerTables(client: Client, schema: 'public'): Promise<string[]> {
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
  )
  return res.rows.map((r) => r.table_name)
}

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL
  if (!connectionString) {
    throw new Error('Missing DATABASE_URL or DIRECT_URL in environment.')
  }

  const client = new Client({ connectionString })
  await client.connect()

  const summary: SummaryEntry[] = []

  try {
    // 1. Pre-flight anchor verification
    const termRows = await client.query<{ id: string; terminal_code: string }>(
      'SELECT id::text AS id, terminal_code FROM public.pos_terminals ORDER BY terminal_code',
    )
    const keepTerminals = termRows.rows.filter((r) =>
      KEEP_TERMINAL_CODES.includes(r.terminal_code),
    )
    if (keepTerminals.length !== KEEP_TERMINAL_CODES.length) {
      throw new Error(
        `Missing one or more kept terminals (${KEEP_TERMINAL_CODES.join(', ')}). Found: ${keepTerminals.map((t) => t.terminal_code).join(', ')}`,
      )
    }
    const keepTerminalIds = keepTerminals.map((r) => r.id)
    const dropTerminals = termRows.rows.filter(
      (r) => !KEEP_TERMINAL_CODES.includes(r.terminal_code),
    )
    const dropTerminalIds = dropTerminals.map((r) => r.id)

    const empRows = await client.query<{
      id: string
      employee_number: string
      email: string
      auth_user_id: string | null
    }>(
      'SELECT id::text AS id, employee_number, email, auth_user_id::text AS auth_user_id FROM public.employees ORDER BY id',
    )
    const keepEmployees = empRows.rows.filter((r) =>
      KEEP_EMPLOYEE_NUMBERS.includes(r.employee_number),
    )
    if (keepEmployees.length !== KEEP_EMPLOYEE_NUMBERS.length) {
      throw new Error(
        `Missing one or more kept employees (${KEEP_EMPLOYEE_NUMBERS.join(', ')}). Found: ${keepEmployees.map((e) => e.employee_number).join(', ')}`,
      )
    }
    const adminEmp = keepEmployees.find((e) => e.employee_number === 'EMP-ADM-001')
    if (!adminEmp) {
      throw new Error('Could not resolve EMP-ADM-001 anchor employee.')
    }
    const adminEmpId = adminEmp.id
    const keepEmpIds = keepEmployees.map((e) => e.id)
    const dropEmployees = empRows.rows.filter(
      (r) => !KEEP_EMPLOYEE_NUMBERS.includes(r.employee_number),
    )

    // Collect auth_user_ids strictly belonging to dropped employees whose email is not preserved
    const dropAuthCandidateIds = dropEmployees
      .map((e) => e.auth_user_id)
      .filter((id): id is string => Boolean(id))

    const authUsersToDeleteRes =
      dropAuthCandidateIds.length > 0
        ? await client.query<{ id: string; email: string }>(
            `SELECT id::text AS id, email
             FROM auth.users
             WHERE id = ANY($1::uuid[])
               AND COALESCE(email, '') <> ALL($2::text[])`,
            [dropAuthCandidateIds, KEEP_AUTH_EMAILS],
          )
        : { rows: [] }
    const removeAuthUserIds = authUsersToDeleteRes.rows.map((u) => u.id)

    console.log(`Mode: ${isDryRun ? 'DRY RUN (will ROLLBACK)' : 'LIVE EXECUTION (will COMMIT)'}`)
    console.log(
      `Kept terminals (${keepTerminals.length}):`,
      keepTerminals.map((t) => `${t.terminal_code} (${t.id})`).join(', '),
    )
    console.log(
      `Dropping terminals (${dropTerminals.length}):`,
      dropTerminals.map((t) => t.terminal_code).join(', ') || 'none',
    )
    console.log(
      `Kept employees (${keepEmployees.length}):`,
      keepEmployees.map((e) => `${e.employee_number} (id=${e.id})`).join(', '),
    )
    console.log(`Dropping employees: ${dropEmployees.length}`)
    console.log(
      `Dropping auth.users (${authUsersToDeleteRes.rows.length}):`,
      authUsersToDeleteRes.rows.map((u) => u.email).join(', ') || 'none',
    )

    // Begin single transaction
    await client.query('BEGIN')

    const triggerTables = await getSchemaTriggerTables(client, 'public')
    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" DISABLE TRIGGER USER`)
    }

    const runStep = async (
      step: string,
      op: 'DELETE' | 'UPDATE',
      sql: string,
      params?: unknown[],
    ) => {
      const res = await client.query(sql, params)
      summary.push({ step, op, affected: res.rowCount ?? 0 })
    }

    // =========================================================================
    // PART A: Hard-delete non-kept POS terminals & their dependent test records
    // =========================================================================
    if (dropTerminalIds.length > 0) {
      const dropInvoicesRes = await client.query<{ id: string }>(
        'SELECT id::text AS id FROM public.sales_invoices WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      const dropInvoiceIds = dropInvoicesRes.rows.map((r) => r.id)

      const dropRegSessRes = await client.query<{ id: string }>(
        'SELECT id::text AS id FROM public.pos_register_sessions WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      const dropRegSessIds = dropRegSessRes.rows.map((r) => r.id)

      await runStep(
        'pos_suspended_cart_lines (dropped terminals)',
        'DELETE',
        `DELETE FROM public.pos_suspended_cart_lines
         WHERE suspended_cart_id IN (
           SELECT id FROM public.pos_suspended_carts WHERE pos_terminal_id::text = ANY($1::text[])
         )`,
        [dropTerminalIds],
      )
      await runStep(
        'pos_suspended_carts (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_suspended_carts WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )

      if (dropRegSessIds.length > 0) {
        await runStep(
          'pos_session_cash_movements (dropped register sessions)',
          'DELETE',
          'DELETE FROM public.pos_session_cash_movements WHERE register_session_id = ANY($1::bigint[])',
          [dropRegSessIds],
        )
      }

      await runStep(
        'pos_action_approvals (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_action_approvals WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_employee_shifts (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_employee_shifts WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_offline_operations (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_offline_operations WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )

      if (dropInvoiceIds.length > 0) {
        const dropReturnsRes = await client.query<{ id: string }>(
          'SELECT id::text AS id FROM public.sales_returns WHERE original_sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        const dropReturnIds = dropReturnsRes.rows.map((r) => r.id)

        const dropRefundsRes = await client.query<{ id: string }>(
          `SELECT id::text AS id FROM public.refund_requests
           WHERE sales_invoice_id = ANY($1::bigint[])
              OR replacement_invoice_id = ANY($1::bigint[])
              OR ($2::bigint[] IS NOT NULL AND cardinality($2::bigint[]) > 0 AND sales_return_id = ANY($2::bigint[]))`,
          [dropInvoiceIds, dropReturnIds],
        )
        const dropRefundIds = dropRefundsRes.rows.map((r) => r.id)

        if (dropRefundIds.length > 0) {
          await runStep(
            'refund_payment_attempts (dropped invoices)',
            'DELETE',
            `DELETE FROM public.refund_payment_attempts
             WHERE refund_payment_id IN (SELECT id FROM public.refund_payments WHERE refund_request_id = ANY($1::bigint[]))`,
            [dropRefundIds],
          )
          await runStep(
            'refund_payments (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_payments WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_transactions (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_transactions WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_item_dispositions (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_item_dispositions WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_inspections (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_inspections WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_approvals (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_approvals WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_status_history (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_status_history WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_items (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_items WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'customer_credits (dropped invoices)',
            'DELETE',
            'DELETE FROM public.customer_credits WHERE refund_request_id = ANY($1::bigint[])',
            [dropRefundIds],
          )
          await runStep(
            'refund_requests (dropped invoices)',
            'DELETE',
            'DELETE FROM public.refund_requests WHERE id = ANY($1::bigint[])',
            [dropRefundIds],
          )
        }

        await runStep(
          'promotion_return_adjustments (dropped invoices/returns)',
          'DELETE',
          `DELETE FROM public.promotion_return_adjustments
           WHERE promotion_application_id IN (
             SELECT id FROM public.promotion_applications WHERE sales_invoice_id = ANY($1::bigint[])
           )
           OR ($2::bigint[] IS NOT NULL AND cardinality($2::bigint[]) > 0 AND sales_return_id = ANY($2::bigint[]))`,
          [dropInvoiceIds, dropReturnIds],
        )

        if (dropReturnIds.length > 0) {
          await runStep(
            'sales_exchanges (dropped returns)',
            'DELETE',
            'DELETE FROM public.sales_exchanges WHERE sales_return_id = ANY($1::bigint[]) OR replacement_invoice_id = ANY($2::bigint[])',
            [dropReturnIds, dropInvoiceIds],
          )
          await runStep(
            'sales_return_inspections (dropped returns)',
            'DELETE',
            'DELETE FROM public.sales_return_inspections WHERE sales_return_id = ANY($1::bigint[])',
            [dropReturnIds],
          )
          await runStep(
            'sales_return_lines (dropped returns)',
            'DELETE',
            'DELETE FROM public.sales_return_lines WHERE sales_return_id = ANY($1::bigint[])',
            [dropReturnIds],
          )
          await runStep(
            'sales_returns (dropped invoices)',
            'DELETE',
            'DELETE FROM public.sales_returns WHERE id = ANY($1::bigint[])',
            [dropReturnIds],
          )
        }

        await runStep(
          'promotion_application_lines (dropped invoices)',
          'DELETE',
          `DELETE FROM public.promotion_application_lines
           WHERE promotion_application_id IN (
             SELECT id FROM public.promotion_applications WHERE sales_invoice_id = ANY($1::bigint[])
           )`,
          [dropInvoiceIds],
        )
        await runStep(
          'promotion_applications (dropped invoices)',
          'DELETE',
          'DELETE FROM public.promotion_applications WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'coupon_redemptions (dropped invoices)',
          'DELETE',
          'DELETE FROM public.coupon_redemptions WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'coupon_reservations (dropped invoices)',
          'DELETE',
          'DELETE FROM public.coupon_reservations WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'price_change_audit_logs (dropped invoices)',
          'DELETE',
          'DELETE FROM public.price_change_audit_logs WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'pos_offline_operations (synced dropped invoices)',
          'DELETE',
          'DELETE FROM public.pos_offline_operations WHERE synced_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'payment_allocations (dropped invoices)',
          'DELETE',
          'DELETE FROM public.payment_allocations WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'sales_invoice_allocations (dropped invoices)',
          'DELETE',
          'DELETE FROM public.sales_invoice_allocations WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'sales_invoice_lines (dropped invoices)',
          'DELETE',
          'DELETE FROM public.sales_invoice_lines WHERE sales_invoice_id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
        await runStep(
          'sales_invoices (dropped terminals)',
          'DELETE',
          'DELETE FROM public.sales_invoices WHERE id = ANY($1::bigint[])',
          [dropInvoiceIds],
        )
      }

      await runStep(
        'pos_sessions (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_sessions WHERE terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_register_sessions (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_register_sessions WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_terminal_printers (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_terminal_printers WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_devices (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_devices WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_terminal_employees (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_terminal_employees WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_terminal_payment_methods (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_terminal_payment_methods WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_terminal_registers (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_terminal_registers WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_terminal_warehouses (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_terminal_warehouses WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_settings (dropped terminals)',
        'DELETE',
        'DELETE FROM public.pos_settings WHERE pos_terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'document_sequences (dropped terminals)',
        'DELETE',
        'DELETE FROM public.document_sequences WHERE terminal_id::text = ANY($1::text[])',
        [dropTerminalIds],
      )
      await runStep(
        'pos_terminals (non-kept)',
        'DELETE',
        'DELETE FROM public.pos_terminals WHERE id::text <> ALL($1::text[])',
        [keepTerminalIds],
      )
    }

    // =========================================================================
    // PART B: Hard-delete non-kept employees & preserve operational records
    // =========================================================================
    await runStep(
      'user_permission_overrides (dropped employees)',
      'DELETE',
      'DELETE FROM public.user_permission_overrides WHERE employee_id <> ALL($1::bigint[])',
      [keepEmpIds],
    )
    await runStep(
      'assignment_scopes (dropped employees)',
      'DELETE',
      `DELETE FROM public.assignment_scopes
       WHERE assignment_id IN (
         SELECT id FROM public.employee_role_assignments WHERE employee_id <> ALL($1::bigint[])
       )`,
      [keepEmpIds],
    )
    await runStep(
      'employee_role_assignments (dropped employees)',
      'DELETE',
      'DELETE FROM public.employee_role_assignments WHERE employee_id <> ALL($1::bigint[])',
      [keepEmpIds],
    )
    await runStep(
      'employee_pos_credentials (dropped employees)',
      'DELETE',
      'DELETE FROM public.employee_pos_credentials WHERE employee_id <> ALL($1::bigint[])',
      [keepEmpIds],
    )
    await runStep(
      'pos_terminal_employees (dropped employees)',
      'DELETE',
      'DELETE FROM public.pos_terminal_employees WHERE employee_id <> ALL($1::bigint[])',
      [keepEmpIds],
    )
    await runStep(
      'app_notifications (dropped employees)',
      'DELETE',
      'DELETE FROM public.app_notifications WHERE recipient_employee_id <> ALL($1::bigint[])',
      [keepEmpIds],
    )

    // Dynamically resolve ALL remaining public FK columns referencing public.employees(id)
    const empFkRes = await client.query<{
      table_name: string
      column_name: string
      is_nullable: 'YES' | 'NO'
    }>(`
      SELECT tc.table_name, kcu.column_name, col.is_nullable
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      JOIN information_schema.columns col
        ON col.table_schema = tc.table_schema
       AND col.table_name = tc.table_name
       AND col.column_name = kcu.column_name
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'public'
        AND ccu.table_name = 'employees'
      ORDER BY tc.table_name, kcu.column_name
    `)

    for (const fk of empFkRes.rows) {
      const countRes = await client.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
         FROM public."${fk.table_name}"
         WHERE "${fk.column_name}" IS NOT NULL
           AND "${fk.column_name}" <> ALL($1::bigint[])`,
        [keepEmpIds],
      )
      if (countRes.rows[0].cnt === 0) continue

      if (fk.is_nullable === 'YES') {
        await runStep(
          `${fk.table_name}.${fk.column_name} -> NULL`,
          'UPDATE',
          `UPDATE public."${fk.table_name}"
           SET "${fk.column_name}" = NULL
           WHERE "${fk.column_name}" IS NOT NULL
             AND "${fk.column_name}" <> ALL($1::bigint[])`,
          [keepEmpIds],
        )
      } else {
        await runStep(
          `${fk.table_name}.${fk.column_name} -> EMP-ADM-001`,
          'UPDATE',
          `UPDATE public."${fk.table_name}"
           SET "${fk.column_name}" = $1::bigint
           WHERE "${fk.column_name}" <> ALL($2::bigint[])`,
          [adminEmpId, keepEmpIds],
        )
      }
    }

    await runStep(
      'employees (non-kept)',
      'DELETE',
      'DELETE FROM public.employees WHERE id <> ALL($1::bigint[])',
      [keepEmpIds],
    )

    if (removeAuthUserIds.length > 0) {
      await runStep(
        'auth.users (bluewavetechapps@gmail.com)',
        'DELETE',
        `DELETE FROM auth.users
         WHERE id = ANY($1::uuid[])
           AND COALESCE(email, '') <> ALL($2::text[])`,
        [removeAuthUserIds, KEEP_AUTH_EMAILS],
      )
    }

    for (const tbl of triggerTables) {
      await client.query(`ALTER TABLE public."${tbl}" ENABLE TRIGGER USER`)
    }

    // Inspect post-cleanup state inside transaction before commit/rollback
    const remainingTerminals = await client.query(
      'SELECT terminal_code, status FROM public.pos_terminals ORDER BY terminal_code',
    )
    const remainingOpenSessions = await client.query(
      `SELECT s.id, t.terminal_code, s.status
       FROM public.pos_sessions s
       JOIN public.pos_terminals t ON t.id = s.terminal_id
       WHERE s.status = 'OPEN'
       ORDER BY s.id`,
    )
    const remainingEmps = await client.query(
      'SELECT id, employee_number, email, status FROM public.employees ORDER BY id',
    )
    const remainingAuth = await client.query(
      'SELECT id, email FROM auth.users ORDER BY email',
    )

    if (isDryRun) {
      await client.query('ROLLBACK')
      console.log('\n[DRY RUN] Transaction rolled back cleanly with 0 FK/trigger errors.')
    } else {
      await client.query('COMMIT')
      console.log('\n[COMMITTED] Cleanup transaction committed successfully.')
    }

    console.log('\n=== SUMMARY ===')
    console.table(summary.filter((s) => s.affected > 0))
    console.log('=== POST-CLEANUP TERMINALS ===')
    console.table(remainingTerminals.rows)
    console.log('=== POST-CLEANUP OPEN POS SESSIONS ===')
    console.table(remainingOpenSessions.rows)
    console.log('=== POST-CLEANUP EMPLOYEES ===')
    console.table(remainingEmps.rows)
    console.log('=== POST-CLEANUP AUTH USERS ===')
    console.table(remainingAuth.rows)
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
