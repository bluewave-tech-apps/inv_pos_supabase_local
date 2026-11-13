/**
 * Centralized Payment Transaction Service
 * Feature: 010-transactions-management (US8: T056)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { z } from 'zod';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { paymentAllocationService } from './payment-allocation.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import { transactionEventsService } from '@/modules/transactions/services/transaction-events.service';
import { toDecimal, formatDecimal4 } from '@/modules/transactions/utils/currency-math';
import { salesChannelPaymentService } from '@/modules/sales-channels/services/sales-channel-payment.service';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';

export const RecordCustomerPaymentSchema = z.object({
  companyId: z.string().min(1),
  branchId: z.string().min(1),
  customerId: z.string().min(1),
  paymentMethod: z.enum([
    'CASH',
    'CARD',
    'BANK_TRANSFER',
    'MOBILE_WALLET',
    'STORE_CREDIT',
    'OTHER',
  ]),
  amount: z.string().refine((v) => !isNaN(Number(v)) && Number(v) > 0, 'Amount must be > 0'),
  currencyId: z.number().int().positive().optional(),
  exchangeRate: z.string().default('1.000000'),
  paymentReference: z.string().max(100).optional(),
  posSessionId: z.string().optional(),
  salesChannelId: z.string().uuid().optional().nullable(),
  salesChannelPaymentMethodId: z.string().uuid().optional().nullable(),
  paymentMethodCode: z.string().optional().nullable(),
  allocations: z
    .array(
      z.object({
        salesInvoiceId: z.string().min(1),
        allocatedAmount: z.string(),
      })
    )
    .optional(),
  convertUnallocatedToStoreCredit: z.boolean().default(true),
  idempotencyKey: z.string().min(4).max(128),
});

export const RecordSupplierPaymentSchema = z.object({
  companyId: z.string().min(1),
  branchId: z.string().min(1),
  supplierId: z.string().min(1),
  paymentMethod: z.enum([
    'CASH',
    'CARD',
    'BANK_TRANSFER',
    'MOBILE_WALLET',
    'STORE_CREDIT',
    'OTHER',
  ]),
  amount: z.string().refine((v) => !isNaN(Number(v)) && Number(v) > 0, 'Amount must be > 0'),
  currencyId: z.number().int().positive().optional(),
  exchangeRate: z.string().default('1.000000'),
  paymentReference: z.string().max(100).optional(),
  idempotencyKey: z.string().min(4).max(128),
});

export type RecordCustomerPaymentRequest = z.input<typeof RecordCustomerPaymentSchema>;
export type RecordSupplierPaymentRequest = z.input<typeof RecordSupplierPaymentSchema>;

export class PaymentService {
  /**
   * Record a Customer Payment, allocate across single or multiple open invoices,
   * and optionally convert any unallocated excess into an active CustomerCredit (advance deposit)
   */
  async recordCustomerPayment(
    input: RecordCustomerPaymentRequest,
    receivedByEmployeeId?: string
  ) {
    const validated = RecordCustomerPaymentSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const branchId = BigInt(validated.branchId);
    const customerId = BigInt(validated.customerId);

    return await prisma.$transaction(async (tx) => {
      const existing = await tx.paymentTransaction.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          allocations: true,
          customer: true,
        },
      });
      if (existing) {
        return this.mapPaymentDTO(existing, null, true);
      }

      let empId: bigint;
      if (receivedByEmployeeId) {
        empId = BigInt(receivedByEmployeeId);
      } else {
        const emp = await tx.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
        empId = emp.id;
      }

      let currencyId = validated.currencyId;
      if (!currencyId) {
        const company = await tx.company.findUnique({ where: { id: companyId } });
        currencyId = company?.defaultCurrencyId ?? undefined;
        if (!currencyId) {
          const cur = await tx.currency.findFirst({ where: { isActive: true } });
          currencyId = cur ? cur.id : 1;
        }
      }

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: validated.companyId,
          branchId: validated.branchId,
          documentType: 'CUSTOMER_PAYMENT',
        },
        tx
      );

      let resolvedSalesChannelId = validated.salesChannelId ?? null;
      if (!resolvedSalesChannelId && validated.allocations?.[0]?.salesInvoiceId) {
        const inv = await tx.salesInvoice.findUnique({
          where: { id: BigInt(validated.allocations[0].salesInvoiceId) },
          select: { salesChannelId: true },
        });
        if (inv?.salesChannelId) {
          resolvedSalesChannelId = inv.salesChannelId;
        }
      }

      if (resolvedSalesChannelId) {
        await salesChannelPaymentService.assertPaymentMethodAllowed({
          companyId: validated.companyId,
          channelId: resolvedSalesChannelId,
          paymentMethodCode: validated.paymentMethodCode ?? validated.paymentMethod,
        });
      }

      const paymentAmountDec = toDecimal(validated.amount);

      const createdPayment = await tx.paymentTransaction.create({
        data: {
          companyId,
          branchId,
          paymentNumber: seq.documentNumber,
          paymentType: 'CUSTOMER_PAYMENT',
          paymentMethod: validated.paymentMethod as any,
          salesChannelId: resolvedSalesChannelId,
          customerId,
          posSessionId: validated.posSessionId ? BigInt(validated.posSessionId) : null,
          amount: new Prisma.Decimal(formatDecimal4(paymentAmountDec)),
          currencyId,
          exchangeRate: new Prisma.Decimal(validated.exchangeRate),
          paymentReference: validated.paymentReference || null,
          status: 'COMPLETED',
          idempotencyKey: validated.idempotencyKey,
          receivedByEmployeeId: empId,
        },
      });

      let allocationSummary = null;
      let totalAllocatedDec = new Decimal(0);

      if (validated.allocations && validated.allocations.length > 0) {
        allocationSummary = await paymentAllocationService.allocateCustomerPayment(
          {
            paymentTransactionId: createdPayment.id.toString(),
            allocations: validated.allocations,
          },
          empId.toString(),
          tx
        );
        totalAllocatedDec = toDecimal(allocationSummary.allocatedTotal);

        // Check if any allocated invoice belongs to a sales order and is now fully paid
        for (const alloc of validated.allocations) {
          const inv = await tx.salesInvoice.findUnique({
            where: { id: BigInt(alloc.salesInvoiceId) },
            select: { salesOrderId: true, paymentStatus: true, salesChannelId: true },
          });
          if (inv?.salesOrderId && inv.paymentStatus === 'PAID') {
            await salesChannelExecutionService.emitReadyForShipmentEventIfEligible(tx, {
              companyId: validated.companyId,
              salesOrderId: inv.salesOrderId.toString(),
              triggerStage: 'ON_PAYMENT_CAPTURED',
            });
          }
        }
      }

      // If there is unallocated advance payment, record a CustomerCredit
      const unallocatedDec = paymentAmountDec.minus(totalAllocatedDec);
      let advanceCreditId: string | null = null;

      if (unallocatedDec.greaterThan(0) && validated.convertUnallocatedToStoreCredit) {
        const credit = await tx.customerCredit.create({
          data: {
            companyId,
            customerId,
            sourceDocumentType: 'ADVANCE_PAYMENT',
            sourceDocumentId: createdPayment.id,
            originalAmount: new Prisma.Decimal(formatDecimal4(unallocatedDec)),
            remainingAmount: new Prisma.Decimal(formatDecimal4(unallocatedDec)),
            status: 'ACTIVE',
          },
        });
        advanceCreditId = credit.id.toString();
      }

      const reloaded = await tx.paymentTransaction.findUniqueOrThrow({
        where: { id: createdPayment.id },
        include: {
          allocations: true,
          customer: true,
        },
      });

      await transactionEventsService.publishPaymentCompleted(
        {
          companyId: validated.companyId,
          branchId: validated.branchId,
          paymentTransactionId: reloaded.id.toString(),
          paymentNumber: reloaded.paymentNumber,
          paymentType: reloaded.paymentType,
          amount: formatDecimal4(paymentAmountDec),
        },
        tx
      );

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: empId,
          eventType: 'CUSTOMER_PAYMENT_RECORDED',
          targetEntityType: 'PaymentTransaction',
          targetEntityId: reloaded.id.toString(),
          newValues: {
            paymentNumber: reloaded.paymentNumber,
            amount: formatDecimal4(paymentAmountDec),
            allocatedAmount: formatDecimal4(totalAllocatedDec),
            advanceCreditId,
          },
        },
        tx
      );

      return this.mapPaymentDTO(reloaded, advanceCreditId, false);
    });
  }

  /**
   * Record a Supplier Payment Disbursement
   */
  async recordSupplierPayment(
    input: RecordSupplierPaymentRequest,
    receivedByEmployeeId?: string
  ) {
    const validated = RecordSupplierPaymentSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const branchId = BigInt(validated.branchId);
    const supplierId = BigInt(validated.supplierId);

    return await prisma.$transaction(async (tx) => {
      const existing = await tx.paymentTransaction.findUnique({
        where: { idempotencyKey: validated.idempotencyKey },
        include: {
          allocations: true,
          supplier: true,
        },
      });
      if (existing) {
        return this.mapPaymentDTO(existing, null, true);
      }

      let empId: bigint;
      if (receivedByEmployeeId) {
        empId = BigInt(receivedByEmployeeId);
      } else {
        const emp = await tx.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } });
        empId = emp.id;
      }

      let currencyId = validated.currencyId;
      if (!currencyId) {
        const company = await tx.company.findUnique({ where: { id: companyId } });
        currencyId = company?.defaultCurrencyId ?? undefined;
        if (!currencyId) {
          const cur = await tx.currency.findFirst({ where: { isActive: true } });
          currencyId = cur ? cur.id : 1;
        }
      }

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: validated.companyId,
          branchId: validated.branchId,
          documentType: 'SUPPLIER_PAYMENT',
        },
        tx
      );

      const created = await tx.paymentTransaction.create({
        data: {
          companyId,
          branchId,
          paymentNumber: seq.documentNumber,
          paymentType: 'SUPPLIER_PAYMENT',
          paymentMethod: validated.paymentMethod as any,
          supplierId,
          amount: new Prisma.Decimal(formatDecimal4(validated.amount)),
          currencyId,
          exchangeRate: new Prisma.Decimal(validated.exchangeRate),
          paymentReference: validated.paymentReference || null,
          status: 'COMPLETED',
          idempotencyKey: validated.idempotencyKey,
          receivedByEmployeeId: empId,
        },
        include: {
          allocations: true,
          supplier: true,
        },
      });

      await transactionEventsService.publishPaymentCompleted(
        {
          companyId: validated.companyId,
          branchId: validated.branchId,
          paymentTransactionId: created.id.toString(),
          paymentNumber: created.paymentNumber,
          paymentType: created.paymentType,
          amount: formatDecimal4(validated.amount),
        },
        tx
      );

      await transactionAuditService.logEvent(
        {
          actorEmployeeId: empId,
          eventType: 'SUPPLIER_PAYMENT_RECORDED',
          targetEntityType: 'PaymentTransaction',
          targetEntityId: created.id.toString(),
          newValues: {
            paymentNumber: created.paymentNumber,
            supplierId: supplierId.toString(),
            amount: formatDecimal4(validated.amount),
          },
        },
        tx
      );

      return this.mapPaymentDTO(created, null, false);
    });
  }

  /**
   * List Payment Transactions
   */
  async listPayments(params: {
    companyId: string;
    branchId?: string;
    paymentType?: string;
    limit?: number;
  }) {
    const rows = await prisma.paymentTransaction.findMany({
      where: {
        companyId: BigInt(params.companyId),
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        ...(params.paymentType ? { paymentType: params.paymentType as any } : {}),
      },
      include: {
        allocations: true,
        customer: true,
        supplier: true,
      },
      orderBy: { createdAt: 'desc' },
      take: params.limit || 50,
    });

    return rows.map((r) => this.mapPaymentDTO(r, null, false));
  }

  private mapPaymentDTO(
    p: any,
    advanceCreditId: string | null = null,
    isIdempotentReplay = false
  ) {
    return {
      id: p.id.toString(),
      isIdempotentReplay,
      companyId: p.companyId.toString(),
      branchId: p.branchId.toString(),
      paymentNumber: p.paymentNumber,
      paymentType: p.paymentType,
      paymentMethod: p.paymentMethod,
      customerId: p.customerId?.toString() || null,
      customerName: p.customer?.name || null,
      supplierId: p.supplierId?.toString() || null,
      supplierName: p.supplier?.name || null,
      amount: formatDecimal4(p.amount.toString()),
      paymentReference: p.paymentReference,
      status: p.status,
      advanceCreditId,
      allocations: (p.allocations || []).map((a: any) => ({
        id: a.id.toString(),
        salesInvoiceId: a.salesInvoiceId?.toString() || null,
        purchaseReturnId: a.purchaseReturnId?.toString() || null,
        allocatedAmount: formatDecimal4(a.allocatedAmount.toString()),
      })),
      createdAt: p.createdAt.toISOString(),
    };
  }
}

export const paymentService = new PaymentService();
