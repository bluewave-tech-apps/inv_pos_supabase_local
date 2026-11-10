/**
 * Server Functions for Payments, Multi-Invoice Allocations, Customer Credits & Aging Balances
 * Feature: 010-transactions-management (US8: T059)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  RecordCustomerPaymentSchema,
  RecordSupplierPaymentSchema,
  paymentService,
} from '../services/payment.service';
import { paymentAllocationService } from '../services/payment-allocation.service';
import { balanceLedgerService } from '../services/balance-ledger.service';

export const recordCustomerPaymentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    RecordCustomerPaymentSchema.extend({
      receivedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { receivedByEmployeeId, ...payload } = data;
    return await paymentService.recordCustomerPayment(payload, receivedByEmployeeId);
  });

export const recordSupplierPaymentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    RecordSupplierPaymentSchema.extend({
      receivedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { receivedByEmployeeId, ...payload } = data;
    return await paymentService.recordSupplierPayment(payload, receivedByEmployeeId);
  });

export const allocateCustomerPaymentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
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
    const { actorEmployeeId, ...payload } = data;
    return await paymentAllocationService.allocateCustomerPayment(payload, actorEmployeeId);
  });

export const listPaymentsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      branchId: z.string().optional(),
      paymentType: z.string().optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    return await paymentService.listPayments(data);
  });

export const listCustomerAgingBalancesServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    return await balanceLedgerService.listCustomerAgingBalances(data.companyId);
  });

