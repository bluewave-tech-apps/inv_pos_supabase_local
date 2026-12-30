/**
 * Server Functions for Payments, Multi-Invoice Allocations, Customer Credits & Aging Balances
 * Feature: 010-transactions-management (US8: T059)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  RecordCustomerPaymentSchema,
  RecordSupplierPaymentSchema,
  paymentService,
} from '../services/payment.service';
import { paymentAllocationService } from '../services/payment-allocation.service';
import { balanceLedgerService } from '../services/balance-ledger.service';

export const recordCustomerPaymentServerFn = createServerFn({ method: 'POST' })
  .validator(
    RecordCustomerPaymentSchema.extend({
      receivedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['payment.customer.create', 'finance.payment.create'],
    });
    const { receivedByEmployeeId: _ignored, ...payload } = data;
    return await paymentService.recordCustomerPayment(
      { ...payload, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const recordSupplierPaymentServerFn = createServerFn({ method: 'POST' })
  .validator(
    RecordSupplierPaymentSchema.extend({
      receivedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['payment.supplier.create', 'finance.payment.create'],
    });
    const { receivedByEmployeeId: _ignored, ...payload } = data;
    return await paymentService.recordSupplierPayment(
      { ...payload, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const allocateCustomerPaymentServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      paymentTransactionId: z.string().min(1),
      allocations: z
        .array(
          z.object({
            salesInvoiceId: z.string().min(1),
            allocatedAmount: z.string(),
          })
        )
        .min(1),
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['payment.customer.create', 'finance.payment.create'],
    });
    const { actorEmployeeId: _ignored, ...payload } = data;
    return await paymentAllocationService.allocateCustomerPayment(
      payload,
      ctx.employeeId.toString()
    );
  });

export const listPaymentsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      branchId: z.string().optional(),
      paymentType: z.string().optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['payment.transaction.view', 'finance.ledger.view'],
      branchId: data.branchId,
    });
    return await paymentService.listPayments({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

export const listCustomerAgingBalancesServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
    })
  )
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['payment.balance.view', 'finance.ledger.view'],
    });
    return await balanceLedgerService.listCustomerAgingBalances(ctx.companyId.toString());
  });

