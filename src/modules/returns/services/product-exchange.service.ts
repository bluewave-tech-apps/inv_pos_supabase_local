/**
 * Product Exchange Service Linking Return & Replacement Documents
 * Feature: 010-transactions-management (US5: T041)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { salesReturnService } from './sales-return.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import {
  calculateExchangeNetDifference,
  toDecimal,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math';
import {
  CreateProductExchangeRequestSchema,
  type CreateProductExchangeRequest,
} from '../schemas/returns.schema';

export class ProductExchangeService {
  /**
   * Execute an atomic Product Exchange:
   * 1. Posts the SalesReturn (if not already posted) with REPLACE_EXCHANGE mode
   * 2. Creates & posts the Replacement SalesInvoice (deducting replacement stock)
   * 3. Computes netDifference = replacementTotalAmount - returnCreditAmount
   * 4. Settles surplus payment (if netDifference > 0) or issues refund/store credit (if netDifference < 0)
   * 5. Permanently links both documents in SalesExchange
   */
  async executeProductExchange(
    input: CreateProductExchangeRequest,
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ) {
    const validated = CreateProductExchangeRequestSchema.parse(input);

    const run = async (tx: Prisma.TransactionClient) => {
        // Idempotency check
        const existingExchange = await tx.salesExchange.findUnique({
          where: { idempotencyKey: validated.idempotencyKey },
          include: {
            salesReturn: true,
            replacementInvoice: true,
          },
        });
        if (existingExchange) {
          return this.mapExchangeDTO(existingExchange, true);
        }

        let salesReturn = await tx.salesReturn.findUnique({
          where: { id: BigInt(validated.salesReturnId) },
          include: {
            originalSalesInvoice: true,
            customer: true,
          },
        });

        if (!salesReturn) {
          throw new Error(`Sales Return #${validated.salesReturnId} not found.`);
        }

        const actorEmpId = actorEmployeeId
          ? BigInt(actorEmployeeId)
          : salesReturn.createdByEmployeeId;

        // 1. Ensure the SalesReturn is POSTED
        if (salesReturn.status !== 'POSTED') {
          await salesReturnService.postSalesReturn(
            {
              salesReturnId: salesReturn.id.toString(),
              refundMode: 'REPLACE_EXCHANGE',
              idempotencyKey: `EX-RET-${validated.idempotencyKey}`,
            },
            actorEmpId.toString(),
            tx
          );
          salesReturn = await tx.salesReturn.findUniqueOrThrow({
            where: { id: salesReturn.id },
            include: {
              originalSalesInvoice: true,
              customer: true,
            },
          });
        }

        const companyId = salesReturn.companyId;
        const branchId = validated.branchId
          ? BigInt(validated.branchId)
          : salesReturn.branchId;
        const primaryWarehouseId = validated.replacementItems[0].warehouseId;
        const customerId = salesReturn.customerId;

        if (!customerId) {
          throw new Error('Product exchange requires a customer record on the return/invoice.');
        }

        // 2. Create and Post Replacement Sales Invoice (atomically deducts replacement stock)
        const replacementInvDto = await salesInvoiceService.createAndPostSalesInvoice(
          {
            companyId: companyId.toString(),
            customerId: customerId.toString(),
            branchId: branchId.toString(),
            warehouseId: primaryWarehouseId,
            currencyId: salesReturn.originalSalesInvoice.currencyId,
            exchangeRate: salesReturn.originalSalesInvoice.exchangeRate.toString(),
            items: validated.replacementItems.map((item) => ({
              inventoryItemId: item.inventoryItemId,
              warehouseId: item.warehouseId,
              quantity: item.quantity,
              unitOfMeasureId: item.unitOfMeasureId,
              unitPrice: item.unitPrice,
              discountAmount: item.discountAmount,
              taxAmount: item.taxAmount,
            })),
            notes: `Replacement Invoice for Sales Return ${salesReturn.returnNumber}`,
            idempotencyKey: `EX-INV-${validated.idempotencyKey}`,
          },
          actorEmpId.toString(),
          tx
        );

        const replacementInvoiceId = BigInt(replacementInvDto.id);
        const returnCreditDec = toDecimal(salesReturn.totalRefundAmount.toString());
        const replacementTotalDec = toDecimal(replacementInvDto.grandTotal);
        const netDiffStr = calculateExchangeNetDifference(
          replacementTotalDec.toFixed(4),
          returnCreditDec.toFixed(4)
        );
        const netDiffDec = toDecimal(netDiffStr);

        // 3. Apply return credit toward replacement invoice and settle differential
        const appliedCredit = Decimal.min(returnCreditDec, replacementTotalDec);
        let surplusPaymentId: string | null = null;
        let excessRefundId: string | null = null;
        let excessCreditNoteId: string | null = null;

        // Record internal credit allocation on the replacement invoice
        if (appliedCredit.greaterThan(0)) {
          const creditPaySeq = await documentSequenceService.generateDocumentNumber(
            {
              companyId: companyId.toString(),
              branchId: branchId.toString(),
              documentType: 'CUSTOMER_PAYMENT',
            },
            tx
          );

          const creditPayTx = await tx.paymentTransaction.create({
            data: {
              companyId,
              branchId,
              paymentNumber: creditPaySeq.documentNumber,
              paymentType: 'CUSTOMER_PAYMENT',
              paymentMethod: 'STORE_CREDIT',
              customerId,
              amount: new Prisma.Decimal(formatDecimal4(appliedCredit)),
              currencyId: salesReturn.originalSalesInvoice.currencyId,
              exchangeRate: salesReturn.originalSalesInvoice.exchangeRate,
              paymentReference: `EXCHANGE-CREDIT:${salesReturn.returnNumber}`,
              status: 'COMPLETED',
              idempotencyKey: `EX-CRDPAY-${validated.idempotencyKey}`,
              receivedByEmployeeId: actorEmpId,
            },
          });

          await tx.paymentAllocation.create({
            data: {
              paymentTransactionId: creditPayTx.id,
              salesInvoiceId: replacementInvoiceId,
              allocatedAmount: new Prisma.Decimal(formatDecimal4(appliedCredit)),
            },
          });
        }

        if (netDiffDec.greaterThan(0)) {
          // Customer owes surplus difference (e.g. $140 replacement - $100 return = $40 due)
          const surplusMethod = validated.paymentMethodForSurplus || 'CASH';
          const surplusSeq = await documentSequenceService.generateDocumentNumber(
            {
              companyId: companyId.toString(),
              branchId: branchId.toString(),
              documentType: 'CUSTOMER_PAYMENT',
            },
            tx
          );

          const surplusPayTx = await tx.paymentTransaction.create({
            data: {
              companyId,
              branchId,
              paymentNumber: surplusSeq.documentNumber,
              paymentType: 'CUSTOMER_PAYMENT',
              paymentMethod: surplusMethod as any,
              customerId,
              posSessionId: validated.posSessionId ? BigInt(validated.posSessionId) : null,
              amount: new Prisma.Decimal(formatDecimal4(netDiffDec)),
              currencyId: salesReturn.originalSalesInvoice.currencyId,
              exchangeRate: salesReturn.originalSalesInvoice.exchangeRate,
              paymentReference: `EXCHANGE-SURPLUS:${salesReturn.returnNumber}`,
              status: 'COMPLETED',
              idempotencyKey: `EX-SURPLUS-${validated.idempotencyKey}`,
              receivedByEmployeeId: actorEmpId,
            },
          });
          surplusPaymentId = surplusPayTx.id.toString();

          await tx.paymentAllocation.create({
            data: {
              paymentTransactionId: surplusPayTx.id,
              salesInvoiceId: replacementInvoiceId,
              allocatedAmount: new Prisma.Decimal(formatDecimal4(netDiffDec)),
            },
          });
        } else if (netDiffDec.isNegative()) {
          // Return credit exceeds replacement price -> issue refund or store credit for excess
          const excessAmount = netDiffDec.abs();
          if (validated.refundMethodForExcessCredit === 'STORE_CREDIT') {
            const credit = await tx.customerCredit.create({
              data: {
                companyId,
                customerId,
                sourceDocumentType: 'SALES_EXCHANGE',
                sourceDocumentId: salesReturn.id,
                originalAmount: new Prisma.Decimal(formatDecimal4(excessAmount)),
                remainingAmount: new Prisma.Decimal(formatDecimal4(excessAmount)),
                status: 'ACTIVE',
              },
            });
            excessCreditNoteId = credit.id.toString();
          } else {
            const rfdSeq = await documentSequenceService.generateDocumentNumber(
              {
                companyId: companyId.toString(),
                branchId: branchId.toString(),
                documentType: 'REFUND',
              },
              tx
            );

            const rfdPayTx = await tx.paymentTransaction.create({
              data: {
                companyId,
                branchId,
                paymentNumber: rfdSeq.documentNumber,
                paymentType: 'CUSTOMER_REFUND',
                paymentMethod: validated.refundMethodForExcessCredit as any,
                customerId,
                amount: new Prisma.Decimal(formatDecimal4(excessAmount)),
                currencyId: salesReturn.originalSalesInvoice.currencyId,
                exchangeRate: salesReturn.originalSalesInvoice.exchangeRate,
                status: 'COMPLETED',
                idempotencyKey: `EX-RFD-${validated.idempotencyKey}`,
                receivedByEmployeeId: actorEmpId,
              },
            });
            excessRefundId = rfdPayTx.id.toString();

            await tx.refundTransaction.create({
              data: {
                companyId,
                paymentTransactionId: rfdPayTx.id,
                salesReturnId: salesReturn.id,
                refundReason: `Excess exchange credit refund for ${salesReturn.returnNumber}`,
                approvedByEmployeeId: actorEmpId,
              },
            });
          }
        }

        // Mark replacement invoice as PAID and adjust customer balance (since createAndPostSalesInvoice added replacementTotalDec to customer.currentBalance)
        await tx.salesInvoice.update({
          where: { id: replacementInvoiceId },
          data: {
            paidAmount: new Prisma.Decimal(formatDecimal4(replacementTotalDec)),
            outstandingAmount: new Prisma.Decimal('0.0000'),
            paymentStatus: 'PAID',
          },
        });

        const custRecord = await tx.customer.findUniqueOrThrow({ where: { id: customerId } });
        const correctedBalance = Decimal.max(
          0,
          toDecimal(custRecord.currentBalance.toString()).minus(replacementTotalDec)
        );
        await tx.customer.update({
          where: { id: customerId },
          data: {
            currentBalance: new Prisma.Decimal(formatDecimal4(correctedBalance)),
          },
        });

        // 4. Create permanent SalesExchange link
        const createdExchange = await tx.salesExchange.create({
          data: {
            companyId,
            salesReturnId: salesReturn.id,
            replacementInvoiceId,
            returnCreditAmount: new Prisma.Decimal(formatDecimal4(returnCreditDec)),
            replacementTotalAmount: new Prisma.Decimal(formatDecimal4(replacementTotalDec)),
            netDifference: new Prisma.Decimal(formatDecimal4(netDiffDec)),
            idempotencyKey: validated.idempotencyKey,
          },
          include: {
            salesReturn: true,
            replacementInvoice: true,
          },
        });

        await transactionAuditService.logEvent(
          {
            actorEmployeeId: actorEmpId,
            eventType: 'PRODUCT_EXCHANGE_COMPLETED',
            targetEntityType: 'SalesExchange',
            targetEntityId: createdExchange.id.toString(),
            newValues: {
              salesReturnNumber: salesReturn.returnNumber,
              replacementInvoiceNumber: replacementInvDto.invoiceNumber,
              returnCreditAmount: formatDecimal4(returnCreditDec),
              replacementTotalAmount: formatDecimal4(replacementTotalDec),
              netDifference: formatDecimal4(netDiffDec),
              surplusPaymentId,
              excessRefundId,
              excessCreditNoteId,
            },
          },
          tx
        );

        return {
          ...this.mapExchangeDTO(createdExchange, false),
          surplusPaymentId,
          excessRefundId,
          excessCreditNoteId,
        };
    };

    if (externalTx) {
      return await run(externalTx);
    }

    return await prisma.$transaction(run, {
      maxWait: 10000,
      timeout: 30000,
    });
  }

  /**
   * List Product Exchanges
   */
  async listProductExchanges(params: { companyId: string; limit?: number }) {
    const rows = await prisma.salesExchange.findMany({
      where: {
        companyId: BigInt(params.companyId),
      },
      include: {
        salesReturn: {
          include: {
            customer: true,
          },
        },
        replacementInvoice: true,
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit || 50,
    });

    return rows.map((r) => this.mapExchangeDTO(r, false));
  }

  private mapExchangeDTO(ex: any, isIdempotentReplay = false) {
    const netDiff = toDecimal(ex.netDifference.toString());
    return {
      id: ex.id.toString(),
      isIdempotentReplay,
      companyId: ex.companyId.toString(),
      salesReturnId: ex.salesReturnId.toString(),
      salesReturnNumber: ex.salesReturn?.returnNumber || '',
      replacementInvoiceId: ex.replacementInvoiceId.toString(),
      replacementInvoiceNumber: ex.replacementInvoice?.invoiceNumber || '',
      customerName: ex.salesReturn?.customer?.name || 'Customer',
      returnCreditAmount: formatDecimal4(ex.returnCreditAmount.toString()),
      replacementTotalAmount: formatDecimal4(ex.replacementTotalAmount.toString()),
      netDifference: formatDecimal4(netDiff),
      settlementDirection: netDiff.greaterThan(0)
        ? 'COLLECT_FROM_CUSTOMER'
        : netDiff.isNegative()
          ? 'REFUND_TO_CUSTOMER'
          : 'EVEN_EXCHANGE',
      createdAt: ex.createdAt.toISOString(),
    };
  }
}

export const productExchangeService = new ProductExchangeService();

