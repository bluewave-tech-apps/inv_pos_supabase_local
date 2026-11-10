/**
 * Transit Shortage Investigation Service
 * Feature: 010-transactions-management (US7: T052)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { transactionPostingEngine } from './transaction-posting-engine.service';
import { transactionAuditService } from './transaction-audit.service';
import { toDecimal, formatDecimal4 } from '../utils/currency-math';

export interface RecordTransitShortageInput {
  companyId: string;
  destinationWarehouseId: string;
  dispatchTransactionId: string;
  dispatchTransactionNumber: string;
  receiptTransactionId: string;
  actorEmployeeId?: string;
  discrepancies: Array<{
    inventoryItemId: string;
    dispatchedQuantity: string;
    receivedIntactQuantity: string;
    damagedQuantity: string;
    shortageQuantity: string;
    notes?: string;
  }>;
}

export class TransferShortageService {
  /**
   * Automatically creates a formal Shortage Investigation record (backed by StockReconciliation
   * in DISCREPANCY_DETECTED status and SecurityAuditLog) whenever a transfer receipt has a shortage
   */
  async recordShortageInvestigation(
    input: RecordTransitShortageInput,
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    const companyId = BigInt(input.companyId);
    const warehouseId = BigInt(input.destinationWarehouseId);
    const actorId = input.actorEmployeeId ? BigInt(input.actorEmployeeId) : null;

    const reconNumber = `SHRT-${input.dispatchTransactionNumber}-${Date.now().toString().slice(-5)}`;

    const reconciliation = await client.stockReconciliation.create({
      data: {
        companyId,
        reconciliationNumber: reconNumber,
        warehouseId,
        status: 'DISCREPANCY_DETECTED',
        totalItemsChecked: input.discrepancies.length,
        discrepantItemsCount: input.discrepancies.length,
        executedByEmployeeId: actorId,
        notes: `Transit Shortage Investigation for Dispatch ${input.dispatchTransactionNumber} (Receipt Tx #${input.receiptTransactionId})`,
        lines: {
          create: input.discrepancies.map((d) => ({
            inventoryItemId: BigInt(d.inventoryItemId),
            stockStatus: 'IN_TRANSIT',
            balanceOnHand: new Prisma.Decimal(formatDecimal4(d.receivedIntactQuantity)),
            ledgerCalculatedOnHand: new Prisma.Decimal(formatDecimal4(d.dispatchedQuantity)),
            physicalCountedQty: new Prisma.Decimal(formatDecimal4(d.receivedIntactQuantity)),
            varianceQuantity: new Prisma.Decimal(formatDecimal4(d.shortageQuantity)),
            isResolved: false,
            notes:
              d.notes ||
              `Dispatched: ${d.dispatchedQuantity}, Received Intact: ${d.receivedIntactQuantity}, Damaged: ${d.damagedQuantity}, Shortage: ${d.shortageQuantity}`,
          })),
        },
      },
      include: {
        lines: true,
      },
    });

    await transactionAuditService.logEvent(
      {
        actorEmployeeId: actorId,
        eventType: 'TRANSFER_SHORTAGE_INVESTIGATION_OPENED',
        targetEntityType: 'StockReconciliation',
        targetEntityId: reconciliation.id.toString(),
        reason: `In-transit shortage detected on transfer ${input.dispatchTransactionNumber}`,
        newValues: {
          reconciliationNumber: reconNumber,
          dispatchTransactionId: input.dispatchTransactionId,
          receiptTransactionId: input.receiptTransactionId,
          discrepancies: input.discrepancies,
        },
      },
      client
    );

    return {
      id: reconciliation.id.toString(),
      reconciliationNumber: reconciliation.reconciliationNumber,
      status: reconciliation.status,
      warehouseId: reconciliation.warehouseId.toString(),
      discrepantItemsCount: reconciliation.discrepantItemsCount,
      lines: reconciliation.lines.map((l) => ({
        id: l.id.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        dispatchedQuantity: formatDecimal4(l.ledgerCalculatedOnHand.toString()),
        receivedQuantity: formatDecimal4(l.balanceOnHand.toString()),
        shortageQuantity: formatDecimal4(l.varianceQuantity.toString()),
        isResolved: l.isResolved,
        notes: l.notes,
      })),
    };
  }

  /**
   * Resolve a Transit Shortage Investigation:
   * - WRITE_OFF_LOSS: Confirms transit loss write-off and marks investigation RESOLVED
   * - LOCATED_LATE_RECEIPT: Posts late-arriving units into destination warehouse AVAILABLE stock
   */
  async resolveShortageInvestigation(params: {
    investigationId: string;
    resolutionAction: 'WRITE_OFF_LOSS' | 'LOCATED_LATE_RECEIPT';
    resolutionNotes: string;
    approverEmployeeId: string;
    idempotencyKey: string;
  }) {
    const reconId = BigInt(params.investigationId);
    const approverId = BigInt(params.approverEmployeeId);

    return await prisma.$transaction(async (tx) => {
      const recon = await tx.stockReconciliation.findUnique({
        where: { id: reconId },
        include: { lines: true },
      });

      if (!recon) {
        throw new Error(`Shortage Investigation #${params.investigationId} not found.`);
      }
      if (recon.status === 'RESOLVED') {
        return {
          id: recon.id.toString(),
          reconciliationNumber: recon.reconciliationNumber,
          status: recon.status,
        };
      }

      let resolvedTxId: bigint | null = null;

      if (params.resolutionAction === 'LOCATED_LATE_RECEIPT') {
        const postRes = await transactionPostingEngine.postInventoryTransaction(
          {
            companyId: recon.companyId.toString(),
            warehouseId: recon.warehouseId.toString(),
            transactionType: 'STOCK_ADJUSTMENT',
            referenceType: 'SHORTAGE_RESOLUTION',
            referenceId: recon.reconciliationNumber,
            notes: `Late receipt recovery for ${recon.reconciliationNumber}: ${params.resolutionNotes}`,
            idempotencyKey: params.idempotencyKey,
            lines: recon.lines
              .filter((l) => toDecimal(l.varianceQuantity.toString()).greaterThan(0))
              .map((l) => ({
                inventoryItemId: l.inventoryItemId.toString(),
                warehouseId: recon.warehouseId.toString(),
                stockStatus: 'AVAILABLE' as const,
                quantity: l.varianceQuantity.toString(),
                direction: 'IN' as const,
                notes: `Recovered shortage from ${recon.reconciliationNumber}`,
              })),
          },
          params.approverEmployeeId,
          tx
        );
        resolvedTxId = BigInt(postRes.transactionId);
      }

      await tx.stockReconciliationLine.updateMany({
        where: { reconciliationId: recon.id },
        data: { isResolved: true },
      });

      const updated = await tx.stockReconciliation.update({
        where: { id: recon.id },
        data: {
          status: 'RESOLVED',
          approvedByEmployeeId: approverId,
          resolvedTransactionId: resolvedTxId,
          notes: `${recon.notes || ''}\n[Resolution - ${params.resolutionAction}]: ${params.resolutionNotes}`,
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: approverId,
          eventType: 'TRANSFER_SHORTAGE_INVESTIGATION_RESOLVED',
          targetEntityType: 'StockReconciliation',
          targetEntityId: updated.id.toString(),
          reason: params.resolutionNotes,
          newValues: {
            resolutionAction: params.resolutionAction,
            status: 'RESOLVED',
          },
        },
        tx
      );

      return {
        id: updated.id.toString(),
        reconciliationNumber: updated.reconciliationNumber,
        status: updated.status,
        resolvedTransactionId: resolvedTxId?.toString() || null,
      };
    });
  }
}

export const transferShortageService = new TransferShortageService();

