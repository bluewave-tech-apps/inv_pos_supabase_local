/**
 * Purchasing Audit Service for Sensitive Financial & Inventory Events
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/purchasing-audit.service
 */

import { prisma } from '@/lib/db/prisma';

export class PurchasingAuditService {
  /**
   * Log Purchase Order approval / rejection / return decision
   */
  async logPOApproval(params: {
    purchaseOrderId: string;
    employeeId?: string;
    decision: string;
    comments?: string;
    revisionNumber: number;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: `PURCHASING_PO_${params.decision.toUpperCase()}`,
        targetEntityType: 'PURCHASE_ORDER',
        targetEntityId: params.purchaseOrderId,
        reason: params.comments || null,
        newValues: {
          decision: params.decision,
          revisionNumber: params.revisionNumber,
        },
      },
    });
  }

  /**
   * Log Goods Receipt posting to perpetual inventory ledger
   */
  async logReceiptPosting(params: {
    receiptId: string;
    employeeId?: string;
    receiptNumber: string;
    inventoryTransactionId: string;
    totalBaseUnits: string;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: 'PURCHASING_RECEIPT_POSTED',
        targetEntityType: 'PURCHASE_RECEIPT',
        targetEntityId: params.receiptId,
        newValues: {
          receiptNumber: params.receiptNumber,
          inventoryTransactionId: params.inventoryTransactionId,
          totalBaseUnits: params.totalBaseUnits,
        },
      },
    });
  }

  /**
   * Log Goods Receipt Reversal compensating transaction
   */
  async logReceiptReversal(params: {
    reversalId: string;
    receiptId: string;
    employeeId?: string;
    reversalNumber: string;
    reversalReason: string;
    reversedUnits: string;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        actorEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
        eventType: 'PURCHASING_RECEIPT_REVERSED',
        targetEntityType: 'PURCHASE_RECEIPT_REVERSAL',
        targetEntityId: params.reversalId,
        reason: params.reversalReason,
        newValues: {
          purchaseReceiptId: params.receiptId,
          reversalNumber: params.reversalNumber,
          reversedUnits: params.reversedUnits,
        },
      },
    });
  }

  /**
   * Log significant purchase price variance
   */
  async logPriceVariance(params: {
    varianceId: string;
    supplierId: string;
    productId: string;
    varianceUnitAmount: string;
    variancePercent: string;
  }) {
    return await prisma.securityAuditLog.create({
      data: {
        eventType: 'PURCHASING_PRICE_VARIANCE_RECORDED',
        targetEntityType: 'PURCHASE_PRICE_VARIANCE',
        targetEntityId: params.varianceId,
        newValues: {
          supplierId: params.supplierId,
          productId: params.productId,
          varianceUnitAmount: params.varianceUnitAmount,
          variancePercent: params.variancePercent,
        },
      },
    });
  }
}

