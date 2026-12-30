import { getTenantContext, type TenantContext } from '@/modules/products/api/tenant-context.server'
import {
  PosAuthorizationError,
  posAuthorizationService,
} from '../services/pos-authorization.service'

export interface PosAuthorizedContext extends TenantContext {
  employeeId: bigint
}

export interface AuthorizePosOptions {
  requiredPermission: string
  legacyAliasPermission?: string
  branchId?: string
  terminalId?: string
  warehouseId?: string | bigint
  posSessionId?: string | bigint
  registerSessionId?: string | bigint
  requestedDiscountPercent?: number
  requestedRefundAmount?: number
  isOfflineOperation?: boolean
  requireActiveTerminal?: boolean
  requireAssignedToTerminal?: boolean
}

/**
 * Resolves current tenant context and enforces authenticated employee +
 * dynamic RBAC/ABAC authorization before executing any POS v2 API operation.
 */
export async function requireAuthorizedPosContext(
  options: AuthorizePosOptions
): Promise<PosAuthorizedContext> {
  const ctx = await getTenantContext()
  if (!ctx.employeeId) {
    throw new PosAuthorizationError(
      'Authentication required: active POS employee session is missing.',
      'RBAC_DENIED'
    )
  }

  await posAuthorizationService.assertAccess({
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    requiredPermission: options.requiredPermission,
    legacyAliasPermission: options.legacyAliasPermission,
    terminalId: options.terminalId,
    warehouseId: options.warehouseId,
    posSessionId: options.posSessionId,
    registerSessionId: options.registerSessionId,
    requestedDiscountPercent: options.requestedDiscountPercent,
    requestedRefundAmount: options.requestedRefundAmount,
    isOfflineOperation: options.isOfflineOperation,
    requireActiveTerminal: options.requireActiveTerminal,
    requireAssignedToTerminal: options.requireAssignedToTerminal,
    skipThresholdLookup:
      options.requestedDiscountPercent === undefined &&
      options.requestedRefundAmount === undefined,
  })

  return {
    ...ctx,
    employeeId: ctx.employeeId,
  }
}
