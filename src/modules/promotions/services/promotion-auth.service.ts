import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'

export const PROMOTION_PERMISSION_ALIASES: Record<string, string> = {
  'promotions.view': 'promotions.promotion.view',
  'promotions.create': 'promotions.promotion.create',
  'promotions.update': 'promotions.promotion.update',
  'promotions.submit': 'promotions.promotion.submit',
  'promotions.approve': 'promotions.promotion.approve',
  'promotions.bypass_sod': 'promotions.promotion.bypass_sod',
  'promotions.reject': 'promotions.promotion.reject',
  'promotions.publish': 'promotions.promotion.publish',
  'promotions.pause': 'promotions.promotion.pause',
  'promotions.expire': 'promotions.promotion.expire',
  'promotions.archive': 'promotions.promotion.archive',
  'promotions.clone': 'promotions.promotion.clone',
  'promotions.version': 'promotions.promotion.version',
  'coupons.view': 'promotions.coupon.view',
  'coupons.generate': 'promotions.coupon.generate',
  'coupons.assign': 'promotions.coupon.assign',
  'coupons.validate': 'promotions.coupon.validate',
  'coupons.reserve': 'promotions.coupon.reserve',
  'coupons.redeem': 'promotions.coupon.redeem',
  'coupons.release': 'promotions.coupon.release',
  'coupons.disable': 'promotions.coupon.disable',
  'coupons.export': 'promotions.coupon.export',
  'promotions.calculate': 'promotions.calculation.execute',
  'promotions.simulate': 'promotions.simulator.run',
  'promotions.pos.manual_override': 'promotions.pos.manual_override',
  'promotions.gift.override': 'promotions.gift.override',
  'promotions.returns.evaluate': 'promotions.return.evaluate',
  'promotions.returns.override': 'promotions.return.override',
  'promotions.reports.view': 'promotions.reports.view',
  'promotions.report.view': 'promotions.reports.view',
  'promotions.reports.export': 'promotions.reports.export',
  'promotions.pos.manual_discount': 'promotions.pos.manual_override',
  'promotions.settings.manage': 'promotions.settings.manage',
  'promotions.audit.view': 'promotions.audit_log.view',
}

export function resolvePromotionPermissionKey(permissionKey: string): string {
  return PROMOTION_PERMISSION_ALIASES[permissionKey] ?? permissionKey
}

export interface PromotionAuthContext {
  permission: string
  branchId?: string | number | bigint | null
  warehouseId?: string | number | bigint | null
  employeeId?: string | number | bigint | null
  throwOnDenied?: boolean
}

/**
 * Shared RBAC + branch-scope authorization guard for all promotion and coupon server operations.
 */
export async function authorizePromotionOperation(ctx: PromotionAuthContext) {
  const canonicalKey = resolvePromotionPermissionKey(ctx.permission)
  return authorizeOperation({
    requiredPermission: canonicalKey,
    branchId: ctx.branchId != null ? String(ctx.branchId) : null,
    warehouseId: ctx.warehouseId != null ? String(ctx.warehouseId) : null,
    employeeId: ctx.employeeId != null ? String(ctx.employeeId) : null,
    throwOnDenied: ctx.throwOnDenied ?? true,
  })
}
