/**
 * Sales Orders and Invoices API Contract
 * Module: Internal B2B Sales & Invoicing
 */

import { z } from 'zod';

export const SalesOrderLineInputSchema = z.object({
  inventoryItemId: z.string(),
  warehouseId: z.string(),
  orderedQuantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
  unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
  discountPercent: z.string().default('0.00'),
  taxRate: z.string().default('0.00'),
});

export const CreateSalesOrderRequestSchema = z.object({
  customerId: z.string(),
  branchId: z.string(),
  orderDate: z.string().date(),
  deliveryDate: z.string().date().optional(),
  currencyId: z.number().int(),
  exchangeRate: z.string().default('1.000000'),
  lines: z.array(SalesOrderLineInputSchema).min(1, 'Order must contain at least one line'),
  notes: z.string().optional(),
});

export const FulfillSalesOrderRequestSchema = z.object({
  salesOrderId: z.string(),
  fulfillments: z.array(
    z.object({
      salesOrderLineId: z.string(),
      warehouseId: z.string(),
      fulfillQuantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
      locationId: z.string().optional(),
      batchId: z.string().optional(),
    })
  ).min(1, 'At least one fulfillment line is required'),
  generateInvoice: z.boolean().default(true),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CreateSalesInvoiceRequestSchema = z.object({
  customerId: z.string(),
  branchId: z.string(),
  warehouseId: z.string(),
  invoiceDate: z.string().date(),
  currencyId: z.number().int(),
  exchangeRate: z.string().default('1.000000'),
  salesOrderId: z.string().optional(),
  items: z.array(
    z.object({
      inventoryItemId: z.string(),
      quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
      unitOfMeasureId: z.number().int(),
      unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
      discountAmount: z.string().default('0.0000'),
      taxAmount: z.string().default('0.0000'),
      locationId: z.string().optional(),
      batchId: z.string().optional(),
    })
  ).min(1, 'Invoice must contain at least one line item'),
  notes: z.string().optional(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type CreateSalesOrderRequest = z.infer<typeof CreateSalesOrderRequestSchema>;
export type FulfillSalesOrderRequest = z.infer<typeof FulfillSalesOrderRequestSchema>;
export type CreateSalesInvoiceRequest = z.infer<typeof CreateSalesInvoiceRequestSchema>;

