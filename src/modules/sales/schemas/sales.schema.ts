/**
 * Internal B2B Sales Orders, Split Warehouse Fulfillment & Invoicing Schemas
 * Feature: 010-transactions-management (US2)
 */

import { z } from 'zod';

export const SalesOrderLineInputSchema = z.object({
  inventoryItemId: z.string(),
  warehouseId: z.string(),
  orderedQuantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
  unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
  discountPercent: z.string().default('0.00'),
  taxRate: z.string().default('0.00'),
  priceListId: z.string().optional().nullable(),
  priceListVersionId: z.string().optional().nullable(),
  basePrice: z.string().optional().nullable(),
  priceSource: z.string().optional().nullable(),
  pricingSnapshot: z.any().optional().nullable(),
  manualPriceReason: z.string().optional().nullable(),
  approvedByUserId: z.string().optional().nullable(),
});

export const CreateSalesOrderRequestSchema = z.object({
  companyId: z.string().optional(),
  customerId: z.string(),
  branchId: z.string(),
  orderDate: z.string().optional(),
  deliveryDate: z.string().optional().nullable(),
  currencyId: z.number().int().optional(),
  exchangeRate: z.string().default('1.000000'),
  lines: z.array(SalesOrderLineInputSchema).min(1, 'Order must contain at least one line'),
  couponCodes: z.array(z.string()).default([]),
  applyPromotions: z.boolean().default(true),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE'])
    .default('B2B_WHOLESALE'),
  salesChannelId: z.string().uuid().optional().nullable(),
  shippingAddressId: z.string().optional().nullable(),
  deliveryMethodCode: z.string().max(50).optional().nullable(),
  paymentMethodCode: z.string().optional().nullable(),
  salesChannelPaymentMethodId: z.string().uuid().optional().nullable(),
  autoConfirm: z.boolean().optional(),
  enforceChannelRules: z.boolean().default(true),
  notes: z.string().optional().nullable(),
});

export const ConfirmSalesOrderRequestSchema = z.object({
  companyId: z.string().optional(),
  salesOrderId: z.string(),
  reservationExpiryHours: z.number().int().default(72),
  reservationExpiryMinutes: z.number().int().optional().nullable(),
  enforceChannelRules: z.boolean().default(true),
});

export const FulfillSalesOrderRequestSchema = z.object({
  companyId: z.string().optional(),
  salesOrderId: z.string(),
  fulfillments: z
    .array(
      z.object({
        salesOrderLineId: z.string(),
        warehouseId: z.string(),
        fulfillQuantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
        locationId: z.string().optional().nullable(),
        batchId: z.string().optional().nullable(),
        priceListId: z.string().optional().nullable(),
        priceListVersionId: z.string().optional().nullable(),
        basePrice: z.string().optional().nullable(),
        priceSource: z.string().optional().nullable(),
        pricingSnapshot: z.any().optional().nullable(),
        manualPriceReason: z.string().optional().nullable(),
        approvedByUserId: z.string().optional().nullable(),
      })
    )
    .min(1, 'At least one fulfillment line is required'),
  generateInvoice: z.boolean().default(true),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CreateSalesInvoiceRequestSchema = z.object({
  companyId: z.string().optional(),
  customerId: z.string(),
  branchId: z.string(),
  warehouseId: z.string(),
  invoiceDate: z.string().optional(),
  currencyId: z.number().int().optional(),
  exchangeRate: z.string().default('1.000000'),
  salesOrderId: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        inventoryItemId: z.string(),
        warehouseId: z.string().optional(),
        quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
        unitOfMeasureId: z.union([z.number().int(), z.string()]).transform((v) => String(v)),
        unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
        discountAmount: z.string().default('0.0000'),
        taxAmount: z.string().default('0.0000'),
        locationId: z.string().optional().nullable(),
        batchId: z.string().optional().nullable(),
        priceListId: z.string().optional().nullable(),
        priceListVersionId: z.string().optional().nullable(),
        basePrice: z.string().optional().nullable(),
        priceSource: z.string().optional().nullable(),
        pricingSnapshot: z.any().optional().nullable(),
        manualPriceReason: z.string().optional().nullable(),
        approvedByUserId: z.string().optional().nullable(),
      })
    )
    .min(1, 'Invoice must contain at least one line item'),
  notes: z.string().optional().nullable(),
  couponCodes: z.array(z.string()).default([]),
  applyPromotions: z.boolean().default(true),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE'])
    .default('B2B_WHOLESALE'),
  salesChannelId: z.string().uuid().optional().nullable(),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type SalesOrderLineInput = z.input<typeof SalesOrderLineInputSchema>;
export type CreateSalesOrderRequest = z.input<typeof CreateSalesOrderRequestSchema>;
export type ConfirmSalesOrderRequest = z.input<typeof ConfirmSalesOrderRequestSchema>;
export type FulfillSalesOrderRequest = z.input<typeof FulfillSalesOrderRequestSchema>;
export type CreateSalesInvoiceRequest = z.input<typeof CreateSalesInvoiceRequestSchema>;

