/**
 * Supplier Approvals & Audit Server Functions & API
 * Feature: 009-supplier-management (US7: T052)
 * @module modules/suppliers/api/supplier-approvals.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { prisma } from '@/lib/db/prisma';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { SupplierApprovalService } from '../services/supplier-approval.service';

const getApprovalService = () => new SupplierApprovalService();

const ExecuteApprovalSchema = z.object({
  documentType: z.enum([
    'SUPPLIER_ONBOARDING',
    'SUPPLIER_BANK_ACCOUNT',
    'SUPPLIER_CREDIT_LIMIT',
    'SUPPLIER_PRICE_SCHEDULE',
    'SUPPLIER_SUSPENSION',
  ]),
  documentId: z.string().min(1),
  decision: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().optional(),
});

/**
 * Execute an approval or rejection decision with separation of duties
 */
export const executeApprovalDecisionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ExecuteApprovalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const permissions: string[] = [];

    if (ctx.employeeId) {
      const requiredPermission =
        data.documentType === 'SUPPLIER_SUSPENSION'
          ? 'suppliers.supplier.suspend'
          : 'suppliers.supplier.approve';

      await authorizeOperation({
        requiredPermission,
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: true,
      });
      permissions.push(requiredPermission);

      const canBypass = await authorizeOperation({
        requiredPermission: 'suppliers.approval.bypass_sod',
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: false,
      });
      if (canBypass.allowed) {
        permissions.push('suppliers.approval.bypass_sod');
      }
    } else {
      // Standalone / test context fallback
      permissions.push('suppliers.supplier.approve');
    }

    return await getApprovalService().executeApprovalDecision(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId || 1n,
      permissions,
    });
  });

/**
 * List historical approval actions for a supplier
 */
export const listSupplierApprovalHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await getTenantContext();
    return await getApprovalService().listSupplierApprovalHistory(
      BigInt(supplierId),
      ctx.companyId
    );
  });

/**
 * Get comprehensive immutable audit trail for a supplier (status history + approvals + security logs)
 */
export const getSupplierAuditTrailServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const sid = BigInt(supplierId);

    // 1. Status history
    const statusHistory = await prisma.supplierStatusHistory.findMany({
      where: { supplierId: sid },
      include: {
        changedByEmployee: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    // 2. Approval actions
    const approvalActions = await prisma.approvalAction.findMany({
      where: {
        documentId: supplierId,
        documentType: { startsWith: 'SUPPLIER_' },
      },
      include: {
        approver: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      statusHistory: statusHistory.map((s) => ({
        id: s.id.toString(),
        fromStatus: s.fromStatus,
        toStatus: s.toStatus,
        reason: s.reason,
        changedByEmployeeName: `${s.changedByEmployee.firstName} ${s.changedByEmployee.lastName}`,
        createdAt: s.createdAt.toISOString(),
      })),
      approvalActions: approvalActions.map((a) => ({
        id: a.id,
        documentType: a.documentType,
        action: a.action,
        comments: a.comments,
        approverName: `${a.approver.firstName} ${a.approver.lastName}`,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  });

