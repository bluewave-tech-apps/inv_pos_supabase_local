/**
 * Sales Invoicing & Payment Allocation Contracts
 * Feature: 016-sales-management
 */

import { z } from 'zod';

export const InvoiceLineAllocationSchema = z.object({
  salesOrderLineId: z.string().min(1, 'Sales Order Line ID is required'),
  quantityToInvoice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal with up to 4 decimal places'),
  salesFulfillmentId: z.string().optional(),
});

export const CreateSalesInvoiceRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  invoiceDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  dueDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  salesFulfillmentId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  lines: z.array(InvoiceLineAllocationSchema).min(1, 'At least one line item is required'),
});

export type CreateSalesInvoiceRequest = z.infer<typeof CreateSalesInvoiceRequestSchema>;

export const IssueSalesInvoiceRequestSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  idempotencyKey: z.string().min(10, 'Idempotency key required'),
});

export type IssueSalesInvoiceRequest = z.infer<typeof IssueSalesInvoiceRequestSchema>;

export const VoidSalesInvoiceRequestSchema = z.object({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  reason: z.string().min(5, 'A descriptive reason for voiding/correction is required'),
  createCreditNote: z.boolean().default(true),
});

export type VoidSalesInvoiceRequest = z.infer<typeof VoidSalesInvoiceRequestSchema>;

export interface SalesInvoiceSummaryDto {
  id: string;
  invoiceNumber: string;
  salesOrderId?: string | null;
  salesOrderNumber?: string | null;
  customer: {
    id: string;
    name: string;
    code: string;
  };
  invoiceDate: string;
  dueDate: string;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED' | 'REVERSED';
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED';
  subtotal: string;
  discountAmount: string;
  taxTotal: string;
  grandTotal: string;
  paidAmount: string;
  balanceAmount: string;
  issuedAt?: string | null;
  createdAt: string;
}
