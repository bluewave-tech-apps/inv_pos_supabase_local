/**
 * Sales Partial Payment & Multi-Invoice Allocation Governance Service
 * Feature: 016-sales-management (T055)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { paymentAllocationService } from '@/modules/payments/services/payment-allocation.service';
import {
  paymentService,
  type RecordCustomerPaymentSchema,
} from '@/modules/payments/services/payment.service';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';
import { salesPolicyService } from './sales-policy.service';
import { AllocatePaymentRequestSchema, type AllocatePaymentRequest } from '../schemas/sales.schema';
import type { z } from 'zod';

export class SalesPaymentAllocationService {
  /**
   * Allocate an existing customer payment transaction across one or more POSTED Sales Invoices,
   * validating sales policy rules, reconciling linked Sales Order payment statuses, and writing
   * immutable SalesAuditLog + `sales.payment.allocated` outbox events.
   */
  async allocatePayment(
    input: AllocatePaymentRequest,
    actorEmployeeId?: string
  ) {
    const validated = AllocatePaymentRequestSchema.parse(input);

    return prisma.$transaction(async (tx) => {
      const paymentId = BigInt(validated.paymentTransactionId);

      await tx.$queryRaw`
        SELECT id FROM public.payment_transactions WHERE id = ${paymentId} FOR UPDATE
      `;

      const payment = await tx.paymentTransaction.findUnique({
        where: { id: paymentId },
      });

      if (!payment) {
        throw new Error(
          `Payment Transaction #${validated.paymentTransactionId} not found.`
        );
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: payment.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.payments.allocate',
          branchId: payment.branchId,
        });
      }

      const touchedOrderIds = new Set<bigint>();
      const invoiceBeforeMap = new Map<
        string,
        { outstandingAmount: string; paymentStatus: string; salesOrderId: string | null }
      >();

      for (const alloc of validated.allocations) {
        const invId = BigInt(alloc.salesInvoiceId);
        await tx.$queryRaw`
          SELECT id FROM public.sales_invoices WHERE id = ${invId} FOR UPDATE
        `;

        const invoice = await tx.salesInvoice.findUnique({
          where: { id: invId },
          include: { salesOrder: true },
        });

        if (!invoice) {
          throw new Error(`Sales Invoice #${alloc.salesInvoiceId} not found.`);
        }
        if (invoice.companyId !== payment.companyId) {
          throw new Error(
            `Cross-company payment allocation rejected on Invoice ${invoice.invoiceNumber}.`
          );
        }
        if (invoice.status !== 'POSTED') {
          throw new Error(
            `Cannot allocate payment to Invoice ${invoice.invoiceNumber} in status ${invoice.status}. Invoice must be POSTED.`
          );
        }

        if (invoice.salesOrder) {
          const policy = await salesPolicyService.resolveEffectivePolicy(
            {
              companyId: invoice.companyId,
              salesChannelId: invoice.salesOrder.salesChannelId,
              salesTypeId: invoice.salesOrder.salesTypeId,
            },
            tx
          );

          const allocDec = new Decimal(alloc.allocatedAmount);
          const outstandingDec = new Decimal(invoice.outstandingAmount.toString());

          if (!policy.allowPartialPayment && allocDec.lt(outstandingDec)) {
            throw new Error(
              `Partial payment is disabled by policy (${policy.policyName}) on Invoice ${invoice.invoiceNumber}. Full balance ${outstandingDec.toFixed(2)} required.`
            );
          }

          touchedOrderIds.add(invoice.salesOrder.id);
        }

        invoiceBeforeMap.set(invoice.id.toString(), {
          outstandingAmount: invoice.outstandingAmount.toString(),
          paymentStatus: invoice.paymentStatus,
          salesOrderId: invoice.salesOrderId ? invoice.salesOrderId.toString() : null,
        });
      }

      const allocationResult = await paymentAllocationService.allocateCustomerPayment(
        {
          paymentTransactionId: validated.paymentTransactionId,
          allocations: validated.allocations,
        },
        actorEmployeeId,
        tx
      );

      // Reconcile parent Sales Order payment statuses
      for (const orderId of touchedOrderIds) {
        const order = await tx.salesOrder.findUniqueOrThrow({
          where: { id: orderId },
          include: {
            salesInvoices: {
              where: { status: 'POSTED' },
              select: { paidAmount: true, outstandingAmount: true, paymentStatus: true },
            },
          },
        });

        const totalPaid = order.salesInvoices.reduce(
          (acc, inv) => acc.plus(inv.paidAmount.toString()),
          new Decimal(0)
        );
        const orderGrandTotal = new Decimal(order.grandTotal.toString());

        let nextOrderPaymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' = 'UNPAID';
        if (totalPaid.gte(orderGrandTotal) && orderGrandTotal.gt(0)) {
          nextOrderPaymentStatus = 'PAID';
        } else if (totalPaid.gt(0)) {
          nextOrderPaymentStatus = 'PARTIALLY_PAID';
        }

        if (order.paymentStatus !== nextOrderPaymentStatus) {
          await tx.salesOrder.update({
            where: { id: order.id },
            data: { paymentStatus: nextOrderPaymentStatus },
          });
        }
      }

      // Emit immutable SalesAuditLog & transactional outbox event per allocated invoice
      for (const updatedInv of allocationResult.updatedInvoices) {
        const allocItem = allocationResult.allocations.find(
          (a) => a.salesInvoiceId === updatedInv.id
        );
        const prev = invoiceBeforeMap.get(updatedInv.id);

        await salesAuditService.recordInTx(tx, {
          companyId: payment.companyId,
          entityName: 'SalesInvoice',
          entityId: updatedInv.id,
          action: 'ALLOCATE_PAYMENT',
          employeeId: actorEmployeeId ?? payment.receivedByEmployeeId,
          previousState: prev ?? undefined,
          newState: {
            paymentTransactionId: payment.id.toString(),
            paymentNumber: payment.paymentNumber,
            allocatedAmount: allocItem?.allocatedAmount ?? '0.0000',
            outstandingAmount: updatedInv.outstandingAmount,
            paymentStatus: updatedInv.paymentStatus,
          },
          domainEvent: {
            eventType: 'sales.payment.allocated',
            aggregateType: 'SalesInvoice',
            aggregateId: updatedInv.id,
            payload: {
              companyId: payment.companyId.toString(),
              paymentTransactionId: payment.id.toString(),
              salesInvoiceId: updatedInv.id,
              allocatedAmount: allocItem?.allocatedAmount ?? '0.0000',
              newBalanceAmount: updatedInv.outstandingAmount,
              paymentStatus: updatedInv.paymentStatus,
              actorEmployeeId: String(
                actorEmployeeId ?? payment.receivedByEmployeeId
              ),
            },
          },
        });
      }

      return allocationResult;
    });
  }

  /**
   * Collect a new customer payment and immediately allocate it across target invoices
   */
  async collectAndAllocatePayment(
    input: Omit<z.input<typeof RecordCustomerPaymentSchema>, 'allocations' | 'convertUnallocatedToStoreCredit'> & {
      allocations: Array<{ salesInvoiceId: string; allocatedAmount: string }>;
    },
    actorEmployeeId?: string
  ) {
    const firstInv = await prisma.salesInvoice.findUniqueOrThrow({
      where: { id: BigInt(input.allocations[0].salesInvoiceId) },
    });

    if (actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: firstInv.companyId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.payments.collect',
        branchId: firstInv.branchId,
      });
    }

    const paymentDto = await paymentService.recordCustomerPayment(
      {
        companyId: input.companyId,
        branchId: input.branchId,
        customerId: input.customerId,
        paymentMethod: input.paymentMethod,
        amount: input.amount,
        currencyId: input.currencyId,
        exchangeRate: input.exchangeRate ?? '1.000000',
        paymentReference: input.paymentReference,
        idempotencyKey: input.idempotencyKey,
        convertUnallocatedToStoreCredit: false,
      },
      actorEmployeeId
    );

    const allocationResult = await this.allocatePayment(
      {
        paymentTransactionId: paymentDto.id,
        allocations: input.allocations,
      },
      actorEmployeeId
    );

    return {
      payment: paymentDto,
      allocation: allocationResult,
    };
  }

  /**
   * Return payment summary, invoice balances, and allocation history for a Sales Order
   */
  async getOrderPaymentSummary(salesOrderId: string, actorEmployeeId?: string) {
    const order = await prisma.salesOrder.findUnique({
      where: { id: BigInt(salesOrderId) },
      include: {
        customer: { select: { id: true, name: true } },
        salesInvoices: {
          where: { status: { notIn: ['CANCELLED'] } },
          include: {
            paymentAllocations: {
              include: {
                paymentTransaction: {
                  select: {
                    id: true,
                    paymentNumber: true,
                    paymentMethod: true,
                    amount: true,
                    createdAt: true,
                    paymentReference: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!order) {
      throw new Error(`Sales Order #${salesOrderId} not found.`);
    }

    if (actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: order.companyId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.payments.view_summary',
        branchId: order.branchId,
      });
    }

    const postedInvoices = order.salesInvoices.filter((i) => i.status === 'POSTED');
    const totalBilled = postedInvoices.reduce(
      (s, i) => s.plus(i.grandTotal.toString()),
      new Decimal(0)
    );
    const totalPaid = postedInvoices.reduce(
      (s, i) => s.plus(i.paidAmount.toString()),
      new Decimal(0)
    );
    const totalOutstanding = postedInvoices.reduce(
      (s, i) => s.plus(i.outstandingAmount.toString()),
      new Decimal(0)
    );

    return {
      salesOrderId: order.id.toString(),
      orderNumber: order.orderNumber,
      customerId: order.customerId.toString(),
      customerName: order.customer.name,
      orderGrandTotal: new Decimal(order.grandTotal.toString()).toFixed(4),
      paymentStatus: order.paymentStatus,
      totalBilled: totalBilled.toFixed(4),
      totalPaid: totalPaid.toFixed(4),
      totalOutstanding: totalOutstanding.toFixed(4),
      invoices: order.salesInvoices.map((inv) => ({
        id: inv.id.toString(),
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        paymentStatus: inv.paymentStatus,
        grandTotal: new Decimal(inv.grandTotal.toString()).toFixed(4),
        paidAmount: new Decimal(inv.paidAmount.toString()).toFixed(4),
        outstandingAmount: new Decimal(inv.outstandingAmount.toString()).toFixed(4),
        allocations: inv.paymentAllocations.map((pa) => ({
          id: pa.id.toString(),
          paymentTransactionId: pa.paymentTransactionId.toString(),
          paymentNumber: pa.paymentTransaction.paymentNumber,
          paymentMethod: pa.paymentTransaction.paymentMethod,
          paymentReference: pa.paymentTransaction.paymentReference,
          allocatedAmount: new Decimal(pa.allocatedAmount.toString()).toFixed(4),
          allocatedAt: pa.allocatedAt.toISOString(),
        })),
      })),
    };
  }
}

export const salesPaymentAllocationService = new SalesPaymentAllocationService();
