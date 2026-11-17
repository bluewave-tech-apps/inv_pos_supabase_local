/**
 * Server Request Guard Helper for Customer Management Server Functions & REST Routes
 * Feature: 018-customer-management
 */

import { getTenantContext, type TenantContext } from '@/modules/products/api/tenant-context.server';
import {
  customerAuthService,
  CustomerAuthError,
  type CustomerAccessEvaluation,
} from '../services/customer-auth.service';

export interface AuthorizedCustomerContext extends TenantContext {
  employeeId: bigint;
  authUserId: string | null;
  evaluation: CustomerAccessEvaluation;
}

export async function requireAuthorizedCustomerContext(
  requiredPermission: string,
  options?: { branchId?: string | bigint | null; warehouseId?: string | bigint | null }
): Promise<AuthorizedCustomerContext> {
  const ctx = await getTenantContext();
  if (!ctx.employeeId) {
    throw new CustomerAuthError(
      'Authentication required: active employee session is missing.',
      'UNAUTHORIZED'
    );
  }

  const evaluation = await customerAuthService.assertAuthorized({
    companyId: ctx.companyId,
    employeeId: ctx.employeeId,
    requiredPermission,
    branchId: options?.branchId ?? null,
    warehouseId: options?.warehouseId ?? null,
  });

  return {
    ...ctx,
    employeeId: ctx.employeeId,
    authUserId: ctx.userId ?? null,
    evaluation,
  };
}
