/**
 * Request Guard Helper for Refund Management Server Functions & REST API Routes.
 */

import { getTenantContext, type TenantContext } from '@/modules/products/api/tenant-context.server'
import {
  refundAuthorizationService,
  RefundForbiddenError,
  type RefundActorContext,
} from '../services/refund-authorization.service'

export interface AuthorizedRefundContext extends TenantContext {
  employeeId: bigint
  authUserId: string | null
  actor: RefundActorContext
}

export interface AuthorizeRefundOptions {
  requiredPermission: string
  branchId?: string | bigint | null
  warehouseId?: string | bigint | null
}

export async function requireAuthorizedRefundContext(
  options: AuthorizeRefundOptions,
): Promise<AuthorizedRefundContext> {
  const ctx = await getTenantContext()
  if (!ctx.employeeId) {
    throw new RefundForbiddenError(
      'Authentication required: active employee session is missing.',
      options.requiredPermission,
    )
  }

  const branchIdBig =
    options.branchId !== undefined && options.branchId !== null && options.branchId !== ''
      ? BigInt(options.branchId)
      : null
  const warehouseIdBig =
    options.warehouseId !== undefined &&
    options.warehouseId !== null &&
    options.warehouseId !== ''
      ? BigInt(options.warehouseId)
      : null

  const actor: RefundActorContext = {
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    authUserId: ctx.userId ?? null,
    branchId: branchIdBig ?? null,
    warehouseId: warehouseIdBig,
  }

  await refundAuthorizationService.assertPermission(actor, options.requiredPermission, {
    branchId: branchIdBig,
    warehouseId: warehouseIdBig,
  })

  return {
    ...ctx,
    employeeId: ctx.employeeId,
    authUserId: ctx.userId ?? null,
    actor,
  }
}
