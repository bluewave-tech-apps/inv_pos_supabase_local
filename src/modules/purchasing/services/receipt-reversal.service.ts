/**
 * Receipt Reversal & Correction Service
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/receipt-reversal.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { PurchaseOrderService } from './purchase-order.service';
import {
  CreateReceiptReversalRequestSchema,
  type CreateReceiptReversalRequest,
} from '../schemas/receipt-reversal.schema';

export class ReceiptReversalService {
  private stockPostingEngine = new StockPostingEngine();
  private poService = new PurchaseOrderService();

  /**
   * Generate sequential Reversal Number
   */
  async generateReversalNumber(companyId: bigint): Promise<string> {
    const timestamp = Date.now().toString().slice(-6);
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const count = await prisma.purchaseReceiptReversal.count({ where: { companyId } });
    return `REV-${new Date().getFullYear()}${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${(count + 1).toString().padStart(4, '0')}-${timestamp}${rand}`;
  }

  /**
   * Execute controlled Goods Receipt Reversal with stock availability pre-flight check
   */
  async createAndPostReversal(
    request: CreateReceiptReversalRequest,
    actorEmployeeId?: string
  ) {
    const validated = CreateReceiptReversalRequestSchema.parse(request);
    const receiptId = BigInt(validated.purchaseReceiptId);

    // 1. Fetch posted receipt
    const receipt = await prisma.purchaseReceipt.findUnique({
      where: { id: receiptId },
      include: {
        lines: {
          include: {
            product: true,
            purchaseOrderLine: true,
          },
        },
        purchaseOrder: true,
      },
    });

    if (!receipt) {
      throw new Error(`Purchase Receipt with ID ${validated.purchaseReceiptId} not found.`);
    }

    if (receipt.status !== 'POSTED') {
      throw new Error(
        `Only POSTED receipts can be reversed. Current status is ${receipt.status}.`
      );
    }

    // 2. Pre-flight available stock check for each line to prevent negative inventory
    const postingLines: any[] = [];
    const lineUpdates: Array<{
      receiptLine: (typeof receipt.lines)[0];
      reversedBase: Decimal;
      notes?: string;
    }> = [];

    // Query past reversal lines for this receipt
    const pastReversals = await prisma.purchaseReceiptReversalLine.findMany({
      where: {
        receiptLine: {
          purchaseReceiptId: receipt.id,
        },
      },
    });

    for (const reqLine of validated.lines) {
      const lineId = BigInt(reqLine.purchaseReceiptLineId);
      const receiptLine = receipt.lines.find((l) => l.id === lineId);
      if (!receiptLine) {
        throw new Error(`Receipt line #${reqLine.purchaseReceiptLineId} not found in receipt.`);
      }

      const reversedBase = new Decimal(reqLine.reversedBaseQuantity);
      const receivedBase = new Decimal(receiptLine.receivedBaseQuantity.toString());

      // Calculate previously reversed quantity for this specific line
      const pastReversedForLine = pastReversals
        .filter((pr) => pr.purchaseReceiptLineId === lineId)
        .reduce((sum, pr) => sum.plus(pr.reversedBaseQuantity.toString()), new Decimal(0));

      const remainingReversible = receivedBase.minus(pastReversedForLine);

      if (reversedBase.greaterThan(remainingReversible)) {
        throw new Error(
          `Cannot reverse ${reversedBase.toFixed(4)} units of ${receiptLine.product.name}. Remaining reversible quantity is only ${remainingReversible.toFixed(4)}.`
        );
      }

      if (!receiptLine.inventoryItemId) {
        throw new Error(`Receipt line ${receiptLine.lineNumber} has no inventory item.`);
      }

      // Check current physical available stock in warehouse
      const currentBalance = await prisma.stockBalance.findFirst({
        where: {
          warehouseId: receipt.warehouseId,
          inventoryItemId: receiptLine.inventoryItemId,
          stockStatus: 'AVAILABLE',
        },
      });

      const currentAvailable = currentBalance
        ? new Decimal(currentBalance.quantityOnHand.toString())
        : new Decimal(0);

      if (currentAvailable.lessThan(reversedBase)) {
        throw new Error(
          `Cannot reverse ${reversedBase.toFixed(4)} units of ${receiptLine.product.name}. Current available stock in warehouse is only ${currentAvailable.toFixed(4)}. Stock has already been consumed or transferred, preventing negative stock.`
        );
      }

      lineUpdates.push({
        receiptLine,
        reversedBase,
        notes: reqLine.notes,
      });

      // Prepare compensating inventory line (direction: OUT)
      postingLines.push({
        inventoryItemId: receiptLine.inventoryItemId.toString(),
        warehouseId: receipt.warehouseId.toString(),
        locationId: receiptLine.destinationLocationId
          ? receiptLine.destinationLocationId.toString()
          : null,
        stockStatus: 'AVAILABLE',
        quantity: reversedBase.toFixed(4),
        direction: 'OUT',
        unitCost: receiptLine.poUnitPriceBase.toString(),
        notes: `Reversal: ${validated.reversalReason}`,
      });
    }

    // 3. Post compensating transaction via StockPostingEngine
    const postResult = await this.stockPostingEngine.postTransaction(
      {
        companyId: receipt.companyId.toString(),
        warehouseId: receipt.warehouseId.toString(),
        transactionType: 'INVENTORY_REVERSAL',
        transactionDate: new Date().toISOString(),
        referenceType: 'PURCHASE_RECEIPT_REVERSAL',
        referenceId: receipt.id.toString(),
        notes: `Compensating reversal for receipt ${receipt.receiptNumber}: ${validated.reversalReason}`,
        idempotencyKey: validated.idempotencyKey,
        reversedTransactionId: receipt.inventoryTransactionId
          ? receipt.inventoryTransactionId.toString()
          : undefined,
        lines: postingLines,
      },
      actorEmployeeId
    );

    // 4. Create Reversal Document & Roll back PO line fulfillment inside DB transaction
    const reversalNumber = await this.generateReversalNumber(receipt.companyId);
    const actorId = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const result = await prisma.$transaction(async (tx) => {
      // 4a. Create PurchaseReceiptReversal header
      const reversal = await tx.purchaseReceiptReversal.create({
        data: {
          companyId: receipt.companyId,
          purchaseReceiptId: receipt.id,
          purchaseOrderId: receipt.purchaseOrderId,
          warehouseId: receipt.warehouseId,
          reversalNumber,
          reversalDate: new Date(),
          reversalReason: validated.reversalReason,
          idempotencyKey: validated.idempotencyKey,
          inventoryTransactionId: BigInt(postResult.transactionId),
          reversedByEmployeeId: actorId,
          lines: {
            create: lineUpdates.map((lu) => ({
              purchaseReceiptLineId: lu.receiptLine.id,
              productId: lu.receiptLine.productId,
              variantId: lu.receiptLine.variantId,
              reversedBaseQuantity: lu.reversedBase,
              locationId: lu.receiptLine.destinationLocationId,
              notes: lu.notes ?? null,
            })),
          },
        },
        include: {
          lines: true,
        },
      });

      // 4b. Roll back PO lines receivedBaseQuantity and remainingBaseQuantity
      for (const lu of lineUpdates) {
        await tx.purchaseOrderLine.update({
          where: { id: lu.receiptLine.purchaseOrderLineId },
          data: {
            receivedBaseQuantity: { decrement: lu.reversedBase },
            remainingBaseQuantity: { increment: lu.reversedBase },
          },
        });
      }

      // 4c. Recalculate parent PO fulfillment status
      await this.poService.recalculateFulfillmentStatus(receipt.purchaseOrderId, tx);

      // 4d. Update PurchaseReceipt status to REVERSED if 100% of received units were reversed
      const allReversalLines = await tx.purchaseReceiptReversalLine.findMany({
        where: { receiptLine: { purchaseReceiptId: receipt.id } },
        select: { reversedBaseQuantity: true },
      });
      const totalReversedBase = allReversalLines.reduce(
        (sum, l) => sum.plus(l.reversedBaseQuantity.toString()),
        new Decimal(0)
      );
      const totalReceivedBase = receipt.lines.reduce(
        (sum, l) => sum.plus(l.receivedBaseQuantity.toString()),
        new Decimal(0)
      );

      if (totalReversedBase.greaterThanOrEqualTo(totalReceivedBase)) {
        await tx.purchaseReceipt.update({
          where: { id: receipt.id },
          data: { status: 'REVERSED' },
        });
      }

      return reversal;
    });

    return {
      success: true,
      reversalId: result.id.toString(),
      reversalNumber: result.reversalNumber,
      receiptNumber: receipt.receiptNumber,
      inventoryTransactionId: postResult.transactionId,
      reversedLinesCount: lineUpdates.length,
    };
  }

  /**
   * Get all reversals for a receipt
   */
  async getReversalsForReceipt(receiptId: string) {
    const reversals = await prisma.purchaseReceiptReversal.findMany({
      where: { purchaseReceiptId: BigInt(receiptId) },
      include: {
        reversedByEmployee: true,
        lines: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return reversals.map((rev) => ({
      id: rev.id.toString(),
      reversalNumber: rev.reversalNumber,
      reversalDate: rev.reversalDate.toISOString().split('T')[0],
      reversalReason: rev.reversalReason,
      reversedByName: rev.reversedByEmployee
        ? `${rev.reversedByEmployee.firstName} ${rev.reversedByEmployee.lastName}`
        : null,
      lines: rev.lines.map((l) => ({
        id: l.id.toString(),
        productName: l.product.name,
        reversedBaseQuantity: new Decimal(l.reversedBaseQuantity.toString()).toFixed(4),
        notes: l.notes,
      })),
      createdAt: rev.createdAt.toISOString(),
    }));
  }
}
