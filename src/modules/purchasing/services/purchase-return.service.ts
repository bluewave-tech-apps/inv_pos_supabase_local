/**
 * Purchase Return Service with Receipt Line Linking & Historical Cost Valuation
 * Feature: 010-transactions-management (US6: T046)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import { toDecimal, formatDecimal4 } from '@/modules/transactions/utils/currency-math';

export const PurchaseReturnLineInputSchema = z.object({
  purchaseReceiptLineId: z.string().min(1),
  warehouseId: z.string().min(1).optional(),
  quantity: z
    .string()
    .refine((v) => !isNaN(Number(v)) && Number(v) > 0, 'Return quantity must be > 0'),
  unitCost: z.string().optional(),
  reason: z.string().max(1000).optional(),
});

export const CreatePurchaseReturnRequestSchema = z.object({
  companyId: z.string().min(1),
  branchId: z.string().min(1),
  purchaseReceiptId: z.string().min(1),
  returnDate: z.string().optional(),
  supplierCreditNoteRef: z.string().max(100).optional(),
  lines: z.array(PurchaseReturnLineInputSchema).min(1, 'At least one return line is required'),
  notes: z.string().max(2000).optional(),
  autoSubmit: z.boolean().default(true),
});

export const PostPurchaseReturnRequestSchema = z.object({
  purchaseReturnId: z.string().min(1),
  supplierCreditNoteRef: z.string().max(100).optional(),
  idempotencyKey: z.string().min(4).max(128),
});

export type CreatePurchaseReturnRequest = z.infer<typeof CreatePurchaseReturnRequestSchema>;
export type PostPurchaseReturnRequest = z.infer<typeof PostPurchaseReturnRequestSchema>;

export class PurchaseReturnService {
  /**
   * Create a Purchase Return linked to a posted Purchase Receipt
   * Validates cumulative returned quantities and locks in historical purchase cost
   */
  async createPurchaseReturn(
    input: CreatePurchaseReturnRequest,
    createdByEmployeeId?: string
  ) {
    const validated = CreatePurchaseReturnRequestSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const branchId = BigInt(validated.branchId);
    const receiptId = BigInt(validated.purchaseReceiptId);

    return await prisma.$transaction(async (tx) => {
      const receipt = await tx.purchaseReceipt.findFirst({
        where: { id: receiptId, companyId },
        include: {
          lines: {
            include: {
              purchaseReturnLines: {
                include: {
                  purchaseReturn: true,
                },
              },
            },
          },
          supplier: true,
        },
      });

      if (!receipt) {
        throw new Error(`Purchase Receipt #${validated.purchaseReceiptId} not found.`);
      }
      if (receipt.status !== 'POSTED') {
        throw new Error(
          `Purchase Return requires a POSTED Purchase Receipt (current status: ${receipt.status}).`
        );
      }

      let creatorId: bigint;
      if (createdByEmployeeId) {
        creatorId = BigInt(createdByEmployeeId);
      } else if (receipt.receivedByEmployeeId) {
        creatorId = receipt.receivedByEmployeeId;
      } else {
        const emp = await tx.employee.findFirst({ where: { status: 'ACTIVE' } });
        if (!emp) throw new Error('No active employee found.');
        creatorId = emp.id;
      }

      let totalCostDec = new Decimal(0);
      const preparedLines: Array<{
        purchaseReceiptLineId: bigint;
        inventoryItemId: bigint;
        warehouseId: bigint;
        quantity: Prisma.Decimal;
        unitCost: Prisma.Decimal;
        lineTotal: Prisma.Decimal;
        reason: string | null;
      }> = [];

      for (const reqLine of validated.lines) {
        const recLine = receipt.lines.find(
          (l) => l.id.toString() === reqLine.purchaseReceiptLineId
        );
        if (!recLine) {
          throw new Error(
            `Purchase Receipt Line #${reqLine.purchaseReceiptLineId} does not belong to Receipt ${receipt.receiptNumber}.`
          );
        }
        if (!recLine.inventoryItemId) {
          throw new Error(
            `Receipt Line #${recLine.lineNumber} does not have an associated inventoryItemId.`
          );
        }

        // Compute already returned quantity across active returns
        const previouslyReturned = recLine.purchaseReturnLines
          .filter((prl) => prl.purchaseReturn.status !== 'CANCELLED')
          .reduce(
            (sum, prl) => sum.plus(toDecimal(prl.quantity.toString())),
            new Decimal(0)
          );

        const maxReturnable = toDecimal(recLine.receivedBaseQuantity.toString()).minus(
          previouslyReturned
        );
        const requestedQty = toDecimal(reqLine.quantity);

        if (requestedQty.greaterThan(maxReturnable)) {
          throw new Error(
            `Purchase return quantity (${requestedQty.toFixed(4)}) exceeds remaining returnable quantity (${maxReturnable.toFixed(4)}) on Receipt Line #${recLine.lineNumber}.`
          );
        }

        // Historical purchase cost comes directly from the receipt's actualSupplierPriceBase
        const historicalUnitCost = reqLine.unitCost
          ? toDecimal(reqLine.unitCost)
          : toDecimal(recLine.actualSupplierPriceBase.toString());
        const lineTotalDec = requestedQty.times(historicalUnitCost);
        totalCostDec = totalCostDec.plus(lineTotalDec);

        preparedLines.push({
          purchaseReceiptLineId: recLine.id,
          inventoryItemId: recLine.inventoryItemId,
          warehouseId: reqLine.warehouseId
            ? BigInt(reqLine.warehouseId)
            : receipt.warehouseId,
          quantity: new Prisma.Decimal(formatDecimal4(requestedQty)),
          unitCost: new Prisma.Decimal(formatDecimal4(historicalUnitCost)),
          lineTotal: new Prisma.Decimal(formatDecimal4(lineTotalDec)),
          reason: reqLine.reason || null,
        });
      }

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: validated.companyId,
          branchId: validated.branchId,
          documentType: 'PURCHASE_RETURN',
        },
        tx
      );

      const created = await tx.purchaseReturn.create({
        data: {
          companyId,
          branchId,
          purchaseOrderId: receipt.purchaseOrderId,
          purchaseReceiptId: receipt.id,
          supplierId: receipt.supplierId,
          returnNumber: seq.documentNumber,
          returnDate: validated.returnDate ? new Date(validated.returnDate) : new Date(),
          status: validated.autoSubmit ? 'SUBMITTED' : 'DRAFT',
          totalCost: new Prisma.Decimal(formatDecimal4(totalCostDec)),
          supplierCreditNoteRef: validated.supplierCreditNoteRef || null,
          createdByEmployeeId: creatorId,
          notes: validated.notes || null,
          lines: {
            create: preparedLines,
          },
        },
        include: {
          lines: true,
          purchaseReceipt: true,
          supplier: true,
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: creatorId,
          eventType: 'PURCHASE_RETURN_CREATED',
          targetEntityType: 'PurchaseReturn',
          targetEntityId: created.id.toString(),
          newValues: {
            returnNumber: created.returnNumber,
            purchaseReceiptNumber: receipt.receiptNumber,
            totalCost: created.totalCost.toString(),
          },
        },
        tx
      );

      return this.mapPurchaseReturnDTO(created);
    });
  }

  /**
   * Approve a Purchase Return (Enforces Separation of Duties)
   */
  async approvePurchaseReturn(params: {
    purchaseReturnId: string;
    approverEmployeeId: string;
    notes?: string;
  }) {
    const returnId = BigInt(params.purchaseReturnId);
    const approverId = BigInt(params.approverEmployeeId);

    return await prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseReturn.findUnique({
        where: { id: returnId },
        include: {
          lines: true,
          purchaseReceipt: true,
          supplier: true,
        },
      });

      if (!pr) {
        throw new Error(`Purchase Return #${params.purchaseReturnId} not found.`);
      }

      if (pr.createdByEmployeeId === approverId) {
        throw new Error(
          'Separation of Duties violation: The creator of a Purchase Return cannot approve their own submission.'
        );
      }

      const updated = await tx.purchaseReturn.update({
        where: { id: returnId },
        data: {
          status: 'APPROVED',
          approvedByEmployeeId: approverId,
          notes: params.notes
            ? `${pr.notes ? pr.notes + '\n' : ''}[Approval]: ${params.notes}`
            : pr.notes,
        },
        include: {
          lines: true,
          purchaseReceipt: true,
          supplier: true,
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: approverId,
          eventType: 'PURCHASE_RETURN_APPROVED',
          targetEntityType: 'PurchaseReturn',
          targetEntityId: updated.id.toString(),
          newValues: {
            status: 'APPROVED',
            approvedByEmployeeId: approverId.toString(),
          },
        },
        tx
      );

      return this.mapPurchaseReturnDTO(updated);
    });
  }

  /**
   * Post a Purchase Return:
   * 1. Atomically deducts warehouse stock via StockPostingEngine using historical purchase costs
   * 2. Generates/records a Supplier Credit Note reference & SUPPLIER_REFUND payment allocation
   * 3. Updates PurchaseReturn status to POSTED
   */
  async postPurchaseReturn(
    input: PostPurchaseReturnRequest,
    actorEmployeeId?: string
  ) {
    const validated = PostPurchaseReturnRequestSchema.parse(input);
    const returnId = BigInt(validated.purchaseReturnId);

    return await prisma.$transaction(
      async (tx) => {
        const existingByKey = await tx.purchaseReturn.findUnique({
          where: { idempotencyKey: validated.idempotencyKey },
          include: {
            lines: true,
            purchaseReceipt: true,
            supplier: true,
            paymentAllocations: {
              include: { paymentTransaction: true },
            },
          },
        });
        if (existingByKey) {
          return this.mapPurchaseReturnDTO(existingByKey, true);
        }

        const pr = await tx.purchaseReturn.findUnique({
          where: { id: returnId },
          include: {
            lines: {
              include: {
                inventoryItem: true,
              },
            },
            purchaseReceipt: true,
            supplier: true,
            company: true,
          },
        });

        if (!pr) {
          throw new Error(`Purchase Return #${validated.purchaseReturnId} not found.`);
        }
        if (pr.status === 'POSTED') {
          return this.mapPurchaseReturnDTO(pr, true);
        }
        if (pr.status === 'CANCELLED') {
          throw new Error(`Cannot post a CANCELLED Purchase Return (${pr.returnNumber}).`);
        }

        const actorId = actorEmployeeId
          ? BigInt(actorEmployeeId)
          : pr.approvedByEmployeeId || pr.createdByEmployeeId;

        const primaryWarehouseId = pr.lines[0].warehouseId;

        // 1. Post outbound stock deduction via TransactionPostingEngine using historical purchase cost
        const stockPostResult = await transactionPostingEngine.postPurchaseReturnStock(
          {
            companyId: pr.companyId.toString(),
            warehouseId: primaryWarehouseId.toString(),
            purchaseReturnId: pr.id.toString(),
            returnNumber: pr.returnNumber,
            idempotencyKey: `STK-PRET-${validated.idempotencyKey}`,
            actorEmployeeId: actorId.toString(),
            lines: pr.lines.map((line) => ({
              inventoryItemId: line.inventoryItemId.toString(),
              warehouseId: line.warehouseId.toString(),
              quantity: line.quantity.toString(),
              unitCost: line.unitCost.toString(),
              stockStatus: 'AVAILABLE' as const,
              notes: line.reason || undefined,
            })),
          },
          tx
        );

        const creditNoteRef =
          validated.supplierCreditNoteRef ||
          pr.supplierCreditNoteRef ||
          `SCN-${pr.returnNumber}`;

        // 2. Record Supplier Credit Note / Refund financial entry & allocation
        let currencyId = pr.company.defaultCurrencyId;
        if (!currencyId) {
          const cur = await tx.currency.findFirst({ where: { isActive: true } });
          currencyId = cur ? cur.id : 1;
        }

        const paySeq = await documentSequenceService.generateDocumentNumber(
          {
            companyId: pr.companyId.toString(),
            branchId: pr.branchId.toString(),
            documentType: 'SUPPLIER_PAYMENT',
          },
          tx
        );

        const supplierCreditTx = await tx.paymentTransaction.create({
          data: {
            companyId: pr.companyId,
            branchId: pr.branchId,
            paymentNumber: paySeq.documentNumber,
            paymentType: 'SUPPLIER_REFUND',
            paymentMethod: 'STORE_CREDIT',
            supplierId: pr.supplierId,
            amount: pr.totalCost,
            currencyId,
            exchangeRate: new Prisma.Decimal('1.000000'),
            paymentReference: creditNoteRef,
            status: 'COMPLETED',
            idempotencyKey: `PAY-PRET-${validated.idempotencyKey}`,
            receivedByEmployeeId: actorId,
          },
        });

        await tx.paymentAllocation.create({
          data: {
            paymentTransactionId: supplierCreditTx.id,
            purchaseReturnId: pr.id,
            allocatedAmount: pr.totalCost,
          },
        });

        // 3. Update PurchaseReturn status to POSTED
        const postedReturn = await tx.purchaseReturn.update({
          where: { id: pr.id },
          data: {
            status: 'POSTED',
            supplierCreditNoteRef: creditNoteRef,
            idempotencyKey: validated.idempotencyKey,
            inventoryTransactionId: BigInt(stockPostResult.transactionId),
          },
          include: {
            lines: true,
            purchaseReceipt: true,
            supplier: true,
            paymentAllocations: {
              include: { paymentTransaction: true },
            },
          },
        });

        await transactionAuditService.logEvent(
          {
            actorEmployeeId: actorId,
            eventType: 'PURCHASE_RETURN_POSTED',
            targetEntityType: 'PurchaseReturn',
            targetEntityId: postedReturn.id.toString(),
            newValues: {
              returnNumber: postedReturn.returnNumber,
              status: 'POSTED',
              inventoryTransactionId: stockPostResult.transactionId,
              supplierCreditNoteRef: creditNoteRef,
              totalCost: postedReturn.totalCost.toString(),
            },
          },
          tx
        );

        return this.mapPurchaseReturnDTO(postedReturn, false);
      },
      {
        maxWait: 10000,
        timeout: 30000,
      }
    );
  }

  /**
   * List Purchase Returns
   */
  async listPurchaseReturns(params: {
    companyId: string;
    branchId?: string;
    supplierId?: string;
    status?: string;
    limit?: number;
  }) {
    const returns = await prisma.purchaseReturn.findMany({
      where: {
        companyId: BigInt(params.companyId),
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        ...(params.supplierId ? { supplierId: BigInt(params.supplierId) } : {}),
        ...(params.status ? { status: params.status as any } : {}),
      },
      include: {
        lines: true,
        purchaseReceipt: true,
        supplier: true,
        paymentAllocations: {
          include: { paymentTransaction: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit || 50,
    });

    return returns.map((r) => this.mapPurchaseReturnDTO(r, false));
  }

  private mapPurchaseReturnDTO(pr: any, isIdempotentReplay = false) {
    return {
      id: pr.id.toString(),
      isIdempotentReplay,
      companyId: pr.companyId.toString(),
      branchId: pr.branchId.toString(),
      purchaseOrderId: pr.purchaseOrderId?.toString() || null,
      purchaseReceiptId: pr.purchaseReceiptId.toString(),
      purchaseReceiptNumber: pr.purchaseReceipt?.receiptNumber || '',
      supplierId: pr.supplierId.toString(),
      supplierName: pr.supplier?.name || '',
      returnNumber: pr.returnNumber,
      returnDate: pr.returnDate.toISOString().split('T')[0],
      status: pr.status,
      totalCost: formatDecimal4(pr.totalCost.toString()),
      supplierCreditNoteRef: pr.supplierCreditNoteRef,
      inventoryTransactionId: pr.inventoryTransactionId?.toString() || null,
      lines: (pr.lines || []).map((l: any) => ({
        id: l.id.toString(),
        purchaseReceiptLineId: l.purchaseReceiptLineId.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        warehouseId: l.warehouseId.toString(),
        quantity: formatDecimal4(l.quantity.toString()),
        unitCost: formatDecimal4(l.unitCost.toString()),
        lineTotal: formatDecimal4(l.lineTotal.toString()),
        reason: l.reason,
      })),
    };
  }
}

export const purchaseReturnService = new PurchaseReturnService();
