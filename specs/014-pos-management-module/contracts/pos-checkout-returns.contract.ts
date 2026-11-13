/**
 * Contracts: POS Checkout, Suspended Carts, Returns/Exchanges, Approvals, Offline Sync & Events
 * Feature: 014-pos-management-module
 */

import { z } from 'zod'

export const PosProductLookupContractSchema = z.object({
  terminalId: z.string().uuid(),
  warehouseId: z.string().min(1),
  query: z.string().trim().max(120).optional(),
  barcode: z.string().trim().max(100).optional(),
  categoryId: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(40),
})

export const PosCheckoutLineContractSchema = z.object({
  inventoryItemId: z.string().min(1),
  fulfillmentWarehouseId: z.string().min(1).optional(),
  unitOfMeasureId: z.string().min(1),
  quantity: z.string().refine((v) => Number(v) > 0, 'Quantity must be positive'),
  manualUnitPrice: z.string().optional().nullable(),
  manualPriceReason: z.string().max(300).optional().nullable(),
  itemDiscountAmount: z.string().default('0.0000'),
  itemDiscountPercent: z.string().default('0.00'),
  locationId: z.string().optional().nullable(),
  batchId: z.string().optional().nullable(),
  serialNumbers: z.array(z.string()).optional(),
})

export const PosCheckoutPaymentLineContractSchema = z.object({
  paymentMethod: z.enum([
    'CASH',
    'CARD',
    'BANK_TRANSFER',
    'MOBILE_WALLET',
    'GIFT_CARD',
    'STORE_CREDIT',
    'OTHER',
  ]),
  amount: z.string().refine((v) => Number(v) > 0, 'Payment amount must be positive'),
  paymentReference: z.string().max(120).optional().nullable(),
  giftCardCode: z.string().max(80).optional().nullable(),
})

export const PosCompleteCheckoutContractSchema = z.object({
  posTerminalId: z.string().uuid(),
  posSessionId: z.string().min(1),
  registerSessionId: z.string().optional().nullable(),
  employeeShiftId: z.string().optional().nullable(),
  posDeviceId: z.string().uuid().optional().nullable(),
  customerId: z.string().optional().nullable(),
  currencyId: z.number().int().positive().optional(),
  items: z.array(PosCheckoutLineContractSchema).min(1),
  orderDiscountAmount: z.string().default('0.0000'),
  orderDiscountPercent: z.string().default('0.00'),
  couponCodes: z.array(z.string()).default([]),
  payments: z.array(PosCheckoutPaymentLineContractSchema).min(1),
  allowPartialPayment: z.boolean().default(false),
  idempotencyKey: z.string().min(8).max(128),
  approvalId: z.string().uuid().optional().nullable(),
  supervisorOverridePin: z
    .object({
      employeeId: z.string().min(1),
      pin: z.string().min(4).max(12),
      reason: z.string().min(3).max(300),
    })
    .optional()
    .nullable(),
  notes: z.string().max(500).optional().nullable(),
})

export const SuspendPosCartContractSchema = z.object({
  posTerminalId: z.string().uuid(),
  posSessionId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  couponCodes: z.array(z.string()).default([]),
  notes: z.string().max(500).optional().nullable(),
  items: z.array(PosCheckoutLineContractSchema).min(1),
})

export const PosReturnRequestContractSchema = z.object({
  posTerminalId: z.string().uuid(),
  posSessionId: z.string().min(1),
  registerSessionId: z.string().optional().nullable(),
  originalInvoiceId: z.string().min(1),
  lines: z
    .array(
      z.object({
        salesInvoiceLineId: z.string().min(1),
        quantity: z.string().refine((v) => Number(v) > 0, 'Return quantity must be positive'),
        condition: z.enum(['GOOD', 'DAMAGED', 'DEFECTIVE', 'QUARANTINE', 'EXPIRED', 'MISSING_PARTS']),
        disposition: z.enum([
          'RESTOCK_SELLABLE',
          'RESTOCK_DAMAGED',
          'MOVE_TO_QUARANTINE',
          'RETURN_TO_SUPPLIER',
          'WRITE_OFF_PENDING',
          'SCRAP_AFTER_APPROVAL',
        ]),
        destinationWarehouseId: z.string().min(1),
        reasonNotes: z.string().max(300).optional().nullable(),
      })
    )
    .min(1),
  refundMethod: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_WALLET', 'STORE_CREDIT', 'OTHER']),
  idempotencyKey: z.string().min(8).max(128),
  approvalId: z.string().uuid().optional().nullable(),
})

export const PosSyncOfflineOperationContractSchema = z.object({
  posTerminalId: z.string().uuid(),
  posDeviceId: z.string().uuid().optional().nullable(),
  localOperationId: z.string().min(4).max(128),
  idempotencyKey: z.string().min(8).max(128),
  operationType: z.enum(['CHECKOUT', 'CASH_MOVEMENT']),
  offlineCreatedAt: z.string().datetime(),
  payload: z.record(z.unknown()),
})

export const POS_DOMAIN_EVENTS = [
  'pos.terminal.created',
  'pos.terminal.activated',
  'pos.terminal.suspended',
  'pos.employee.assigned',
  'pos.employee.unassigned',
  'pos.device.registered',
  'pos.session.opened',
  'pos.session.closed',
  'pos.register.opened',
  'pos.register.closed',
  'pos.register.variance_detected',
  'pos.checkout.completed',
  'pos.payment.completed',
  'pos.return.created',
  'pos.return.approved',
  'pos.approval.requested',
  'pos.approval.completed',
  'pos.offline.sync_failed',
] as const

