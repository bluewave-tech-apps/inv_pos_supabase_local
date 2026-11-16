/**
 * API & Service Contracts: Payments, Retries, Policies, Reasons, Reporting & Domain Events
 * Feature: 017-refund-management
 * Endpoints:
 *   POST /api/refunds/:id/process-payment
 *   POST /api/refunds/:id/retry-payment
 *   POST /api/refunds/:id/reconcile-payment
 *   GET  /api/refunds/reports/summary
 *   GET/POST/PATCH /api/refunds/config/reasons
 *   GET/POST/PATCH /api/refunds/config/policies
 */

import { z } from 'zod';

export const PaymentMethodSchema = z.enum([
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]);

export const ProcessRefundPaymentSchema = z.object({
  payments: z
    .array(
      z.object({
        paymentMethod: PaymentMethodSchema,
        paymentMethodId: z.string().uuid().optional().nullable(),
        originalPaymentId: z.string().optional().nullable(),
        amount: z.string().refine((v) => Number(v) > 0, 'Payment amount must be > 0'),
        externalReference: z.string().max(120).optional().nullable(),
        idempotencyKey: z.string().min(8).max(128),
      })
    )
    .min(1),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
});

export const RetryRefundPaymentSchema = z.object({
  refundPaymentId: z.string().min(1),
  externalReference: z.string().max(120).optional().nullable(),
});

export const ReconcileRefundPaymentSchema = z.object({
  refundPaymentId: z.string().min(1),
  externalReference: z.string().min(1).max(120),
});

export const UpsertRefundReasonSchema = z.object({
  code: z.string().min(2).max(50),
  nameEn: z.string().min(2).max(120),
  nameAr: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
  requiresApproval: z.boolean().default(false),
  requiresPhysicalReturn: z.boolean().default(true),
  requiresInspection: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const UpsertRefundPolicyRuleSchema = z.object({
  branchId: z.string().optional().nullable(),
  salesChannelId: z.string().uuid().optional().nullable(),
  productCategoryId: z.string().optional().nullable(),
  refundType: z
    .enum([
      'FULL_REFUND',
      'PARTIAL_REFUND',
      'QUANTITY_REFUND',
      'EXCHANGE',
      'REFUND_WITHOUT_RETURN',
      'DEFECTIVE_RETURN',
      'ORDER_CANCELLATION',
    ])
    .optional()
    .nullable(),
  maxReturnDays: z.number().int().min(0).default(14),
  maxAmountWithoutApproval: z.string().default('0.0000'),
  approvalLevelsRequired: z.number().int().min(0).max(5).default(1),
  allowSelfApproval: z.boolean().default(false),
  allowRefundWithoutInvoice: z.boolean().default(false),
  allowRefundWithoutReturn: z.boolean().default(false),
  requireReturnInspection: z.boolean().default(true),
  allowSplitRefundPayments: z.boolean().default(true),
  allowedPaymentMethods: z.array(PaymentMethodSchema).min(1),
  promotionClawbackMode: z
    .enum(['PROPORTIONAL_ALLOCATION', 'FULL_CLAWBACK', 'NO_CLAWBACK'])
    .default('PROPORTIONAL_ALLOCATION'),
  priority: z.number().int().default(100),
  isActive: z.boolean().default(true),
});

export const RefundReportQuerySchema = z.object({
  reportType: z
    .enum([
      'SUMMARY',
      'BY_DATE',
      'BY_BRANCH',
      'BY_TERMINAL',
      'BY_EMPLOYEE',
      'BY_CHANNEL',
      'BY_PAYMENT_METHOD',
      'BY_REASON',
      'REFUND_RATE',
      'BY_PRODUCT_VARIANT',
      'DAMAGED_DEFECTIVE',
      'PENDING_RETURNS',
      'PENDING_APPROVALS',
      'FAILED_PAYMENTS',
      'WITHOUT_PHYSICAL_RETURN',
      'BY_INVOICE',
    ])
    .default('SUMMARY'),
  branchId: z.string().optional(),
  storeId: z.string().optional(),
  salesChannelId: z.string().uuid().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
});

export interface RefundDomainEventPayload {
  refundId: string;
  refundNumber: string;
  companyId: string;
  branchId: string;
  originalInvoiceId: string | null;
  customerId: string | null;
  employeeId: string;
  source: string;
  amount: string;
  currencyId: number;
  status: string;
  paymentStatus?: string;
  inventoryStatus?: string;
}
