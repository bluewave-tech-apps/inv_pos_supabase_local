/**
 * Unit Tests: Purchasing Server Input Validation & Error Formatting
 * Feature: 008-purchase-order-receiving
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  CreatePurchaseOrderRequestSchema,
  CreatePurchaseOrderServerInputSchema,
} from '@/modules/purchasing/schemas/purchase-order.schema';
import {
  CreatePurchaseReceiptRequestSchema,
  CreatePurchaseReceiptServerInputSchema,
} from '@/modules/purchasing/schemas/purchase-receipt.schema';
import { formatPurchasingError } from '@/modules/purchasing/utils/error-formatter';

const validPoLine = {
  lineNumber: 1,
  productId: '101',
  purchaseUomId: '5',
  conversionFactor: '1.000000',
  orderedQuantity: '10.0000',
  unitPrice: '25.0000',
};

const validPoClientPayload = {
  branchId: '1',
  warehouseId: '2',
  supplierId: '3',
  orderDate: '2026-11-17',
  lines: [validPoLine],
};

const validReceiptLine = {
  purchaseOrderLineId: '10',
  lineNumber: 1,
  productId: '101',
  receivingUomId: '5',
  conversionFactorSnapshot: '1.000000',
  receivedQuantity: '5.0000',
  acceptedBaseQuantity: '5.0000',
  actualSupplierPriceBase: '25.0000',
};

const validReceiptClientPayload = {
  purchaseOrderId: '50',
  branchId: '1',
  warehouseId: '2',
  supplierId: '3',
  receivedDate: '2026-11-17',
  lines: [validReceiptLine],
};

describe('Purchasing Server Input Validation Schemas', () => {
  describe('CreatePurchaseOrderServerInputSchema vs CreatePurchaseOrderRequestSchema', () => {
    it('accepts client PO payload without companyId', () => {
      const parsed = CreatePurchaseOrderServerInputSchema.parse(validPoClientPayload);
      expect(parsed.branchId).toBe('1');
      expect('companyId' in parsed).toBe(false);
    });

    it('rejects empty or missing companyId at the service-layer schema', () => {
      expect(() =>
        CreatePurchaseOrderRequestSchema.parse({
          ...validPoClientPayload,
          companyId: '',
        })
      ).toThrow(/Company ID is required/);
    });

    it('accepts full service-layer PO payload once server injects companyId', () => {
      const clientParsed = CreatePurchaseOrderServerInputSchema.parse(validPoClientPayload);
      const serviceParsed = CreatePurchaseOrderRequestSchema.parse({
        ...clientParsed,
        companyId: '42',
      });
      expect(serviceParsed.companyId).toBe('42');
    });
  });

  describe('CreatePurchaseReceiptServerInputSchema vs CreatePurchaseReceiptRequestSchema', () => {
    it('accepts client Goods Receipt payload without companyId', () => {
      const parsed = CreatePurchaseReceiptServerInputSchema.parse(validReceiptClientPayload);
      expect(parsed.purchaseOrderId).toBe('50');
      expect('companyId' in parsed).toBe(false);
    });

    it('rejects empty or missing companyId at the service-layer receipt schema', () => {
      expect(() =>
        CreatePurchaseReceiptRequestSchema.parse({
          ...validReceiptClientPayload,
          companyId: '',
        })
      ).toThrow(/Company ID is required/);
    });
  });
});

describe('formatPurchasingError', () => {
  it('formats serialized ZodError JSON array messages into readable field messages', () => {
    const raw = JSON.stringify([
      {
        code: 'too_small',
        minimum: 1,
        type: 'string',
        inclusive: true,
        exact: false,
        message: 'Company ID is required',
        path: ['companyId'],
      },
      {
        code: 'invalid_string',
        message: 'Must be a valid decimal string',
        path: ['lines', 0, 'unitPrice'],
      },
    ]);

    expect(formatPurchasingError(new Error(raw), 'Fallback')).toBe(
      'companyId: Company ID is required; lines.0.unitPrice: Must be a valid decimal string'
    );
  });

  it('formats live ZodError instances directly', () => {
    const result = z.object({ branchId: z.string().min(1, 'Branch ID is required') }).safeParse({
      branchId: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(formatPurchasingError(result.error, 'Fallback')).toBe(
        'branchId: Branch ID is required'
      );
    }
  });

  it('returns plain Error messages and fallback for empty/unknown values', () => {
    expect(formatPurchasingError(new Error('Supplier is blocked.'), 'Fallback')).toBe(
      'Supplier is blocked.'
    );
    expect(formatPurchasingError(null, 'Failed to create Purchase Order.')).toBe(
      'Failed to create Purchase Order.'
    );
  });
});
