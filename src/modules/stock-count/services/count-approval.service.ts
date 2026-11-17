/**
 * Stock Count Multi-Tier Approval & Atomic Adjustment Posting Service
 * Feature: 019-stock-count-management (T053)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { countLockService } from './count-lock.service';
import { countSessionService } from './count-session.service';
import { countAuditService } from './count-audit.service';
import {
  SubmitForApprovalSchema,
  ApproveCountSessionSchema,
  RejectCountSessionSchema,
  PostAdjustmentsSchema,
  type SubmitForApprovalInput,
  type ApproveCountSessionInput,
  type RejectCountSessionInput,
  type PostAdjustmentsInput,
} from '../schemas/count-approval.schema';
import {
  toCountDecimal,
  formatQty4,
  formatCost4,
} from '../utils/count-math';

export class CountApprovalService {
  private stockEngine: StockPostingEngine;

  constructor() {
    this.stockEngine = new StockPostingEngine();
  }

  /**
   * Submit count session for supervisor/managerial approval
   */
  async submitForApproval(input: SubmitForApprovalInput, actorEmployeeId: string) {
    const validated = SubmitForApprovalSchema.parse(input);

    const session = await prisma.inventoryCountSession.findUnique({
      where: { id: validated.sessionId },
      include: {
        variances: true,
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${validated.sessionId}`);
    }

    const validSubmitStatuses = [
      'RELEASED',
      'IN_PROGRESS',
      'COUNT_COMPLETED',
      'UNDER_REVIEW',
      'RECOUNT_REQUIRED',
    ];
    if (!validSubmitStatuses.includes(session.status)) {
      throw new Error(
        `Session cannot be submitted for approval from status: ${session.status}`
      );
    }

    // Check for unresolved required recounts
    const openRecounts = session.variances.filter(
      (v) => v.requiresRecount && v.recountStatus !== 'RESOLVED'
    );
    if (openRecounts.length > 0) {
      throw new Error(
        `Cannot submit for approval: ${openRecounts.length} discrepancy line(s) have unresolved recounts.`
      );
    }

    return countSessionService.transitionStatus(
      {
        sessionId: validated.sessionId,
        targetStatus: 'PENDING_APPROVAL',
        reason: validated.notes || 'Count entries finalized, submitted for review',
      },
      actorEmployeeId
    );
  }

  /**
   * Approve count session with segregation of duties validation
   */
  async approveSession(input: ApproveCountSessionInput, approverEmployeeId: string) {
    const validated = ApproveCountSessionSchema.parse(input);

    const session = await prisma.inventoryCountSession.findUnique({
      where: { id: validated.sessionId },
      include: {
        entries: {
          select: { counterEmployeeId: true },
        },
        variances: true,
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${validated.sessionId}`);
    }

    if (session.status !== 'PENDING_APPROVAL') {
      throw new Error(
        `Session is not pending approval (current status: ${session.status})`
      );
    }

    // Segregation of duties: counter cannot approve own count
    const counterIds = new Set(session.entries.map((e) => e.counterEmployeeId.toString()));
    if (counterIds.has(approverEmployeeId)) {
      throw new Error(
        'Segregation of duties violation: Counter cannot approve their own stock count.'
      );
    }

    return prisma.$transaction(async (tx) => {
      // Transition session status to APPROVED
      const updated = await tx.inventoryCountSession.update({
        where: { id: validated.sessionId },
        data: {
          status: 'APPROVED',
          approvedByEmployeeId: BigInt(approverEmployeeId),
        },
      });

      // Mark all variances as approved
      await tx.inventoryCountVariance.updateMany({
        where: { countSessionId: validated.sessionId },
        data: { isApproved: true },
      });

      await countAuditService.recordStatusChange({
        sessionId: validated.sessionId,
        fromStatus: session.status,
        toStatus: 'APPROVED',
        reason: validated.notes || `Approved at Tier ${validated.approvalTier}`,
        actorEmployeeId: approverEmployeeId,
      });

      return updated;
    });
  }

  /**
   * Reject count session with reason, returning it for recount/investigation
   */
  async rejectSession(input: RejectCountSessionInput, approverEmployeeId: string) {
    const validated = RejectCountSessionSchema.parse(input);

    const session = await prisma.inventoryCountSession.findUnique({
      where: { id: validated.sessionId },
      include: {
        entries: { select: { counterEmployeeId: true } },
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${validated.sessionId}`);
    }

    if (session.status !== 'PENDING_APPROVAL') {
      throw new Error(`Session is not in PENDING_APPROVAL status`);
    }

    // Segregation check
    const counterIds = new Set(session.entries.map((e) => e.counterEmployeeId.toString()));
    if (counterIds.has(approverEmployeeId)) {
      throw new Error(
        'Segregation of duties violation: Counter cannot reject/review their own stock count.'
      );
    }

    return countSessionService.transitionStatus(
      {
        sessionId: validated.sessionId,
        targetStatus: 'UNDER_REVIEW',
        reason: `Approval rejected: ${validated.reason}`,
      },
      approverEmployeeId
    );
  }

  /**
   * Post approved variances atomically into StockPostingEngine with idempotency
   */
  async postAdjustments(input: PostAdjustmentsInput, actorEmployeeId: string) {
    const validated = PostAdjustmentsSchema.parse(input);

    const session = await prisma.inventoryCountSession.findUnique({
      where: { id: validated.sessionId },
      include: {
        variances: {
          include: {
            inventoryItem: true,
          },
        },
      },
    });

    if (!session) {
      throw new Error(`Count session not found: ${validated.sessionId}`);
    }

    // Idempotency check: if session already completed and linked to a posted transaction
    if (session.adjustmentTransactionId) {
      const existingTx = await prisma.inventoryTransaction.findUnique({
        where: { id: session.adjustmentTransactionId },
        include: { lines: true, ledgerEntries: true },
      });

      if (existingTx && existingTx.status === 'POSTED') {
        return {
          success: true,
          transactionId: existingTx.id.toString(),
          transactionNumber: existingTx.transactionNumber,
          status: existingTx.status,
          idempotentReplay: true,
          affectedBalancesCount: existingTx.lines.length,
          ledgerEntriesCount: existingTx.ledgerEntries.length,
        };
      }
    }

    if (session.status !== 'APPROVED') {
      throw new Error(
        `Cannot post adjustments: session must be in APPROVED state (current status: ${session.status})`
      );
    }

    // Build adjustment lines from non-zero variances
    const nonZeroVariances = session.variances.filter((v) => {
      const qty = toCountDecimal(v.varianceQuantity);
      return !qty.isZero();
    });

    // If no discrepancies at all, finalize session directly
    if (nonZeroVariances.length === 0) {
      await prisma.inventoryCountSession.update({
        where: { id: session.id },
        data: {
          status: 'POSTED',
          completedAt: new Date(),
          postedByEmployeeId: BigInt(actorEmployeeId),
        },
      });

      await countLockService.releaseLock(
        session.id,
        'Session finalized without adjustments',
        actorEmployeeId
      );

      return {
        success: true,
        transactionId: null,
        transactionNumber: null,
        status: 'POSTED',
        idempotentReplay: false,
        affectedBalancesCount: 0,
        ledgerEntriesCount: 0,
        message: 'No variances found. Session marked POSTED without adjustment posting.',
      };
    }

    // Construct StockPostingEngine lines
    const adjustmentLines = nonZeroVariances.map((v) => {
      const varQty = toCountDecimal(v.varianceQuantity);
      const isSurplus = varQty.isPositive();
      const absQty = varQty.abs();

      return {
        inventoryItemId: v.inventoryItemId.toString(),
        warehouseId: session.warehouseId.toString(),
        locationId: v.locationId ? v.locationId.toString() : null,
        batchId: v.batchId ? v.batchId.toString() : null,
        stockStatus: v.stockStatus,
        direction: (isSurplus ? 'IN' : 'OUT') as 'IN' | 'OUT',
        quantity: formatQty4(absQty),
        unitCost: formatCost4(v.unitCost),
        notes: `Count ${session.sessionNumber} Variance Adjustment (${isSurplus ? 'Surplus' : 'Shortage'})`,
      };
    });

    // Post transaction through StockPostingEngine
    const postingResult = await this.stockEngine.postTransaction(
      {
        companyId: session.companyId.toString(),
        warehouseId: session.warehouseId.toString(),
        transactionType: 'STOCK_ADJUSTMENT',
        idempotencyKey: validated.idempotencyKey,
        referenceType: 'STOCK_COUNT_SESSION',
        referenceId: session.id,
        notes: validated.notes || `Adjustment for Stock Count ${session.sessionNumber}`,
        lines: adjustmentLines,
      },
      actorEmployeeId
    );

    // Atomically link transaction to session, transition to POSTED, release operational locks
    await prisma.$transaction(async (tx) => {
      await tx.inventoryCountSession.update({
        where: { id: session.id },
        data: {
          status: 'POSTED',
          completedAt: new Date(),
          postedByEmployeeId: BigInt(actorEmployeeId),
          adjustmentTransactionId: BigInt(postingResult.transactionId!),
        },
      });

      await countLockService.releaseLock(
        session.id,
        'Stock adjustments posted',
        actorEmployeeId,
        tx
      );

      await countAuditService.recordStatusChange(
        {
          sessionId: session.id,
          fromStatus: 'APPROVED',
          toStatus: 'POSTED',
          reason: `Stock adjustments posted via Tx #${postingResult.transactionNumber}`,
          actorEmployeeId,
        },
        tx
      );
    });

    return postingResult;
  }

  /**
   * Get approval queue: sessions currently in PENDING_APPROVAL
   */
  async getApprovalQueue(companyId: string) {
    const sessions = await prisma.inventoryCountSession.findMany({
      where: {
        companyId: BigInt(companyId),
        status: 'PENDING_APPROVAL',
      },
      include: {
        warehouse: { select: { name: true, warehouseCode: true } },
        supervisorEmployee: { select: { firstName: true, lastName: true } },
        variances: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return sessions.map((s) => {
      let totalDiscrepancyValue = toCountDecimal(0);
      let shortageLinesCount = 0;
      let surplusLinesCount = 0;

      for (const v of s.variances) {
        const val = toCountDecimal(v.varianceValue).abs();
        totalDiscrepancyValue = totalDiscrepancyValue.plus(val);

        const qty = toCountDecimal(v.varianceQuantity);
        if (qty.isNegative()) shortageLinesCount++;
        if (qty.isPositive()) surplusLinesCount++;
      }

      return {
        id: s.id,
        sessionNumber: s.sessionNumber,
        name: s.name,
        countType: s.countType,
        lockMode: s.lockMode,
        warehouseName: s.warehouse.name,
        warehouseCode: s.warehouse.warehouseCode,
        supervisorName: s.supervisorEmployee
          ? `${s.supervisorEmployee.firstName} ${s.supervisorEmployee.lastName}`.trim()
          : '—',
        createdAt: s.createdAt,
        totalDiscrepancyValue: formatCost4(totalDiscrepancyValue),
        shortageLinesCount,
        surplusLinesCount,
        totalVarianceLines: s.variances.length,
      };
    });
  }
}

export const countApprovalService = new CountApprovalService();
