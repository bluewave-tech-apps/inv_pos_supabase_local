/**
 * Quality Inspection Service
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/quality-inspection.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type { QualityInspectionStatus } from '@/generated/prisma/client';
import {
  QualityInspectionSchema,
  type QualityInspectionInput,
} from '../schemas/quality-inspection.schema';

export class QualityInspectionService {
  /**
   * Pure calculation of overall receipt inspection status based on line classifications
   */
  static calculateOverallInspectionStatus(
    lines: Array<{
      acceptedBaseQuantity: string | number | Decimal;
      damagedStockBaseQuantity: string | number | Decimal;
      damagedRejectedBaseQuantity: string | number | Decimal;
      rejectedBaseQuantity: string | number | Decimal;
      quarantineBaseQuantity: string | number | Decimal;
      isInspectionRequired?: boolean;
    }>
  ): QualityInspectionStatus {
    const inspectionLines = lines.filter((l) => l.isInspectionRequired !== false);

    if (inspectionLines.length === 0) {
      return 'NOT_REQUIRED';
    }

    let totalAccepted = new Decimal(0);
    let totalDamagedStock = new Decimal(0);
    let totalDamagedRejected = new Decimal(0);
    let totalRejected = new Decimal(0);
    let totalQuarantine = new Decimal(0);

    for (const line of inspectionLines) {
      totalAccepted = totalAccepted.plus(new Decimal(line.acceptedBaseQuantity.toString()));
      totalDamagedStock = totalDamagedStock.plus(
        new Decimal(line.damagedStockBaseQuantity.toString())
      );
      totalDamagedRejected = totalDamagedRejected.plus(
        new Decimal(line.damagedRejectedBaseQuantity.toString())
      );
      totalRejected = totalRejected.plus(new Decimal(line.rejectedBaseQuantity.toString()));
      totalQuarantine = totalQuarantine.plus(new Decimal(line.quarantineBaseQuantity.toString()));
    }

    const nonAccepted = totalDamagedStock
      .plus(totalDamagedRejected)
      .plus(totalRejected)
      .plus(totalQuarantine);

    if (nonAccepted.isZero() && totalAccepted.greaterThan(0)) {
      return 'PASSED';
    }

    if (totalAccepted.isZero() && nonAccepted.greaterThan(0)) {
      return 'FAILED';
    }

    return 'CONDITIONALLY_PASSED';
  }

  /**
   * Resolve an employee ID fallback for auditing
   */
  private async resolveEmployeeId(explicitId?: string): Promise<bigint> {
    if (explicitId) {
      return BigInt(explicitId);
    }
    const emp = await prisma.employee.findFirst({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });
    if (emp) return emp.id;
    return BigInt(1);
  }

  /**
   * Record quality inspection for a specific receipt line
   */
  async recordLineInspection(
    input: QualityInspectionInput,
    inspectorEmployeeId?: string
  ) {
    const validated = QualityInspectionSchema.parse(input);
    const lineId = BigInt(validated.purchaseReceiptLineId);

    const line = await prisma.purchaseReceiptLine.findUnique({
      where: { id: lineId },
      include: {
        purchaseReceipt: true,
      },
    });

    if (!line) {
      throw new Error(`Purchase Receipt Line with ID ${validated.purchaseReceiptLineId} not found.`);
    }

    if (line.purchaseReceipt.status === 'POSTED' || line.purchaseReceipt.status === 'REVERSED') {
      throw new Error(`Cannot inspect goods on a ${line.purchaseReceipt.status} receipt.`);
    }

    const employeeId = await this.resolveEmployeeId(
      validated.inspectorEmployeeId || inspectorEmployeeId
    );

    const inspectedDec = new Decimal(validated.inspectedQuantity);
    const acceptedDec = new Decimal(validated.acceptedQuantity);
    const damagedStockDec = new Decimal(validated.damagedStockQuantity);
    const damagedRejectedDec = new Decimal(validated.damagedRejectedQuantity);
    const rejectedDec = new Decimal(validated.rejectedQuantity);
    const quarantineDec = new Decimal(validated.quarantineQuantity);

    // Calculate line-level QA status
    let lineStatus: QualityInspectionStatus = 'PASSED';
    if (acceptedDec.isZero() && inspectedDec.greaterThan(0)) {
      lineStatus = 'FAILED';
    } else if (!acceptedDec.equals(inspectedDec)) {
      lineStatus = 'CONDITIONALLY_PASSED';
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create inspection audit log entry
      const inspectionRecord = await tx.purchaseReceiptInspection.create({
        data: {
          purchaseReceiptLineId: lineId,
          inspectorEmployeeId: employeeId,
          inspectionDate: new Date(),
          status: lineStatus,
          inspectedQuantity: inspectedDec.toFixed(4),
          acceptedQuantity: acceptedDec.toFixed(4),
          damagedStockQuantity: damagedStockDec.toFixed(4),
          damagedRejectedQuantity: damagedRejectedDec.toFixed(4),
          rejectedQuantity: rejectedDec.toFixed(4),
          quarantineQuantity: quarantineDec.toFixed(4),
          reasonCode: validated.defectReasonCode || null,
          notes: validated.inspectionNotes || null,
          attachments: validated.photos ? JSON.stringify(validated.photos) : undefined,
        },
      });

      // 2. Update receipt line quantities
      await tx.purchaseReceiptLine.update({
        where: { id: lineId },
        data: {
          acceptedBaseQuantity: acceptedDec.toFixed(4),
          damagedStockBaseQuantity: damagedStockDec.toFixed(4),
          damagedRejectedBaseQuantity: damagedRejectedDec.toFixed(4),
          rejectedBaseQuantity: rejectedDec.toFixed(4),
          quarantineBaseQuantity: quarantineDec.toFixed(4),
          inspectionStatus: lineStatus,
        },
      });

      // 3. Re-calculate overall receipt inspection status
      const allReceiptLines = await tx.purchaseReceiptLine.findMany({
        where: { purchaseReceiptId: line.purchaseReceiptId },
      });

      const overallStatus = QualityInspectionService.calculateOverallInspectionStatus(
        allReceiptLines.map((l) => ({
          acceptedBaseQuantity: l.acceptedBaseQuantity,
          damagedStockBaseQuantity: l.damagedStockBaseQuantity,
          damagedRejectedBaseQuantity: l.damagedRejectedBaseQuantity,
          rejectedBaseQuantity: l.rejectedBaseQuantity,
          quarantineBaseQuantity: l.quarantineBaseQuantity,
          isInspectionRequired: l.inspectionStatus !== 'NOT_REQUIRED',
        }))
      );

      // PurchaseReceipt header touched to trigger updated timestamp
      await tx.purchaseReceipt.update({
        where: { id: line.purchaseReceiptId },
        data: {
          updatedAt: new Date(),
        },
      });

      return inspectionRecord;
    });

    return {
      id: result.id.toString(),
      purchaseReceiptLineId: result.purchaseReceiptLineId.toString(),
      inspectorEmployeeId: result.inspectorEmployeeId.toString(),
      inspectionDate: result.inspectionDate.toISOString(),
      status: result.status,
      inspectedQuantity: result.inspectedQuantity.toString(),
      acceptedQuantity: result.acceptedQuantity.toString(),
      damagedStockQuantity: result.damagedStockQuantity.toString(),
      damagedRejectedQuantity: result.damagedRejectedQuantity.toString(),
      rejectedQuantity: result.rejectedQuantity.toString(),
      quarantineQuantity: result.quarantineQuantity.toString(),
      reasonCode: result.reasonCode,
      notes: result.notes,
      createdAt: result.createdAt.toISOString(),
    };
  }

  /**
   * Get inspection records for a line
   */
  async getLineInspections(lineId: string) {
    const inspections = await prisma.purchaseReceiptInspection.findMany({
      where: { purchaseReceiptLineId: BigInt(lineId) },
      include: {
        inspectorEmployee: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return inspections.map((ins) => ({
      id: ins.id.toString(),
      purchaseReceiptLineId: ins.purchaseReceiptLineId.toString(),
      inspectorEmployeeId: ins.inspectorEmployeeId.toString(),
      inspectorName: ins.inspectorEmployee
        ? `${ins.inspectorEmployee.firstName} ${ins.inspectorEmployee.lastName}`
        : 'Inspector',
      inspectionDate: ins.inspectionDate.toISOString(),
      status: ins.status,
      inspectedQuantity: ins.inspectedQuantity.toString(),
      acceptedQuantity: ins.acceptedQuantity.toString(),
      damagedStockQuantity: ins.damagedStockQuantity.toString(),
      damagedRejectedQuantity: ins.damagedRejectedQuantity.toString(),
      rejectedQuantity: ins.rejectedQuantity.toString(),
      quarantineQuantity: ins.quarantineQuantity.toString(),
      reasonCode: ins.reasonCode,
      notes: ins.notes,
      createdAt: ins.createdAt.toISOString(),
    }));
  }

  /**
   * Get all inspections for a purchase receipt
   */
  async getReceiptInspections(receiptId: string) {
    const inspections = await prisma.purchaseReceiptInspection.findMany({
      where: {
        receiptLine: {
          purchaseReceiptId: BigInt(receiptId),
        },
      },
      include: {
        inspectorEmployee: true,
        receiptLine: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return inspections.map((ins) => ({
      id: ins.id.toString(),
      purchaseReceiptLineId: ins.purchaseReceiptLineId.toString(),
      productName: ins.receiptLine?.product?.name || 'Item',
      inspectorEmployeeId: ins.inspectorEmployeeId.toString(),
      inspectorName: ins.inspectorEmployee
        ? `${ins.inspectorEmployee.firstName} ${ins.inspectorEmployee.lastName}`
        : 'Inspector',
      inspectionDate: ins.inspectionDate.toISOString(),
      status: ins.status,
      inspectedQuantity: ins.inspectedQuantity.toString(),
      acceptedQuantity: ins.acceptedQuantity.toString(),
      damagedStockQuantity: ins.damagedStockQuantity.toString(),
      damagedRejectedQuantity: ins.damagedRejectedQuantity.toString(),
      rejectedQuantity: ins.rejectedQuantity.toString(),
      quarantineQuantity: ins.quarantineQuantity.toString(),
      reasonCode: ins.reasonCode,
      notes: ins.notes,
      createdAt: ins.createdAt.toISOString(),
    }));
  }
}
