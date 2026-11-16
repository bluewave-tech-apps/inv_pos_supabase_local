/**
 * Commercial Sales Returns & Restocking Reconciliation Service
 * Integrates with existing `SalesReturnService` without duplicating stock or refund logic.
 * Feature: 016-sales-management (T063)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { salesReturnService } from '@/modules/returns/services/sales-return.service';
import { returnInspectionService } from '@/modules/returns/services/return-inspection.service';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';

export interface ReconcileReturnInput {
  salesReturnId: string;
  refundMode?: 'STORE_CREDIT' | 'CASH_REFUND' | 'BANK_REFUND' | 'REPLACE_EXCHANGE';
  idempotencyKey: string;
  approvedByEmployeeId?: string | null;
}

export interface CreateAndReconcileReturnInput {
  salesInvoiceId: string;
  refundMode: 'STORE_CREDIT' | 'CASH_REFUND' | 'BANK_REFUND' | 'REPLACE_EXCHANGE';
  idempotencyKey: string;
  lines: Array<{
    salesInvoiceLineId: string;
    quantity: string;
    condition: 'GOOD' | 'DAMAGED' | 'DEFECTIVE' | 'QUARANTINE' | 'EXPIRED' | 'MISSING_PARTS';
    disposition:
      | 'RESTOCK_SELLABLE'
      | 'RESTOCK_DAMAGED'
      | 'MOVE_TO_QUARANTINE'
      | 'RETURN_TO_SUPPLIER'
      | 'WRITE_OFF_PENDING'
      | 'SCRAP_AFTER_APPROVAL';
    destinationWarehouseId?: string;
    reasonNotes?: string | null;
  }>;
}

export class SalesReturnReconciliationService {
  /**
   * Create a commercial Sales Return against an issued invoice and reconcile it atomically.
   */
  async createAndReconcileFromInvoice(
    input: CreateAndReconcileReturnInput,
    actorEmployeeId?: string
  ) {
    const invoice = await prisma.salesInvoice.findUnique({
      where: { id: BigInt(input.salesInvoiceId) },
      include: { lines: true },
    });

    if (!invoice) {
      throw new Error(`Sales Invoice #${input.salesInvoiceId} not found.`);
    }
    if (invoice.status !== 'POSTED') {
      throw new Error(
        `Cannot initiate sales return against invoice ${invoice.invoiceNumber} in status ${invoice.status}. Invoice must be POSTED.`
      );
    }

    if (actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: invoice.companyId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.orders.update',
        branchId: invoice.branchId,
      });
    }

    const invLineMap = new Map(invoice.lines.map((l) => [l.id.toString(), l]));

    const draftReturn = await salesReturnService.createSalesReturn(
      {
        companyId: invoice.companyId.toString(),
        salesInvoiceId: invoice.id.toString(),
        branchId: invoice.branchId.toString(),
        autoPost: false,
        idempotencyKey: `RET-CRT-${input.idempotencyKey}`,
        lines: input.lines.map((l) => {
          const invLine = invLineMap.get(l.salesInvoiceLineId);
          if (!invLine) {
            throw new Error(
              `Invoice line #${l.salesInvoiceLineId} does not belong to Invoice ${invoice.invoiceNumber}.`
            );
          }
          return {
            salesInvoiceLineId: invLine.id.toString(),
            inventoryItemId: invLine.inventoryItemId.toString(),
            quantity: l.quantity,
            condition: l.condition,
            disposition: l.disposition,
            destinationWarehouseId:
              l.destinationWarehouseId || invLine.warehouseId.toString(),
            reasonNotes: l.reasonNotes ?? null,
          };
        }),
      },
      actorEmployeeId
    );

    // Record return inspection rows on each line
    for (let i = 0; i < draftReturn.lines.length; i++) {
      const rLine = draftReturn.lines[i];
      await returnInspectionService.recordInspection({
        salesReturnId: draftReturn.id,
        salesReturnLineId: rLine.id,
        inspectorEmployeeId: actorEmployeeId,
        condition: rLine.condition as any,
        recommendedDisposition: rLine.disposition as any,
        destinationWarehouseId: rLine.destinationWarehouseId,
        notes: rLine.reasonNotes ?? undefined,
      });
    }

    return await this.reconcileReturn(
      {
        salesReturnId: draftReturn.id,
        refundMode: input.refundMode,
        idempotencyKey: `RET-POST-${input.idempotencyKey}`,
        approvedByEmployeeId: actorEmployeeId ?? null,
      },
      actorEmployeeId
    );
  }

  /**
   * Reconcile a Sales Return:
   * - Ensures SalesReturn is POSTED (via `salesReturnService.postSalesReturn` when still DRAFT)
   * - Idempotently updates `sales_order_lines.returned_quantity` via `sales_invoice_allocations`
   * - Updates parent invoice `paymentStatus = 'REFUNDED'` when 100% returned
   * - Writes `SalesAuditLog` with sellable vs quarantined/damaged breakdown (zero double restock).
   */
  async reconcileReturn(
    input: ReconcileReturnInput,
    actorEmployeeId?: string
  ) {
    const returnIdBigInt = BigInt(input.salesReturnId);

    const existingAudit = await prisma.salesAuditLog.findFirst({
      where: {
        entityName: 'SalesReturn',
        entityId: returnIdBigInt,
        action: 'UPDATE',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      existingAudit &&
      (existingAudit.newState as Record<string, unknown> | null)?.reconciled === true
    ) {
      const already = await prisma.salesReturn.findUniqueOrThrow({
        where: { id: returnIdBigInt },
        include: {
          originalSalesInvoice: { include: { lines: true } },
          lines: true,
        },
      });
      return {
        isIdempotentReplay: true,
        salesReturnId: already.id.toString(),
        returnNumber: already.returnNumber,
        salesInvoiceId: already.originalSalesInvoiceId.toString(),
        status: already.status,
        totalRefundAmount: already.totalRefundAmount.toString(),
        reconciledOrderLineIds: [] as string[],
      };
    }

    const preCheck = await prisma.salesReturn.findUnique({
      where: { id: returnIdBigInt },
      include: { originalSalesInvoice: true },
    });
    if (!preCheck) {
      throw new Error(`Sales Return #${input.salesReturnId} not found.`);
    }

    if (['DRAFT', 'INSPECTED', 'APPROVED'].includes(preCheck.status)) {
      await salesReturnService.postSalesReturn(
        {
          companyId: preCheck.companyId.toString(),
          salesReturnId: preCheck.id.toString(),
          refundMode: input.refundMode ?? 'STORE_CREDIT',
          approvedByEmployeeId: input.approvedByEmployeeId ?? actorEmployeeId ?? null,
          idempotencyKey: input.idempotencyKey,
        },
        actorEmployeeId
      );
    }

    return prisma.$transaction(async (tx) => {
      const postedReturn = await tx.salesReturn.findUniqueOrThrow({
        where: { id: returnIdBigInt },
        include: {
          lines: true,
          originalSalesInvoice: {
            include: {
              lines: true,
              allocations: true,
            },
          },
        },
      });

      const reconciledOrderLineIds: string[] = [];
      let sellableRestockedQty = new Decimal(0);
      let nonSellableQty = new Decimal(0);

      for (const rLine of postedReturn.lines) {
        const lineQtyDec = new Decimal(rLine.quantity.toString());
        if (rLine.disposition === 'RESTOCK_SELLABLE') {
          sellableRestockedQty = sellableRestockedQty.plus(lineQtyDec);
        } else {
          nonSellableQty = nonSellableQty.plus(lineQtyDec);
        }

        // Sync returnedQuantity back onto allocated SalesOrderLine(s)
        const linkedAllocations = postedReturn.originalSalesInvoice.allocations.filter(
          (a) => a.salesInvoiceLineId === rLine.salesInvoiceLineId
        );

        let remainingToSync = lineQtyDec;
        for (const alloc of linkedAllocations) {
          if (remainingToSync.lte(0)) break;

          const soLine = await tx.salesOrderLine.findUnique({
            where: { id: alloc.salesOrderLineId },
          });
          if (!soLine) continue;

          const currentRet = new Decimal(soLine.returnedQuantity.toString());
          const cap = new Decimal(alloc.allocatedQuantity.toString());
          const room = Decimal.max(0, cap.minus(currentRet));
          const delta = Decimal.min(room, remainingToSync);

          if (delta.gt(0)) {
            await tx.salesOrderLine.update({
              where: { id: soLine.id },
              data: {
                returnedQuantity: {
                  increment: new Prisma.Decimal(delta.toFixed(4)),
                },
              },
            });
            reconciledOrderLineIds.push(soLine.id.toString());
            remainingToSync = remainingToSync.minus(delta);
          }
        }
      }

      // Check if all invoice lines are now 100% returned -> sync invoice paymentStatus
      const allLinesReturned = postedReturn.originalSalesInvoice.lines.every((l) =>
        new Decimal(l.returnedQuantity.toString()).gte(l.quantity.toString())
      );

      if (
        allLinesReturned &&
        postedReturn.originalSalesInvoice.paymentStatus !== 'REFUNDED'
      ) {
        await tx.salesInvoice.update({
          where: { id: postedReturn.originalSalesInvoiceId },
          data: {
            paymentStatus: 'REFUNDED',
            outstandingAmount: new Prisma.Decimal('0.0000'),
          },
        });
      }

      await salesAuditService.recordInTx(tx, {
        companyId: postedReturn.companyId,
        entityName: 'SalesReturn',
        entityId: postedReturn.id,
        action: 'UPDATE',
        employeeId: actorEmployeeId ?? postedReturn.createdByEmployeeId,
        newState: {
          reconciled: true,
          salesInvoiceId: postedReturn.originalSalesInvoiceId.toString(),
          sellableRestockedQty: sellableRestockedQty.toFixed(4),
          quarantinedOrDamagedQty: nonSellableQty.toFixed(4),
          reconciledOrderLineIds,
          allLinesReturned,
        },
      });

      // Bridge reconciled SalesReturn into unified RefundRequest ledger so no split-brain records exist
      const existingUnified = await tx.refundRequest.findUnique({
        where: { salesReturnId: postedReturn.id },
        select: { id: true },
      });
      if (!existingUnified) {
        const refNum = `RFD-SR-${postedReturn.returnNumber}`;
        await tx.refundRequest.create({
          data: {
            companyId: postedReturn.companyId,
            refundNumber: refNum,
            salesInvoiceId: postedReturn.originalSalesInvoiceId,
            salesOrderId: postedReturn.originalSalesInvoice.salesOrderId,
            customerId: postedReturn.customerId,
            branchId: postedReturn.branchId,
            storeId: postedReturn.originalSalesInvoice.storeId,
            salesChannelId: postedReturn.salesChannelId,
            salesReturnId: postedReturn.id,
            refundSource: 'MANAGEMENT',
            refundType: allLinesReturned ? 'FULL_REFUND' : 'PARTIAL_REFUND',
            status: 'COMPLETED',
            paymentStatus: 'REFUNDED',
            inventoryStatus: 'PROCESSED',
            requiresPhysicalReturn: true,
            requiresInspection: false,
            currencyId: postedReturn.originalSalesInvoice.currencyId,
            exchangeRate: postedReturn.originalSalesInvoice.exchangeRate,
            subtotal: postedReturn.totalRefundAmount,
            promotionClawbackAmount: postedReturn.promotionClawbackTotal,
            totalAmount: postedReturn.totalRefundAmount,
            approvedAmount: postedReturn.totalRefundAmount,
            refundedAmount: postedReturn.totalRefundAmount,
            createdBy: postedReturn.createdByEmployeeId,
            submittedAt: postedReturn.createdAt,
            approvedBy: postedReturn.approvedByEmployeeId ?? postedReturn.createdByEmployeeId,
            approvedAt: postedReturn.approvedAt ?? new Date(),
            completedAt: new Date(),
          },
        });
      }

      return {
        isIdempotentReplay: false,
        salesReturnId: postedReturn.id.toString(),
        returnNumber: postedReturn.returnNumber,
        salesInvoiceId: postedReturn.originalSalesInvoiceId.toString(),
        status: postedReturn.status,
        totalRefundAmount: new Decimal(postedReturn.totalRefundAmount.toString()).toFixed(4),
        sellableRestockedQty: sellableRestockedQty.toFixed(4),
        quarantinedOrDamagedQty: nonSellableQty.toFixed(4),
        reconciledOrderLineIds,
        allLinesReturned,
      };
    });
  }

  /**
   * Retrieve returnable balances and historical returns breakdown for a Sales Invoice
   */
  async getInvoiceReturnSummary(salesInvoiceId: string) {
    const invoice = await prisma.salesInvoice.findUnique({
      where: { id: BigInt(salesInvoiceId) },
      include: {
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
            warehouse: true,
          },
        },
        returns: {
          include: { lines: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!invoice) {
      throw new Error(`Sales Invoice #${salesInvoiceId} not found.`);
    }

    return {
      salesInvoiceId: invoice.id.toString(),
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      lines: invoice.lines.map((l) => {
        const sold = new Decimal(l.quantity.toString());
        const returned = new Decimal(l.returnedQuantity.toString());
        return {
          salesInvoiceLineId: l.id.toString(),
          inventoryItemId: l.inventoryItemId.toString(),
          warehouseId: l.warehouseId.toString(),
          itemName:
            l.inventoryItem?.productVariant?.product?.name ||
            l.inventoryItem?.inventoryCode ||
            'Item',
          soldQuantity: sold.toFixed(4),
          returnedQuantity: returned.toFixed(4),
          returnableQuantity: Decimal.max(0, sold.minus(returned)).toFixed(4),
        };
      }),
      returns: invoice.returns.map((r) => ({
        id: r.id.toString(),
        returnNumber: r.returnNumber,
        status: r.status,
        totalRefundAmount: new Decimal(r.totalRefundAmount.toString()).toFixed(4),
        isRefunded: r.isRefunded,
        sellableQty: r.lines
          .filter((rl) => rl.disposition === 'RESTOCK_SELLABLE')
          .reduce((s, rl) => s.plus(rl.quantity.toString()), new Decimal(0))
          .toFixed(4),
        quarantinedOrDamagedQty: r.lines
          .filter((rl) => rl.disposition !== 'RESTOCK_SELLABLE')
          .reduce((s, rl) => s.plus(rl.quantity.toString()), new Decimal(0))
          .toFixed(4),
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }
}

export const salesReturnReconciliationService = new SalesReturnReconciliationService();
