/**
 * Point of Sale (POS) API Contract
 * Module: POS Checkout & Drawer Sessions
 */

import { z } from 'zod';

export const PaymentMethodSchema = z.enum([
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'OTHER',
]);

export const POSCartItemInputSchema = z.object({
  inventoryItemId: z.string(),
  quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
  unitOfMeasureId: z.number().int(),
  unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
  discountAmount: z.string().default('0.0000'),
  notes: z.string().optional(),
});

export const POSPaymentInputSchema = z.object({
  paymentMethod: PaymentMethodSchema,
  amount: z.string().refine((val) => Number(val) > 0, 'Amount must be positive'),
  paymentReference: z.string().optional(),
});

export const POSCheckoutRequestSchema = z.object({
  posTerminalId: z.string().uuid(),
  posSessionId: z.string(),
  customerId: z.string().optional(),
  items: z.array(POSCartItemInputSchema).min(1, 'Cart cannot be empty'),
  payments: z.array(POSPaymentInputSchema).min(1, 'At least one payment method is required'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
  receiptTemplateId: z.string().optional(),
});

export const POSCheckoutResponseSchema = z.object({
  success: z.boolean(),
  invoiceId: z.string(),
  invoiceNumber: z.string(),
  status: z.enum(['POSTED']),
  paymentStatus: z.enum(['PAID', 'PARTIALLY_PAID']),
  totalAmount: z.string(),
  paidAmount: z.string(),
  changeDue: z.string(),
  postedAt: z.string().datetime(),
  printPayload: z.object({
    receiptNumber: z.string(),
    companyName: z.string(),
    branchName: z.string(),
    cashierName: z.string(),
    terminalCode: z.string(),
    date: z.string(),
    lines: z.array(
      z.object({
        name: z.string(),
        qty: z.string(),
        price: z.string(),
        total: z.string(),
      })
    ),
    subtotal: z.string(),
    tax: z.string(),
    discount: z.string(),
    total: z.string(),
    payments: z.array(
      z.object({
        method: z.string(),
        amount: z.string(),
      })
    ),
    qrCodeData: z.string(),
  }),
});

export const OpenPOSSessionRequestSchema = z.object({
  posTerminalId: z.string().uuid(),
  openingFloat: z.string().refine((val) => Number(val) >= 0, 'Opening float cannot be negative'),
  notes: z.string().optional(),
});

export const ClosePOSSessionRequestSchema = z.object({
  posSessionId: z.string(),
  actualCash: z.string().refine((val) => Number(val) >= 0, 'Actual cash cannot be negative'),
  cashDenominations: z
    .record(z.string(), z.number().int())
    .optional(),
  closingNotes: z.string().optional(),
});

export const POSCashMovementRequestSchema = z.object({
  posSessionId: z.string(),
  movementType: z.enum(['CASH_IN', 'CASH_OUT']),
  amount: z.string().refine((val) => Number(val) > 0, 'Amount must be positive'),
  reason: z.string().min(3, 'Reason is required'),
});

export type POSCheckoutRequest = z.infer<typeof POSCheckoutRequestSchema>;
export type POSCheckoutResponse = z.infer<typeof POSCheckoutResponseSchema>;
export type OpenPOSSessionRequest = z.infer<typeof OpenPOSSessionRequestSchema>;
export type ClosePOSSessionRequest = z.infer<typeof ClosePOSSessionRequestSchema>;
export type POSCashMovementRequest = z.infer<typeof POSCashMovementRequestSchema>;

