/**
 * Request Guard Helper for Sales Channels Server Functions & REST API Routes
 * Feature: 015-sales-channels-management
 */

import { getTenantContext, type TenantContext } from '@/modules/products/api/tenant-context.server'
import {
  SalesChannelAuthError,
  salesChannelAuthService,
  type AuthorizedEmployeeScope,
} from '../services/sales-channel-auth.service'

export interface AuthorizedSalesChannelContext extends TenantContext {
  employeeId: bigint
  authUserId: string | null
  scope: AuthorizedEmployeeScope
}

export interface AuthorizeSalesChannelOptions {
  requiredPermission: string
  salesChannelId?: string | null
  branchId?: string | bigint | null
  warehouseId?: string | bigint | null
  ipAddress?: string | null
  userAgent?: string | null
}

/**
 * Resolves current tenant context and strictly enforces an ACTIVE authenticated
 * employee plus RBAC + branch/warehouse/channel ABAC authorization.
 */
export async function requireAuthorizedSalesChannelContext(
  options: AuthorizeSalesChannelOptions
): Promise<AuthorizedSalesChannelContext> {
  const ctx = await getTenantContext()
  if (!ctx.employeeId) {
    throw new SalesChannelAuthError(
      'Authentication required: active employee session is missing.',
      'UNAUTHORIZED'
    )
  }

  const scope = await salesChannelAuthService.assertAccess({
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    authUserId: ctx.userId,
    requiredPermission: options.requiredPermission,
    salesChannelId: options.salesChannelId ?? null,
    branchId: options.branchId ?? null,
    warehouseId: options.warehouseId ?? null,
    ipAddress: options.ipAddress ?? null,
    userAgent: options.userAgent ?? null,
  })

  return {
    ...ctx,
    employeeId: ctx.employeeId,
    authUserId: ctx.userId ?? null,
    scope,
  }
}

