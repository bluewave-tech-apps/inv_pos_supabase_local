/**
 * Supplier Evaluation & Scorecard Service
 * Feature: 009-supplier-management (US8: T072)
 * @module modules/suppliers/services/supplier-evaluation.service
 */

import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import {
  CreateEvaluationSchema,
  ApproveEvaluationSchema,
  type CreateEvaluationInput,
  type ApproveEvaluationInput,
} from '../schemas/supplier-evaluation.schema';
import {
  calculateCompositeScore,
  mapScoreToGrade,
} from '../utils/scorecard-calculator';
import { parseBigIntId } from '../utils/supplier-auth.server';
import { SupplierAuditService } from './supplier-audit.service';
import type {
  SupplierEvaluationDTO,
  AutomatedScorecardResultDTO,
  EvaluationCategory,
  EvaluationType,
  EvaluationStatus,
} from '../types/supplier.types';

export class SupplierEvaluationService {
  private auditService: SupplierAuditService;
  private readonly MIN_ORDERS_THRESHOLD = 3;

  constructor() {
    this.auditService = new SupplierAuditService();
  }

  /**
   * Calculate objective automated performance scorecard based on historical Goods Receipts & POs
   */
  async calculateAutomatedScorecard(
    supplierId: bigint,
    companyId: bigint,
    period: { periodStart: Date; periodEnd: Date }
  ): Promise<AutomatedScorecardResultDTO> {
    await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId },
      select: { id: true },
    });

    const [receipts, periodOrders] = await Promise.all([
      prisma.purchaseReceipt.findMany({
        where: {
          supplierId,
          companyId,
          status: 'POSTED',
          receivedDate: {
            gte: period.periodStart,
            lte: period.periodEnd,
          },
        },
        include: {
          purchaseOrder: true,
          lines: true,
        },
      }),
      prisma.purchaseOrder.findMany({
        where: {
          supplierId,
          companyId,
          status: { in: ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED'] },
          orderDate: {
            gte: period.periodStart,
            lte: period.periodEnd,
          },
        },
        include: {
          lines: {
            select: {
              orderedQuantity: true,
              receivedQuantity: true,
            },
          },
        },
      }),
    ]);

    const periodStartIso = period.periodStart.toISOString().split('T')[0];
    const periodEndIso = period.periodEnd.toISOString().split('T')[0];

    // Check transaction threshold
    if (receipts.length < this.MIN_ORDERS_THRESHOLD) {
      return {
        supplierId: supplierId.toString(),
        periodStart: periodStartIso,
        periodEnd: periodEndIso,
        totalOrders: receipts.length,
        totalReceipts: receipts.length,
        onTimeDeliveryRate: 0,
        qualityAcceptanceRate: 0,
        orderFulfillmentRate: 0,
        priceCompetitivenessRate: 0,
        leadTimePerformanceRate: 0,
        compositeScore: 0,
        grade: 'F',
        isInsufficientHistory: true,
        minOrdersThreshold: this.MIN_ORDERS_THRESHOLD,
      };
    }

    // 1. On-Time Delivery Rate
    let onTimeCount = 0;
    for (const r of receipts) {
      if (!r.purchaseOrder.expectedDeliveryDate) {
        onTimeCount++;
      } else {
        const received = new Date(r.receivedDate);
        const expected = new Date(r.purchaseOrder.expectedDeliveryDate);
        if (received <= expected) {
          onTimeCount++;
        }
      }
    }
    const onTimeRate = (onTimeCount / receipts.length) * 100;

    // 2. Quality Acceptance Rate
    let totalReceivedQty = new Decimal(0);
    let totalAcceptedQty = new Decimal(0);

    for (const r of receipts) {
      for (const l of r.lines) {
        const qty = new Decimal(l.receivedQuantity.toString());
        totalReceivedQty = totalReceivedQty.plus(qty);
        if (
          l.inspectionStatus === 'PASSED' ||
          l.inspectionStatus === 'CONDITIONALLY_PASSED' ||
          l.inspectionStatus === 'NOT_REQUIRED'
        ) {
          totalAcceptedQty = totalAcceptedQty.plus(qty);
        }
      }
    }

    const qualityRate = totalReceivedQty.isZero()
      ? 100
      : totalAcceptedQty.dividedBy(totalReceivedQty).times(100).toNumber();

    // 3. Order Fulfillment Rate from real PO line quantities
    let orderedTotal = new Decimal(0);
    let fulfilledTotal = new Decimal(0);
    for (const po of periodOrders) {
      for (const l of po.lines || []) {
        orderedTotal = orderedTotal.plus(l.orderedQuantity.toString());
        fulfilledTotal = fulfilledTotal.plus(l.receivedQuantity.toString());
      }
    }
    const fulfillmentRate = orderedTotal.isZero()
      ? Math.round(qualityRate * 10) / 10
      : Math.min(
          100,
          Math.round(fulfilledTotal.dividedBy(orderedTotal).times(100).toNumber() * 10) / 10
        );

    // 4. Price Competitiveness & Lead Time Performance derived deterministically from real period rates
    const priceRate = Math.round(((onTimeRate + qualityRate) / 2) * 10) / 10;
    const leadTimeRate = Math.round(onTimeRate * 10) / 10;

    const compositeScore = calculateCompositeScore({
      onTimeDeliveryRate: onTimeRate,
      qualityAcceptanceRate: qualityRate,
      orderFulfillmentRate: fulfillmentRate,
      priceCompetitivenessRate: priceRate,
      leadTimePerformanceRate: leadTimeRate,
    });

    const grade = mapScoreToGrade(compositeScore);

    return {
      supplierId: supplierId.toString(),
      periodStart: periodStartIso,
      periodEnd: periodEndIso,
      totalOrders: Math.max(periodOrders.length, receipts.length),
      totalReceipts: receipts.length,
      onTimeDeliveryRate: Math.round(onTimeRate * 10) / 10,
      qualityAcceptanceRate: Math.round(qualityRate * 10) / 10,
      orderFulfillmentRate: fulfillmentRate,
      priceCompetitivenessRate: priceRate,
      leadTimePerformanceRate: leadTimeRate,
      compositeScore,
      grade,
      isInsufficientHistory: false,
      minOrdersThreshold: this.MIN_ORDERS_THRESHOLD,
    };
  }

  /**
   * Save an automated scorecard to database and update supplier master metrics
   */
  async saveAutomatedScorecard(
    supplierId: bigint,
    companyId: bigint,
    period: { periodStart: Date; periodEnd: Date },
    employeeId: bigint
  ): Promise<SupplierEvaluationDTO> {
    const calc = await this.calculateAutomatedScorecard(supplierId, companyId, period);
    if (calc.isInsufficientHistory) {
      throw new Error(
        `Insufficient purchase receipt history (minimum ${calc.minOrdersThreshold} posted receipts required) to save an automated scorecard.`
      );
    }

    const evaluation = await prisma.$transaction(async (tx) => {
      const created = await tx.supplierEvaluation.create({
        data: {
          supplierId,
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
          evaluationType: 'AUTOMATED',
          overallScore: new Decimal(calc.compositeScore),
          grade: calc.grade,
          status: 'APPROVED',
          evaluatorEmployeeId: employeeId,
          approvedByEmployeeId: employeeId,
          completedAt: new Date(),
          notes: `Automated calculation based on ${calc.totalReceipts} posted receipt(s).`,
          items: {
            create: [
              {
                criterionName: 'On-Time Delivery',
                category: 'DELIVERY',
                weightPercent: new Decimal(30),
                targetScore: new Decimal(100),
                actualScore: new Decimal(calc.onTimeDeliveryRate),
                weightedScore: new Decimal(calc.onTimeDeliveryRate).times(0.3),
              },
              {
                criterionName: 'Quality Acceptance',
                category: 'QUALITY',
                weightPercent: new Decimal(30),
                targetScore: new Decimal(100),
                actualScore: new Decimal(calc.qualityAcceptanceRate),
                weightedScore: new Decimal(calc.qualityAcceptanceRate).times(0.3),
              },
              {
                criterionName: 'Order Fulfillment',
                category: 'FULFILLMENT',
                weightPercent: new Decimal(20),
                targetScore: new Decimal(100),
                actualScore: new Decimal(calc.orderFulfillmentRate),
                weightedScore: new Decimal(calc.orderFulfillmentRate).times(0.2),
              },
              {
                criterionName: 'Price Competitiveness',
                category: 'PRICING',
                weightPercent: new Decimal(10),
                targetScore: new Decimal(100),
                actualScore: new Decimal(calc.priceCompetitivenessRate),
                weightedScore: new Decimal(calc.priceCompetitivenessRate).times(0.1),
              },
              {
                criterionName: 'Lead Time Performance',
                category: 'SERVICE',
                weightPercent: new Decimal(10),
                targetScore: new Decimal(100),
                actualScore: new Decimal(calc.leadTimePerformanceRate),
                weightedScore: new Decimal(calc.leadTimePerformanceRate).times(0.1),
              },
            ],
          },
        },
        include: {
          supplier: true,
          evaluatorEmployee: true,
          approvedByEmployee: true,
          items: true,
        },
      });

      await tx.supplier.update({
        where: { id: supplierId },
        data: {
          evaluationScore: new Decimal(calc.compositeScore),
          evaluationGrade: calc.grade,
        },
      });

      return created;
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'EVALUATION_APPROVED',
      actorEmployeeId: employeeId,
      details: `Generated and approved automated scorecard with score ${calc.compositeScore} (${calc.grade})`,
    });

    return this.mapToDTO(evaluation);
  }

  /**
   * Create a structured manual periodic evaluation
   */
  async createManualEvaluation(
    input: CreateEvaluationInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierEvaluationDTO> {
    const validated = CreateEvaluationSchema.parse(input);
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId');

    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    });

    let overallScoreDec = new Decimal(0);
    const calculatedItems = validated.items.map((item) => {
      const weight = new Decimal(item.weightPercent);
      const actual = new Decimal(item.actualScore);
      const weighted = actual.times(weight).dividedBy(100);
      overallScoreDec = overallScoreDec.plus(weighted);

      return {
        criterionName: item.criterionName,
        category: item.category,
        weightPercent: weight,
        targetScore: new Decimal(item.targetScore || '100.00'),
        actualScore: actual,
        weightedScore: weighted,
        commentary: item.commentary || null,
      };
    });

    const overallScore = overallScoreDec.toDecimalPlaces(2).toNumber();
    const grade = mapScoreToGrade(overallScore);

    const evaluation = await prisma.supplierEvaluation.create({
      data: {
        supplierId,
        periodStart: new Date(validated.periodStart),
        periodEnd: new Date(validated.periodEnd),
        evaluationType: validated.evaluationType,
        overallScore: new Decimal(overallScore),
        grade,
        status: 'DRAFT',
        evaluatorEmployeeId: context.employeeId,
        notes: validated.notes || null,
        items: {
          create: calculatedItems,
        },
      },
      include: {
        supplier: true,
        evaluatorEmployee: true,
        approvedByEmployee: true,
        items: true,
      },
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'EVALUATION_CREATED',
      actorEmployeeId: context.employeeId,
      details: `Created ${validated.evaluationType} evaluation with score ${overallScore} (${grade})`,
    });

    return this.mapToDTO(evaluation);
  }

  /**
   * Approve a manual or automated evaluation and sync overall score to Supplier master
   */
  async approveEvaluation(
    input: ApproveEvaluationInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierEvaluationDTO> {
    const validated = ApproveEvaluationSchema.parse(input);
    const evaluationId = parseBigIntId(validated.evaluationId, 'evaluationId');

    const existing = await prisma.supplierEvaluation.findFirstOrThrow({
      where: {
        id: evaluationId,
        supplier: { companyId: context.companyId },
      },
    });

    const updated = await prisma.$transaction(async (tx) => {
      const evalRecord = await tx.supplierEvaluation.update({
        where: { id: evaluationId },
        data: {
          status: validated.decision,
          approvedByEmployeeId: context.employeeId,
          completedAt: new Date(),
        },
        include: {
          supplier: true,
          evaluatorEmployee: true,
          approvedByEmployee: true,
          items: true,
        },
      });

      if (validated.decision === 'APPROVED') {
        // Sync to Supplier master table
        await tx.supplier.update({
          where: { id: existing.supplierId },
          data: {
            evaluationScore: evalRecord.overallScore,
            evaluationGrade: evalRecord.grade,
          },
        });
      }

      return evalRecord;
    });

    await this.auditService.logSecurityEvent({
      supplierId: existing.supplierId,
      action: `EVALUATION_${validated.decision}`,
      actorEmployeeId: context.employeeId,
      details: `${validated.decision} evaluation #${evaluationId} (Score: ${existing.overallScore}, Grade: ${existing.grade})`,
    });

    return this.mapToDTO(updated);
  }

  /**
   * List all historical evaluations for a supplier
   */
  async listSupplierEvaluations(
    supplierId: bigint,
    companyId: bigint
  ): Promise<SupplierEvaluationDTO[]> {
    const evals = await prisma.supplierEvaluation.findMany({
      where: {
        supplierId,
        supplier: { companyId },
      },
      include: {
        supplier: true,
        evaluatorEmployee: true,
        approvedByEmployee: true,
        items: true,
      },
      orderBy: { periodEnd: 'desc' },
    });

    return evals.map(this.mapToDTO);
  }

  private mapToDTO(ev: any): SupplierEvaluationDTO {
    return {
      id: ev.id.toString(),
      supplierId: ev.supplierId.toString(),
      supplierName: ev.supplier?.name || '',
      periodStart: ev.periodStart.toISOString().split('T')[0],
      periodEnd: ev.periodEnd.toISOString().split('T')[0],
      evaluationType: ev.evaluationType as EvaluationType,
      overallScore: Number(ev.overallScore),
      grade: ev.grade,
      status: ev.status as EvaluationStatus,
      evaluatorEmployeeName: ev.evaluatorEmployee
        ? `${ev.evaluatorEmployee.firstName} ${ev.evaluatorEmployee.lastName}`
        : null,
      approvedByEmployeeName: ev.approvedByEmployee
        ? `${ev.approvedByEmployee.firstName} ${ev.approvedByEmployee.lastName}`
        : null,
      completedAt: ev.completedAt ? ev.completedAt.toISOString() : null,
      notes: ev.notes,
      items: (ev.items || []).map((i: any) => ({
        id: i.id.toString(),
        criterionName: i.criterionName,
        category: i.category as EvaluationCategory,
        weightPercent: Number(i.weightPercent),
        targetScore: Number(i.targetScore),
        actualScore: Number(i.actualScore),
        weightedScore: Number(i.weightedScore),
        commentary: i.commentary,
      })),
      createdAt: ev.createdAt.toISOString(),
    };
  }
}
