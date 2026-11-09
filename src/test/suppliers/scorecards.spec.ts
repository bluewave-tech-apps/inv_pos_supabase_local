/**
 * Unit & Integration Tests: Supplier Performance Evaluations & Scorecards
 * Feature: 009-supplier-management (US8: T069)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierEvaluationService } from '@/modules/suppliers/services/supplier-evaluation.service';
import {
  calculateCompositeScore,
  mapScoreToGrade,
} from '@/modules/suppliers/utils/scorecard-calculator';

describe('US8: Automated & Manual Supplier Performance Evaluation', () => {
  const supplierService = new SupplierService();
  const evaluationService = new SupplierEvaluationService();

  let companyId: bigint;
  let employeeId: bigint;
  let supplierId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Locate company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate employee
    const employee = await prisma.employee.findFirstOrThrow({
      where: { primaryBranch: { companyId } },
    });
    employeeId = employee.id;

    // 3. Create test supplier
    const supplier = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-EVL-${suffix}`,
        name: `Evaluation Vendor ${suffix}`,
      },
      employeeId.toString()
    );
    supplierId = BigInt(supplier.id);
  });

  describe('Scorecard Mathematical Engine & Grade Mapping', () => {
    it('calculates weighted composite score with exact weights (30/30/20/10/10)', () => {
      // 90 on-time (27) + 100 quality (30) + 80 fulfillment (16) + 90 price (9) + 100 lead-time (10) = 92
      const result = calculateCompositeScore({
        onTimeDeliveryRate: 90,
        qualityAcceptanceRate: 100,
        orderFulfillmentRate: 80,
        priceCompetitivenessRate: 90,
        leadTimePerformanceRate: 100,
      });

      expect(result).toBe(92);
      expect(mapScoreToGrade(result)).toBe('A');
    });

    it('correctly maps scores to letter grades across all boundary intervals', () => {
      expect(mapScoreToGrade(96)).toBe('A');
      expect(mapScoreToGrade(91)).toBe('A');
      expect(mapScoreToGrade(85)).toBe('B');
      expect(mapScoreToGrade(75)).toBe('C');
      expect(mapScoreToGrade(65)).toBe('D');
      expect(mapScoreToGrade(55)).toBe('F');
    });
  });

  describe('Automated Evaluation & Minimum Transaction Threshold', () => {
    it('returns isInsufficientHistory=true for vendors with fewer than minimum orders', async () => {
      const scorecard = await evaluationService.calculateAutomatedScorecard(
        supplierId,
        companyId,
        {
          periodStart: new Date('2026-01-01'),
          periodEnd: new Date('2026-12-31'),
        }
      );

      expect(scorecard.isInsufficientHistory).toBe(true);
      expect(scorecard.minOrdersThreshold).toBe(3);
    });
  });

  describe('Manual Structured Evaluation & Master Profile Synchronization', () => {
    it('submits a structured manual evaluation and updates master score upon approval', async () => {
      const evalRecord = await evaluationService.createManualEvaluation(
        {
          supplierId: supplierId.toString(),
          periodStart: '2026-01-01',
          periodEnd: '2026-06-30',
          evaluationType: 'MANUAL',
          notes: 'Semi-annual vendor quality audit',
          items: [
            {
              criterionName: 'Delivery Punctuality',
              category: 'DELIVERY',
              weightPercent: '30.00',
              actualScore: '90.00',
              commentary: 'Consistently on schedule',
            },
            {
              criterionName: 'Packaging & Product Quality',
              category: 'QUALITY',
              weightPercent: '30.00',
              actualScore: '95.00',
              commentary: 'Clean barcode labeling and sturdy outer cartons',
            },
            {
              criterionName: 'Order Fulfillment Completeness',
              category: 'FULFILLMENT',
              weightPercent: '20.00',
              actualScore: '85.00',
              commentary: 'Minor backorders on specialized sizes',
            },
            {
              criterionName: 'Commercial Pricing Competitiveness',
              category: 'PRICING',
              weightPercent: '10.00',
              actualScore: '90.00',
              commentary: 'Competitive volume discount schedule',
            },
            {
              criterionName: 'Customer Support & Responsiveness',
              category: 'SERVICE',
              weightPercent: '10.00',
              actualScore: '100.00',
              commentary: 'Immediate response on inquiries',
            },
          ],
        },
        { companyId, employeeId }
      );

      expect(evalRecord.id).toBeDefined();
      expect(evalRecord.status).toBe('DRAFT');
      // 90*0.3 + 95*0.3 + 85*0.2 + 90*0.1 + 100*0.1 = 27 + 28.5 + 17 + 9 + 10 = 91.5
      expect(evalRecord.overallScore).toBe(91.5);
      expect(evalRecord.grade).toBe('A');

      // Approve evaluation
      const approved = await evaluationService.approveEvaluation(
        {
          evaluationId: evalRecord.id,
          decision: 'APPROVED',
          comments: 'Approved by Procurement Committee',
        },
        { companyId, employeeId }
      );

      expect(approved.status).toBe('APPROVED');

      // Verify Supplier Master record updated with latest score and grade
      const masterSupplier = await prisma.supplier.findUniqueOrThrow({
        where: { id: supplierId },
      });

      expect(Number(masterSupplier.evaluationScore)).toBe(91.5);
      expect(masterSupplier.evaluationGrade).toBe('A');
    });
  });
});

