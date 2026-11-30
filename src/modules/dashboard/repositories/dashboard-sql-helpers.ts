/**
 * Parameterized PostgreSQL SQL Scope & Virtual Warehouse Exclusion Helpers
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/repositories/dashboard-sql-helpers
 */

import { Prisma } from '@/generated/prisma/client'
import type { DashboardRequestContext } from '../types/dashboard.types'

export const VIRTUAL_TRANSIT_WAREHOUSE_CODE = 'WH-TRANSIT-VIRTUAL'

/**
 * Resolves the effective list of warehouse IDs allowed for this request,
 * intersecting the user's authorized scope with optional requested branch/warehouse filters.
 * Returns null ONLY when unrestricted and no branch/warehouse filter is requested.
 */
export function resolveScopedWarehouseIds(ctx: DashboardRequestContext): bigint[] | null {
  if (ctx.requestedFilters.warehouseId !== null) {
    return [ctx.requestedFilters.warehouseId]
  }
  if (!ctx.scope.isUnrestricted) {
    return ctx.scope.effectiveWarehouseIds
  }
  return null
}

/**
 * Resolves the effective list of branch IDs allowed for this request.
 * Returns null ONLY when unrestricted and no branch_id filter is requested.
 */
export function resolveScopedBranchIds(ctx: DashboardRequestContext): bigint[] | null {
  if (ctx.requestedFilters.branchId !== null) {
    return [ctx.requestedFilters.branchId]
  }
  if (!ctx.scope.isUnrestricted) {
    return ctx.scope.allowedBranchIds
  }
  return null
}

export function buildWarehouseScopeSql(
  warehouseColumnSql: string,
  branchColumnSql: string,
  ctx: DashboardRequestContext,
): Prisma.Sql {
  const parts: Prisma.Sql[] = []

  if (ctx.requestedFilters.warehouseId !== null) {
    parts.push(
      Prisma.sql`${Prisma.raw(warehouseColumnSql)} = ${ctx.requestedFilters.warehouseId}`,
    )
  } else if (!ctx.scope.isUnrestricted) {
    const whIds = ctx.scope.effectiveWarehouseIds
    if (whIds.length === 0) {
      return Prisma.sql`1 = 0`
    }
    parts.push(
      Prisma.sql`${Prisma.raw(warehouseColumnSql)} IN (${Prisma.join(whIds)})`,
    )
  }

  if (ctx.requestedFilters.branchId !== null) {
    parts.push(
      Prisma.sql`(${Prisma.raw(branchColumnSql)} = ${ctx.requestedFilters.branchId} OR EXISTS (
        SELECT 1 FROM public.warehouse_service_branches wsb
        WHERE wsb.warehouse_id = ${Prisma.raw(warehouseColumnSql)}
          AND wsb.branch_id = ${ctx.requestedFilters.branchId}
          AND wsb.approval_status = 'APPROVED'
          AND wsb.is_active = TRUE
      ))`,
    )
  }

  if (parts.length === 0) {
    return Prisma.sql`1 = 1`
  }

  return Prisma.join(parts, ' AND ')
}

export function buildBranchScopeSql(
  branchColumnSql: string,
  ctx: DashboardRequestContext,
): Prisma.Sql {
  const branchIds = resolveScopedBranchIds(ctx)
  if (branchIds === null) {
    return Prisma.sql`1 = 1`
  }
  if (branchIds.length === 0) {
    return Prisma.sql`1 = 0`
  }
  return Prisma.sql`${Prisma.raw(branchColumnSql)} IN (${Prisma.join(branchIds)})`
}

export function buildDateRangeSql(
  dateColumnSql: string,
  dateFrom: string | null,
  dateTo: string | null,
): Prisma.Sql {
  const parts: Prisma.Sql[] = []
  if (dateFrom) {
    parts.push(
      Prisma.sql`${Prisma.raw(dateColumnSql)} >= (${dateFrom}::date)::timestamptz`,
    )
  }
  if (dateTo) {
    parts.push(
      Prisma.sql`${Prisma.raw(dateColumnSql)} < ((${dateTo}::date + INTERVAL '1 day'))::timestamptz`,
    )
  }
  if (parts.length === 0) return Prisma.sql`1 = 1`
  return Prisma.join(parts, ' AND ')
}

export function excludeVirtualTransitSql(warehouseAlias = 'w'): Prisma.Sql {
  return Prisma.sql`${Prisma.raw(warehouseAlias)}.warehouse_code <> ${VIRTUAL_TRANSIT_WAREHOUSE_CODE} AND ${Prisma.raw(warehouseAlias)}.deleted_at IS NULL`
}
