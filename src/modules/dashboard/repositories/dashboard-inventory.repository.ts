/**
 * PostgreSQL CTE Repository for all 13 Inventory Dashboard Endpoints
 * Feature: 021-company-dashboard-api (T031)
 * @module modules/dashboard/repositories/dashboard-inventory.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { resolveSortColumn } from '../schemas/dashboard-filters.schema'
import type {
  DashboardRequestContext,
  InventoryBalanceRowDTO,
  InventoryIntegrityIssueDTO,
} from '../types/dashboard.types'
import {
  buildDateRangeSql,
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'

export class DashboardInventoryRepository {
  async getSummary(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const whScopeSr = buildWarehouseScopeSql('srl.warehouse_id', 'w.branch_id', ctx)

    const [balRows, incomingRows, reservedRows, anomalyRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          sku_warehouse_count: bigint
          total_on_hand: string
          available_quantity: string
          reserved_quantity: string
          damaged_quantity: string
          quarantined_quantity: string
          expired_quantity: string
          blocked_quantity: string
          low_stock_count: bigint
          out_of_stock_count: bigint
          total_valuation: string
          unvalued_quantity: string
        }>
      >(Prisma.sql`
        WITH item_wh AS (
          SELECT
            sb.inventory_item_id,
            sb.warehouse_id,
            SUM(sb.quantity_on_hand) AS on_hand,
            SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END) AS avail_qty,
            SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN sb.quantity_reserved ELSE 0 END) AS reserved_qty,
            SUM(CASE WHEN sb.stock_status = 'DAMAGED' THEN sb.quantity_on_hand ELSE 0 END) AS damaged_qty,
            SUM(CASE WHEN sb.stock_status = 'QUARANTINED' THEN sb.quantity_on_hand ELSE 0 END) AS quarantined_qty,
            SUM(CASE WHEN sb.stock_status = 'EXPIRED' THEN sb.quantity_on_hand ELSE 0 END) AS expired_qty,
            SUM(CASE WHEN sb.stock_status = 'BLOCKED' THEN sb.quantity_on_hand ELSE 0 END) AS blocked_qty
          FROM stock_balances sb
          JOIN warehouses w ON w.id = sb.warehouse_id
          WHERE sb.company_id = ${companyId}
            AND ${excludeVirtualTransitSql('w')}
            AND ${whScopeSb}
          GROUP BY sb.inventory_item_id, sb.warehouse_id
        ),
        latest_cost AS (
          SELECT DISTINCT ON (ile.inventory_item_id)
            ile.inventory_item_id,
            ile.unit_cost
          FROM inventory_ledger_entries ile
          WHERE ile.company_id = ${companyId}
            AND ile.unit_cost IS NOT NULL
          ORDER BY ile.inventory_item_id, ile.transaction_date DESC, ile.id DESC
        ),
        enriched AS (
          SELECT
            iw.*,
            COALESCE(wh_pol.reorder_point, co_pol.reorder_point, 0) AS threshold,
            lc.unit_cost
          FROM item_wh iw
          LEFT JOIN inventory_reorder_policies wh_pol
            ON wh_pol.company_id = ${companyId}
            AND wh_pol.inventory_item_id = iw.inventory_item_id
            AND wh_pol.warehouse_id = iw.warehouse_id
            AND wh_pol.is_active = TRUE
          LEFT JOIN inventory_reorder_policies co_pol
            ON co_pol.company_id = ${companyId}
            AND co_pol.inventory_item_id = iw.inventory_item_id
            AND co_pol.warehouse_id IS NULL
            AND co_pol.is_active = TRUE
          LEFT JOIN latest_cost lc ON lc.inventory_item_id = iw.inventory_item_id
        )
        SELECT
          COUNT(*)::bigint AS sku_warehouse_count,
          COALESCE(SUM(on_hand), 0)::text AS total_on_hand,
          COALESCE(SUM(avail_qty), 0)::text AS available_quantity,
          COALESCE(SUM(reserved_qty), 0)::text AS reserved_quantity,
          COALESCE(SUM(damaged_qty), 0)::text AS damaged_quantity,
          COALESCE(SUM(quarantined_qty), 0)::text AS quarantined_quantity,
          COALESCE(SUM(expired_qty), 0)::text AS expired_quantity,
          COALESCE(SUM(blocked_qty), 0)::text AS blocked_quantity,
          COUNT(*) FILTER (WHERE avail_qty > 0 AND threshold > 0 AND avail_qty <= threshold)::bigint AS low_stock_count,
          COUNT(*) FILTER (WHERE avail_qty <= 0)::bigint AS out_of_stock_count,
          COALESCE(SUM(CASE WHEN unit_cost IS NOT NULL THEN GREATEST(0, on_hand) * unit_cost ELSE 0 END), 0)::text AS total_valuation,
          COALESCE(SUM(CASE WHEN unit_cost IS NULL AND on_hand > 0 THEN on_hand ELSE 0 END), 0)::text AS unvalued_quantity
        FROM enriched
      `),

      prisma.$queryRaw<Array<{ incoming_qty: string; po_count: bigint }>>(Prisma.sql`
        SELECT
          COALESCE(SUM(GREATEST(0, pol.remaining_base_quantity)), 0)::text AS incoming_qty,
          COUNT(DISTINCT po.id)::bigint AS po_count
        FROM purchase_order_lines pol
        JOIN purchase_orders po ON po.id = pol.purchase_order_id
        JOIN warehouses w ON w.id = po.warehouse_id
        WHERE po.company_id = ${companyId}
          AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
          AND pol.remaining_base_quantity > 0
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopePo}
      `),

      prisma.$queryRaw<Array<{ active_reservations: bigint }>>(Prisma.sql`
        SELECT COUNT(DISTINCT sr.id)::bigint AS active_reservations
        FROM stock_reservations sr
        JOIN stock_reservation_lines srl ON srl.reservation_id = sr.id
        JOIN warehouses w ON w.id = srl.warehouse_id
        WHERE sr.company_id = ${companyId}
          AND sr.status IN ('ACTIVE', 'PARTIALLY_FULFILLED')
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSr}
      `),

      prisma.$queryRaw<Array<{ negative_balance_rows: bigint }>>(Prisma.sql`
        SELECT COUNT(*)::bigint AS negative_balance_rows
        FROM stock_balances sb
        JOIN warehouses w ON w.id = sb.warehouse_id
        WHERE sb.company_id = ${companyId}
          AND (sb.quantity_on_hand < 0 OR sb.is_negative_override = TRUE)
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSb}
      `),
    ])

    const b = balRows[0]
    return {
      sku_warehouse_count: Number(b?.sku_warehouse_count ?? 0),
      total_on_hand: b?.total_on_hand ?? '0',
      available_quantity: b?.available_quantity ?? '0',
      reserved_quantity: b?.reserved_quantity ?? '0',
      damaged_quantity: b?.damaged_quantity ?? '0',
      quarantined_quantity: b?.quarantined_quantity ?? '0',
      expired_quantity: b?.expired_quantity ?? '0',
      blocked_quantity: b?.blocked_quantity ?? '0',
      low_stock_count: Number(b?.low_stock_count ?? 0),
      out_of_stock_count: Number(b?.out_of_stock_count ?? 0),
      total_valuation: b?.total_valuation ?? '0',
      unvalued_quantity: b?.unvalued_quantity ?? '0',
      incoming_quantity: incomingRows[0]?.incoming_qty ?? '0',
      incoming_po_count: Number(incomingRows[0]?.po_count ?? 0),
      active_reservations: Number(reservedRows[0]?.active_reservations ?? 0),
      negative_balance_rows: Number(anomalyRows[0]?.negative_balance_rows ?? 0),
    }
  }

  private buildSearchCondition(search: string | null): Prisma.Sql {
    if (!search) return Prisma.sql`1 = 1`
    const pattern = `%${search}%`
    return Prisma.sql`(ii.inventory_code ILIKE ${pattern} OR pv.sku ILIKE ${pattern} OR p.name ILIKE ${pattern} OR w.name ILIKE ${pattern})`
  }

  async getBalances(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'VALUATION',
  ): Promise<{ rows: InventoryBalanceRowDTO[]; total: number; unvaluedTotalQuantity: string }> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const searchCond = this.buildSearchCondition(ctx.requestedFilters.search)

    const sortCol = resolveSortColumn(
      ctx.requestedFilters.sortBy,
      {
        product_name: 'product_name',
        sku: 'sku',
        warehouse_name: 'warehouse_name',
        on_hand_quantity: 'on_hand_quantity',
        available_quantity: 'available_quantity',
        reserved_quantity: 'reserved_quantity',
        valuation_amount: 'valuation_amount',
      },
      mode === 'LOW_STOCK' || mode === 'OUT_OF_STOCK'
        ? 'available_quantity'
        : 'product_name',
    )
    const sortDir = ctx.requestedFilters.sortOrder === 'asc' ? 'ASC' : 'DESC'
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const filterClause =
      mode === 'LOW_STOCK'
        ? Prisma.sql`WHERE avail_qty > 0 AND threshold > 0 AND avail_qty <= threshold`
        : mode === 'OUT_OF_STOCK'
          ? Prisma.sql`WHERE avail_qty <= 0`
          : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        inventory_item_id: bigint
        inventory_code: string
        product_id: bigint
        product_name: string
        sku: string
        warehouse_id: bigint
        warehouse_name: string
        branch_id: bigint
        on_hand_quantity: string
        available_quantity: string
        reserved_quantity: string
        damaged_quantity: string
        quarantined_quantity: string
        expired_quantity: string
        blocked_quantity: string
        effective_reorder_point: string
        reorder_policy_source: 'WAREHOUSE_OVERRIDE' | 'COMPANY_DEFAULT' | 'UNCONFIGURED'
        unit_cost: string | null
        valuation_amount: string | null
        unvalued_sum: string
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH item_wh AS (
        SELECT
          sb.inventory_item_id,
          ii.inventory_code,
          p.id AS product_id,
          p.name AS product_name,
          pv.sku,
          sb.warehouse_id,
          w.name AS warehouse_name,
          w.branch_id,
          SUM(sb.quantity_on_hand) AS on_hand,
          SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END) AS avail_qty,
          SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN sb.quantity_reserved ELSE 0 END) AS reserved_qty,
          SUM(CASE WHEN sb.stock_status = 'DAMAGED' THEN sb.quantity_on_hand ELSE 0 END) AS damaged_qty,
          SUM(CASE WHEN sb.stock_status = 'QUARANTINED' THEN sb.quantity_on_hand ELSE 0 END) AS quarantined_qty,
          SUM(CASE WHEN sb.stock_status = 'EXPIRED' THEN sb.quantity_on_hand ELSE 0 END) AS expired_qty,
          SUM(CASE WHEN sb.stock_status = 'BLOCKED' THEN sb.quantity_on_hand ELSE 0 END) AS blocked_qty
        FROM stock_balances sb
        JOIN warehouses w ON w.id = sb.warehouse_id
        JOIN inventory_items ii ON ii.id = sb.inventory_item_id
        JOIN product_variants pv ON pv.id = ii.product_variant_id
        JOIN products p ON p.id = pv.product_id
        WHERE sb.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSb}
          AND ${searchCond}
        GROUP BY sb.inventory_item_id, ii.inventory_code, p.id, p.name, pv.sku, sb.warehouse_id, w.name, w.branch_id
      ),
      latest_cost AS (
        SELECT DISTINCT ON (ile.inventory_item_id)
          ile.inventory_item_id,
          ile.unit_cost
        FROM inventory_ledger_entries ile
        WHERE ile.company_id = ${companyId}
          AND ile.unit_cost IS NOT NULL
        ORDER BY ile.inventory_item_id, ile.transaction_date DESC, ile.id DESC
      ),
      enriched AS (
        SELECT
          iw.inventory_item_id,
          iw.inventory_code,
          iw.product_id,
          iw.product_name,
          iw.sku,
          iw.warehouse_id,
          iw.warehouse_name,
          iw.branch_id,
          iw.on_hand,
          iw.avail_qty,
          iw.reserved_qty,
          iw.damaged_qty,
          iw.quarantined_qty,
          iw.expired_qty,
          iw.blocked_qty,
          COALESCE(wh_pol.reorder_point, co_pol.reorder_point, 0) AS threshold,
          CASE
            WHEN wh_pol.id IS NOT NULL THEN 'WAREHOUSE_OVERRIDE'
            WHEN co_pol.id IS NOT NULL THEN 'COMPANY_DEFAULT'
            ELSE 'UNCONFIGURED'
          END AS reorder_policy_source,
          lc.unit_cost
        FROM item_wh iw
        LEFT JOIN inventory_reorder_policies wh_pol
          ON wh_pol.company_id = ${companyId}
          AND wh_pol.inventory_item_id = iw.inventory_item_id
          AND wh_pol.warehouse_id = iw.warehouse_id
          AND wh_pol.is_active = TRUE
        LEFT JOIN inventory_reorder_policies co_pol
          ON co_pol.company_id = ${companyId}
          AND co_pol.inventory_item_id = iw.inventory_item_id
          AND co_pol.warehouse_id IS NULL
          AND co_pol.is_active = TRUE
        LEFT JOIN latest_cost lc ON lc.inventory_item_id = iw.inventory_item_id
      ),
      filtered AS (
        SELECT
          inventory_item_id,
          inventory_code,
          product_id,
          product_name,
          sku,
          warehouse_id,
          warehouse_name,
          branch_id,
          on_hand::text AS on_hand_quantity,
          avail_qty::text AS available_quantity,
          reserved_qty::text AS reserved_quantity,
          damaged_qty::text AS damaged_quantity,
          quarantined_qty::text AS quarantined_quantity,
          expired_qty::text AS expired_quantity,
          blocked_qty::text AS blocked_quantity,
          threshold::text AS effective_reorder_point,
          reorder_policy_source,
          unit_cost::text AS unit_cost,
          CASE WHEN unit_cost IS NOT NULL THEN (GREATEST(0, on_hand) * unit_cost)::text ELSE NULL END AS valuation_amount,
          avail_qty,
          on_hand,
          unit_cost AS raw_unit_cost
        FROM enriched
        ${filterClause}
      ),
      counted AS (
        SELECT
          *,
          COALESCE(SUM(CASE WHEN raw_unit_cost IS NULL AND on_hand > 0 THEN on_hand ELSE 0 END) OVER(), 0)::text AS unvalued_sum,
          COUNT(*) OVER()::bigint AS total_count
        FROM filtered
      )
      SELECT *
      FROM counted
      ORDER BY ${Prisma.raw(sortCol)} ${Prisma.raw(sortDir)} NULLS LAST, inventory_item_id ASC
      LIMIT ${limit} OFFSET ${offset}
    `)

    const total = Number(rows[0]?.total_count ?? 0)
    const unvaluedTotalQuantity = rows[0]?.unvalued_sum ?? '0'
    return {
      total,
      unvaluedTotalQuantity,
      rows: rows.map((r) => ({
        inventory_item_id: r.inventory_item_id.toString(),
        inventory_code: r.inventory_code,
        product_id: r.product_id.toString(),
        product_name: r.product_name,
        sku: r.sku,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        branch_id: r.branch_id.toString(),
        on_hand_quantity: r.on_hand_quantity,
        available_quantity: r.available_quantity,
        reserved_quantity: r.reserved_quantity,
        damaged_quantity: r.damaged_quantity,
        quarantined_quantity: r.quarantined_quantity,
        expired_quantity: r.expired_quantity,
        blocked_quantity: r.blocked_quantity,
        effective_reorder_point: r.effective_reorder_point,
        reorder_policy_source: r.reorder_policy_source,
        unit_cost: r.unit_cost,
        valuation_amount: r.valuation_amount,
      })),
    }
  }

  async getIncomingStock(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopePo = buildWarehouseScopeSql('po.warehouse_id', 'po.branch_id', ctx)
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (po.po_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR s.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        po_id: bigint
        po_number: string
        po_status: string
        expected_delivery_date: Date | null
        supplier_id: bigint
        supplier_name: string
        warehouse_id: bigint
        warehouse_name: string
        branch_id: bigint
        product_id: bigint
        product_name: string
        inventory_item_id: bigint | null
        ordered_quantity: string
        received_quantity: string
        remaining_quantity: string
        unit_price: string
        currency_code: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        po.id AS po_id,
        po.po_number,
        po.status::text AS po_status,
        po.expected_delivery_date,
        po.supplier_id,
        s.name AS supplier_name,
        po.warehouse_id,
        w.name AS warehouse_name,
        po.branch_id,
        pol.product_id,
        p.name AS product_name,
        pol.inventory_item_id,
        pol.ordered_base_quantity::text AS ordered_quantity,
        pol.received_base_quantity::text AS received_quantity,
        pol.remaining_base_quantity::text AS remaining_quantity,
        pol.unit_price::text AS unit_price,
        COALESCE(c.code, 'EGP') AS currency_code,
        COUNT(*) OVER()::bigint AS total_count
      FROM purchase_order_lines pol
      JOIN purchase_orders po ON po.id = pol.purchase_order_id
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN warehouses w ON w.id = po.warehouse_id
      JOIN products p ON p.id = pol.product_id
      LEFT JOIN currencies c ON c.id = po.currency_id
      WHERE po.company_id = ${companyId}
        AND po.status IN ('APPROVED', 'PARTIALLY_RECEIVED')
        AND pol.remaining_base_quantity > 0
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopePo}
        ${searchCond}
      ORDER BY po.expected_delivery_date ASC NULLS LAST, po.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows: rows.map((r) => ({
        po_id: r.po_id.toString(),
        po_number: r.po_number,
        po_status: r.po_status,
        expected_delivery_date: r.expected_delivery_date
          ? r.expected_delivery_date.toISOString().slice(0, 10)
          : null,
        supplier_id: r.supplier_id.toString(),
        supplier_name: r.supplier_name,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        branch_id: r.branch_id.toString(),
        product_id: r.product_id.toString(),
        product_name: r.product_name,
        inventory_item_id: r.inventory_item_id ? r.inventory_item_id.toString() : null,
        ordered_quantity: r.ordered_quantity,
        received_quantity: r.received_quantity,
        remaining_quantity: r.remaining_quantity,
        unit_price: r.unit_price,
        currency_code: r.currency_code,
      })),
    }
  }

  async getReservedStock(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSr = buildWarehouseScopeSql('srl.warehouse_id', 'w.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (sr.reservation_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR ii.inventory_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        reservation_id: bigint
        reservation_number: string
        reference_type: string
        reference_id: string | null
        status: string
        expires_at: Date
        warehouse_id: bigint
        warehouse_name: string
        inventory_item_id: bigint
        inventory_code: string
        product_name: string
        quantity_reserved: string
        quantity_fulfilled: string
        quantity_released: string
        net_reserved_quantity: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        sr.id AS reservation_id,
        sr.reservation_number,
        sr.reference_type::text AS reference_type,
        sr.reference_id,
        sr.status::text AS status,
        sr.expires_at,
        srl.warehouse_id,
        w.name AS warehouse_name,
        srl.inventory_item_id,
        ii.inventory_code,
        p.name AS product_name,
        srl.quantity_reserved::text AS quantity_reserved,
        srl.quantity_fulfilled::text AS quantity_fulfilled,
        srl.quantity_released::text AS quantity_released,
        GREATEST(0, srl.quantity_reserved - srl.quantity_fulfilled - srl.quantity_released)::text AS net_reserved_quantity,
        COUNT(*) OVER()::bigint AS total_count
      FROM stock_reservation_lines srl
      JOIN stock_reservations sr ON sr.id = srl.reservation_id
      JOIN warehouses w ON w.id = srl.warehouse_id
      JOIN inventory_items ii ON ii.id = srl.inventory_item_id
      JOIN product_variants pv ON pv.id = ii.product_variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE sr.company_id = ${companyId}
        AND sr.status IN ('ACTIVE', 'PARTIALLY_FULFILLED')
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopeSr}
        ${searchCond}
      ORDER BY sr.expires_at ASC, sr.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows: rows.map((r) => ({
        ...r,
        reservation_id: r.reservation_id.toString(),
        warehouse_id: r.warehouse_id.toString(),
        inventory_item_id: r.inventory_item_id.toString(),
        expires_at: r.expires_at.toISOString(),
        total_count: undefined,
      })),
    }
  }

  async getDamagedAndRestricted(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ii.inventory_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR COALESCE(ib.batch_number, '') ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit
    const statusFilter = ctx.requestedFilters.status
      ? Prisma.sql`AND sb.stock_status::text = ${ctx.requestedFilters.status}`
      : Prisma.sql`AND sb.stock_status IN ('DAMAGED', 'QUARANTINED', 'EXPIRED', 'BLOCKED')`

    const rows = await prisma.$queryRaw<
      Array<{
        stock_balance_id: bigint
        inventory_item_id: bigint
        inventory_code: string
        product_name: string
        warehouse_id: bigint
        warehouse_name: string
        location_code: string | null
        batch_number: string | null
        stock_status: string
        quantity_on_hand: string
        unit_cost: string | null
        valuation_amount: string | null
        updated_at: Date
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH latest_cost AS (
        SELECT DISTINCT ON (ile.inventory_item_id)
          ile.inventory_item_id,
          ile.unit_cost
        FROM inventory_ledger_entries ile
        WHERE ile.company_id = ${companyId}
          AND ile.unit_cost IS NOT NULL
        ORDER BY ile.inventory_item_id, ile.transaction_date DESC, ile.id DESC
      )
      SELECT
        sb.id AS stock_balance_id,
        sb.inventory_item_id,
        ii.inventory_code,
        p.name AS product_name,
        sb.warehouse_id,
        w.name AS warehouse_name,
        wl.location_code,
        ib.batch_number,
        sb.stock_status::text AS stock_status,
        sb.quantity_on_hand::text AS quantity_on_hand,
        lc.unit_cost::text AS unit_cost,
        CASE WHEN lc.unit_cost IS NOT NULL THEN (sb.quantity_on_hand * lc.unit_cost)::text ELSE NULL END AS valuation_amount,
        sb.updated_at,
        COUNT(*) OVER()::bigint AS total_count
      FROM stock_balances sb
      JOIN warehouses w ON w.id = sb.warehouse_id
      JOIN inventory_items ii ON ii.id = sb.inventory_item_id
      JOIN product_variants pv ON pv.id = ii.product_variant_id
      JOIN products p ON p.id = pv.product_id
      LEFT JOIN warehouse_locations wl ON wl.id = sb.location_id
      LEFT JOIN inventory_batches ib ON ib.id = sb.batch_id
      LEFT JOIN latest_cost lc ON lc.inventory_item_id = sb.inventory_item_id
      WHERE sb.company_id = ${companyId}
        AND sb.quantity_on_hand > 0
        ${statusFilter}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopeSb}
        ${searchCond}
      ORDER BY sb.updated_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows: rows.map((r) => ({
        stock_balance_id: r.stock_balance_id.toString(),
        inventory_item_id: r.inventory_item_id.toString(),
        inventory_code: r.inventory_code,
        product_name: r.product_name,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        location_code: r.location_code,
        batch_number: r.batch_number,
        stock_status: r.stock_status,
        quantity_on_hand: r.quantity_on_hand,
        unit_cost: r.unit_cost,
        valuation_amount: r.valuation_amount,
        updated_at: r.updated_at.toISOString(),
      })),
    }
  }

  async getMovements(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeIle = buildWarehouseScopeSql('ile.warehouse_id', 'w.branch_id', ctx)
    const dateFilter = buildDateRangeSql(
      'ile.transaction_date',
      ctx.requestedFilters.dateFrom,
      ctx.requestedFilters.dateTo,
    )
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (tx.transaction_number ILIKE ${`%${ctx.requestedFilters.search}%`} OR ii.inventory_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        ledger_entry_id: bigint
        transaction_number: string
        transaction_type: string
        transaction_date: Date
        inventory_item_id: bigint
        inventory_code: string
        product_name: string
        warehouse_id: bigint
        warehouse_name: string
        stock_status: string
        quantity_in: string
        quantity_out: string
        quantity_after: string
        unit_cost: string | null
        valuation_amount: string | null
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        ile.id AS ledger_entry_id,
        tx.transaction_number,
        tx.transaction_type::text AS transaction_type,
        ile.transaction_date,
        ile.inventory_item_id,
        ii.inventory_code,
        p.name AS product_name,
        ile.warehouse_id,
        w.name AS warehouse_name,
        ile.stock_status::text AS stock_status,
        ile.quantity_in::text AS quantity_in,
        ile.quantity_out::text AS quantity_out,
        ile.quantity_after::text AS quantity_after,
        ile.unit_cost::text AS unit_cost,
        CASE WHEN ile.unit_cost IS NOT NULL THEN ((ile.quantity_in + ile.quantity_out) * ile.unit_cost)::text ELSE NULL END AS valuation_amount,
        COUNT(*) OVER()::bigint AS total_count
      FROM inventory_ledger_entries ile
      JOIN inventory_transactions tx ON tx.id = ile.transaction_id
      JOIN warehouses w ON w.id = ile.warehouse_id
      JOIN inventory_items ii ON ii.id = ile.inventory_item_id
      JOIN product_variants pv ON pv.id = ii.product_variant_id
      JOIN products p ON p.id = pv.product_id
      WHERE ile.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopeIle}
        AND ${dateFilter}
        ${searchCond}
      ORDER BY ile.transaction_date DESC, ile.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows: rows.map((r) => ({
        ledger_entry_id: r.ledger_entry_id.toString(),
        transaction_number: r.transaction_number,
        transaction_type: r.transaction_type,
        transaction_date: r.transaction_date.toISOString(),
        inventory_item_id: r.inventory_item_id.toString(),
        inventory_code: r.inventory_code,
        product_name: r.product_name,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        stock_status: r.stock_status,
        quantity_in: r.quantity_in,
        quantity_out: r.quantity_out,
        quantity_after: r.quantity_after,
        unit_cost: r.unit_cost,
        valuation_amount: r.valuation_amount,
      })),
    }
  }

  async getByWarehouse(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeW = buildWarehouseScopeSql('w.id', 'w.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (w.warehouse_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR b.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``

    const rows = await prisma.$queryRaw<
      Array<{
        warehouse_id: bigint
        warehouse_code: string
        warehouse_name: string
        branch_id: bigint
        branch_name: string
        sku_count: bigint
        on_hand_quantity: string
        available_quantity: string
        reserved_quantity: string
        restricted_quantity: string
        valuation_amount: string
      }>
    >(Prisma.sql`
      WITH latest_cost AS (
        SELECT DISTINCT ON (ile.inventory_item_id)
          ile.inventory_item_id,
          ile.unit_cost
        FROM inventory_ledger_entries ile
        WHERE ile.company_id = ${companyId}
          AND ile.unit_cost IS NOT NULL
        ORDER BY ile.inventory_item_id, ile.transaction_date DESC, ile.id DESC
      )
      SELECT
        w.id AS warehouse_id,
        w.warehouse_code,
        w.name AS warehouse_name,
        w.branch_id,
        b.name AS branch_name,
        COUNT(DISTINCT sb.inventory_item_id)::bigint AS sku_count,
        COALESCE(SUM(sb.quantity_on_hand), 0)::text AS on_hand_quantity,
        COALESCE(SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END), 0)::text AS available_quantity,
        COALESCE(SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN sb.quantity_reserved ELSE 0 END), 0)::text AS reserved_quantity,
        COALESCE(SUM(CASE WHEN sb.stock_status IN ('DAMAGED','QUARANTINED','EXPIRED','BLOCKED') THEN sb.quantity_on_hand ELSE 0 END), 0)::text AS restricted_quantity,
        COALESCE(SUM(CASE WHEN lc.unit_cost IS NOT NULL THEN GREATEST(0, COALESCE(sb.quantity_on_hand, 0)) * lc.unit_cost ELSE 0 END), 0)::text AS valuation_amount
      FROM warehouses w
      JOIN branches b ON b.id = w.branch_id
      LEFT JOIN stock_balances sb ON sb.warehouse_id = w.id AND sb.company_id = ${companyId}
      LEFT JOIN latest_cost lc ON lc.inventory_item_id = sb.inventory_item_id
      WHERE b.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopeW}
        ${searchCond}
      GROUP BY w.id, w.warehouse_code, w.name, w.branch_id, b.name
      ORDER BY w.name ASC
    `)

    return rows.map((r) => ({
      warehouse_id: r.warehouse_id.toString(),
      warehouse_code: r.warehouse_code,
      warehouse_name: r.warehouse_name,
      branch_id: r.branch_id.toString(),
      branch_name: r.branch_name,
      sku_count: Number(r.sku_count),
      on_hand_quantity: r.on_hand_quantity,
      available_quantity: r.available_quantity,
      reserved_quantity: r.reserved_quantity,
      restricted_quantity: r.restricted_quantity,
      unit_cost: null as string | null,
      valuation_amount: r.valuation_amount as string | null,
    }))
  }

  async getByLocation(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (w.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR COALESCE(wz.name, '') ILIKE ${`%${ctx.requestedFilters.search}%`} OR COALESCE(wl.location_code, 'UNASSIGNED') ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        warehouse_id: bigint
        warehouse_name: string
        zone_name: string | null
        location_id: bigint | null
        location_code: string | null
        sku_count: bigint
        on_hand_quantity: string
        available_quantity: string
        reserved_quantity: string
        total_count: bigint
      }>
    >(Prisma.sql`
      SELECT
        sb.warehouse_id,
        w.name AS warehouse_name,
        wz.name AS zone_name,
        sb.location_id,
        COALESCE(wl.location_code, 'UNASSIGNED') AS location_code,
        COUNT(DISTINCT sb.inventory_item_id)::bigint AS sku_count,
        COALESCE(SUM(sb.quantity_on_hand), 0)::text AS on_hand_quantity,
        COALESCE(SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END), 0)::text AS available_quantity,
        COALESCE(SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN sb.quantity_reserved ELSE 0 END), 0)::text AS reserved_quantity,
        COUNT(*) OVER()::bigint AS total_count
      FROM stock_balances sb
      JOIN warehouses w ON w.id = sb.warehouse_id
      LEFT JOIN warehouse_locations wl ON wl.id = sb.location_id
      LEFT JOIN warehouse_zones wz ON wz.id = wl.zone_id
      WHERE sb.company_id = ${companyId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopeSb}
        ${searchCond}
      GROUP BY sb.warehouse_id, w.name, wz.name, sb.location_id, wl.location_code
      ORDER BY w.name ASC, location_code ASC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows: rows.map((r) => ({
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        zone_name: r.zone_name,
        location_id: r.location_id ? r.location_id.toString() : null,
        location_code: r.location_code,
        sku_count: Number(r.sku_count),
        on_hand_quantity: r.on_hand_quantity,
        available_quantity: r.available_quantity,
        reserved_quantity: r.reserved_quantity,
      })),
    }
  }

  async getSlowMoving(ctx: DashboardRequestContext, lookbackDays = 60) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const hasCustomDate = Boolean(ctx.requestedFilters.dateFrom || ctx.requestedFilters.dateTo)
    const ileDateFilter = hasCustomDate
      ? buildDateRangeSql('ile.transaction_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
      : Prisma.sql`ile.transaction_date >= NOW() - (${lookbackDays}::int * INTERVAL '1 day')`
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (ii.inventory_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR w.name ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        inventory_item_id: bigint
        inventory_code: string
        product_name: string
        warehouse_id: bigint
        warehouse_name: string
        available_quantity: string
        outbound_quantity: string
        unit_cost: string | null
        valuation_amount: string | null
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH avail AS (
        SELECT
          sb.inventory_item_id,
          sb.warehouse_id,
          w.name AS warehouse_name,
          ii.inventory_code,
          p.name AS product_name,
          SUM(sb.quantity_on_hand) AS on_hand,
          SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END) AS avail_qty
        FROM stock_balances sb
        JOIN warehouses w ON w.id = sb.warehouse_id
        JOIN inventory_items ii ON ii.id = sb.inventory_item_id
        JOIN product_variants pv ON pv.id = ii.product_variant_id
        JOIN products p ON p.id = pv.product_id
        WHERE sb.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSb}
          ${searchCond}
        GROUP BY sb.inventory_item_id, sb.warehouse_id, w.name, ii.inventory_code, p.name
        HAVING SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END) > 0
      ),
      outbound AS (
        SELECT
          ile.inventory_item_id,
          ile.warehouse_id,
          COALESCE(SUM(ile.quantity_out), 0) AS qty_out
        FROM inventory_ledger_entries ile
        JOIN inventory_transactions tx ON tx.id = ile.transaction_id
        WHERE ile.company_id = ${companyId}
          AND tx.transaction_type IN ('SALES_ISSUE', 'TRANSFER_DISPATCH')
          AND ${ileDateFilter}
        GROUP BY ile.inventory_item_id, ile.warehouse_id
      ),
      latest_cost AS (
        SELECT DISTINCT ON (ile.inventory_item_id)
          ile.inventory_item_id,
          ile.unit_cost
        FROM inventory_ledger_entries ile
        WHERE ile.company_id = ${companyId}
          AND ile.unit_cost IS NOT NULL
        ORDER BY ile.inventory_item_id, ile.transaction_date DESC, ile.id DESC
      )
      SELECT
        a.inventory_item_id,
        a.inventory_code,
        a.product_name,
        a.warehouse_id,
        a.warehouse_name,
        a.avail_qty::text AS available_quantity,
        COALESCE(o.qty_out, 0)::text AS outbound_quantity,
        lc.unit_cost::text AS unit_cost,
        CASE WHEN lc.unit_cost IS NOT NULL THEN (a.on_hand * lc.unit_cost)::text ELSE NULL END AS valuation_amount,
        COUNT(*) OVER()::bigint AS total_count
      FROM avail a
      LEFT JOIN outbound o ON o.inventory_item_id = a.inventory_item_id AND o.warehouse_id = a.warehouse_id
      LEFT JOIN latest_cost lc ON lc.inventory_item_id = a.inventory_item_id
      WHERE COALESCE(o.qty_out, 0) <= 2
      ORDER BY COALESCE(o.qty_out, 0) ASC, a.avail_qty DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      rows: rows.map((r) => ({
        inventory_item_id: r.inventory_item_id.toString(),
        inventory_code: r.inventory_code,
        product_name: r.product_name,
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        available_quantity: r.available_quantity,
        outbound_quantity: r.outbound_quantity,
        unit_cost: r.unit_cost,
        valuation_amount: r.valuation_amount,
      })),
    }
  }

  async getIntegrityIssues(
    ctx: DashboardRequestContext,
  ): Promise<InventoryIntegrityIssueDTO[]> {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const whScopeSr = buildWarehouseScopeSql('sr.warehouse_id', 'w.branch_id', ctx)

    const [negRows, recRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          id: bigint
          warehouse_id: bigint
          warehouse_name: string
          inventory_item_id: bigint
          inventory_code: string
          quantity_on_hand: string
          is_negative_override: boolean
          updated_at: Date
        }>
      >(Prisma.sql`
        SELECT
          sb.id,
          sb.warehouse_id,
          w.name AS warehouse_name,
          sb.inventory_item_id,
          ii.inventory_code,
          sb.quantity_on_hand::text AS quantity_on_hand,
          sb.is_negative_override,
          sb.updated_at
        FROM stock_balances sb
        JOIN warehouses w ON w.id = sb.warehouse_id
        JOIN inventory_items ii ON ii.id = sb.inventory_item_id
        WHERE sb.company_id = ${companyId}
          AND (sb.quantity_on_hand < 0 OR sb.is_negative_override = TRUE)
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSb}
        ORDER BY sb.quantity_on_hand ASC, sb.updated_at DESC
      `),

      prisma.$queryRaw<
        Array<{
          id: bigint
          reconciliation_number: string
          warehouse_id: bigint
          warehouse_name: string
          discrepant_items_count: number
          reconciliation_date: Date
        }>
      >(Prisma.sql`
        SELECT
          sr.id,
          sr.reconciliation_number,
          sr.warehouse_id,
          w.name AS warehouse_name,
          sr.discrepant_items_count,
          sr.reconciliation_date
        FROM stock_reconciliations sr
        JOIN warehouses w ON w.id = sr.warehouse_id
        WHERE sr.company_id = ${companyId}
          AND sr.status = 'DISCREPANCY_DETECTED'
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSr}
        ORDER BY sr.reconciliation_date DESC
      `),
    ])

    const issues: InventoryIntegrityIssueDTO[] = []

    for (const r of negRows) {
      const isNeg = Number(r.quantity_on_hand) < 0
      issues.push({
        issue_type: isNeg ? 'NEGATIVE_STOCK' : 'NEGATIVE_OVERRIDE_ACTIVE',
        severity: isNeg ? 'CRITICAL' : 'HIGH',
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        inventory_item_id: r.inventory_item_id.toString(),
        inventory_code: r.inventory_code,
        recorded_on_hand: r.quantity_on_hand,
        ledger_expected_on_hand: null,
        discrepancy_quantity: r.quantity_on_hand,
        reference_id: `SB-${r.id.toString()}`,
        detected_at: r.updated_at.toISOString(),
      })
    }

    for (const r of recRows) {
      issues.push({
        issue_type: 'OPEN_RECONCILIATION_DISCREPANCY',
        severity: 'HIGH',
        warehouse_id: r.warehouse_id.toString(),
        warehouse_name: r.warehouse_name,
        inventory_item_id: null,
        inventory_code: null,
        recorded_on_hand: '0',
        ledger_expected_on_hand: null,
        discrepancy_quantity: String(r.discrepant_items_count),
        reference_id: r.reconciliation_number,
        detected_at: r.reconciliation_date.toISOString(),
      })
    }

    return issues
  }
}

export const dashboardInventoryRepository = new DashboardInventoryRepository()
