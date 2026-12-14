/**
 * Supplier Audit Logging Service
 * Feature: 009-supplier-management
 * Provides immutable audit logging for supplier status transitions,
 * sensitive banking access unmasking, document verifications, and approvals.
 * @module modules/suppliers/services/supplier-audit.service
 */

import { prisma } from '@/lib/db/prisma';

export class SupplierAuditService {
  /**
   * Log supplier lifecycle status transition to both supplier_status_history and security_audit_log
   */
  async logStatusTransition(params: {
    supplierId: string;
    fromStatus: string;
    toStatus: string;
    reason: string;
    employeeId: string;
    recordHistory?: boolean;
  }) {
    const supplierId = BigInt(params.supplierId);
    const employeeId = BigInt(params.employeeId);

    // 1. Insert into append-only supplier_status_history unless caller already inserted it in a transaction
    let historyRecord = null;
    if (params.recordHistory !== false) {
      historyRecord = await (prisma as any).supplierStatusHistory.create({
        data: {
          supplierId,
          fromStatus: params.fromStatus,
          toStatus: params.toStatus,
          reason: params.reason,
          changedByEmployeeId: employeeId,
        },
      });
    }

    // 2. Insert into enterprise security_audit_log
    await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: employeeId,
        eventType: `SUPPLIER_STATUS_${params.toStatus}`,
        targetEntityType: 'SUPPLIER',
        targetEntityId: params.supplierId,
        reason: params.reason,
        oldValues: { status: params.fromStatus },
        newValues: { status: params.toStatus },
      },
    });

    return historyRecord;
  }

  /**
   * Log sensitive banking coordinates unmask event
   */
  async logBankingUnmask(params: {
    supplierId: string;
    bankAccountId: string;
    employeeId?: string | null;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: 'SUPPLIER_BANK_ACCOUNT_UNMASKED',
        targetEntityType: 'SUPPLIER_BANK_ACCOUNT',
        targetEntityId: params.bankAccountId,
        reason: 'Sensitive banking details unmasked by authorized financial officer',
        newValues: {
          supplierId: params.supplierId,
          bankAccountId: params.bankAccountId,
          timestamp: new Date().toISOString(),
        },
      },
    });
  }

  /**
   * Log bank account verification decision
   */
  async logBankVerification(params: {
    supplierId: string;
    bankAccountId: string;
    decision: 'VERIFIED' | 'REJECTED';
    rejectionReason?: string;
    employeeId?: string | null;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: `SUPPLIER_BANK_ACCOUNT_${params.decision}`,
        targetEntityType: 'SUPPLIER_BANK_ACCOUNT',
        targetEntityId: params.bankAccountId,
        reason: params.rejectionReason || null,
        newValues: {
          supplierId: params.supplierId,
          decision: params.decision,
          verifiedAt: new Date().toISOString(),
        },
      },
    });
  }

  /**
   * Log statutory compliance document verification
   */
  async logDocumentVerification(params: {
    supplierId: string;
    documentId: string;
    documentType: string;
    decision: 'VERIFIED' | 'REJECTED';
    rejectionReason?: string;
    employeeId?: string | null;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: `SUPPLIER_DOCUMENT_${params.decision}`,
        targetEntityType: 'SUPPLIER_DOCUMENT',
        targetEntityId: params.documentId,
        reason: params.rejectionReason || null,
        newValues: {
          supplierId: params.supplierId,
          documentType: params.documentType,
          decision: params.decision,
          verifiedAt: new Date().toISOString(),
        },
      },
    });
  }

  /**
   * Log price schedule approval or rejection
   */
  async logPriceScheduleApproval(params: {
    supplierId: string;
    priceScheduleId: string;
    decision: 'APPROVED' | 'REJECTED';
    comments?: string;
    employeeId?: string | null;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: `SUPPLIER_PRICE_SCHEDULE_${params.decision}`,
        targetEntityType: 'SUPPLIER_PRODUCT_PRICE',
        targetEntityId: params.priceScheduleId,
        reason: params.comments || null,
        newValues: {
          supplierId: params.supplierId,
          priceScheduleId: params.priceScheduleId,
          decision: params.decision,
        },
      },
    });
  }

  /**
   * Log performance evaluation approval
   */
  async logEvaluationApproval(params: {
    supplierId: string;
    evaluationId: string;
    decision: 'APPROVED' | 'REJECTED';
    overallScore: number;
    grade: string;
    comments?: string;
    employeeId?: string | null;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: `SUPPLIER_EVALUATION_${params.decision}`,
        targetEntityType: 'SUPPLIER_EVALUATION',
        targetEntityId: params.evaluationId,
        reason: params.comments || null,
        newValues: {
          supplierId: params.supplierId,
          decision: params.decision,
          overallScore: params.overallScore,
          grade: params.grade,
        },
      },
    });
  }

  /**
   * Log generic security or auditing event for supplier domain
   */
  async logSecurityEvent(params: {
    supplierId: bigint | string;
    action: string;
    actorEmployeeId?: bigint | string | null;
    details?: string | null;
    oldValues?: any;
    newValues?: any;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.actorEmployeeId ? BigInt(params.actorEmployeeId) : null,
        eventType: `SUPPLIER_${params.action}`,
        targetEntityType: 'SUPPLIER',
        targetEntityId: params.supplierId.toString(),
        reason: params.details || null,
        oldValues: params.oldValues ?? undefined,
        newValues: params.newValues ?? undefined,
      },
    });
  }
}
