/**
 * Reusable TanStack Start Dashboard Route Handler Wrappers (Server-Only)
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/security/dashboard-route-handler.server
 */

import type { ZodType } from 'zod'
import { parseDashboardFilterSearchParams } from '../schemas/dashboard-filters.schema'
import type {
  DashboardPaginationMeta,
  DashboardPermissionKey,
  DashboardRequestContext,
} from '../types/dashboard.types'
import { dashboardJsonError, dashboardJsonOk } from '../utils/api-response'
import { requireDashboardAuth } from './auth-context.server'
import { dashboardAuthorizer } from './authorizer.server'

export interface DashboardHandlerResult<T> {
  data: T
  pagination?: DashboardPaginationMeta | null
  status?: number
  filtersMeta?: Record<string, unknown>
}

export function createDashboardGetHandler<T>(options: {
  requiredPermissions: DashboardPermissionKey[]
  allowedSortFields?: readonly string[]
  allowedStatuses?: readonly string[]
  allowVirtualTransitWarehouse?: boolean
  handler: (input: {
    request: Request
    params: Record<string, string>
    ctx: DashboardRequestContext
  }) => Promise<DashboardHandlerResult<T> | Response>
}) {
  return async ({
    request,
    params = {},
  }: {
    request: Request
    params?: Record<string, string>
  }): Promise<Response> => {
    try {
      const auth = await requireDashboardAuth(request)
      const url = new URL(request.url)
      const parsedFilters = parseDashboardFilterSearchParams(url, {
        allowedSortFields: options.allowedSortFields,
        allowedStatuses: options.allowedStatuses,
      })

      const authz = await dashboardAuthorizer.authorizeDashboardRequest({
        auth,
        requiredPermissions: options.requiredPermissions,
        branchId: parsedFilters.branch_id ?? null,
        warehouseId: parsedFilters.warehouse_id ?? null,
        allowVirtualTransitWarehouse: options.allowVirtualTransitWarehouse,
      })

      const ctx: DashboardRequestContext = {
        auth,
        scope: authz.scope,
        effectivePermissions: authz.effectivePermissions,
        requestedFilters: {
          branchId: authz.requestedBranchId,
          warehouseId: authz.requestedWarehouseId,
          dateFrom: parsedFilters.date_from ?? null,
          dateTo: parsedFilters.date_to ?? null,
          search: parsedFilters.search ?? null,
          status: parsedFilters.status ?? null,
          page: parsedFilters.page,
          pageSize: parsedFilters.page_size,
          sortBy: parsedFilters.sort_by ?? null,
          sortOrder: parsedFilters.sort_order ?? 'desc',
        },
        hasPermission: (key) => authz.effectivePermissions.has(key),
      }

      const result = await options.handler({
        request,
        params,
        ctx,
      })

      if (result instanceof Response) {
        return result
      }

      return dashboardJsonOk(result.data, {
        status: result.status ?? 200,
        filters: result.filtersMeta ?? {
          branch_id: parsedFilters.branch_id ?? null,
          warehouse_id: parsedFilters.warehouse_id ?? null,
          date_from: parsedFilters.date_from ?? null,
          date_to: parsedFilters.date_to ?? null,
          search: parsedFilters.search ?? null,
          status: parsedFilters.status ?? null,
          sort_by: parsedFilters.sort_by ?? null,
          sort_order: parsedFilters.sort_order,
        },
        pagination: result.pagination ?? null,
      })
    } catch (error) {
      return dashboardJsonError(error)
    }
  }
}

export function createDashboardPostHandler<TBody, TResult>(options: {
  requiredPermissions: DashboardPermissionKey[]
  bodySchema?: ZodType<TBody>
  extractScopeFilters?: (body: TBody) => { branchId?: string | null; warehouseId?: string | null }
  handler: (input: {
    request: Request
    params: Record<string, string>
    body: TBody
    ctx: DashboardRequestContext
  }) => Promise<DashboardHandlerResult<TResult> | Response>
}) {
  return async ({
    request,
    params = {},
  }: {
    request: Request
    params?: Record<string, string>
  }): Promise<Response> => {
    try {
      const auth = await requireDashboardAuth(request)

      let rawBody: unknown = {}
      const contentType = request.headers.get('content-type') ?? ''
      if (contentType.includes('application/json')) {
        const text = await request.text()
        if (text.trim().length > 0) {
          rawBody = JSON.parse(text)
        }
      }

      const body = options.bodySchema ? options.bodySchema.parse(rawBody) : (rawBody as TBody)
      const scopeFilters = options.extractScopeFilters?.(body) ?? {}

      const authz = await dashboardAuthorizer.authorizeDashboardRequest({
        auth,
        requiredPermissions: options.requiredPermissions,
        branchId: scopeFilters.branchId ?? null,
        warehouseId: scopeFilters.warehouseId ?? null,
      })

      const ctx: DashboardRequestContext = {
        auth,
        scope: authz.scope,
        effectivePermissions: authz.effectivePermissions,
        requestedFilters: {
          branchId: authz.requestedBranchId,
          warehouseId: authz.requestedWarehouseId,
          dateFrom: null,
          dateTo: null,
          search: null,
          status: null,
          page: 1,
          pageSize: 25,
          sortBy: null,
          sortOrder: 'desc',
        },
        hasPermission: (key) => authz.effectivePermissions.has(key),
      }

      const result = await options.handler({
        request,
        params,
        body,
        ctx,
      })

      if (result instanceof Response) {
        return result
      }

      return dashboardJsonOk(result.data, {
        status: result.status ?? 200,
        filters: result.filtersMeta ?? {},
        pagination: result.pagination ?? null,
      })
    } catch (error) {
      return dashboardJsonError(error)
    }
  }
}
