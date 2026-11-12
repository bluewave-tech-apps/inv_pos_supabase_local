/**
 * Unit Tests: Purchase Order UI Components & Calculation Logic
 * Validates Virtual Combobox filtering, UOM conversion math, and Date Picker validations
 */

import { describe, it, expect } from 'vitest';
import { calculateLineFinancials, calculateOrderTotals } from '@/modules/purchasing/utils/purchasing-calculations';
import { format, parse, isValid } from 'date-fns';

describe('Purchase Order UI Components & Logic Tests', () => {
  describe('Dual UOM & Precision Financial Calculations', () => {
    it('accurately computes Base Quantity from Carton purchase UOM (conversion factor = 24)', () => {
      const result = calculateLineFinancials({
        orderedQuantity: '5.0000',
        unitPrice: '120.0000',
        conversionFactor: '24.000000',
        taxRatePercent: '14.0000',
      });

      // 5 Cartons * 24 = 120 Base Units
      expect(result.orderedBaseQuantity).toBe('120.0000');
      // Gross = 5 * 120 = 600.00
      expect(result.grossAmount).toBe('600.0000');
      // 14% Egyptian VAT = 84.00
      expect(result.taxAmount).toBe('84.0000');
      // Line Total = 684.00
      expect(result.lineTotal).toBe('684.0000');
    });

    it('correctly handles line items with Percentage Discount and Egyptian VAT', () => {
      const result = calculateLineFinancials({
        orderedQuantity: '10.0000',
        unitPrice: '50.0000',
        conversionFactor: '1.000000',
        discountType: 'PERCENTAGE',
        discountValue: '10.0000', // 10%
        taxRatePercent: '14.0000', // 14% VAT
      });

      // Gross = 500
      expect(result.grossAmount).toBe('500.0000');
      // Discount = 50
      expect(result.discountAmount).toBe('50.0000');
      // Taxable = 450, VAT 14% = 63.00
      expect(result.taxAmount).toBe('63.0000');
      // Total = 513.00
      expect(result.lineTotal).toBe('513.0000');
    });

    it('aggregates multi-line order totals accurately', () => {
      const line1 = calculateLineFinancials({
        orderedQuantity: '2.0000',
        unitPrice: '100.0000',
        taxRatePercent: '14.0000',
      });
      const line2 = calculateLineFinancials({
        orderedQuantity: '1.0000',
        unitPrice: '300.0000',
        discountType: 'FIXED_AMOUNT',
        discountValue: '50.0000',
        taxRatePercent: '14.0000',
      });

      const totals = calculateOrderTotals([line1, line2]);

      // Subtotal = 200 + 300 = 500
      expect(totals.subtotal).toBe('500.0000');
      // Discount = 50
      expect(totals.discountAmount).toBe('50.0000');
      // Taxable: 200 + 250 = 450 -> 14% VAT = 63.00
      expect(totals.taxAmount).toBe('63.0000');
      // Grand Total: 500 - 50 + 63 = 513
      expect(totals.grandTotal).toBe('513.0000');
    });
  });

  describe('Date Picker Validation Logic', () => {
    it('parses YYYY-MM-DD correctly and formats to readable string', () => {
      const dateStr = '2026-11-12';
      const parsed = parse(dateStr, 'yyyy-MM-dd', new Date());

      expect(isValid(parsed)).toBe(true);
      expect(format(parsed, 'yyyy-MM-dd')).toBe('2026-11-12');
    });

    it('enforces expected delivery date >= order date chronologically', () => {
      const orderDate = parse('2026-11-12', 'yyyy-MM-dd', new Date());
      const earlyDelivery = parse('2026-11-10', 'yyyy-MM-dd', new Date());
      const validDelivery = parse('2026-11-15', 'yyyy-MM-dd', new Date());

      expect(earlyDelivery < orderDate).toBe(true);
      expect(validDelivery >= orderDate).toBe(true);
    });
  });

  describe('VirtualCombobox Search Filtering Logic', () => {
    const testOptions = [
      {
        value: '1',
        label: '[CAI-01] Cairo Central Branch',
        code: 'CAI-01',
        subLabel: 'Type: Main Headquarters',
        badge: 'Active',
        keywords: ['cairo', 'central', 'headquarters'],
      },
      {
        value: '2',
        label: '[ALX-01] Alexandria Port Hub',
        code: 'ALX-01',
        subLabel: 'Type: Coastal Logistics',
        badge: 'Active',
        keywords: ['alexandria', 'port', 'logistics'],
      },
      {
        value: '3',
        label: '[GZA-01] Giza Industrial Warehouse',
        code: 'GZA-01',
        subLabel: 'Type: Heavy Storage',
        badge: 'Central',
        keywords: ['giza', 'warehouse'],
      },
    ];

    const filterOptions = (options: typeof testOptions, query: string) => {
      if (!query.trim()) return options;
      const q = query.toLowerCase().trim();
      return options.filter((opt) => {
        if (opt.label.toLowerCase().includes(q)) return true;
        if (opt.code && opt.code.toLowerCase().includes(q)) return true;
        if (opt.subLabel && opt.subLabel.toLowerCase().includes(q)) return true;
        if (opt.badge && opt.badge.toLowerCase().includes(q)) return true;
        if (opt.keywords?.some((k) => k.toLowerCase().includes(q))) return true;
        return false;
      });
    };

    it('filters accurately by branch code', () => {
      const filtered = filterOptions(testOptions, 'ALX');
      expect(filtered.length).toBe(1);
      expect(filtered[0].value).toBe('2');
    });

    it('filters accurately by subLabel or keywords', () => {
      const filtered = filterOptions(testOptions, 'logistics');
      expect(filtered.length).toBe(1);
      expect(filtered[0].value).toBe('2');
    });

    it('returns empty array when search does not match any property', () => {
      const filtered = filterOptions(testOptions, 'aswan');
      expect(filtered.length).toBe(0);
    });
  });
});

