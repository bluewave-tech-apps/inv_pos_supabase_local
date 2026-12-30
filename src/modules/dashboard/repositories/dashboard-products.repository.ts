/**
 * PostgreSQL Repository for all 9 Products Dashboard Endpoints
 * Feature: 021-company-dashboard-api (T047)
 * @module modules/dashboard/repositories/dashboard-products.repository
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { DashboardRequestContext } from '../types/dashboard.types'
import {
  buildDateRangeSql,
  buildWarehouseScopeSql,
  excludeVirtualTransitSql,
} from './dashboard-sql-helpers'
import { DashboardNotFoundError } from '../utils/dashboard-errors'

export class DashboardProductsRepository {
  async getSummary(companyId: bigint) {
    const rows = await prisma.$queryRaw<
      Array<{
        total: bigint
        active: bigint
        inactive: bigint
        draft: bigint
        pending_approval: bigint
        rejected: bigint
        archived: bigint
        with_variants: bigint
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE status = 'ACTIVE')::bigint AS active,
        COUNT(*) FILTER (WHERE status = 'INACTIVE')::bigint AS inactive,
        COUNT(*) FILTER (WHERE status = 'DRAFT')::bigint AS draft,
        COUNT(*) FILTER (WHERE status = 'PENDING_APPROVAL')::bigint AS pending_approval,
        COUNT(*) FILTER (WHERE status = 'REJECTED')::bigint AS rejected,
        COUNT(*) FILTER (WHERE status = 'ARCHIVED')::bigint AS archived,
        COUNT(*) FILTER (WHERE has_variants = TRUE)::bigint AS with_variants
      FROM products
      WHERE company_id = ${companyId}
        AND deleted_at IS NULL
    `)
    const r = rows[0]
    return {
      total: Number(r?.total ?? 0),
      active: Number(r?.active ?? 0),
      inactive: Number(r?.inactive ?? 0),
      draft: Number(r?.draft ?? 0),
      pending_approval: Number(r?.pending_approval ?? 0),
      rejected: Number(r?.rejected ?? 0),
      archived: Number(r?.archived ?? 0),
      with_variants: Number(r?.with_variants ?? 0),
    }
  }

  async getStatusBreakdown(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const statusFilter = ctx.requestedFilters.status
      ? Prisma.sql`AND p.status::text = ${ctx.requestedFilters.status}`
      : Prisma.sql``
    const searchFilter = ctx.requestedFilters.search
      ? Prisma.sql`AND (p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.product_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.primary_sku ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const [distribution, listRows] = await Promise.all([
      prisma.$queryRaw<Array<{ status: string; count: bigint }>>(Prisma.sql`
        SELECT status::text AS status, COUNT(*)::bigint AS count
        FROM products
        WHERE company_id = ${companyId}
          AND deleted_at IS NULL
        GROUP BY status
        ORDER BY count DESC
      `),
      prisma.$queryRaw<
        Array<{
          id: bigint
          product_code: string
          name: string
          primary_sku: string
          product_type: string
          status: string
          category_name: string
          brand_name: string | null
          variant_count: bigint
          updated_at: Date
          total_count: bigint
        }>
      >(Prisma.sql`
        SELECT
          p.id,
          p.product_code,
          p.name,
          p.primary_sku,
          p.product_type::text AS product_type,
          p.status::text AS status,
          pc.name AS category_name,
          br.name AS brand_name,
          (SELECT COUNT(*)::bigint FROM product_variants pv WHERE pv.product_id = p.id AND pv.deleted_at IS NULL) AS variant_count,
          p.updated_at,
          COUNT(*) OVER()::bigint AS total_count
        FROM products p
        JOIN product_categories pc ON pc.id = p.category_id
        LEFT JOIN brands br ON br.id = p.brand_id
        WHERE p.company_id = ${companyId}
          AND p.deleted_at IS NULL
          ${statusFilter}
          ${searchFilter}
        ORDER BY p.updated_at DESC, p.id DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
    ])

    return {
      distribution: distribution.map((d) => ({ status: d.status, count: Number(d.count) })),
      total: Number(listRows[0]?.total_count ?? 0),
      items: listRows.map((r) => ({
        id: r.id.toString(),
        product_code: r.product_code,
        name: r.name,
        primary_sku: r.primary_sku,
        product_type: r.product_type,
        status: r.status,
        category_name: r.category_name,
        brand_name: r.brand_name,
        variant_count: Number(r.variant_count),
        updated_at: r.updated_at.toISOString(),
      })),
    }
  }

  async getPendingApproval(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const searchFilter = ctx.requestedFilters.search
      ? Prisma.sql`AND (p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.product_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.primary_sku ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const rows = await prisma.$queryRaw<
      Array<{
        id: bigint
        product_code: string
        name: string
        primary_sku: string
        category_name: string
        submitted_at: Date
        submitted_by: string | null
        comments: string | null
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH latest_hist AS (
        SELECT DISTINCT ON (pah.product_id)
          pah.product_id,
          pah.created_at AS action_at,
          pah.comments,
          e.first_name || ' ' || e.last_name AS actor_name
        FROM product_approval_history pah
        LEFT JOIN employees e ON e.id = pah.performed_by_employee_id
        WHERE pah.company_id = ${companyId}
        ORDER BY pah.product_id, pah.created_at DESC
      )
      SELECT
        p.id,
        p.product_code,
        p.name,
        p.primary_sku,
        pc.name AS category_name,
        COALESCE(lh.action_at, p.updated_at) AS submitted_at,
        lh.actor_name AS submitted_by,
        lh.comments,
        COUNT(*) OVER()::bigint AS total_count
      FROM products p
      JOIN product_categories pc ON pc.id = p.category_id
      LEFT JOIN latest_hist lh ON lh.product_id = p.id
      WHERE p.company_id = ${companyId}
        AND p.deleted_at IS NULL
        AND p.status = 'PENDING_APPROVAL'
        ${searchFilter}
      ORDER BY submitted_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        id: r.id.toString(),
        product_code: r.product_code,
        name: r.name,
        primary_sku: r.primary_sku,
        category_name: r.category_name,
        submitted_at: r.submitted_at.toISOString(),
        submitted_by: r.submitted_by,
        comments: r.comments,
      })),
    }
  }

  /**
   * Evaluates strictly mandatory catalog completeness matching
   * CreateProductInputSchema & LifecycleService.validateProductCompleteness:
   * - product_code non-empty
   * - name non-empty
   * - primary_sku non-empty
   * - category_id present
   * - base_uom_id present
   * - has_variants = TRUE -> at least 1 active non-deleted variant
   * Optional fields (barcode, image_url, default_tax_id, name_ar, price) are NEVER penalized.
   */
  async getCatalogHealth(ctx: DashboardRequestContext) {
    const companyId = BigInt(ctx.auth.companyId)
    const searchFilter = ctx.requestedFilters.search
      ? Prisma.sql`AND (name ILIKE ${`%${ctx.requestedFilters.search}%`} OR product_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR primary_sku ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const [summaryRows, missingRows] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          total_products: bigint
          healthy_products: bigint
          incomplete_products: bigint
        }>
      >(Prisma.sql`
        WITH evaluated AS (
          SELECT
            p.id,
            (
              COALESCE(TRIM(p.product_code), '') <> ''
              AND COALESCE(TRIM(p.name), '') <> ''
              AND COALESCE(TRIM(p.primary_sku), '') <> ''
              AND p.category_id IS NOT NULL
              AND p.base_uom_id IS NOT NULL
              AND (
                p.has_variants = FALSE
                OR EXISTS (
                  SELECT 1 FROM product_variants pv
                  WHERE pv.product_id = p.id
                    AND pv.is_active = TRUE
                    AND pv.deleted_at IS NULL
                )
              )
            ) AS is_complete
          FROM products p
          WHERE p.company_id = ${companyId}
            AND p.deleted_at IS NULL
            AND p.status <> 'ARCHIVED'
        )
        SELECT
          COUNT(*)::bigint AS total_products,
          COUNT(*) FILTER (WHERE is_complete)::bigint AS healthy_products,
          COUNT(*) FILTER (WHERE NOT is_complete)::bigint AS incomplete_products
        FROM evaluated
      `),

      prisma.$queryRaw<
        Array<{
          id: bigint
          product_code: string
          name: string
          primary_sku: string
          status: string
          missing_code: boolean
          missing_name: boolean
          missing_primary_sku: boolean
          missing_active_variant: boolean
          total_count: bigint
        }>
      >(Prisma.sql`
        WITH flagged AS (
          SELECT
            p.id,
            p.product_code,
            p.name,
            p.primary_sku,
            p.status::text AS status,
            (COALESCE(TRIM(p.product_code), '') = '') AS missing_code,
            (COALESCE(TRIM(p.name), '') = '') AS missing_name,
            (COALESCE(TRIM(p.primary_sku), '') = '') AS missing_primary_sku,
            (
              p.has_variants = TRUE
              AND NOT EXISTS (
                SELECT 1 FROM product_variants pv
                WHERE pv.product_id = p.id
                  AND pv.is_active = TRUE
                  AND pv.deleted_at IS NULL
              )
            ) AS missing_active_variant
          FROM products p
          WHERE p.company_id = ${companyId}
            AND p.deleted_at IS NULL
            AND p.status <> 'ARCHIVED'
        )
        SELECT
          *,
          COUNT(*) OVER()::bigint AS total_count
        FROM flagged
        WHERE missing_code OR missing_name OR missing_primary_sku OR missing_active_variant
        ${searchFilter}
        ORDER BY id DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
    ])

    const s = summaryRows[0]
    const totalProducts = Number(s?.total_products ?? 0)
    const healthyProducts = Number(s?.healthy_products ?? 0)
    const incompleteProducts = Number(s?.incomplete_products ?? 0)

    return {
      summary: {
        total_products: totalProducts,
        healthy_products: healthyProducts,
        incomplete_products: incompleteProducts,
        completeness_percent:
          totalProducts === 0 ? 100 : Number(((healthyProducts / totalProducts) * 100).toFixed(2)),
        mandatory_rules: [
          'product_code',
          'name',
          'primary_sku',
          'category_id',
          'base_uom_id',
          'active_variant_when_has_variants',
        ],
      },
      missing_total: Number(missingRows[0]?.total_count ?? 0),
      missing_items: missingRows.map((r) => {
        const missingFields: string[] = []
        if (r.missing_code) missingFields.push('product_code')
        if (r.missing_name) missingFields.push('name')
        if (r.missing_primary_sku) missingFields.push('primary_sku')
        if (r.missing_active_variant) missingFields.push('active_variant')
        return {
          product_id: r.id.toString(),
          product_code: r.product_code,
          name: r.name,
          primary_sku: r.primary_sku,
          status: r.status,
          missing_fields: missingFields,
        }
      }),
    }
  }

  async getMovementRanking(
    ctx: DashboardRequestContext,
    mode: 'TOP_MOVING' | 'SLOW_MOVING' | 'NON_MOVING',
    lookbackDays: number,
  ) {
    const companyId = BigInt(ctx.auth.companyId)
    const whScopeIle = buildWarehouseScopeSql('ile.warehouse_id', 'w.branch_id', ctx)
    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const hasCustomDate = Boolean(ctx.requestedFilters.dateFrom || ctx.requestedFilters.dateTo)
    const ileDateFilter = hasCustomDate
      ? buildDateRangeSql('ile.transaction_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
      : Prisma.sql`ile.transaction_date >= NOW() - (${lookbackDays}::int * INTERVAL '1 day')`
    const salesDateFilter = hasCustomDate
      ? buildDateRangeSql('si.invoice_date', ctx.requestedFilters.dateFrom, ctx.requestedFilters.dateTo)
      : Prisma.sql`si.invoice_date >= (CURRENT_DATE - ${lookbackDays}::int)`
    const searchCond = ctx.requestedFilters.search
      ? Prisma.sql`AND (p.name ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.product_code ILIKE ${`%${ctx.requestedFilters.search}%`} OR p.primary_sku ILIKE ${`%${ctx.requestedFilters.search}%`})`
      : Prisma.sql``
    const limit = ctx.requestedFilters.pageSize
    const offset = (ctx.requestedFilters.page - 1) * limit

    const filterWhere =
      mode === 'TOP_MOVING'
        ? Prisma.sql`WHERE outbound_qty > 0`
        : mode === 'SLOW_MOVING'
          ? Prisma.sql`WHERE outbound_qty > 0 AND outbound_qty <= 10`
          : Prisma.sql`WHERE outbound_qty = 0 AND on_hand_qty > 0`

    const orderDir = mode === 'TOP_MOVING' ? 'DESC' : 'ASC'

    const rows = await prisma.$queryRaw<
      Array<{
        product_id: bigint
        product_code: string
        name: string
        primary_sku: string
        on_hand_qty: string
        outbound_qty: string
        sales_revenue: string
        total_count: bigint
      }>
    >(Prisma.sql`
      WITH stock_per_product AS (
        SELECT
          pv.product_id,
          COALESCE(SUM(sb.quantity_on_hand), 0) AS on_hand_qty
        FROM stock_balances sb
        JOIN warehouses w ON w.id = sb.warehouse_id
        JOIN inventory_items ii ON ii.id = sb.inventory_item_id
        JOIN product_variants pv ON pv.id = ii.product_variant_id
        WHERE sb.company_id = ${companyId}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeSb}
        GROUP BY pv.product_id
      ),
      outbound_per_product AS (
        SELECT
          pv.product_id,
          COALESCE(SUM(ile.quantity_out), 0) AS outbound_qty
        FROM inventory_ledger_entries ile
        JOIN inventory_transactions tx ON tx.id = ile.transaction_id
        JOIN warehouses w ON w.id = ile.warehouse_id
        JOIN inventory_items ii ON ii.id = ile.inventory_item_id
        JOIN product_variants pv ON pv.id = ii.product_variant_id
        WHERE ile.company_id = ${companyId}
          AND tx.transaction_type = 'SALES_ISSUE'
          AND ${ileDateFilter}
          AND ${excludeVirtualTransitSql('w')}
          AND ${whScopeIle}
        GROUP BY pv.product_id
      ),
      sales_rev AS (
        SELECT
          pv.product_id,
          COALESCE(SUM(sil.line_total * COALESCE(si.exchange_rate, 1)), 0) AS revenue
        FROM sales_invoice_lines sil
        JOIN sales_invoices si ON si.id = sil.sales_invoice_id
        JOIN warehouses w ON w.id = sil.warehouse_id
        JOIN inventory_items ii ON ii.id = sil.inventory_item_id
        JOIN product_variants pv ON pv.id = ii.product_variant_id
        WHERE si.company_id = ${companyId}
          AND si.status = 'POSTED'
          AND ${salesDateFilter}
          AND ${excludeVirtualTransitSql('w')}
          AND ${buildWarehouseScopeSql('sil.warehouse_id', 'w.branch_id', ctx)}
        GROUP BY pv.product_id
      ),
      combined AS (
        SELECT
          p.id AS product_id,
          p.product_code,
          p.name,
          p.primary_sku,
          COALESCE(sp.on_hand_qty, 0) AS on_hand_qty,
          COALESCE(op.outbound_qty, 0) AS outbound_qty,
          COALESCE(sr.revenue, 0) AS sales_revenue
        FROM products p
        LEFT JOIN stock_per_product sp ON sp.product_id = p.id
        LEFT JOIN outbound_per_product op ON op.product_id = p.id
        LEFT JOIN sales_rev sr ON sr.product_id = p.id
        WHERE p.company_id = ${companyId}
          AND p.deleted_at IS NULL
          AND p.status = 'ACTIVE'
          ${searchCond}
      ),
      filtered AS (
        SELECT
          product_id,
          product_code,
          name,
          primary_sku,
          on_hand_qty::text AS on_hand_qty,
          outbound_qty::text AS outbound_qty,
          sales_revenue::text AS sales_revenue,
          outbound_qty AS raw_out,
          on_hand_qty AS raw_on_hand
        FROM combined
        ${filterWhere}
      ),
      counted AS (
        SELECT *, COUNT(*) OVER()::bigint AS total_count FROM filtered
      )
      SELECT *
      FROM counted
      ORDER BY raw_out ${Prisma.raw(orderDir)}, raw_on_hand DESC
      LIMIT ${limit} OFFSET ${offset}
    `)

    return {
      total: Number(rows[0]?.total_count ?? 0),
      items: rows.map((r) => ({
        product_id: r.product_id.toString(),
        product_code: r.product_code,
        name: r.name,
        primary_sku: r.primary_sku,
        on_hand_quantity: r.on_hand_qty,
        outbound_quantity: r.outbound_qty,
        sales_revenue: r.sales_revenue as string | null,
      })),
    }
  }

  async getProductDetail(ctx: DashboardRequestContext, productId: bigint) {
    const companyId = BigInt(ctx.auth.companyId)
    const product = await prisma.product.findFirst({
      where: { id: productId, companyId, deletedAt: null },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        baseUom: { select: { id: true, code: true, name: true } },
        variants: {
          where: { deletedAt: null },
          select: { id: true, variantCode: true, variantName: true, sku: true, isActive: true },
        },
        approvalHistory: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            action: true,
            fromStatus: true,
            toStatus: true,
            comments: true,
            createdAt: true,
          },
        },
      },
    })

    if (!product) {
      throw new DashboardNotFoundError('Product was not found')
    }

    const whScopeSb = buildWarehouseScopeSql('sb.warehouse_id', 'w.branch_id', ctx)
    const stockRows = await prisma.$queryRaw<
      Array<{
        warehouse_id: bigint
        warehouse_name: string
        on_hand: string
        available: string
        reserved: string
        unit_cost: string | null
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
        sb.warehouse_id,
        w.name AS warehouse_name,
        SUM(sb.quantity_on_hand)::text AS on_hand,
        SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved) ELSE 0 END)::text AS available,
        SUM(CASE WHEN sb.stock_status = 'AVAILABLE' THEN sb.quantity_reserved ELSE 0 END)::text AS reserved,
        MAX(lc.unit_cost)::text AS unit_cost
      FROM stock_balances sb
      JOIN warehouses w ON w.id = sb.warehouse_id
      JOIN inventory_items ii ON ii.id = sb.inventory_item_id
      JOIN product_variants pv ON pv.id = ii.product_variant_id
      LEFT JOIN latest_cost lc ON lc.inventory_item_id = sb.inventory_item_id
      WHERE sb.company_id = ${companyId}
        AND pv.product_id = ${productId}
        AND ${excludeVirtualTransitSql('w')}
        AND ${whScopeSb}
      GROUP BY sb.warehouse_id, w.name
      ORDER BY w.name ASC
    `)

    return {
      product: {
        id: product.id.toString(),
        product_code: product.productCode,
        name: product.name,
        name_ar: product.nameAr,
        primary_sku: product.primarySku,
        product_type: product.productType,
        status: product.status,
        has_variants: product.hasVariants,
        category_name: product.category.name,
        brand_name: product.brand?.name ?? null,
        base_uom: product.baseUom.code,
        variants: product.variants.map((v) => ({
          id: v.id.toString(),
          variant_code: v.variantCode,
          variant_name: v.variantName,
          sku: v.sku,
          is_active: v.isActive,
        })),
        approval_history: product.approvalHistory.map((h) => ({
          id: h.id.toString(),
          action: h.action,
          from_status: h.fromStatus,
          to_status: h.toStatus,
          comments: h.comments,
          created_at: h.createdAt.toISOString(),
        })),
      },
      stock_by_warehouse: stockRows.map((s) => ({
        warehouse_id: s.warehouse_id.toString(),
        warehouse_name: s.warehouse_name,
        on_hand_quantity: s.on_hand,
        available_quantity: s.available,
        reserved_quantity: s.reserved,
        unit_cost: s.unit_cost,
      })),
    }
  }
}

export const dashboardProductsRepository = new DashboardProductsRepository()
