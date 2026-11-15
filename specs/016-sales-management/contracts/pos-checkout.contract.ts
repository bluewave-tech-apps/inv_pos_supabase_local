/**
 * POS Coordinated Checkout Integration Contracts
 * Feature: 016-sales-management
 */

import { z } from 'zod';

export const PosPaymentSplitInputSchema = z.object({
  paymentMethod: z.enum(['CASH', 'CARD', 'CUSTOMER_CREDIT', 'BANK_TRANSFER', 'LOYALTY_POINTS']),
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  paymentReference: z.string().max(100).optional(),
});

export const PosCheckoutItemInputSchema = z.object({
  inventoryItemId: z.string().min(1),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/),
  discountAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  taxRate: z.string().regex(/^\d+(\.\d{1,2})?$/).default('0.00'),
  notes: z.string().max(255).optional(),
});

export const PosCheckoutRequestSchema = z.object({
  posSessionId: z.string().min(1, 'POS session ID is required'),
  posTerminalId: z.string().min(1, 'POS terminal ID is required'),
  customerId: z.string().optional(),
  items: z.array(PosCheckoutItemInputSchema).min(1, 'At least one item is required'),
  payments: z.array(PosPaymentSplitInputSchema).min(1, 'At least one payment breakdown is required'),
  applyCouponCode: z.string().optional(),
  idempotencyKey: z.string().min(10, 'Idempotency key required for safe replay'),
});

export type PosCheckoutRequest = z.infer<typeof PosCheckoutRequestSchema>;

export interface PosCheckoutResponseDto {
  salesOrderId: string;
  orderNumber: string;
  salesInvoiceId: string;
  invoiceNumber: string;
  inventoryTransactionId: string;
  paymentTransactionIds: string[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
  paidAmount: string;
  changeDue: string;
  receiptPayload: {
    terminalCode: string;
    cashierName: string;
    timestamp: string;
    lines: Array<{
      itemName: string;
      sku: string;
      quantity: string;
      unitPrice: string;
      lineTotal: string;
    }>;
    taxBreakdown: Array<{
      rate: string;
      taxAmount: string;
    }>;
    payments: Array<{
      method: string;
      amount: string;
    }>;
  };
}
