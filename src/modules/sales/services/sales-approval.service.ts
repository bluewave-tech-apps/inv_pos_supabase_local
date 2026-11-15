/**
 * Sales Approval Workflow Service (T017)
 * Feature: 016-sales-management
 * Manages commercial exception approvals independent of RBAC checks.
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { ApprovalType } from '../types/sales.types';
import { salesAuditService } from './sales-audit.service';
import { SalesAuthError } from './sales-auth.service';

export interface RequestApprovalInput {
  companyId: string | bigint;
  salesOrderId: string | bigint;
  approvalType: ApprovalType;
  requestedByEmployeeId: string | bigint;
  originalValue: Record<string, unknown>;
  requestedValue: Record<string, unknown>;
  requestReason: string;
}

export interface DecideApprovalInput {
  approvalId: string | bigint;
  decidedByEmployeeId: string | bigint;
  decision: 'APPROVED' | 'REJECTED';
  decisionNotes?: string;
}

export class SalesApprovalService {
  /**
   * Requests approval for a commercial exception and puts order into PENDING_APPROVAL.
   */
  async requestApprovalInTx(
    tx: Prisma.TransactionClient,
    input: RequestApprovalInput
  ) {
    const companyId = BigInt(String(input.companyId));
    const salesOrderId = BigInt(String(input.salesOrderId));
    const requesterId = BigInt(String(input.requestedByEmployeeId));

    const approval = await tx.salesOrderApproval.create({
      data: {
        companyId,
        salesOrderId,
        approvalType: input.approvalType,
        status: 'PENDING',
        requestedByEmployeeId: requesterId,
        originalValue: input.originalValue as Prisma.InputJsonValue,
        requestedValue: input.requestedValue as Prisma.InputJsonValue,
        requestReason: input.requestReason,
      },
    });

    await tx.salesOrder.update({
      where: { id: salesOrderId },
      data: {
        status: 'PENDING_APPROVAL',
        approvalStatus: 'PENDING',
      },
    });

    await salesAuditService.recordInTx(tx, {
      companyId,
      entityName: 'sales_order_approvals',
      entityId: approval.id,
      action: 'CREATE',
      employeeId: requesterId,
      newState: {
        salesOrderId: salesOrderId.toString(),
        approvalType: input.approvalType,
        reason: input.requestReason,
      },
    });

    return approval;
  }

  /**
   * Decides a pending approval request, strictly enforcing dual-control
   * (no self-approval).
   */
  async decideApproval(input: DecideApprovalInput) {
    const approvalId = BigInt(String(input.approvalId));
    const deciderId = BigInt(String(input.decidedByEmployeeId));

    return prisma.$transaction(async (tx) => {
      const approval = await tx.salesOrderApproval.findUnique({
        where: { id: approvalId },
        include: { salesOrder: true },
      });

      if (!approval) {
        throw new Error(`Approval request #${approvalId.toString()} not found.`);
      }
      if (approval.status !== 'PENDING') {
        throw new Error(`Approval request #${approvalId.toString()} is already ${approval.status}.`);
      }
      if (approval.requestedByEmployeeId === deciderId) {
        throw new SalesAuthError(
          'Dual-control policy forbids self-approval of commercial exceptions.',
          'SELF_APPROVAL_FORBIDDEN'
        );
      }

      const updated = await tx.salesOrderApproval.update({
        where: { id: approvalId },
        data: {
          status: input.decision,
          approvedByEmployeeId: deciderId,
          decisionNotes: input.decisionNotes ?? null,
          decidedAt: new Date(),
        },
      });

      // Check remaining pending approvals on the order
      const remainingPending = await tx.salesOrderApproval.count({
        where: {
          salesOrderId: approval.salesOrderId,
          status: 'PENDING',
        },
      });

      if (input.decision === 'REJECTED') {
        await tx.salesOrder.update({
          where: { id: approval.salesOrderId },
          data: {
            approvalStatus: 'REJECTED',
            status: 'DRAFT',
          },
        });
      } else if (remainingPending === 0) {
        await tx.salesOrder.update({
          where: { id: approval.salesOrderId },
          data: {
            approvalStatus: 'APPROVED',
            isCreditHold:
              approval.approvalType === 'CREDIT_LIMIT_OVERRIDE'
                ? false
                : approval.salesOrder.isCreditHold,
          },
        });
      }

      await salesAuditService.recordInTx(tx, {
        companyId: approval.companyId,
        entityName: 'sales_order_approvals',
        entityId: approval.id,
        action: 'APPROVE',
        employeeId: deciderId,
        previousState: { status: 'PENDING' },
        newState: {
          status: input.decision,
          decisionNotes: input.decisionNotes ?? null,
          salesOrderId: approval.salesOrderId.toString(),
        },
      });

      return updated;
    });
  }

  async listPendingApprovals(companyId: string | bigint) {
    const rows = await prisma.salesOrderApproval.findMany({
      where: {
        companyId: BigInt(String(companyId)),
        status: 'PENDING',
      },
      include: {
        salesOrder: {
          select: {
            id: true,
            orderNumber: true,
            grandTotal: true,
            customer: { select: { name: true, customerCode: true } },
          },
        },
        requestedByEmployee: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
      },
      orderBy: { requestedAt: 'asc' },
    });

    return rows.map((r) => ({
      id: r.id.toString(),
      salesOrderId: r.salesOrderId.toString(),
      orderNumber: r.salesOrder.orderNumber,
      customerName: r.salesOrder.customer.name,
      grandTotal: r.salesOrder.grandTotal.toString(),
      approvalType: r.approvalType,
      status: r.status,
      requestedBy: `${r.requestedByEmployee.firstName} ${r.requestedByEmployee.lastName}`.trim(),
      requestReason: r.requestReason,
      originalValue: r.originalValue,
      requestedValue: r.requestedValue,
      requestedAt: r.requestedAt.toISOString(),
    }));
  }
}

export const salesApprovalService = new SalesApprovalService();
