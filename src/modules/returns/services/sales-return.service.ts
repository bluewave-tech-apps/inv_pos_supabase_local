/**
 * Sales Return Service with Cumulative Return Limit Checks & Historical Price Snapshotting
 * Feature: 010-transactions-management (US4: T035)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import {
  calculateHistoricalReturnLineRefund,
  toDecimal,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math';
import { returnInspectionService } from './return-inspection.service';
import {
  CreateSalesReturnRequestSchema,
  PostSalesReturnRequestSchema,
  type CreateSalesReturnRequest,
  type PostSalesReturnRequest,
} from '../schemas/returns.schema';
import { promotionReturnEvaluatorService } from '@/modules/promotions/services/promotion-return-evaluator.service';

export class SalesReturnService {
  /**
   * Create a Sales Return against a Posted Sales Invoice, verifying cumulative return limits
   * and computing exact refund values from historical sold prices/discounts/taxes.
   */
  async createSalesReturn(
    input: CreateSalesReturnRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CreateSalesReturnRequestSchema.parse(input);

    const executeCreate = async (tx: Prisma.TransactionClient) => {
      // Idempotency check
      const existing = await tx.salesReturn.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          originalSalesInvoice: true,
          customer: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              destinationWarehouse: true,
            },
          },
          inspections: true,
        },
      });
      if (existing) {
        return this.mapSalesReturnDTO(existing, true);
      }

      const invoice = await tx.salesInvoice.findUnique({
        where: { id: BigInt(validated.salesInvoiceId) },
        include: { lines: true },
      });

      if (!invoice) {
        throw new Error(`Original Sales Invoice #${validated.salesInvoiceId} not found.`);
      }
      if (invoice.status !== 'POSTED') {
        throw new Error(
          `Cannot create return against Sales Invoice ${invoice.invoiceNumber} in ${invoice.status} status.`
        );
      }

      const companyId = invoice.companyId;
      const branchId = BigInt(validated.branchId);
      const creatorEmpId = actorEmployeeId
        ? BigInt(actorEmployeeId)
        : invoice.cashierEmployeeId;

      let totalRefundAmount = new Decimal(0);
      const preparedLines: Array<{
        salesInvoiceLineId: bigint;
        inventoryItemId: bigint;
        quantity: Decimal;
        condition: any;
        disposition: any;
        destinationWarehouseId: bigint;
        destinationLocationId: bigint | null;
        originalUnitPrice: Decimal;
        refundTaxAmount: Decimal;
        refundLineTotal: Decimal;
        reasonNotes: string | null;
      }> = [];

      for (const lineInput of validated.lines) {
        // Validate condition & disposition compatibility (prevents DAMAGED -> RESTOCK_SELLABLE)
        returnInspectionService.validateConditionDisposition(
          lineInput.condition,
          lineInput.disposition
        );

        const invLineId = BigInt(lineInput.salesInvoiceLineId);

        // Lock SalesInvoiceLine FOR UPDATE to prevent race conditions on returnable quantity
        const lockedInvLines: Array<{
          id: bigint;
          inventory_item_id: bigint;
          quantity: Prisma.Decimal;
          returned_quantity: Prisma.Decimal;
          unit_price: Prisma.Decimal;
          discount_amount: Prisma.Decimal;
          tax_amount: Prisma.Decimal;
          line_total: Prisma.Decimal;
        }> = await tx.$queryRaw`
          SELECT id, inventory_item_id, quantity, returned_quantity, unit_price, discount_amount, tax_amount, line_total
          FROM public.sales_invoice_lines
          WHERE id = ${invLineId}
            AND sales_invoice_id = ${invoice.id}
          FOR UPDATE
        `;

        if (!lockedInvLines || lockedInvLines.length === 0) {
          throw new Error(
            `Sales Invoice Line #${lineInput.salesInvoiceLineId} does not belong to Invoice ${invoice.invoiceNumber}.`
          );
        }

        const invLine = lockedInvLines[0];
        const soldQty = toDecimal(invLine.quantity.toString());
        const alreadyReturned = toDecimal(invLine.returned_quantity.toString());
        const returnableQty = Decimal.max(0, soldQty.minus(alreadyReturned));
        const reqReturnQty = toDecimal(lineInput.quantity);

        if (reqReturnQty.greaterThan(returnableQty)) {
          throw new Error(
            `Return quantity (${reqReturnQty.toFixed(
              4
            )}) exceeds remaining returnable quantity (${returnableQty.toFixed(
              4
            )}) for invoice line #${lineInput.salesInvoiceLineId} (sold: ${soldQty.toFixed(
              4
            )}, already returned: ${alreadyReturned.toFixed(4)}).`
          );
        }

        // Compute pro-rated historical refund amount using snapshot prices from original invoice line
        const histRefund = calculateHistoricalReturnLineRefund({
          soldQuantity: soldQty.toFixed(4),
          originalUnitPrice: invLine.unit_price.toString(),
          originalLineDiscount: invLine.discount_amount.toString(),
          originalLineTax: invLine.tax_amount.toString(),
          returnQuantity: reqReturnQty.toFixed(4),
        });

        const lineRefundTotal = toDecimal(histRefund.refundLineTotal);
        totalRefundAmount = totalRefundAmount.plus(lineRefundTotal);

        preparedLines.push({
          salesInvoiceLineId: invLineId,
          inventoryItemId: BigInt(lineInput.inventoryItemId),
          quantity: reqReturnQty,
          condition: lineInput.condition,
          disposition: lineInput.disposition,
          destinationWarehouseId: BigInt(lineInput.destinationWarehouseId),
          destinationLocationId: lineInput.destinationLocationId
            ? BigInt(lineInput.destinationLocationId)
            : null,
          originalUnitPrice: toDecimal(histRefund.originalUnitPrice),
          refundTaxAmount: toDecimal(histRefund.proRatedTax),
          refundLineTotal: lineRefundTotal,
          reasonNotes: lineInput.reasonNotes ?? null,
        });
      }

      const priorReturnsAgg = tx.salesReturn?.aggregate
        ? await tx.salesReturn.aggregate({
            where: {
              originalSalesInvoiceId: invoice.id,
              status: { not: 'REJECTED' },
            },
            _sum: { totalRefundAmount: true },
          })
        : null;
      const alreadyRefundedTotal =
        priorReturnsAgg?._sum?.totalRefundAmount?.toString() ?? '0';

      const promoReturnSummary =
        await promotionReturnEvaluatorService.evaluateReturnForInvoiceInTx(tx, {
          companyId: companyId.toString(),
          salesInvoiceId: invoice.id.toString(),
          originalInvoiceGrandTotal: invoice.grandTotal.toString(),
          alreadyRefundedTotal,
          grossReturnRefundTotal: totalRefundAmount.toFixed(4),
          returnedLines: preparedLines.map((pl) => {
            const origLine = invoice.lines.find(
              (il: any) => il.id === pl.salesInvoiceLineId
            );
            return {
              salesInvoiceLineId: pl.salesInvoiceLineId.toString(),
              inventoryItemId: pl.inventoryItemId.toString(),
              returnQuantity: pl.quantity.toFixed(4),
              soldQuantity: origLine?.quantity?.toString() ?? pl.quantity.toFixed(4),
              unitPrice: pl.originalUnitPrice.toFixed(4),
              isGiftLine: Boolean(origLine?.isGiftLine),
            };
          }),
          invoiceLinesSnapshot: invoice.lines.map((il: any) => ({
            id: il.id.toString(),
            inventoryItemId: il.inventoryItemId.toString(),
            quantity: il.quantity.toString(),
            unitPrice: il.unitPrice.toString(),
            isGiftLine: Boolean(il.isGiftLine),
          })),
          policyOverride: validated.promotionReturnPolicyOverride,
          giftReturned: validated.giftReturned,
          giftFallbackValue: validated.giftFallbackValue,
        });

      const finalRefundAmount = toDecimal(promoReturnSummary.adjustedRefundTotal);

      if (invoice.salesChannelId) {
        const channelSettings = await tx.salesChannelSettings.findUnique({
          where: { salesChannelId: invoice.salesChannelId },
        });
        if (channelSettings?.allowReturns === false) {
          throw new Error('Returns are disabled for this sales channel.');
        }
      }

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          documentType: 'SALES_RETURN',
        },
        tx
      );

      const createdReturn = await tx.salesReturn.create({
        data: {
          companyId,
          branchId,
          originalSalesInvoiceId: invoice.id,
          customerId: invoice.customerId,
          salesChannelId: invoice.salesChannelId ?? null,
          returnNumber: seq.documentNumber,
          returnDate: new Date(),
          status: 'APPROVED',
          totalRefundAmount: new Prisma.Decimal(formatDecimal4(finalRefundAmount)),
          isRefunded: false,
          idempotencyKey: validated.idempotencyKey,
          createdByEmployeeId: creatorEmpId,
          approvedByEmployeeId: validated.approvedByEmployeeId
            ? BigInt(validated.approvedByEmployeeId)
            : creatorEmpId,
          approvedAt: new Date(),
          lines: {
            create: preparedLines.map((l) => ({
              salesInvoiceLineId: l.salesInvoiceLineId,
              inventoryItemId: l.inventoryItemId,
              quantity: new Prisma.Decimal(l.quantity.toFixed(4)),
              condition: l.condition,
              disposition: l.disposition,
              destinationWarehouseId: l.destinationWarehouseId,
              destinationLocationId: l.destinationLocationId,
              originalUnitPrice: new Prisma.Decimal(l.originalUnitPrice.toFixed(4)),
              refundTaxAmount: new Prisma.Decimal(l.refundTaxAmount.toFixed(4)),
              refundLineTotal: new Prisma.Decimal(l.refundLineTotal.toFixed(4)),
              reasonNotes: l.reasonNotes,
            })),
          },
        },
        include: {
          lines: true,
        },
      });

      // Automatically record inspection entries for each return line
      for (const rLine of createdReturn.lines) {
        await tx.salesReturnInspection.create({
          data: {
            salesReturnId: createdReturn.id,
            salesReturnLineId: rLine.id,
            inspectorEmployeeId: creatorEmpId,
            condition: rLine.condition,
            recommendedDisposition: rLine.disposition,
            notes: rLine.reasonNotes ?? 'Initial return inspection',
          },
        });
      }

      if (promoReturnSummary.adjustments.length > 0) {
        await promotionReturnEvaluatorService.persistReturnAdjustmentsInTx(tx, {
          companyId: companyId.toString(),
          salesReturnId: createdReturn.id.toString(),
          processedByEmployeeId: creatorEmpId.toString(),
          summary: promoReturnSummary,
        });
      }

      if (validated.autoPost && validated.refundMode) {
        return await this.postSalesReturnInternal(
          tx,
          {
            salesReturnId: createdReturn.id.toString(),
            refundMode: validated.refundMode,
            approvedByEmployeeId: validated.approvedByEmployeeId,
            idempotencyKey: `POST-${validated.idempotencyKey}`,
          },
          creatorEmpId.toString()
        );
      }

      const fullReturn = await tx.salesReturn.findUniqueOrThrow({
        where: { id: createdReturn.id },
        include: {
          originalSalesInvoice: true,
          customer: true,
          lines: {
            include: {
              inventoryItem: {
                include: { productVariant: { include: { product: true } } },
              },
              destinationWarehouse: true,
            },
          },
          inspections: true,
        },
      });

      return this.mapSalesReturnDTO(fullReturn, false);
    };

    if (externalTx) {
      return await executeCreate(externalTx);
    }
    return await prisma.$transaction(async (tx) => executeCreate(tx));
  }

  /**
   * Post an Approved Sales Return:
   * - Increments returnedQuantity on SalesInvoiceLine
   * - Routes returned items into condition-appropriate stock_balances (AVAILABLE vs DAMAGED vs QUARANTINED vs EXPIRED)
   * - Issues Customer Credit Note or Refund Transaction
   */
  async postSalesReturn(
    input: PostSalesReturnRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = PostSalesReturnRequestSchema.parse(input);
    if (externalTx) {
      return await this.postSalesReturnInternal(externalTx, validated, actorEmployeeId);
    }
    return await prisma.$transaction(async (tx) =>
      this.postSalesReturnInternal(tx, validated, actorEmployeeId)
    );
  }

  private async postSalesReturnInternal(
    tx: Prisma.TransactionClient,
    validated: PostSalesReturnRequest,
    actorEmployeeId?: string
  ) {
    const salesReturn = await tx.salesReturn.findUnique({
      where: { id: BigInt(validated.salesReturnId) },
      include: {
        originalSalesInvoice: true,
        customer: true,
        lines: {
          include: {
            salesInvoiceLine: true,
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
            destinationWarehouse: true,
          },
        },
        inspections: true,
      },
    });

    if (!salesReturn) {
      throw new Error(`Sales Return #${validated.salesReturnId} not found.`);
    }

    if (salesReturn.status === 'POSTED') {
      return this.mapSalesReturnDTO(salesReturn, true);
    }

    const companyId = salesReturn.companyId;
    const branchId = salesReturn.branchId;
    const actorEmpId = actorEmployeeId
      ? BigInt(actorEmployeeId)
      : salesReturn.createdByEmployeeId;

    // 1. Update returnedQuantity on each original SalesInvoiceLine under lock
    for (const rLine of salesReturn.lines) {
      returnInspectionService.validateConditionDisposition(
        rLine.condition,
        rLine.disposition
      );

      const invLine = await tx.salesInvoiceLine.findUniqueOrThrow({
        where: { id: rLine.salesInvoiceLineId },
      });

      const soldQty = toDecimal(invLine.quantity.toString());
      const curRetQty = toDecimal(invLine.returnedQuantity.toString());
      const addRetQty = toDecimal(rLine.quantity.toString());

      if (curRetQty.plus(addRetQty).greaterThan(soldQty)) {
        throw new Error(
          `Cumulative return quantity (${curRetQty
            .plus(addRetQty)
            .toFixed(4)}) exceeds sold quantity (${soldQty.toFixed(
            4
          )}) on invoice line #${invLine.id.toString()}.`
        );
      }

      await tx.salesInvoiceLine.update({
        where: { id: invLine.id },
        data: {
          returnedQuantity: new Prisma.Decimal(curRetQty.plus(addRetQty).toFixed(4)),
        },
      });
    }

    // 2. Post stock movement via TransactionPostingEngine (isolating AVAILABLE vs DAMAGED vs QUARANTINED)
    const primaryDestWarehouseId =
      salesReturn.lines[0].destinationWarehouseId.toString();

    const stockPost = await transactionPostingEngine.postSalesReturnStock(
      {
        companyId: companyId.toString(),
        warehouseId: primaryDestWarehouseId,
        salesReturnId: salesReturn.id.toString(),
        returnNumber: salesReturn.returnNumber,
        idempotencyKey: validated.idempotencyKey,
        actorEmployeeId: actorEmpId.toString(),
        lines: salesReturn.lines.map((l) => ({
          inventoryItemId: l.inventoryItemId.toString(),
          destinationWarehouseId: l.destinationWarehouseId.toString(),
          destinationLocationId: l.destinationLocationId
            ? l.destinationLocationId.toString()
            : null,
          quantity: formatDecimal4(l.quantity.toString()),
          condition: l.condition,
          disposition: l.disposition,
          unitCost: formatDecimal4(
            l.salesInvoiceLine.unitCostSnapshot.toString()
          ),
          notes: l.reasonNotes ?? undefined,
        })),
      },
      tx
    );

    // 3. Issue Credit Note or Refund Settlement
    let creditNoteId: string | null = null;
    let refundPaymentId: string | null = null;
    const totalRefundDec = toDecimal(salesReturn.totalRefundAmount.toString());

    if (validated.refundMode === 'STORE_CREDIT') {
      if (salesReturn.customerId) {
        const credit = await tx.customerCredit.create({
          data: {
            companyId,
            customerId: salesReturn.customerId,
            sourceDocumentType: 'SALES_RETURN',
            sourceDocumentId: salesReturn.id,
            originalAmount: new Prisma.Decimal(formatDecimal4(totalRefundDec)),
            remainingAmount: new Prisma.Decimal(formatDecimal4(totalRefundDec)),
            status: 'ACTIVE',
          },
        });
        creditNoteId = credit.id.toString();
      }
    } else if (
      validated.refundMode === 'CASH_REFUND' ||
      validated.refundMode === 'BANK_REFUND'
    ) {
      const paySeq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: companyId.toString(),
          branchId: branchId.toString(),
          documentType: 'REFUND',
        },
        tx
      );

      const refundMethod =
        validated.refundMode === 'CASH_REFUND' ? 'CASH' : 'BANK_TRANSFER';

      const payTx = await tx.paymentTransaction.create({
        data: {
          companyId,
          branchId,
          paymentNumber: paySeq.documentNumber,
          paymentType: 'CUSTOMER_REFUND',
          paymentMethod: refundMethod as any,
          salesChannelId: salesReturn.salesChannelId ?? salesReturn.originalSalesInvoice?.salesChannelId ?? null,
          customerId: salesReturn.customerId,
          posSessionId: validated.posSessionId ? BigInt(validated.posSessionId) : null,
          amount: new Prisma.Decimal(formatDecimal4(totalRefundDec)),
          currencyId: salesReturn.originalSalesInvoice.currencyId,
          exchangeRate: salesReturn.originalSalesInvoice.exchangeRate,
          status: 'COMPLETED',
          idempotencyKey: `RFD-${validated.idempotencyKey}`,
          receivedByEmployeeId: actorEmpId,
        },
      });
      refundPaymentId = payTx.id.toString();

      await tx.refundTransaction.create({
        data: {
          companyId,
          paymentTransactionId: payTx.id,
          salesReturnId: salesReturn.id,
          refundReason: `Refund for Sales Return ${salesReturn.returnNumber}`,
          approvedByEmployeeId: validated.approvedByEmployeeId
            ? BigInt(validated.approvedByEmployeeId)
            : actorEmpId,
        },
      });
    }

    const postedReturn = await tx.salesReturn.update({
      where: { id: salesReturn.id },
      data: {
        status: 'POSTED',
        isRefunded: true,
        inventoryTransactionId: BigInt(stockPost.transactionId),
      },
      include: {
        originalSalesInvoice: true,
        customer: true,
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
            destinationWarehouse: true,
          },
        },
        inspections: true,
      },
    });

    await transactionPostingEngine.publishOutboxEvent(
      {
        eventType: 'sales.return.posted',
        aggregateType: 'SalesReturn',
        aggregateId: postedReturn.id.toString(),
        payload: {
          companyId: companyId.toString(),
          salesReturnId: postedReturn.id.toString(),
          returnNumber: postedReturn.returnNumber,
          originalSalesInvoiceId: postedReturn.originalSalesInvoiceId.toString(),
          totalRefundAmount: formatDecimal4(totalRefundDec),
          refundMode: validated.refundMode,
          inventoryTransactionId: stockPost.transactionId,
          creditNoteId,
          refundPaymentId,
        },
      },
      tx
    );

    await transactionAuditService.logEvent(
      {
        actorEmployeeId: actorEmpId,
        eventType: 'SALES_RETURN_POSTED',
        targetEntityType: 'SalesReturn',
        targetEntityId: postedReturn.id.toString(),
        newValues: {
          returnNumber: postedReturn.returnNumber,
          totalRefundAmount: formatDecimal4(totalRefundDec),
          refundMode: validated.refundMode,
          creditNoteId,
          refundPaymentId,
        },
      },
      tx
    );

    return {
      ...this.mapSalesReturnDTO(postedReturn, false),
      creditNoteId,
      refundPaymentId,
    };
  }

  /**
   * List Sales Returns with filters
   */
  async listSalesReturns(params: {
    companyId: string;
    branchId?: string;
    status?: string;
    search?: string;
    limit?: number;
  }) {
    const rows = await prisma.salesReturn.findMany({
      where: {
        companyId: BigInt(params.companyId),
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        ...(params.status ? { status: params.status as any } : {}),
        ...(params.search
          ? {
              OR: [
                { returnNumber: { contains: params.search, mode: 'insensitive' } },
                {
                  originalSalesInvoice: {
                    invoiceNumber: { contains: params.search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        originalSalesInvoice: true,
        customer: true,
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
            destinationWarehouse: true,
          },
        },
        inspections: true,
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit || 50,
    });

    return rows.map((r) => this.mapSalesReturnDTO(r, false));
  }

  public mapSalesReturnDTO(ret: any, isIdempotentReplay = false) {
    return {
      id: ret.id.toString(),
      isIdempotentReplay,
      companyId: ret.companyId.toString(),
      branchId: ret.branchId.toString(),
      originalSalesInvoiceId: ret.originalSalesInvoiceId.toString(),
      originalInvoiceNumber: ret.originalSalesInvoice?.invoiceNumber || '',
      customerId: ret.customerId ? ret.customerId.toString() : null,
      customerName: ret.customer?.name || 'Walk-In Customer',
      returnNumber: ret.returnNumber,
      salesChannelId: ret.salesChannelId ?? null,
      returnDate: ret.returnDate.toISOString(),
      status: ret.status,
      totalRefundAmount: formatDecimal4(ret.totalRefundAmount.toString()),
      isRefunded: ret.isRefunded,
      inventoryTransactionId: ret.inventoryTransactionId
        ? ret.inventoryTransactionId.toString()
        : null,
      lines: (ret.lines || []).map((l: any) => ({
        id: l.id.toString(),
        salesInvoiceLineId: l.salesInvoiceLineId.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        itemName:
          l.inventoryItem?.productVariant?.product?.name ||
          l.inventoryItem?.inventoryCode ||
          'Item',
        itemSku:
          l.inventoryItem?.productVariant?.sku || l.inventoryItem?.inventoryCode || '',
        quantity: formatDecimal4(l.quantity.toString()),
        condition: l.condition,
        disposition: l.disposition,
        targetStockStatus: returnInspectionService.resolveStockStatus(
          l.condition,
          l.disposition
        ),
        destinationWarehouseId: l.destinationWarehouseId.toString(),
        destinationWarehouseName: l.destinationWarehouse?.name || '',
        originalUnitPrice: formatDecimal4(l.originalUnitPrice.toString()),
        refundTaxAmount: formatDecimal4(l.refundTaxAmount.toString()),
        refundLineTotal: formatDecimal4(l.refundLineTotal.toString()),
        reasonNotes: l.reasonNotes,
      })),
    };
  }
}

export const salesReturnService = new SalesReturnService();

