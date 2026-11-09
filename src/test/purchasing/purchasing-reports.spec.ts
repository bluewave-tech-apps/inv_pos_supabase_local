/**
 * Unit & Integration Tests: Purchasing Analytics & Operational Reporting
 * Feature: 008-purchase-order-receiving (US10: T066)
 * @module test/purchasing/purchasing-reports.spec
 */

import { describe, it, expect, beforeAll } from 'vitest';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { PurchasingReportsService } from '@/modules/purchasing/services/purchasing-reports.service';

describe('US10: Purchasing Intelligence & Operational Reporting', () => {
  let reportsService: PurchasingReportsService;
  let companyId: bigint;

  beforeAll(async () => {
    reportsService = new PurchasingReportsService();
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;
  });

  describe('Pure Metric Formulas', () => {
    it('1. Computes on-time delivery rate correctly', () => {
      const onTimeRate = PurchasingReportsService.calculateOnTimeRate(8, 10);
      expect(onTimeRate.toFixed(2)).toBe('80.00');

      const perfectRate = PurchasingReportsService.calculateOnTimeRate(5, 5);
      expect(perfectRate.toFixed(2)).toBe('100.00');

      const zeroRate = PurchasingReportsService.calculateOnTimeRate(0, 0);
      expect(zeroRate.toFixed(2)).toBe('100.00');
    });

    it('2. Computes damage/defect rate correctly', () => {
      const damageRate = PurchasingReportsService.calculateDamageRate(
        new Decimal('15.0000'), // 15 defective units
        new Decimal('150.0000') // 150 total units
      );
      expect(damageRate.toFixed(2)).toBe('10.00');

      const zeroDamage = PurchasingReportsService.calculateDamageRate(
        new Decimal(0),
        new Decimal('100.0000')
      );
      expect(zeroDamage.toFixed(2)).toBe('0.00');
    });
  });

  describe('Database Report Aggregations', () => {
    it('3. Fetches live Purchasing Dashboard KPIs without errors', async () => {
      const kpis = await reportsService.getDashboardKPIs(companyId.toString());

      expect(kpis).toBeDefined();
      expect(typeof kpis.activeOrdersCount).toBe('number');
      expect(typeof kpis.totalCommittedAmount).toBe('string');
      expect(typeof kpis.pendingInspectionsCount).toBe('number');
      expect(typeof kpis.onTimeDeliveryRate).toBe('string');
      expect(typeof kpis.overallDamageRate).toBe('string');
    });

    it('4. Fetches Supplier Performance Scorecards', async () => {
      const scorecards = await reportsService.getSupplierScorecards(companyId.toString());

      expect(Array.isArray(scorecards)).toBe(true);
      if (scorecards.length > 0) {
        const first = scorecards[0];
        expect(first.supplierId).toBeDefined();
        expect(first.supplierName).toBeDefined();
        expect(typeof first.totalOrders).toBe('number');
        expect(typeof first.onTimeRate).toBe('string');
        expect(typeof first.damageRate).toBe('string');
      }
    });
  });
});

