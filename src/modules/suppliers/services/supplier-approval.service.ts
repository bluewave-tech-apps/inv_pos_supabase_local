/**
 * Supplier Approval Workflow & Separation of Duties Service
 * Feature: 009-supplier-management (US7: T051)
 * Enforces systemic separation of duties (no self-approval) and routes approvals to approval_actions.
 * @module modules/suppliers/services/supplier-approval.service
 */

import { prisma } from '@/lib/db/prisma';
import { SupplierStatus } from '../types/supplier.types';
import { parseBigIntId } from '../utils/supplier-auth.server';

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
  /**
   * Execute formal approval or rejection on a supplier document with separation of duties & atomic transaction
   */
  async executeApprovalDecision(
    input: ExecuteApprovalDecisionInput,
    context: { companyId: bigint; employeeId: bigint; permissions: string[] }
  ): Promise<ApprovalActionDTO> {
    if (input.decision === 'REJECTED' && (!input.comments || input.comments.trim().length === 0)) {
      throw new Error('Rejection comments are mandatory. Please provide a formal justification.');
    }

    const docIdBigInt = parseBigIntId(input.documentId, 'documentId');
    const owned = await this.verifyCompanyOwnershipAndResolveSubmitter(
      input.documentType,
      docIdBigInt,
      context.companyId
    );

    const isSelfApproval =
      owned.submitterEmployeeId !== null && owned.submitterEmployeeId === context.employeeId;
    if (isSelfApproval) {
      const hasBypassPermission = context.permissions.includes('suppliers.approval.bypass_sod');
      if (!hasBypassPermission) {
        throw new Error(
          'SeparationOfDutiesError: Cannot approve your own request. Separation of duties prohibits self-approval. A distinct approver with \'suppliers.supplier.approve\' permission is required unless holding \'suppliers.approval.bypass_sod\'.'
        );
      }
    }

    const actionRecord = await prisma.$transaction(async (tx) => {
      const record = await tx.approvalAction.create({
        data: {
          documentType: input.documentType,
          documentId: docIdBigInt.toString(),
          approverEmployeeId: context.employeeId,
          action: input.decision,
          approvalLevel: 1,
          comments: input.comments || null,
        },
        include: {
          approver: true,
        },
      });

      if (input.documentType === 'SUPPLIER_ONBOARDING') {
        const toStatus =
          input.decision === 'APPROVED' ? SupplierStatus.ACTIVE : SupplierStatus.DRAFT;
        const supplier = await tx.supplier.findFirst({
          where: { id: owned.supplierId, companyId: context.companyId },
          select: { status: true },
        });
        if (!supplier) {
          throw new Error('Supplier not found in your company');
        }
        await tx.supplier.update({
          where: { id: owned.supplierId },
          data: {
            status: toStatus,
            isActive: toStatus === SupplierStatus.ACTIVE,
          },
        });
        await tx.supplierStatusHistory.create({
          data: {
            supplierId: owned.supplierId,
            fromStatus: supplier.status,
            toStatus,
            reason:
              input.comments ||
              (input.decision === 'APPROVED'
                ? 'Formal onboarding approval granted.'
                : 'Onboarding rejected.'),
            changedByEmployeeId: context.employeeId,
          },
        });
        await tx.securityAuditLog.create({
          data: {
            actorEmployeeId: context.employeeId,
            eventType: `SUPPLIER_STATUS_${toStatus}`,
            targetEntityType: 'SUPPLIER',
            targetEntityId: owned.supplierId.toString(),
            reason:
              input.comments ||
              (input.decision === 'APPROVED'
                ? 'Formal onboarding approval granted.'
                : 'Onboarding rejected.'),
            oldValues: { status: supplier.status },
            newValues: { status: toStatus },
          },
        });
      } else if (input.documentType === 'SUPPLIER_SUSPENSION' && input.decision === 'APPROVED') {
        const supplier = await tx.supplier.findFirst({
          where: { id: owned.supplierId, companyId: context.companyId },
          select: { status: true },
        });
        if (!supplier) {
          throw new Error('Supplier not found in your company');
        }
        await tx.supplier.update({
          where: { id: owned.supplierId },
          data: {
            status: SupplierStatus.SUSPENDED,
            isActive: false,
          },
        });
        await tx.supplierStatusHistory.create({
          data: {
            supplierId: owned.supplierId,
            fromStatus: supplier.status,
            toStatus: SupplierStatus.SUSPENDED,
            reason: input.comments || 'Supplier suspension approved.',
            changedByEmployeeId: context.employeeId,
          },
        });
        await tx.securityAuditLog.create({
          data: {
            actorEmployeeId: context.employeeId,
            eventType: `SUPPLIER_STATUS_${SupplierStatus.SUSPENDED}`,
            targetEntityType: 'SUPPLIER',
            targetEntityId: owned.supplierId.toString(),
            reason: input.comments || 'Supplier suspension approved.',
            oldValues: { status: supplier.status },
            newValues: { status: SupplierStatus.SUSPENDED },
          },
        });
      } else if (input.documentType === 'SUPPLIER_BANK_ACCOUNT') {
        await tx.supplierBankAccount.update({
          where: { id: docIdBigInt },
          data: {
            verificationStatus: input.decision === 'APPROVED' ? 'VERIFIED' : 'REJECTED',
            verifiedByEmployeeId: context.employeeId,
            verifiedAt: new Date(),
          },
        });
      } else if (input.documentType === 'SUPPLIER_PRICE_SCHEDULE') {
        await tx.supplierProductPrice.update({
          where: { id: docIdBigInt },
          data: {
            status: input.decision,
            approvedByEmployeeId: context.employeeId,
            approvedAt: new Date(),
          },
        });
      }

      await tx.securityAuditLog.create({
        data: {
          actorEmployeeId: context.employeeId,
          eventType: `SUPPLIER_APPROVAL_${input.decision}`,
          targetEntityType: 'SUPPLIER',
          targetEntityId: owned.supplierId.toString(),
          reason: `${input.decision} decision on ${input.documentType} (Action ID: ${record.id})${
            isSelfApproval ? ' [Self-Approved via bypass_sod privilege]' : ''
          }`,
        },
      });

      return record;
    });

    return {
      id: actionRecord.id,
      documentType: actionRecord.documentType,
      documentId: actionRecord.documentId,
      approverEmployeeId: actionRecord.approverEmployeeId.toString(),
      approverEmployeeName: `${actionRecord.approver.firstName} ${actionRecord.approver.lastName}`,
      action: actionRecord.action as 'APPROVED' | 'REJECTED' | 'CANCELLED',
      comments: actionRecord.comments,
      createdAt: actionRecord.createdAt.toISOString(),
    };
  }

  /**
   * List all historical approval actions for a supplier (strictly scoped by companyId)
   */
  async listSupplierApprovalHistory(
    supplierId: bigint,
    companyId: bigint
  ): Promise<ApprovalActionDTO[]> {
    const ownedSupplier = await prisma.supplier.findFirst({
      where: { id: supplierId, companyId },
      select: { id: true },
    });
    if (!ownedSupplier) {
      throw new Error('FORBIDDEN: Supplier not found in your company');
    }

    const actions = await prisma.approvalAction.findMany({
      where: {
        documentId: supplierId.toString(),
        documentType: { startsWith: 'SUPPLIER_' },
        approver: { primaryBranch: { companyId } },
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
      action: a.action as 'APPROVED' | 'REJECTED' | 'CANCELLED',
      comments: a.comments,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  /**
   * Verify strict tenant ownership across all 5 document types and resolve original submitter for SoD
   */
  private async verifyCompanyOwnershipAndResolveSubmitter(
    documentType: ExecuteApprovalDecisionInput['documentType'],
    documentId: bigint,
    companyId: bigint
  ): Promise<{ supplierId: bigint; submitterEmployeeId: bigint | null }> {
    if (
      documentType === 'SUPPLIER_ONBOARDING' ||
      documentType === 'SUPPLIER_SUSPENSION' ||
      documentType === 'SUPPLIER_CREDIT_LIMIT'
    ) {
      const supplier = await prisma.supplier.findFirst({
        where: { id: documentId, companyId },
        select: { id: true },
      });
      if (!supplier) {
        throw new Error('FORBIDDEN: Target supplier not found in your company');
      }

      if (documentType === 'SUPPLIER_CREDIT_LIMIT') {
        const audit = await prisma.securityAuditLog.findFirst({
          where: {
            targetEntityId: documentId.toString(),
            eventType: 'SUPPLIER_FINANCIAL_TERMS_UPDATED',
          },
          orderBy: { id: 'desc' },
        });
        return {
          supplierId: supplier.id,
          submitterEmployeeId: audit?.actorEmployeeId || null,
        };
      }

      const history = await prisma.supplierStatusHistory.findFirst({
        where: {
          supplierId: supplier.id,
          toStatus: SupplierStatus.PENDING_APPROVAL,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (history) {
        return { supplierId: supplier.id, submitterEmployeeId: history.changedByEmployeeId };
      }

      const audit = await prisma.securityAuditLog.findFirst({
        where: {
          targetEntityId: supplier.id.toString(),
          eventType: 'SUPPLIER_STATUS_PENDING_APPROVAL',
        },
        orderBy: { id: 'desc' },
      });
      return { supplierId: supplier.id, submitterEmployeeId: audit?.actorEmployeeId || null };
    }

    if (documentType === 'SUPPLIER_BANK_ACCOUNT') {
      const account = await prisma.supplierBankAccount.findFirst({
        where: { id: documentId, supplier: { companyId } },
        select: { id: true, supplierId: true },
      });
      if (!account) {
        throw new Error('FORBIDDEN: Target bank account not found in your company');
      }
      const audit = await prisma.securityAuditLog.findFirst({
        where: {
          targetEntityId: account.supplierId.toString(),
          eventType: 'SUPPLIER_BANK_ACCOUNT_CREATED',
        },
        orderBy: { id: 'desc' },
      });
      return { supplierId: account.supplierId, submitterEmployeeId: audit?.actorEmployeeId || null };
    }

    // SUPPLIER_PRICE_SCHEDULE
    const schedule = await prisma.supplierProductPrice.findFirst({
      where: { id: documentId, supplierProduct: { supplier: { companyId } } },
      select: { id: true, supplierProduct: { select: { supplierId: true } } },
    });
    if (!schedule) {
      throw new Error('FORBIDDEN: Target price schedule not found in your company');
    }
    const audit = await prisma.securityAuditLog.findFirst({
      where: {
        targetEntityId: schedule.supplierProduct.supplierId.toString(),
        eventType: 'SUPPLIER_PRICE_SCHEDULE_CREATED',
      },
      orderBy: { id: 'desc' },
    });
    return {
      supplierId: schedule.supplierProduct.supplierId,
      submitterEmployeeId: audit?.actorEmployeeId || null,
    };
  }
}
