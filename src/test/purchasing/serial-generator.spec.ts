/**
 * Unit Tests: Serial Number Prefix Generator & Validation Utilities
 * Feature: 008-purchase-order-receiving
 * @module test/purchasing/serial-generator.spec
 */

import { describe, it, expect } from 'vitest';
import {
  findDuplicateSerialIndices,
  formatPrefixedSerial,
  generateRemainingSerials,
  normalizeSerialPrefix,
  parseWholeSerialQuantity,
} from '@/modules/purchasing/utils/serial-generator';

describe('Serial Generator Utilities', () => {
  describe('parseWholeSerialQuantity', () => {
    it('parses integer and .0000 decimal strings as positive integers', () => {
      expect(parseWholeSerialQuantity('50')).toBe(50);
      expect(parseWholeSerialQuantity('50.0000')).toBe(50);
      expect(parseWholeSerialQuantity(1)).toBe(1);
    });

    it('rejects zero, negative, fractional, and invalid values', () => {
      expect(parseWholeSerialQuantity('0')).toBeNull();
      expect(parseWholeSerialQuantity('0.0000')).toBeNull();
      expect(parseWholeSerialQuantity('-5')).toBeNull();
      expect(parseWholeSerialQuantity('12.5000')).toBeNull();
      expect(parseWholeSerialQuantity('abc')).toBeNull();
    });
  });

  describe('normalizeSerialPrefix & formatPrefixedSerial', () => {
    it('uppercases prefix and appends hyphen only when needed', () => {
      expect(normalizeSerialPrefix('choc')).toBe('CHOC-');
      expect(normalizeSerialPrefix('choc-')).toBe('CHOC-');
      expect(normalizeSerialPrefix('lot_')).toBe('LOT_');
      expect(normalizeSerialPrefix('sn/')).toBe('SN/');
      expect(normalizeSerialPrefix('  ')).toBe('');
    });

    it('zero-pads sequence numbers and handles overflow past padding width', () => {
      expect(formatPrefixedSerial('choc', 1, 4)).toBe('CHOC-0001');
      expect(formatPrefixedSerial('choc-', 50, 3)).toBe('CHOC-050');
      expect(formatPrefixedSerial('choc-', 1250, 3)).toBe('CHOC-1250');
    });
  });

  describe('generateRemainingSerials', () => {
    it('generates 50 serials for an empty list with targetQty = 50', () => {
      const result = generateRemainingSerials({
        prefix: 'sweet',
        startNumber: 1,
        paddingWidth: 4,
        targetQty: 50,
        existingSerials: [],
      });

      expect(result.generated).toHaveLength(50);
      expect(result.generated[0]).toBe('SWEET-0001');
      expect(result.generated[49]).toBe('SWEET-0050');
      expect(result.nextStartNumber).toBe(51);
      expect(result.skippedCount).toBe(0);
    });

    it('generates only the remaining count when serials already exist', () => {
      const existing = ['MANUAL-1', 'SWEET-0002', 'MANUAL-3'];
      const result = generateRemainingSerials({
        prefix: 'SWEET-',
        startNumber: 1,
        paddingWidth: 4,
        targetQty: 8,
        existingSerials: existing,
      });

      expect(result.generated).toHaveLength(5);
      // Skips SWEET-0002 since it already exists in existingSerials
      expect(result.generated).toEqual([
        'SWEET-0001',
        'SWEET-0003',
        'SWEET-0004',
        'SWEET-0005',
        'SWEET-0006',
      ]);
      expect(result.skippedCount).toBe(1);
      expect(result.nextStartNumber).toBe(7);
    });

    it('skips DB-blocked serial numbers without duplicates', () => {
      const result = generateRemainingSerials({
        prefix: 'SN-',
        startNumber: 1,
        paddingWidth: 3,
        targetQty: 4,
        existingSerials: [],
        blockedSerials: ['sn-002', 'SN-004'],
      });

      expect(result.generated).toEqual(['SN-001', 'SN-003', 'SN-005', 'SN-006']);
      expect(result.skippedCount).toBe(2);
      expect(result.nextStartNumber).toBe(7);
    });

    it('throws when prefix is empty or exceeds max length', () => {
      expect(() =>
        generateRemainingSerials({
          prefix: '   ',
          startNumber: 1,
          paddingWidth: 4,
          targetQty: 5,
          existingSerials: [],
        })
      ).toThrow(/prefix/i);

      expect(() =>
        generateRemainingSerials({
          prefix: 'A'.repeat(98),
          startNumber: 1,
          paddingWidth: 4,
          targetQty: 1,
          existingSerials: [],
        })
      ).toThrow(/100 characters/i);
    });
  });

  describe('findDuplicateSerialIndices', () => {
    it('flags all indices of case-insensitive duplicates and ignores empty strings', () => {
      const dupes = findDuplicateSerialIndices(['SN-001', 'sn-002', '', '  ', 'sn-001', 'SN-003']);
      expect(Array.from(dupes).sort()).toEqual([0, 4]);
    });
  });
});
