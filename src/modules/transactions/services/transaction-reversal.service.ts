/**
 * Authorized Transaction Reversal Service
 * Feature: 010-transactions-management (US10: T070)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { transactionPostingEngine } from './transaction-posting-engine.service';
import { transactionAuditService } from './transaction-audit.service';
import { toDecimal, formatDecimal4 } from '../utils/currency-math';

export class TransactionReversalService {
  /**
   * Execute an authorized reversal of a POSTED Sales Invoice:
   * 1. Posts equal-and-opposite counter-entries in inventory_ledger_entries via StockPostingEngine.reverseTransaction
   * 2. Restores warehouse stock_balances
   * 3. Reverses any unpaid customer receivable balance on Customer.currentBalance
   * 4. Marks SalesInvoice status = 'REVERSED'
   * 5. Records immutable SecurityAuditLog entry
   */
  async reverseSalesInvoice(params: {
    salesInvoiceId: string;
    reversalReason: string;
    authorizedByEmployeeId: string;
    idempotencyKey: string;
  }) {
    if (!params.reversalReason || params.reversalReason.trim().length < 5) {
      throw new Error('Reversal reason must be at least 5 characters.');
    }

    const invoiceId = BigInt(params.salesInvoiceId);
    const actorId = BigInt(params.authorizedByEmployeeId);

    const invoice = await prisma.salesInvoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice) {
      throw new Error(`Sales Invoice #${params.salesInvoiceId} not found.`);
    }
    if (invoice.status === 'REVERSED') {
      throw new Error(`Sales Invoice ${invoice.invoiceNumber} has already been reversed.`);
    }
    if (invoice.status !== 'POSTED') {
      throw new Error(
        `Only POSTED Sales Invoices can be reversed (current status: ${invoice.status}).`
      );
    }

    // 1. Reverse physical stock movement via StockPostingEngine
    let reversalStockTxId: string | null = null;
    let reversalStockTxNumber: string | null = null;

    if (invoice.inventoryTransactionId) {
      const stockRevResult = await transactionPostingEngine.reverseInventoryTransaction(
        {
          transactionId: invoice.inventoryTransactionId.toString(),
          reversalReason: `Sales Invoice ${invoice.invoiceNumber} Reversal: ${params.reversalReason}`,
          idempotencyKey: `STK-REV-${params.idempotencyKey}`,
        },
        params.authorizedByEmployeeId
      );
      reversalStockTxId = stockRevResult.transactionId;
      reversalStockTxNumber = stockRevResult.transactionNumber;
    }

    // 2. Update commercial SalesInvoice and Customer balance atomically
    return await prisma.$transaction(async (tx) => {
      const outstandingDec = toDecimal(invoice.outstandingAmount.toString());

      if (invoice.customerId && outstandingDec.greaterThan(0)) {
        const customer = await tx.customer.findUniqueOrThrow({
          where: { id: invoice.customerId },
        });
        const nextBalance = Decimal.max(
          0,
          toDecimal(customer.currentBalance.toString()).minus(outstandingDec)
        );
        await tx.customer.update({
          where: { id: customer.id },
          data: {
            currentBalance: new Prisma.Decimal(formatDecimal4(nextBalance)),
          },
        });
      }

      const updatedInvoice = await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: {
          status: 'REVERSED',
          outstandingAmount: new Prisma.Decimal('0.0000'),
          notes: `${invoice.notes ? invoice.notes + '\n' : ''}[REVERSED]: ${params.reversalReason}`,
        },
      });

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorId,
          eventType: 'SALES_INVOICE_REVERSED',
          targetEntityType: 'SalesInvoice',
          targetEntityId: updatedInvoice.id.toString(),
          reason: params.reversalReason,
          newValues: {
            invoiceNumber: updatedInvoice.invoiceNumber,
            status: 'REVERSED',
            reversalStockTransactionId: reversalStockTxId,
            reversalStockTransactionNumber: reversalStockTxNumber,
          },
        },
        tx
      );

      return {
        salesInvoiceId: updatedInvoice.id.toString(),
        invoiceNumber: updatedInvoice.invoiceNumber,
        status: updatedInvoice.status,
        reversalStockTransactionId: reversalStockTxId,
        reversalStockTransactionNumber: reversalStockTxNumber,
      };
    });
  }
}

export const transactionReversalService = new TransactionReversalService();

