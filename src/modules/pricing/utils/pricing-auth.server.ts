/**
 * Server-side RBAC authorization helper for Pricing Engine API server functions.
 * Feature: 012-price-list-engine
 * @module modules/pricing/utils/pricing-auth.server
 */

import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'

/**
 * Authorize the current authenticated session against one or more permission keys.
 * Returns the authenticated actor employeeId and authoritative companyId on success,
 * or throws FORBIDDEN/UNAUTHORIZED.
 */
export async function requirePricingPermission(
  permissions: string | string[]
): Promise<{ employeeId: string; companyId: string }> {
  const keys = Array.isArray(permissions) ? permissions : [permissions]
  const ctx = await requireAuthenticatedContext({ requiredPermission: keys })
  return {
    employeeId: ctx.employeeId.toString(),
    companyId: ctx.companyId.toString(),
  }
}

export async function assertPriceListOwnedByCompany(
  priceListId: string,
  companyId: string
): Promise<void> {
  const record = await prisma.priceList.findFirst({
    where: { id: BigInt(priceListId), companyId: BigInt(companyId) },
    select: { id: true },
  })
  if (!record) {
    throw new Error('PRICE_LIST_NOT_FOUND: Price list does not belong to your company.')
  }
}

export async function assertPriceVersionOwnedByCompany(
  versionId: string,
  companyId: string
): Promise<void> {
  const record = await prisma.priceListVersion.findFirst({
    where: {
      id: BigInt(versionId),
      priceList: { companyId: BigInt(companyId) },
    },
    select: { id: true },
  })
  if (!record) {
    throw new Error('VERSION_NOT_FOUND: Price list version does not belong to your company.')
  }
}

export async function assertPriceItemOwnedByCompany(
  priceListItemId: string,
  companyId: string
): Promise<void> {
  const record = await prisma.priceListItem.findFirst({
    where: {
      id: BigInt(priceListItemId),
      version: { priceList: { companyId: BigInt(companyId) } },
    },
    select: { id: true },
  })
  if (!record) {
    throw new Error('PRICE_ITEM_NOT_FOUND: Price list item does not belong to your company.')
  }
}

export async function assertPriceAssignmentOwnedByCompany(
  assignmentId: string,
  companyId: string
): Promise<void> {
  const record = await prisma.priceListAssignment.findFirst({
    where: { id: BigInt(assignmentId), companyId: BigInt(companyId) },
    select: { id: true },
  })
  if (!record) {
    throw new Error('ASSIGNMENT_NOT_FOUND: Scope assignment does not belong to your company.')
  }
}
