import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL or DIRECT_URL must be configured.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('BEGIN');

    // 1. Verify Sales Order #203 is SO-B1537-2026-000001
    const soRes = await client.query(
      `SELECT id, order_number, status, fulfillment_status, payment_status
       FROM public.sales_orders
       WHERE id = 203 AND order_number = 'SO-B1537-2026-000001'
       FOR UPDATE`
    );
    if (soRes.rowCount !== 1) {
      throw new Error('Expected Sales Order #203 (SO-B1537-2026-000001) was not found.');
    }

    const beforeLines = await client.query(
      `SELECT id, inventory_item_id, ordered_quantity, reserved_quantity, fulfilled_quantity, invoiced_quantity
       FROM public.sales_order_lines
       WHERE sales_order_id = 203
       ORDER BY id`
    );
    const beforeFuls = await client.query(
      `SELECT id, fulfillment_number, warehouse_id, status
       FROM public.fulfillments
       WHERE sales_order_id = 203
       ORDER BY id`
    );
    console.log('BEFORE SO LINES:', JSON.stringify(beforeLines.rows));
    console.log('BEFORE FULFILLMENTS:', JSON.stringify(beforeFuls.rows));

    // 2. Backfill invoiced_quantity = 5.0000 on line #311 (Coffee small size, already invoiced on INV-B1537-2026-000001)
    await client.query(
      `UPDATE public.sales_order_lines
       SET invoiced_quantity = 5.0000
       WHERE id = 311 AND sales_order_id = 203 AND inventory_item_id = 451`
    );

    // 3. Idempotently insert missing sales_invoice_allocations row linking INV #281 line #233 -> SO line #311
    const existingAlloc = await client.query(
      `SELECT id FROM public.sales_invoice_allocations
       WHERE sales_invoice_id = 281 AND sales_order_line_id = 311`
    );
    if (existingAlloc.rowCount === 0) {
      await client.query(
        `INSERT INTO public.sales_invoice_allocations (
           company_id,
           sales_invoice_id,
           sales_invoice_line_id,
           sales_order_id,
           sales_order_line_id,
           sales_fulfillment_id,
           allocated_quantity,
           unit_price_snapshot,
           line_total_snapshot
         )
         VALUES (1, 281, 233, 203, 311, NULL, 5.0000, 120.0000, 684.0000)`
      );
    }

    // 4. Cancel duplicate/stale fulfillments FUL-000002 (id=5) and FUL-000003 (id=6)
    await client.query(
      `UPDATE public.fulfillments
       SET status = 'CANCELLED',
           cancelled_at = COALESCE(cancelled_at, now()),
           cancellation_reason = COALESCE(cancellation_reason, 'Data repair: removed duplicate/stale fulfillment allocation'),
           updated_at = now()
       WHERE id IN (5, 6)
         AND sales_order_id = 203
         AND status <> 'CANCELLED'`
    );

    await client.query(
      `UPDATE public.fulfillment_line_items
       SET reserved_quantity = 0.0000,
           cancelled_quantity = GREATEST(0, requested_quantity - issued_quantity),
           stock_reservation_id = NULL,
           updated_at = now()
       WHERE fulfillment_id IN (5, 6)`
    );

    // 5. Assert post-repair invariants before COMMIT
    const activeFuls = await client.query(
      `SELECT id, fulfillment_number, status
       FROM public.fulfillments
       WHERE sales_order_id = 203 AND status <> 'CANCELLED'`
    );
    if (activeFuls.rowCount !== 1 || activeFuls.rows[0].id !== '7') {
      throw new Error(
        `Invariant failed: expected exactly 1 active fulfillment (id=7), got ${JSON.stringify(activeFuls.rows)}`
      );
    }

    const ful7Lines = await client.query(
      `SELECT id, sales_order_line_id, requested_quantity, reserved_quantity, stock_reservation_id
       FROM public.fulfillment_line_items
       WHERE fulfillment_id = 7`
    );
    if (
      ful7Lines.rowCount !== 1 ||
      ful7Lines.rows[0].sales_order_line_id !== '312' ||
      Number(ful7Lines.rows[0].requested_quantity) !== 5 ||
      Number(ful7Lines.rows[0].reserved_quantity) !== 5 ||
      ful7Lines.rows[0].stock_reservation_id !== '1046'
    ) {
      throw new Error(
        `Invariant failed on fulfillment #7 line items: ${JSON.stringify(ful7Lines.rows)}`
      );
    }

    const res1046 = await client.query(
      `SELECT id, status FROM public.stock_reservations WHERE id = 1046`
    );
    if (res1046.rowCount !== 1 || res1046.rows[0].status !== 'PARTIALLY_FULFILLED') {
      throw new Error(
        `Invariant failed on stock_reservation #1046: ${JSON.stringify(res1046.rows)}`
      );
    }

    const sb3314 = await client.query(
      `SELECT id, quantity_reserved FROM public.stock_balances WHERE id = 3314`
    );
    if (sb3314.rowCount !== 1 || Number(sb3314.rows[0].quantity_reserved) !== 5) {
      throw new Error(
        `Invariant failed on stock_balance #3314: ${JSON.stringify(sb3314.rows)}`
      );
    }

    const afterLines = await client.query(
      `SELECT id, inventory_item_id, ordered_quantity, reserved_quantity, fulfilled_quantity, invoiced_quantity
       FROM public.sales_order_lines
       WHERE sales_order_id = 203
       ORDER BY id`
    );
    const afterFuls = await client.query(
      `SELECT id, fulfillment_number, warehouse_id, status
       FROM public.fulfillments
       WHERE sales_order_id = 203
       ORDER BY id`
    );

    await client.query('COMMIT');
    console.log('AFTER SO LINES:', JSON.stringify(afterLines.rows));
    console.log('AFTER FULFILLMENTS:', JSON.stringify(afterFuls.rows));
    console.log('Repair completed and committed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Repair rolled back due to error:', err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
