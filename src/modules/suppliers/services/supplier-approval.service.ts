/**
 * Supplier Approval Workflow & Separation of Duties Service
 * Feature: 009-supplier-management (US7: T051)
 * Enforces systemic separation of duties (no self-approval) and routes approvals to approval_actions.
 * @module modules/suppliers/services/supplier-approval.service
 */

import { prisma } from '@/lib/db/prisma';
import { SupplierStatus } from '../types/supplier.types';
import { SupplierService } from './supplier.service';
import { SupplierAuditService } from './supplier-audit.service';

export interface ExecuteApprovalDecisionInput {
  documentType:
    | 'SUPPLIER_ONBOARDING'
    | 'SUPPLIER_BANK_ACCOUNT'
    | 'SUPPLIER_CREDIT_LIMIT'
    | 'SUPPLIER_PRICE_SCHEDULE'
    | 'SUPPLIER_SUSPENSION';
  documentId: string;
  decision: 'APPROVED' | 'REJECTED';
  comments?: string;
}

export interface ApprovalActionDTO {
  id: string;
  documentType: string;
  documentId: string;
  approverEmployeeId: string;
  approverEmployeeName: string;
  action: 'APPROVED' | 'REJECTED' | 'CANCELLED';
  comments: string | null;
  createdAt: string;
}

export class SupplierApprovalService {
  private supplierService: SupplierService;
  private auditService: SupplierAuditService;

  constructor() {
    this.supplierService = new SupplierService();
    this.auditService = new SupplierAuditService();
  }

  /**
   * Execute formal approval or rejection on a supplier document with separation of duties check
   */
  async executeApprovalDecision(
    input: ExecuteApprovalDecisionInput,
    context: { companyId: bigint; employeeId: bigint; permissions: string[] }
  ): Promise<ApprovalActionDTO> {
    if (input.decision === 'REJECTED' && (!input.comments || input.comments.trim().length === 0)) {
      throw new Error('Rejection comments are mandatory. Please provide a formal justification.');
    }

    // Determine submitter to enforce separation of duties
    const submitterEmployeeId = await this.resolveSubmitterEmployeeId(
      input.documentType,
      input.documentId,
      context.companyId
    );

    const isSelfApproval = submitterEmployeeId && submitterEmployeeId === context.employeeId;
    if (isSelfApproval) {
      const hasBypassPermission = context.permissions.includes('suppliers.approval.bypass_sod');
      if (!hasBypassPermission) {
        throw new Error(
          'SeparationOfDutiesError: Cannot approve your own request. Separation of duties prohibits self-approval. A distinct approver with \'suppliers.supplier.approve\' permission is required unless holding \'suppliers.approval.bypass_sod\'.'
        );
      }
    }

    // Record formal approval action in approval_actions
    const actionRecord = await prisma.approvalAction.create({
      data: {
        documentType: input.documentType,
        documentId: input.documentId,
        approverEmployeeId: context.employeeId,
        action: input.decision,
        approvalLevel: 1,
        comments: input.comments || null,
      },
      include: {
        approver: true,
      },
    });

    // Commit downstream state transitions based on entity
    if (input.documentType === 'SUPPLIER_ONBOARDING') {
      const supplierId = BigInt(input.documentId);
      if (input.decision === 'APPROVED') {
        await this.supplierService.transitionStatus(
          {
            supplierId: input.documentId,
            toStatus: SupplierStatus.ACTIVE,
            reason: input.comments || 'Formal onboarding approval granted.',
          },
          context.employeeId.toString()
        );
      } else {
        await this.supplierService.transitionStatus(
          {
            supplierId: input.documentId,
            toStatus: SupplierStatus.DRAFT,
            reason: input.comments || 'Onboarding rejected.',
          },
          context.employeeId.toString()
        );
      }
    } else if (input.documentType === 'SUPPLIER_SUSPENSION') {
      if (input.decision === 'APPROVED') {
        await this.supplierService.transitionStatus(
          {
            supplierId: input.documentId,
            toStatus: SupplierStatus.SUSPENDED,
            reason: input.comments || 'Supplier suspension approved.',
          },
          context.employeeId.toString()
        );
      }
    }

    await this.auditService.logSecurityEvent({
      supplierId: input.documentId,
      action: `APPROVAL_${input.decision}`,
      actorEmployeeId: context.employeeId,
      details: `${input.decision} decision on ${input.documentType} (Action ID: ${actionRecord.id})${isSelfApproval ? ' [Self-Approved via bypass_sod privilege]' : ''}`,
    });

    return {
      id: actionRecord.id,
      documentType: actionRecord.documentType,
      documentId: actionRecord.documentId,
      approverEmployeeId: actionRecord.approverEmployeeId.toString(),
      approverEmployeeName: `${actionRecord.approver.firstName} ${actionRecord.approver.lastName}`,
      action: actionRecord.action as any,
      comments: actionRecord.comments,
      createdAt: actionRecord.createdAt.toISOString(),
    };
  }

  /**
   * List all historical approval and audit actions for a supplier
   */
  async listSupplierApprovalHistory(
    supplierId: bigint,
    companyId: bigint
  ): Promise<ApprovalActionDTO[]> {
    const actions = await prisma.approvalAction.findMany({
      where: {
        documentId: supplierId.toString(),
        documentType: { startsWith: 'SUPPLIER_' },
      },
      include: {
        approver: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return actions.map((a) => ({
      id: a.id,
      documentType: a.documentType,
      documentId: a.documentId,
      approverEmployeeId: a.approverEmployeeId.toString(),
      approverEmployeeName: `${a.approver.firstName} ${a.approver.lastName}`,
      action: a.action as any,
      comments: a.comments,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  /**
   * Resolves the original submitter/creator of the document to enforce separation of duties
   */
  private async resolveSubmitterEmployeeId(
    documentType: string,
    documentId: string,
    companyId: bigint
  ): Promise<bigint | null> {
    if (documentType === 'SUPPLIER_ONBOARDING' || documentType === 'SUPPLIER_SUSPENSION') {
      const supplierId = BigInt(documentId);
      // Find the most recent transition into PENDING_APPROVAL
      const history = await prisma.supplierStatusHistory.findFirst({
        where: {
          supplierId,
          toStatus: SupplierStatus.PENDING_APPROVAL,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (history) {
        return history.changedByEmployeeId;
      }

      // Fallback: look at supplier security audit log
      const audit = await prisma.securityAuditLog.findFirst({
        where: {
          targetEntityId: documentId,
          eventType: 'SUPPLIER_STATUS_PENDING_APPROVAL',
        },
        orderBy: { id: 'desc' },
      });

      return audit?.actorEmployeeId || null;
    }

    if (documentType === 'SUPPLIER_PRICE_SCHEDULE') {
      const schedule = await prisma.supplierProductPrice.findFirst({
        where: { id: BigInt(documentId) },
      });
      // price schedule creator can be tracked via audit
      const audit = await prisma.securityAuditLog.findFirst({
        where: {
          eventType: 'SUPPLIER_PRICE_SCHEDULE_CREATED',
          reason: { contains: documentId },
        },
      });
      return audit?.actorEmployeeId || null;
    }

    return null;
  }
}
