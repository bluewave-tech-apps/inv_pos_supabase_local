import { describe, expect, it } from 'vitest';
import { CreatePosReturnRequestSchema } from '@/modules/pos/schemas/pos.schema';
import {
  calculateReturnCreditSummary,
  evaluateReturnPolicyWarnings,
  getAllowedDispositionsForCondition,
  validateExchangeQuantity,
  validateReturnQuantity,
} from '@/modules/pos/utils/pos-return-validation';

describe('POS Return Quantity & Policy Validation', () => {
  describe('validateReturnQuantity', () => {
    it('rejects negative values, zero, empty, and non-numeric strings', () => {
      expect(validateReturnQuantity('-1', '10')).toMatchObject({
        valid: false,
        error: 'Negative values are not allowed',
      });
      expect(validateReturnQuantity('-0.01', '10')).toMatchObject({
        valid: false,
        error: 'Negative values are not allowed',
      });
      expect(validateReturnQuantity('0', '10')).toMatchObject({
        valid: false,
        error: 'Quantity must be greater than 0',
      });
      expect(validateReturnQuantity('0.00', '10')).toMatchObject({
        valid: false,
        error: 'Quantity must be greater than 0',
      });
      expect(validateReturnQuantity('', '10')).toMatchObject({
        valid: false,
        error: 'Enter a return quantity',
      });
      expect(validateReturnQuantity('abc', '10')).toMatchObject({
        valid: false,
        error: 'Enter a valid numeric quantity',
      });
      expect(validateReturnQuantity('NaN', '10')).toMatchObject({
        valid: false,
        error: 'Enter a valid numeric quantity',
      });
      expect(validateReturnQuantity('Infinity', '10')).toMatchObject({
        valid: false,
        error: 'Enter a valid numeric quantity',
      });
    });

    it('rejects more than 4 decimal places', () => {
      expect(validateReturnQuantity('1.12345', '10')).toMatchObject({
        valid: false,
        error: 'Maximum 4 decimal places allowed',
      });
    });

    it('rejects quantities exceeding remaining returnable qty', () => {
      expect(validateReturnQuantity('12323', '10.0000')).toMatchObject({
        valid: false,
        error: 'Cannot exceed returnable qty (10)',
      });
      expect(validateReturnQuantity('10.0001', '10.0000')).toMatchObject({
        valid: false,
        error: 'Cannot exceed returnable qty (10)',
      });
      expect(validateReturnQuantity('7', '6.0000')).toMatchObject({
        valid: false,
        error: 'Cannot exceed returnable qty (6)',
      });
      expect(validateReturnQuantity('1', '0')).toMatchObject({
        valid: false,
        error: 'No remaining returnable quantity',
      });
    });

    it('accepts valid integers and decimals up to remaining returnable qty', () => {
      expect(validateReturnQuantity('1', '10').valid).toBe(true);
      expect(validateReturnQuantity('0.5', '10').valid).toBe(true);
      expect(validateReturnQuantity('2.25', '10').valid).toBe(true);
      expect(validateReturnQuantity('10', '10.0000').valid).toBe(true);
      expect(validateReturnQuantity('10.00', '10.0000').valid).toBe(true);
    });
  });

  describe('validateExchangeQuantity', () => {
    it('rejects negative, zero, non-numeric, and over-stock quantities', () => {
      expect(validateExchangeQuantity('-2', '5').valid).toBe(false);
      expect(validateExchangeQuantity('0', '5').valid).toBe(false);
      expect(validateExchangeQuantity('xyz', '5').valid).toBe(false);
      expect(validateExchangeQuantity('6', '5')).toMatchObject({
        valid: false,
        error: 'Cannot exceed available stock (5)',
      });
      expect(validateExchangeQuantity('1', '0')).toMatchObject({
        valid: false,
        error: 'Out of stock',
      });
    });

    it('accepts valid positive quantities within available stock', () => {
      expect(validateExchangeQuantity('2', '5').valid).toBe(true);
      expect(validateExchangeQuantity('1.5', '5').valid).toBe(true);
    });
  });

  describe('calculateReturnCreditSummary', () => {
    const sampleLines = [
      {
        salesInvoiceLineId: '101',
        soldQuantity: '10.0000',
        remainingQuantity: '10.0000',
        lineTotal: '125.0000',
      },
    ];

    it('does not inflate Estimated Return Credit when an invalid over-max quantity is entered', () => {
      const summary = calculateReturnCreditSummary(sampleLines, {
        '101': { selected: true, quantityReturned: '12323' },
      });

      expect(summary.hasInvalidLines).toBe(true);
      expect(summary.selectedCount).toBe(1);
      expect(summary.estimatedReturnCredit).toBe(0);
      expect(summary.lineErrors['101']).toBe('Cannot exceed returnable qty (10)');
    });

    it('calculates pro-rated refund credit accurately for valid partial and full returns', () => {
      const partial = calculateReturnCreditSummary(sampleLines, {
        '101': { selected: true, quantityReturned: '4' },
      });
      expect(partial.hasInvalidLines).toBe(false);
      expect(partial.estimatedReturnCredit).toBe(50);
      expect(partial.lineCredits['101']).toBe(50);

      const full = calculateReturnCreditSummary(sampleLines, {
        '101': { selected: true, quantityReturned: '10' },
      });
      expect(full.hasInvalidLines).toBe(false);
      expect(full.estimatedReturnCredit).toBe(125);
    });
  });

  describe('getAllowedDispositionsForCondition', () => {
    it('allows RESTOCK_SELLABLE only when condition is GOOD', () => {
      expect(getAllowedDispositionsForCondition('GOOD')).toContain('RESTOCK_SELLABLE');
      for (const nonGood of [
        'DAMAGED',
        'DEFECTIVE',
        'QUARANTINE',
        'EXPIRED',
        'MISSING_PARTS',
      ] as const) {
        expect(getAllowedDispositionsForCondition(nonGood)).not.toContain('RESTOCK_SELLABLE');
      }
    });
  });

  describe('evaluateReturnPolicyWarnings', () => {
    it('flags expired return window, unapproved cap, cashier max, and Walk-In customer', () => {
      const nowMs = new Date('2026-11-29T12:00:00Z').getTime();
      const warnings = evaluateReturnPolicyWarnings({
        invoiceDate: '2026-10-01T12:00:00Z',
        returnWindowDays: 30,
        estimatedReturnCredit: 1200,
        maxRefundWithoutApproval: 500,
        maxCashierRefundAmount: 1000,
        hasCustomer: false,
        nowMs,
      });

      expect(warnings.isWindowExpired).toBe(true);
      expect(warnings.exceedsUnapprovedCap).toBe(true);
      expect(warnings.exceedsCashierMax).toBe(true);
      expect(warnings.requiresApproval).toBe(true);
      expect(warnings.isWalkInCustomer).toBe(true);
    });
  });

  describe('CreatePosReturnRequestSchema', () => {
    const basePayload = {
      posTerminalId: 'term-1',
      posSessionId: '1',
      originalSalesInvoiceId: '10',
      refundMethod: 'CASH' as const,
      idempotencyKey: 'POS-RET-10-123456',
      returnReason: 'Customer POS return',
      lines: [
        {
          salesInvoiceLineId: '101',
          quantityReturned: '2.5',
          condition: 'GOOD' as const,
          disposition: 'RESTOCK_SELLABLE' as const,
        },
      ],
    };

    it('accepts valid positive decimal return quantities', () => {
      expect(() => CreatePosReturnRequestSchema.parse(basePayload)).not.toThrow();
    });

    it('rejects negative, zero, non-numeric, and >4 decimal return quantities', () => {
      for (const badQty of ['-1', '-0.5', '0', '0.00', 'abc', '1.12345']) {
        const res = CreatePosReturnRequestSchema.safeParse({
          ...basePayload,
          lines: [{ ...basePayload.lines[0], quantityReturned: badQty }],
        });
        expect(res.success).toBe(false);
      }
    });

    it('rejects negative exchange item quantities', () => {
      const res = CreatePosReturnRequestSchema.safeParse({
        ...basePayload,
        exchangeItems: [
          {
            inventoryItemId: '50',
            unitOfMeasureId: '1',
            quantity: '-3',
          },
        ],
      });
      expect(res.success).toBe(false);
    });

    it('rejects duplicate salesInvoiceLineId entries in the same return request', () => {
      const res = CreatePosReturnRequestSchema.safeParse({
        ...basePayload,
        lines: [
          { ...basePayload.lines[0], quantityReturned: '1' },
          { ...basePayload.lines[0], quantityReturned: '2' },
        ],
      });
      expect(res.success).toBe(false);
    });
  });
});
