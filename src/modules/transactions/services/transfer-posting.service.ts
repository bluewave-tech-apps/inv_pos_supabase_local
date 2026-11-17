/**
 * Multi-Stage Stock Transfer Posting Service with In-Transit Accountability
 * Feature: 010-transactions-management (US7: T051)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { transactionPostingEngine } from './transaction-posting-engine.service';
import { transferShortageService } from './transfer-shortage.service';
import { transactionAuditService } from './transaction-audit.service';
import { toDecimal, formatDecimal4 } from '../utils/currency-math';
import { countLockService, StockCountLockActiveError } from '@/modules/stock-count/services/count-lock.service';

export const TransferDispatchInputSchema = z.object({
  companyId: z.string().min(1),
  originWarehouseId: z.string().min(1),
  destinationWarehouseId: z.string().min(1),
  referenceNumber: z.string().optional(),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(4).max(128),
  lines: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        originLocationId: z.string().nullable().optional(),
        batchId: z.string().nullable().optional(),
        quantity: z
          .string()
          .refine((v) => !isNaN(Number(v)) && Number(v) > 0, 'Quantity must be > 0'),
        unitCost: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export const TransferReceiptInputSchema = z.object({
  companyId: z.string().min(1),
  dispatchTransactionId: z.string().min(1),
  destinationWarehouseId: z.string().min(1),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(4).max(128),
  lines: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        destinationLocationId: z.string().nullable().optional(),
        batchId: z.string().nullable().optional(),
        receivedIntactQuantity: z
          .string()
          .refine((v) => !isNaN(Number(v)) && Number(v) >= 0, 'Intact quantity must be >= 0'),
        damagedQuantity: z.string().default('0.0000'),
        notes: z.string().optional(),
      })
    )
    .min(1),
});

export type TransferDispatchInput = z.infer<typeof TransferDispatchInputSchema>;
export type TransferReceiptInput = z.infer<typeof TransferReceiptInputSchema>;

export class TransferPostingService {
  /**
   * Stage 1 & 2: Dispatch Stock Transfer
   * Atomically deducts `AVAILABLE` stock at Origin Warehouse and places it into company-owned
   * `IN_TRANSIT` stock balance at Destination Warehouse.
   */
  async dispatchTransfer(input: TransferDispatchInput, actorEmployeeId?: string) {
    const validated = TransferDispatchInputSchema.parse(input);

    if (validated.originWarehouseId === validated.destinationWarehouseId) {
      throw new Error('Origin warehouse and destination warehouse must be different.');
    }

    return await prisma.$transaction(async (tx) => {
      // Evaluate Stock Count Operational Lock on origin warehouse (Feature 019: T025)
      const lockEval = await countLockService.evaluateLock(
        {
          companyId: validated.companyId,
          warehouseId: validated.originWarehouseId,
        },
        tx
      );
      if (lockEval.isLocked && !lockEval.actionPermitted) {
        throw new StockCountLockActiveError(lockEval);
      }

      const stockLines: Array<{
        inventoryItemId: string;
        warehouseId: string;
        locationId?: string | null;
        batchId?: string | null;
        stockStatus: 'AVAILABLE' | 'IN_TRANSIT';
        quantity: string;
        direction: 'OUT' | 'IN';
        unitCost?: string | null;
        notes?: string;
      }> = [];

      for (const line of validated.lines) {
        // 1. Deduct from Origin Warehouse AVAILABLE
        stockLines.push({
          inventoryItemId: line.inventoryItemId,
          warehouseId: validated.originWarehouseId,
          locationId: line.originLocationId ?? null,
          batchId: line.batchId ?? null,
          stockStatus: 'AVAILABLE',
          quantity: formatDecimal4(line.quantity),
          direction: 'OUT',
          unitCost: line.unitCost ?? null,
          notes: line.notes || `Transfer Dispatch OUT to Warehouse #${validated.destinationWarehouseId}`,
        });

        // 2. Credit into Destination Warehouse IN_TRANSIT
        stockLines.push({
          inventoryItemId: line.inventoryItemId,
          warehouseId: validated.destinationWarehouseId,
          locationId: null,
          batchId: line.batchId ?? null,
          stockStatus: 'IN_TRANSIT',
          quantity: formatDecimal4(line.quantity),
          direction: 'IN',
          unitCost: line.unitCost ?? null,
          notes: line.notes || `Transfer Dispatch IN_TRANSIT from Warehouse #${validated.originWarehouseId}`,
        });
      }

      const dispatchResult = await transactionPostingEngine.postInventoryTransaction(
        {
          companyId: validated.companyId,
          warehouseId: validated.originWarehouseId,
          destinationWarehouseId: validated.destinationWarehouseId,
          transactionType: 'TRANSFER_DISPATCH',
          referenceType: 'STOCK_TRANSFER',
          referenceId: validated.referenceNumber || `TRF-${Date.now()}`,
          notes: validated.notes || 'Multi-stage transfer dispatch',
          idempotencyKey: validated.idempotencyKey,
          lines: stockLines,
        },
        actorEmployeeId,
        tx
      );

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          eventType: 'STOCK_TRANSFER_DISPATCHED',
          targetEntityType: 'InventoryTransaction',
          targetEntityId: dispatchResult.transactionId,
          newValues: {
            transactionNumber: dispatchResult.transactionNumber,
            originWarehouseId: validated.originWarehouseId,
            destinationWarehouseId: validated.destinationWarehouseId,
            linesCount: validated.lines.length,
          },
        },
        tx
      );

      return dispatchResult;
    });
  }

  /**
   * Stage 3: Receive Stock Transfer at Destination Warehouse
   * - Clears full dispatched quantity from `IN_TRANSIT` (so `IN_TRANSIT` goes to 0)
   * - Credits `receivedIntactQuantity` into Destination Warehouse `AVAILABLE`
   * - Credits `damagedQuantity` into Destination Warehouse `DAMAGED`
   * - Automatically computes `shortageQuantity = dispatched - intact - damaged` and generates
   *   a formal Shortage Investigation record if `shortageQuantity > 0` or `damagedQuantity > 0`
   */
  async receiveTransfer(input: TransferReceiptInput, actorEmployeeId?: string) {
    const validated = TransferReceiptInputSchema.parse(input);

    return await prisma.$transaction(async (tx) => {
      const dispatchTx = await tx.inventoryTransaction.findUnique({
        where: { id: BigInt(validated.dispatchTransactionId) },
        include: {
          lines: true,
        },
      });

      if (!dispatchTx || dispatchTx.transactionType !== 'TRANSFER_DISPATCH') {
        throw new Error(
          `Valid TRANSFER_DISPATCH transaction #${validated.dispatchTransactionId} not found.`
        );
      }

      const stockLines: Array<{
        inventoryItemId: string;
        warehouseId: string;
        locationId?: string | null;
        batchId?: string | null;
        stockStatus: 'IN_TRANSIT' | 'AVAILABLE' | 'DAMAGED';
        quantity: string;
        direction: 'OUT' | 'IN';
        notes?: string;
      }> = [];

      const discrepancies: Array<{
        inventoryItemId: string;
        dispatchedQuantity: string;
        receivedIntactQuantity: string;
        damagedQuantity: string;
        shortageQuantity: string;
        notes?: string;
      }> = [];

      for (const recLine of validated.lines) {
        const transitInLine = dispatchTx.lines.find(
          (l) =>
            l.inventoryItemId.toString() === recLine.inventoryItemId &&
            l.stockStatus === 'IN_TRANSIT' &&
            l.direction === 'IN'
        );

        if (!transitInLine) {
          throw new Error(
            `Item #${recLine.inventoryItemId} was not found in IN_TRANSIT lines of Dispatch ${dispatchTx.transactionNumber}.`
          );
        }

        const dispatchedDec = toDecimal(transitInLine.quantity.toString());
        const intactDec = toDecimal(recLine.receivedIntactQuantity);
        const damagedDec = toDecimal(recLine.damagedQuantity || '0');

        if (intactDec.plus(damagedDec).greaterThan(dispatchedDec)) {
          throw new Error(
            `Received quantity (${intactDec.plus(damagedDec).toFixed(4)}) cannot exceed dispatched quantity (${dispatchedDec.toFixed(4)}) for item #${recLine.inventoryItemId}.`
          );
        }

        const shortageDec = dispatchedDec.minus(intactDec).minus(damagedDec);

        // 1. Clear the full dispatched amount from IN_TRANSIT
        stockLines.push({
          inventoryItemId: recLine.inventoryItemId,
          warehouseId: validated.destinationWarehouseId,
          locationId: null,
          batchId: recLine.batchId ?? null,
          stockStatus: 'IN_TRANSIT',
          quantity: formatDecimal4(dispatchedDec),
          direction: 'OUT',
          notes: `Cleared IN_TRANSIT for Dispatch ${dispatchTx.transactionNumber}`,
        });

        // 2. Credit intact units into destination AVAILABLE
        if (intactDec.greaterThan(0)) {
          stockLines.push({
            inventoryItemId: recLine.inventoryItemId,
            warehouseId: validated.destinationWarehouseId,
            locationId: recLine.destinationLocationId ?? null,
            batchId: recLine.batchId ?? null,
            stockStatus: 'AVAILABLE',
            quantity: formatDecimal4(intactDec),
            direction: 'IN',
            notes: `Transfer Receipt intact from Dispatch ${dispatchTx.transactionNumber}`,
          });
        }

        // 3. Isolate damaged units into destination DAMAGED
        if (damagedDec.greaterThan(0)) {
          stockLines.push({
            inventoryItemId: recLine.inventoryItemId,
            warehouseId: validated.destinationWarehouseId,
            locationId: recLine.destinationLocationId ?? null,
            batchId: recLine.batchId ?? null,
            stockStatus: 'DAMAGED',
            quantity: formatDecimal4(damagedDec),
            direction: 'IN',
            notes: recLine.notes || `Damaged in transit (${dispatchTx.transactionNumber})`,
          });
        }

        // 4. Track shortage / discrepancy for formal investigation
        if (shortageDec.greaterThan(0) || damagedDec.greaterThan(0)) {
          discrepancies.push({
            inventoryItemId: recLine.inventoryItemId,
            dispatchedQuantity: formatDecimal4(dispatchedDec),
            receivedIntactQuantity: formatDecimal4(intactDec),
            damagedQuantity: formatDecimal4(damagedDec),
            shortageQuantity: formatDecimal4(shortageDec),
            notes: recLine.notes,
          });
        }
      }

      const receiptResult = await transactionPostingEngine.postInventoryTransaction(
        {
          companyId: validated.companyId,
          warehouseId: validated.destinationWarehouseId,
          transactionType: 'TRANSFER_RECEIPT',
          referenceType: 'TRANSFER_DISPATCH',
          referenceId: dispatchTx.transactionNumber,
          notes:
            validated.notes ||
            `Transfer Receipt against Dispatch ${dispatchTx.transactionNumber}`,
          idempotencyKey: validated.idempotencyKey,
          lines: stockLines,
        },
        actorEmployeeId,
        tx
      );

      let shortageInvestigation = null;
      if (discrepancies.length > 0) {
        shortageInvestigation = await transferShortageService.recordShortageInvestigation(
          {
            companyId: validated.companyId,
            destinationWarehouseId: validated.destinationWarehouseId,
            dispatchTransactionId: dispatchTx.id.toString(),
            dispatchTransactionNumber: dispatchTx.transactionNumber,
            receiptTransactionId: receiptResult.transactionId,
            actorEmployeeId,
            discrepancies,
          },
          tx
        );
      }

      return {
        ...receiptResult,
        shortageInvestigation,
      };
    });
  }
}

export const transferPostingService = new TransferPostingService();

