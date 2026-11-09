/**
 * Quality Inspection & 5-Way Quantity Reconciliation Unit Tests
 * Feature: 008-purchase-order-receiving
 * @module test/purchasing/quality-inspection.spec
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import Decimal from 'decimal.js';
import {
  QualityInspectionSchema,
  validateFiveWayReconciliation,
} from '@/modules/purchasing/schemas/quality-inspection.schema';
import { QualityInspectionService } from '@/modules/purchasing/services/quality-inspection.service';

describe('User Story 4: Quality Inspection & 5-Way Reconciliation', () => {
  let qaService: QualityInspectionService;

  beforeEach(() => {
    qaService = new QualityInspectionService();
  });

  describe('5-Way Quantity Reconciliation Math', () => {
    it('should validate exact 5-way reconciliation when sum matches received base quantity', () => {
      const receivedBase = '100.0000';
      const result = validateFiveWayReconciliation({
        receivedBaseQuantity: receivedBase,
        acceptedBaseQuantity: '80.0000',
        damagedStockBaseQuantity: '10.0000',
        damagedRejectedBaseQuantity: '5.0000',
        rejectedBaseQuantity: '0.0000',
        quarantineBaseQuantity: '5.0000',
      });

      expect(result.isValid).toBe(true);
      expect(result.discrepancy.toNumber()).toBe(0);
    });

    it('should fail reconciliation when sum is less than received base quantity', () => {
      const receivedBase = '100.0000';
      const result = validateFiveWayReconciliation({
        receivedBaseQuantity: receivedBase,
        acceptedBaseQuantity: '80.0000',
        damagedStockBaseQuantity: '10.0000',
        damagedRejectedBaseQuantity: '0.0000',
        rejectedBaseQuantity: '0.0000',
        quarantineBaseQuantity: '0.0000', // sum = 90 < 100
      });

      expect(result.isValid).toBe(false);
      expect(result.discrepancy.toNumber()).toBe(-10);
      expect(result.error).toContain('does not match total received');
    });

    it('should fail reconciliation when sum exceeds received base quantity', () => {
      const receivedBase = '100.0000';
      const result = validateFiveWayReconciliation({
        receivedBaseQuantity: receivedBase,
        acceptedBaseQuantity: '80.0000',
        damagedStockBaseQuantity: '15.0000',
        damagedRejectedBaseQuantity: '10.0000',
        rejectedBaseQuantity: '0.0000',
        quarantineBaseQuantity: '0.0000', // sum = 105 > 100
      });

      expect(result.isValid).toBe(false);
      expect(result.discrepancy.toNumber()).toBe(5);
    });

    it('should reject negative quantities in any bucket', () => {
      expect(() =>
        validateFiveWayReconciliation({
          receivedBaseQuantity: '100.0000',
          acceptedBaseQuantity: '110.0000',
          damagedStockBaseQuantity: '-10.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
        })
      ).toThrow();
    });
  });

  describe('QualityInspectionSchema Zod Validation', () => {
    it('should successfully parse valid inspection payload', () => {
      const payload = {
        purchaseReceiptLineId: 'line-123',
        inspectorEmployeeId: 'emp-456',
        inspectedQuantity: '100.0000',
        acceptedQuantity: '85.0000',
        damagedStockQuantity: '10.0000',
        damagedRejectedQuantity: '5.0000',
        rejectedQuantity: '0.0000',
        quarantineQuantity: '0.0000',
        defectReasonCode: 'DAMAGED_CARTON',
        severity: 'MINOR' as const,
        actionTaken: 'SEGREGATE_SCRAP' as const,
        inspectionNotes: 'Outer box crushed during transit, 10 items salvaged for repair.',
      };

      const parsed = QualityInspectionSchema.parse(payload);
      expect(parsed.acceptedQuantity).toBe('85.0000');
      expect(parsed.severity).toBe('MINOR');
    });

    it('should reject payload when reconciliation fails in schema refinement', () => {
      const payload = {
        purchaseReceiptLineId: 'line-123',
        inspectedQuantity: '100.0000',
        acceptedQuantity: '70.0000',
        damagedStockQuantity: '10.0000',
        damagedRejectedQuantity: '0.0000',
        rejectedQuantity: '0.0000',
        quarantineQuantity: '0.0000', // sum = 80 != 100
        severity: 'MAJOR' as const,
        actionTaken: 'QUARANTINE_HOLD' as const,
      };

      expect(() => QualityInspectionSchema.parse(payload)).toThrow(/reconciliation/i);
    });
  });

  describe('Overall Receipt Inspection Status Calculation', () => {
    it('should compute PASSED when all lines are 100% accepted', () => {
      const lines = [
        {
          acceptedBaseQuantity: '50.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
          isInspectionRequired: true,
        },
        {
          acceptedBaseQuantity: '20.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
          isInspectionRequired: true,
        },
      ];

      const status = QualityInspectionService.calculateOverallInspectionStatus(lines);
      expect(status).toBe('PASSED');
    });

    it('should compute FAILED when any line is 100% rejected', () => {
      const lines = [
        {
          acceptedBaseQuantity: '0.0000',
          damagedStockBaseQuantity: '0.0000',
          damagedRejectedBaseQuantity: '50.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
          isInspectionRequired: true,
        },
      ];

      const status = QualityInspectionService.calculateOverallInspectionStatus(lines);
      expect(status).toBe('FAILED');
    });

    it('should compute CONDITIONALLY_PASSED when items have defects or quarantine holds', () => {
      const lines = [
        {
          acceptedBaseQuantity: '45.0000',
          damagedStockBaseQuantity: '5.0000',
          damagedRejectedBaseQuantity: '0.0000',
          rejectedBaseQuantity: '0.0000',
          quarantineBaseQuantity: '0.0000',
          isInspectionRequired: true,
        },
      ];

      const status = QualityInspectionService.calculateOverallInspectionStatus(lines);
      expect(status).toBe('CONDITIONALLY_PASSED');
    });
  });
});
