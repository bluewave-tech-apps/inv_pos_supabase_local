/**
 * Payments and Balances API Contract
 * Module: Financial Transactions & Account Balances
 */

import { z } from 'zod';
import { PaymentMethodSchema } from './pos-sales.contract';

export const PaymentAllocationInputSchema = z.object({
  salesInvoiceId: z.string().optional(),
  purchaseReturnId: z.string().optional(),
  allocatedAmount: z.string().refine((val) => Number(val) > 0, 'Allocated amount must be positive'),
});

export const CreateCustomerPaymentRequestSchema = z.object({
  customerId: z.string(),
  branchId: z.string(),
  paymentMethod: PaymentMethodSchema,
  amount: z.string().refine((val) => Number(val) > 0, 'Payment amount must be positive'),
  currencyId: z.number().int(),
  exchangeRate: z.string().default('1.000000'),
  paymentReference: z.string().optional(),
  allocations: z.array(PaymentAllocationInputSchema).optional(),
  isAdvanceDeposit: z.boolean().default(false),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CreateSupplierPaymentRequestSchema = z.object({
  supplierId: z.string(),
  branchId: z.string(),
  paymentMethod: PaymentMethodSchema,
  amount: z.string().refine((val) => Number(val) > 0, 'Payment amount must be positive'),
  currencyId: z.number().int(),
  exchangeRate: z.string().default('1.000000'),
  paymentReference: z.string().optional(),
  supplierInvoiceIds: z.array(z.string()).optional(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const ProcessRefundRequestSchema = z.object({
  customerId: z.string().optional(),
  supplierId: z.string().optional(),
  branchId: z.string(),
  refundMethod: PaymentMethodSchema,
  amount: z.string().refine((val) => Number(val) > 0, 'Refund amount must be positive'),
  sourceReturnId: z.string().optional(),
  reason: z.string().min(5, 'Refund reason is mandatory'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CustomerBalanceSummarySchema = z.object({
  customerId: z.string(),
  customerCode: z.string(),
  name: z.string(),
  creditLimit: z.string(),
  totalInvoiced: z.string(),
  totalPaid: z.string(),
  outstandingBalance: z.string(),
  availableCreditBalance: z.string(),
  currency: z.string(),
  status: z.enum(['ACTIVE', 'CREDIT_HOLD', 'INACTIVE']),
});

export type CreateCustomerPaymentRequest = z.infer<typeof CreateCustomerPaymentRequestSchema>;
export type CreateSupplierPaymentRequest = z.infer<typeof CreateSupplierPaymentRequestSchema>;
export type ProcessRefundRequest = z.infer<typeof ProcessRefundRequestSchema>;
export type CustomerBalanceSummary = z.infer<typeof CustomerBalanceSummarySchema>;

