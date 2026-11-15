/**
 * Sales Orders API & Service Contracts
 * Feature: 016-sales-management
 */

import { z } from 'zod';

export const SalesOrderLineInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  orderedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal with up to 4 decimal places'),
  unitOfMeasureId: z.string().min(1, 'Unit of measure ID is required'),
  customUnitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  manualDiscountAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  notes: z.string().max(500).optional(),
});

export const CreateSalesOrderRequestSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().min(1, 'Branch ID is required'),
  customerId: z.string().min(1, 'Customer ID is required'),
  salesChannelId: z.string().uuid().optional(),
  salesTypeId: z.string().optional(),
  orderDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  deliveryDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  currencyId: z.number().int().positive().optional(),
  shippingAddressId: z.string().optional(),
  deliveryMethodCode: z.string().max(50).optional(),
  notes: z.string().max(2000).optional(),
  applyPromotions: z.boolean().default(true),
  couponCode: z.string().max(50).optional(),
  lines: z.array(SalesOrderLineInputSchema).min(1, 'At least one line item is required'),
});

export type CreateSalesOrderRequest = z.infer<typeof CreateSalesOrderRequestSchema>;

export const ConfirmSalesOrderRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  reservationExpiryMinutes: z.number().int().positive().optional(),
  enforceCreditLimit: z.boolean().default(true),
  creditOverrideReason: z.string().max(1000).optional(),
});

export type ConfirmSalesOrderRequest = z.infer<typeof ConfirmSalesOrderRequestSchema>;

export const CancelSalesOrderRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  cancellationReason: z.string().min(5, 'A descriptive cancellation reason is required'),
});

export type CancelSalesOrderRequest = z.infer<typeof CancelSalesOrderRequestSchema>;

export const SalesOrderApprovalDecisionSchema = z.object({
  approvalId: z.string().min(1, 'Approval ID is required'),
  decision: z.enum(['APPROVED', 'REJECTED']),
  decisionNotes: z.string().max(1000).optional(),
});

export type SalesOrderApprovalDecision = z.infer<typeof SalesOrderApprovalDecisionSchema>;

export interface SalesOrderSummaryDto {
  id: string;
  orderNumber: string;
  orderDate: string;
  deliveryDate?: string | null;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'CONFIRMED' | 'PROCESSING' | 'PARTIALLY_FULFILLED' | 'FULFILLED' | 'COMPLETED' | 'CANCELLED';
  approvalStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED';
  fulfillmentStatus: 'UNFULFILLED' | 'PARTIALLY_FULFILLED' | 'FULFILLED' | 'CANCELLED';
  customer: {
    id: string;
    name: string;
    code: string;
  };
  branch: {
    id: string;
    name: string;
  };
  salesChannel?: {
    id: string;
    code: string;
    name: string;
  } | null;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
  linesCount: number;
  createdAt: string;
}
