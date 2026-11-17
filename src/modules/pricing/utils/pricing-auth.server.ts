/**
 * Server-side RBAC authorization helper for Pricing Engine API server functions.
 * Feature: 012-price-list-engine
 * @module modules/pricing/utils/pricing-auth.server
 */

import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'

/**
 * Authorize the current authenticated session against one or more permission keys.
 * Returns the authenticated actor employeeId on success, or throws FORBIDDEN/UNAUTHORIZED.
 */
export async function requirePricingPermission(
  permissions: string | string[]
): Promise<{ employeeId: string | null }> {
  const keys = Array.isArray(permissions) ? permissions : [permissions]
  let lastReason = 'Missing required pricing permission'

  for (const key of keys) {
    const res = await authorizeOperation({
      requiredPermission: key,
      throwOnDenied: false,
    })

    if (res.allowed) {
      return { employeeId: res.employeeId }
    }

    lastReason = res.reason
    if (!res.employeeId) {
      throw new Error(`UNAUTHORIZED: ${res.reason}`)
    }
  }

  throw new Error(`FORBIDDEN: ${lastReason} (requires one of: ${keys.join(', ')})`)
}
