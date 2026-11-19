/**
 * Quality Inspection Service
 * Enforces Checked = Passed + Failed <= Picked
 * Coordinates multi-round inspections and supervisor overrides
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/services/fulfillment-quality.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import Decimal from 'decimal.js';
import {
  RecordQualityInspectionSchema,
  ManagerQualityOverrideSchema,
  type RecordQualityInspectionRequest,
  type ManagerQualityOverrideRequest,
} from '../schemas/quality-inspection.schema';
import type { QualityInspectionDTO, QualityInspectionOutcome } from '../types/fulfillment.types';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { fulfillmentAuditService } from './fulfillment-audit.service';

export class FulfillmentQualityService {
  /**
   * Records a quality inspection audit round on picked fulfillment items
   */
  async recordInspection(
    input: RecordQualityInspectionRequest,
    actorEmployeeId?: string | bigint
  ): Promise<QualityInspectionDTO> {
    const validated = RecordQualityInspectionSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        lines: {
          include: {
            inventoryItem: true,
          },
        },
        inspections: {
          orderBy: { roundNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    const nextRoundNumber = (fulfillment.inspections[0]?.roundNumber ?? 0) + 1;

    // Generate inspection number
    const inspectionNumber = await documentSequenceService.nextNumber({
      companyId: companyIdBigInt,
      branchId: fulfillment.branchId,
      documentType: 'QUALITY_INSPECTION',
    });

    let allPassed = true;
    let anyPassed = false;
    let anyFailed = false;

    return await prisma.$transaction(async (tx) => {
      // Validate each item
      const itemCreates = [];

      for (const itemInput of validated.items) {
        const line = fulfillment.lines.find(
          (l) => l.id.toString() === itemInput.fulfillmentLineId
        );
        if (!line) {
          throw new Error(`Fulfillment line #${itemInput.fulfillmentLineId} not found.`);
        }

        const pickedQty = new Decimal(line.pickedQuantity);
        const checkedQty = new Decimal(itemInput.checkedQuantity);
        const passedQty = new Decimal(itemInput.passedQuantity);
        const failedQty = new Decimal(itemInput.failedQuantity);

        if (checkedQty.gt(pickedQty)) {
          throw new Error(
            `Checked quantity (${checkedQty}) cannot exceed picked quantity (${pickedQty}).`
          );
        }

        if (passedQty.gt(0)) anyPassed = true;
        if (failedQty.gt(0)) {
          anyFailed = true;
          allPassed = false;
        }

        // Update accepted quantity on fulfillment line
        await tx.fulfillmentLineItem.update({
          where: { id: line.id },
          data: {
            acceptedQuantity: passedQty.toFixed(4),
          },
        });

        itemCreates.push({
          fulfillmentLineId: line.id,
          checkedQuantity: checkedQty.toFixed(4),
          passedQuantity: passedQty.toFixed(4),
          failedQuantity: failedQty.toFixed(4),
          failureReasonCode: itemInput.failureReasonCode ?? null,
          defectDescription: itemInput.defectDescription ?? null,
        });
      }

      const outcome: QualityInspectionOutcome = allPassed && anyPassed
        ? 'PASSED'
        : anyPassed
          ? 'PARTIALLY_PASSED'
          : 'FAILED';

      const inspection = await tx.qualityInspectionRecord.create({
        data: {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillmentIdBigInt,
          inspectionNumber,
          roundNumber: nextRoundNumber,
          inspectorEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          overallOutcome: outcome,
          isManagerOverride: false,
          notes: validated.notes ?? null,
          items: {
            create: itemCreates,
          },
        },
        include: {
          items: {
            include: {
              fulfillmentLine: {
                include: { inventoryItem: true },
              },
            },
          },
          inspectorEmployee: { select: { firstName: true, lastName: true } },
          fulfillment: { select: { fulfillmentNumber: true } },
        },
      });

      // Update fulfillment status based on outcome
      const newStatus = outcome === 'PASSED' ? 'QUALITY_PASSED' : 'QUALITY_FAILED';

      await tx.fulfillment.update({
        where: { id: fulfillment.id },
        data: { status: newStatus },
      });

      // If failed, create an operational exception
      if (outcome === 'FAILED' || outcome === 'PARTIALLY_PASSED') {
        await tx.fulfillmentException.create({
          data: {
            companyId: companyIdBigInt,
            fulfillmentId: fulfillment.id,
            exceptionType: 'QUALITY_FAILURE',
            severity: outcome === 'FAILED' ? 'HIGH' : 'MEDIUM',
            status: 'OPEN',
            reportedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
            description: `Quality inspection round #${nextRoundNumber} completed with outcome: ${outcome}`,
          },
        });
      }

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: fulfillment.status,
          newStatus,
          changedByEmployeeId: actorEmployeeId,
          operationType: 'RECORD_QUALITY_INSPECTION',
          reason: `Inspection #${inspectionNumber} outcome: ${outcome}`,
        },
        tx
      );

      return this.mapToDto(inspection);
    });
  }

  /**
   * Supervisor quality override to accept items and unblock fulfillment
   */
  async approveQualityOverride(
    input: ManagerQualityOverrideRequest,
    actorEmployeeId?: string | bigint
  ): Promise<QualityInspectionDTO> {
    const validated = ManagerQualityOverrideSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const inspectionIdBigInt = BigInt(validated.qualityInspectionId);

    const inspection = await prisma.qualityInspectionRecord.findFirst({
      where: {
        id: inspectionIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        fulfillment: true,
      },
    });

    if (!inspection) {
      throw new Error(`Quality inspection #${validated.qualityInspectionId} not found.`);
    }

    return await prisma.$transaction(async (tx) => {
      // 1. Update accepted quantities on fulfillment lines
      for (const override of validated.acceptedQuantityOverrides) {
        await tx.fulfillmentLineItem.update({
          where: { id: BigInt(override.fulfillmentLineId) },
          data: {
            acceptedQuantity: new Decimal(override.acceptedQuantity).toFixed(4),
          },
        });
      }

      // 2. Mark inspection record as manager overridden
      const updatedInspection = await tx.qualityInspectionRecord.update({
        where: { id: inspection.id },
        data: {
          isManagerOverride: true,
          overrideByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          overrideReason: validated.overrideReason,
          overallOutcome: 'PASSED',
          notes: validated.notes ?? inspection.notes,
        },
        include: {
          items: {
            include: {
              fulfillmentLine: {
                include: { inventoryItem: true },
              },
            },
          },
          inspectorEmployee: { select: { firstName: true, lastName: true } },
          overrideByEmployee: { select: { firstName: true, lastName: true } },
          fulfillment: { select: { fulfillmentNumber: true } },
        },
      });

      // 3. Update fulfillment status to QUALITY_PASSED
      await tx.fulfillment.update({
        where: { id: inspection.fulfillmentId },
        data: { status: 'QUALITY_PASSED' },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: inspection.fulfillmentId,
          previousStatus: inspection.fulfillment.status,
          newStatus: 'QUALITY_PASSED',
          changedByEmployeeId: actorEmployeeId,
          operationType: 'QUALITY_OVERRIDE',
          reason: `Supervisor override: ${validated.overrideReason}`,
        },
        tx
      );

      return this.mapToDto(updatedInspection);
    });
  }

  private mapToDto(inspection: any): QualityInspectionDTO {
    return {
      id: inspection.id.toString(),
      inspectionNumber: inspection.inspectionNumber,
      fulfillmentId: inspection.fulfillmentId.toString(),
      fulfillmentNumber: inspection.fulfillment?.fulfillmentNumber,
      roundNumber: inspection.roundNumber,
      inspectorEmployeeId: inspection.inspectorEmployeeId?.toString() ?? null,
      inspectorEmployeeName: inspection.inspectorEmployee
        ? `${inspection.inspectorEmployee.firstName} ${inspection.inspectorEmployee.lastName}`
        : null,
      overallOutcome: inspection.overallOutcome,
      isManagerOverride: inspection.isManagerOverride,
      overrideByEmployeeId: inspection.overrideByEmployeeId?.toString() ?? null,
      overrideByEmployeeName: inspection.overrideByEmployee
        ? `${inspection.overrideByEmployee.firstName} ${inspection.overrideByEmployee.lastName}`
        : null,
      overrideReason: inspection.overrideReason,
      inspectedAt: inspection.inspectedAt.toISOString(),
      notes: inspection.notes,
      items: (inspection.items ?? []).map((i: any) => ({
        id: i.id.toString(),
        qualityInspectionId: i.qualityInspectionId.toString(),
        fulfillmentLineId: i.fulfillmentLineId.toString(),
        productName: i.fulfillmentLine?.inventoryItem?.inventoryCode ?? '',
        sku: i.fulfillmentLine?.inventoryItem?.inventoryCode ?? '',
        checkedQuantity: Number(i.checkedQuantity),
        passedQuantity: Number(i.passedQuantity),
        failedQuantity: Number(i.failedQuantity),
        failureReasonCode: i.failureReasonCode,
        defectDescription: i.defectDescription,
      })),
    };
  }
}

export const fulfillmentQualityService = new FulfillmentQualityService();
