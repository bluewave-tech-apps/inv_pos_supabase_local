/**
 * Multi-Document Payment Allocation Service
 * Feature: 010-transactions-management (US8: T057)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import { toDecimal, formatDecimal4 } from '@/modules/transactions/utils/currency-math';

export interface InvoiceAllocationItem {
  salesInvoiceId: string;
  allocatedAmount: string;
}

export class PaymentAllocationService {
  /**
   * Allocate a Customer Payment across one or multiple open Sales Invoices
   * Atomically updates each invoice's paidAmount, outstandingAmount, and paymentStatus,
   * and decrements the Customer's currentBalance.
   */
  async allocateCustomerPayment(
    params: {
      paymentTransactionId: string;
      allocations: InvoiceAllocationItem[];
    },
    actorEmployeeId?: string,
    externalTx?: Prisma.TransactionClient
  ) {
    const execute = async (tx: Prisma.TransactionClient) => {
      const paymentId = BigInt(params.paymentTransactionId);
      const payment = await tx.paymentTransaction.findUnique({
        where: { id: paymentId },
        include: {
          allocations: true,
        },
      });

      if (!payment) {
        throw new Error(`Payment Transaction #${params.paymentTransactionId} not found.`);
      }
      if (payment.status !== 'COMPLETED') {
        throw new Error(
          `Cannot allocate Payment ${payment.paymentNumber} in status ${payment.status}.`
        );
      }

      const alreadyAllocated = payment.allocations.reduce(
        (sum, a) => sum.plus(toDecimal(a.allocatedAmount.toString())),
        new Decimal(0)
      );

      const newAllocationTotal = params.allocations.reduce(
        (sum, a) => sum.plus(toDecimal(a.allocatedAmount)),
        new Decimal(0)
      );

      const paymentTotal = toDecimal(payment.amount.toString());
      if (alreadyAllocated.plus(newAllocationTotal).greaterThan(paymentTotal)) {
        throw new Error(
          `Total allocation (${alreadyAllocated.plus(newAllocationTotal).toFixed(4)}) exceeds payment amount (${paymentTotal.toFixed(4)}).`
        );
      }

      const createdAllocations = [];
      const updatedInvoices = [];

      for (const item of params.allocations) {
        const allocAmt = toDecimal(item.allocatedAmount);
        if (allocAmt.lessThanOrEqualTo(0)) {
          throw new Error('Allocation amount must be greater than zero.');
        }

        const invoice = await tx.salesInvoice.findUnique({
          where: { id: BigInt(item.salesInvoiceId) },
        });
        if (!invoice) {
          throw new Error(`Sales Invoice #${item.salesInvoiceId} not found.`);
        }

        const currentOutstanding = toDecimal(invoice.outstandingAmount.toString());
        if (allocAmt.greaterThan(currentOutstanding)) {
          throw new Error(
            `Allocation amount (${allocAmt.toFixed(4)}) exceeds outstanding balance (${currentOutstanding.toFixed(4)}) on Invoice ${invoice.invoiceNumber}.`
          );
        }

        const newPaid = toDecimal(invoice.paidAmount.toString()).plus(allocAmt);
        const newOutstanding = currentOutstanding.minus(allocAmt);
        const newPaymentStatus = newOutstanding.isZero() ? 'PAID' : 'PARTIALLY_PAID';

        const allocRecord = await tx.paymentAllocation.create({
          data: {
            paymentTransactionId: payment.id,
            salesInvoiceId: invoice.id,
            allocatedAmount: new Prisma.Decimal(formatDecimal4(allocAmt)),
          },
        });
        createdAllocations.push({
          id: allocRecord.id.toString(),
          salesInvoiceId: invoice.id.toString(),
          invoiceNumber: invoice.invoiceNumber,
          allocatedAmount: formatDecimal4(allocAmt),
        });

        const updatedInv = await tx.salesInvoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: new Prisma.Decimal(formatDecimal4(newPaid)),
            outstandingAmount: new Prisma.Decimal(formatDecimal4(newOutstanding)),
            paymentStatus: newPaymentStatus,
          },
        });
        updatedInvoices.push({
          id: updatedInv.id.toString(),
          invoiceNumber: updatedInv.invoiceNumber,
          paidAmount: formatDecimal4(updatedInv.paidAmount.toString()),
          outstandingAmount: formatDecimal4(updatedInv.outstandingAmount.toString()),
          paymentStatus: updatedInv.paymentStatus,
        });
      }

      // Decrement Customer currentBalance by newAllocationTotal
      if (payment.customerId && newAllocationTotal.greaterThan(0)) {
        const customer = await tx.customer.findUniqueOrThrow({
          where: { id: payment.customerId },
        });
        const nextBalance = Decimal.max(
          0,
          toDecimal(customer.currentBalance.toString()).minus(newAllocationTotal)
        );
        await tx.customer.update({
          where: { id: customer.id },
          data: {
            currentBalance: new Prisma.Decimal(formatDecimal4(nextBalance)),
          },
        });
      }

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: actorEmployeeId
            ? BigInt(actorEmployeeId)
            : payment.receivedByEmployeeId,
          eventType: 'PAYMENT_ALLOCATED',
          targetEntityType: 'PaymentTransaction',
          targetEntityId: payment.id.toString(),
          newValues: {
            paymentNumber: payment.paymentNumber,
            allocatedTotal: formatDecimal4(newAllocationTotal),
            allocations: createdAllocations,
          },
        },
        tx
      );

      return {
        paymentTransactionId: payment.id.toString(),
        paymentNumber: payment.paymentNumber,
        allocatedTotal: formatDecimal4(alreadyAllocated.plus(newAllocationTotal)),
        unallocatedRemaining: formatDecimal4(
          paymentTotal.minus(alreadyAllocated.plus(newAllocationTotal))
        ),
        allocations: createdAllocations,
        updatedInvoices,
      };
    };

    if (externalTx) {
      return await execute(externalTx);
    }
    return await prisma.$transaction(execute);
  }
}

export const paymentAllocationService = new PaymentAllocationService();

