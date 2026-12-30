/**
 * Point of Sale (POS) & Customer Zod Validation Schemas
 * Feature: 010-transactions-management
 */

import Decimal from 'decimal.js';
import { z } from 'zod';
import { POSDeliveryDetailsSchema } from './pos-delivery.schema';

const PositiveDecimalQtySchema = z
  .string()
  .trim()
  .refine((v) => {
    if (!/^\d+(\.\d{1,4})?$/.test(v)) return false;
    try {
      const d = new Decimal(v);
      return d.isFinite() && d.greaterThan(0);
    } catch {
      return false;
    }
  }, 'Quantity must be a positive number with up to 4 decimal places (no negative values)');

export const PaymentMethodSchema = z.enum([
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]);

export const POSCartItemInputSchema = z.object({
  inventoryItemId: z.string(),
  warehouseId: z.string().optional().nullable(),
  quantity: z.string().refine((val) => Number(val) > 0, 'Quantity must be positive'),
  unitOfMeasureId: z.union([z.number().int(), z.string()]).transform((v) => String(v)),
  unitPrice: z.string().refine((val) => Number(val) >= 0, 'Price cannot be negative'),
  discountAmount: z.string().default('0.0000'),
  taxRatePercent: z.string().default('0.00'),
  taxAmount: z.string().optional(),
  locationId: z.string().optional().nullable(),
  batchId: z.string().optional().nullable(),
  serialNumbers: z.array(z.string()).optional(),
  notes: z.string().optional().nullable(),
  priceListId: z.string().optional().nullable(),
  priceListVersionId: z.string().optional().nullable(),
  basePrice: z.string().optional().nullable(),
  priceSource: z.string().optional().nullable(),
  pricingSnapshot: z.any().optional().nullable(),
  isManualPriceOverride: z.boolean().optional(),
  manualPriceReason: z.string().optional().nullable(),
  approvedByUserId: z.string().optional().nullable(),
  approvalId: z.string().optional().nullable(),
  manualTaxOverride: z
    .object({
      approvalId: z.string().min(1),
      overrideTaxRate: z.string().optional().nullable(),
      overrideTaxAmount: z.string().optional().nullable(),
      reason: z.string().min(3),
    })
    .optional()
    .nullable(),
});

export const POSPaymentInputSchema = z.object({
  paymentMethod: PaymentMethodSchema,
  amount: z.string().refine((val) => Number(val) > 0, 'Amount must be positive'),
  paymentReference: z.string().optional().nullable(),
  salesChannelPaymentMethodId: z.string().uuid().optional().nullable(),
  paymentMethodId: z.string().uuid().optional().nullable(),
  paymentMethodCode: z.string().optional().nullable(),
});

export const POSCheckoutRequestSchema = z.object({
  companyId: z.string().optional(),
  posTerminalId: z.string().min(1, 'Terminal ID is required'),
  posSessionId: z.string().min(1, 'Session ID is required'),
  registerSessionId: z.string().min(1).optional().nullable(),
  employeeShiftId: z.string().min(1).optional().nullable(),
  posDeviceId: z.string().uuid().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  currencyId: z.number().int().optional(),
  exchangeRate: z.string().default('1.000000'),
  items: z.array(POSCartItemInputSchema).min(1, 'Cart cannot be empty'),
  payments: z.array(POSPaymentInputSchema).min(1, 'At least one payment method is required'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
  receiptTemplateId: z.string().optional().nullable(),
  allowPartialPayment: z.boolean().default(false),
  overrideReason: z.string().optional().nullable(),
  approvedByEmployeeId: z.string().optional().nullable(),
  approvalId: z.string().uuid().optional().nullable(),
  couponCodes: z.array(z.string()).default([]),
  promotionCodes: z.array(z.string()).default([]),
  applyPromotions: z.boolean().default(true),
  channel: z
    .enum(['POS', 'ONLINE_STORE', 'MOBILE_APP', 'DIRECT_SALES', 'B2B_WHOLESALE'])
    .default('POS'),
  salesChannelId: z.string().uuid().optional().nullable(),
  notes: z.string().optional().nullable(),
  offlineClientOperationId: z.string().optional().nullable(),
  resumedFromSuspendedCartId: z.string().uuid().optional().nullable(),
  deliveryDetails: POSDeliveryDetailsSchema.optional().nullable(),
});

export const OpenPOSSessionRequestSchema = z.object({
  companyId: z.string().optional(),
  posTerminalId: z.string().min(1, 'Terminal ID is required'),
  cashierEmployeeId: z.string().optional(),
  openingFloat: z.string().refine((val) => {
    const trimmed = val.trim();
    if (!trimmed) return false;
    const num = Number(trimmed);
    return Number.isFinite(num) && num >= 0;
  }, 'Opening float cannot be negative'),
  notes: z.string().max(500).optional().nullable(),
  confirmFloatOverride: z.boolean().optional(),
});

export const GetPreviousClosedSessionInputSchema = z.object({
  terminalId: z.string().min(1, 'Terminal ID is required'),
});

export const ClosePOSSessionRequestSchema = z.object({
  companyId: z.string().optional(),
  posSessionId: z.string().min(1, 'Session ID is required'),
  actualCash: z.string().refine((val) => Number(val) >= 0, 'Actual cash cannot be negative'),
  cashDenominations: z.record(z.string(), z.number().int()).optional().nullable(),
  closingNotes: z.string().optional().nullable(),
  closedByEmployeeId: z.string().optional(),
});

const BigIntIdSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Must be a valid numeric ID');

export const ReconcilePOSSessionRequestSchema = z.object({
  companyId: BigIntIdSchema.optional(),
  posSessionId: BigIntIdSchema,
  managerEmployeeId: BigIntIdSchema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const ReconcilePOSSessionInputSchema = z.object({
  posSessionId: BigIntIdSchema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const POSCashMovementRequestSchema = z.object({
  companyId: z.string().optional(),
  posSessionId: z.string().min(1, 'Session ID is required'),
  movementType: z.enum(['CASH_IN', 'CASH_OUT']),
  amount: z.string().refine((val) => Number(val) > 0, 'Amount must be positive'),
  reason: z.string().min(3, 'Reason is required'),
  recordedByEmployeeId: z.string().optional(),
  approvedByEmployeeId: z.string().optional().nullable(),
});

export const CreatePosTerminalSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string(),
  storeId: z.string(),
  defaultWarehouseId: z.string(),
  code: z.string().min(2).max(30),
  name: z.string().min(2).max(100),
  deviceIdentifier: z.string().optional().nullable(),
  isActive: z.boolean().default(true),
  salesChannelId: z.string().uuid().optional().nullable(),
});

export const CreateCustomerSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional().nullable(),
  customerGroupId: z.string().optional().nullable(),
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(200),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  taxId: z.string().optional().nullable(),
  creditLimit: z.string().default('0.0000'),
  paymentTermsDays: z.number().int().default(0),
  billingAddress: z.string().optional().nullable(),
  shippingAddress: z.string().optional().nullable(),
});

export const PosProductLookupSchema = z.object({
  terminalId: z.string().min(1),
  query: z.string().trim().min(1).max(200),
  warehouseId: z.string().optional(),
  customerId: z.string().optional().nullable(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const SuspendCartSchema = z.object({
  posTerminalId: z.string().min(1),
  posSessionId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  cartReference: z.string().trim().min(1).max(50).optional(),
  couponCodes: z.array(z.string()).default([]),
  promotionCodes: z.array(z.string()).default([]),
  notes: z.string().trim().max(500).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  lines: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        warehouseId: z.string().min(1),
        unitOfMeasureId: z.string().min(1),
        quantity: z.string().refine((v) => Number(v) > 0, 'Quantity must be positive'),
        manualUnitPrice: z.string().optional().nullable(),
        manualDiscountAmount: z.string().default('0.0000'),
        notes: z.string().optional().nullable(),
      })
    )
    .min(1),
});

export const CreatePosReturnRequestSchema = z.object({
  posTerminalId: z.string().min(1),
  posSessionId: z.string().min(1),
  registerSessionId: z.string().optional().nullable(),
  originalSalesInvoiceId: z.string().min(1),
  lines: z
    .array(
      z.object({
        salesInvoiceLineId: z.string().min(1),
        quantityReturned: PositiveDecimalQtySchema,
        condition: z.enum([
          'GOOD',
          'DAMAGED',
          'DEFECTIVE',
          'QUARANTINE',
          'EXPIRED',
          'MISSING_PARTS',
        ]).default('GOOD'),
        disposition: z.enum([
          'RESTOCK_SELLABLE',
          'RESTOCK_DAMAGED',
          'MOVE_TO_QUARANTINE',
          'RETURN_TO_SUPPLIER',
          'WRITE_OFF_PENDING',
          'SCRAP_AFTER_APPROVAL',
        ]).default('RESTOCK_SELLABLE'),
        destinationWarehouseId: z.string().optional().nullable(),
        destinationLocationId: z.string().optional().nullable(),
        reasonNotes: z.string().max(300).optional().nullable(),
      })
    )
    .min(1)
    .superRefine((lines, ctx) => {
      const seen = new Set<string>();
      lines.forEach((line, idx) => {
        if (seen.has(line.salesInvoiceLineId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [idx, 'salesInvoiceLineId'],
            message: `Duplicate salesInvoiceLineId (${line.salesInvoiceLineId}) in return request`,
          });
        }
        seen.add(line.salesInvoiceLineId);
      });
    }),
  refundMethod: PaymentMethodSchema,
  giftCardNumber: z.string().min(4).max(64).optional().nullable(),
  idempotencyKey: z.string().min(4).max(128),
  approvalId: z.string().uuid().optional().nullable(),
  supervisorEmployeeId: z.string().optional().nullable(),
  supervisorPin: z.string().regex(/^\d{4,12}$/).optional().nullable(),
  overrideReason: z.string().trim().max(500).optional().nullable(),
  promotionReturnPolicyOverride: z
    .enum(['RETURN_ALL', 'RECALCULATE_ELIGIBILITY', 'KEEP_GIFT', 'DEDUCT_GIFT_VALUE'])
    .optional(),
  giftReturned: z.boolean().optional(),
  giftFallbackValue: z.union([z.string(), z.number()]).optional(),
  returnReason: z.string().trim().min(2).max(500).default('Customer return'),
  exchangeItems: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        warehouseId: z.string().optional().nullable(),
        unitOfMeasureId: z.string().min(1),
        quantity: PositiveDecimalQtySchema,
        unitPrice: z.string().optional().nullable(),
      })
    )
    .optional(),
  exchangeSurplusMethod: PaymentMethodSchema.optional().nullable(),
  exchangeExcessRefundMethod: z
    .enum(['STORE_CREDIT', 'CASH', 'CARD', 'BANK_TRANSFER'])
    .optional(),
});

export const SyncOfflineOperationsSchema = z.object({
  posTerminalId: z.string().min(1),
  posDeviceId: z.string().uuid().optional().nullable(),
  operations: z
    .array(
      z.object({
        localOperationId: z.string().min(4).max(128),
        idempotencyKey: z.string().min(8).max(128),
        operationType: z.enum(['CHECKOUT', 'CASH_MOVEMENT']),
        offlineCreatedAt: z.string().datetime(),
        payload: z.record(z.unknown()),
      })
    )
    .min(1)
    .max(100),
});

export const ResolveOfflineConflictSchema = z.object({
  offlineOperationId: z.string().uuid(),
  resolution: z.enum(['RETRY_WITH_OVERRIDE', 'ACCEPT_BACKORDER', 'DISCARD']),
  approvalId: z.string().uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});

export type POSCartItemInput = z.infer<typeof POSCartItemInputSchema>;
export type POSPaymentInput = z.infer<typeof POSPaymentInputSchema>;
export type POSCheckoutRequest = z.input<typeof POSCheckoutRequestSchema>;
export type OpenPOSSessionRequest = z.infer<typeof OpenPOSSessionRequestSchema>;
export type GetPreviousClosedSessionInput = z.infer<typeof GetPreviousClosedSessionInputSchema>;
export type ClosePOSSessionRequest = z.infer<typeof ClosePOSSessionRequestSchema>;
export type ReconcilePOSSessionRequest = z.infer<typeof ReconcilePOSSessionRequestSchema>;
export type ReconcilePOSSessionInput = z.infer<typeof ReconcilePOSSessionInputSchema>;
export type POSCashMovementRequest = z.infer<typeof POSCashMovementRequestSchema>;
export type CreatePosTerminalInput = z.infer<typeof CreatePosTerminalSchema>;
export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>;
export type PosProductLookupInput = z.infer<typeof PosProductLookupSchema>;
export type SuspendCartInput = z.infer<typeof SuspendCartSchema>;
export type CreatePosReturnRequestInput = z.infer<typeof CreatePosReturnRequestSchema>;
export type SyncOfflineOperationsInput = z.infer<typeof SyncOfflineOperationsSchema>;
export type ResolveOfflineConflictInput = z.infer<typeof ResolveOfflineConflictSchema>;

