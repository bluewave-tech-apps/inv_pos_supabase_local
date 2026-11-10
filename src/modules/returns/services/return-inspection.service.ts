/**
 * Product Return Inspection & Multi-Disposition Routing Service
 * Feature: 010-transactions-management (US4: T036)
 */

import { prisma } from '@/lib/db/prisma';
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service';
import {
  RecordReturnInspectionRequestSchema,
  type RecordReturnInspectionRequest,
  type ReturnCondition,
  type ReturnDisposition,
} from '../schemas/returns.schema';

export class ReturnInspectionService {
  /**
   * Validate condition and disposition compatibility so damaged/defective/expired items
   * can NEVER be routed to RESTOCK_SELLABLE (`AVAILABLE` stock).
   */
  validateConditionDisposition(
    condition: ReturnCondition,
    disposition: ReturnDisposition
  ): void {
    if (condition !== 'GOOD' && disposition === 'RESTOCK_SELLABLE') {
      throw new Error(
        `Invalid return disposition: item with condition '${condition}' cannot be routed to 'RESTOCK_SELLABLE' (AVAILABLE sellable inventory).`
      );
    }
  }

  /**
   * Resolve physical StockStatus in `stock_balances` for a given condition and disposition
   */
  resolveStockStatus(condition: ReturnCondition, disposition: ReturnDisposition) {
    this.validateConditionDisposition(condition, disposition);
    return transactionPostingEngine.resolveReturnStockStatus(condition, disposition);
  }

  /**
   * Record a formal physical inspection on a SalesReturnLine and update its condition/disposition
   */
  async recordInspection(
    input: RecordReturnInspectionRequest,
    actorEmployeeId?: string
  ) {
    const validated = RecordReturnInspectionRequestSchema.parse(input);
    this.validateConditionDisposition(
      validated.condition,
      validated.recommendedDisposition
    );

    const salesReturnId = BigInt(validated.salesReturnId);
    const salesReturnLineId = BigInt(validated.salesReturnLineId);

    return await prisma.$transaction(async (tx) => {
      const returnHeader = await tx.salesReturn.findUnique({
        where: { id: salesReturnId },
      });
      if (!returnHeader) {
        throw new Error(`Sales Return #${validated.salesReturnId} not found.`);
      }
      if (returnHeader.status === 'POSTED') {
        throw new Error(
          `Cannot modify inspection on already POSTED Sales Return ${returnHeader.returnNumber}.`
        );
      }

      const inspectorIdStr = validated.inspectorEmployeeId || actorEmployeeId;
      const inspectorEmpId = inspectorIdStr
        ? BigInt(inspectorIdStr)
        : returnHeader.createdByEmployeeId;

      const inspection = await tx.salesReturnInspection.create({
        data: {
          salesReturnId,
          salesReturnLineId,
          inspectorEmployeeId: inspectorEmpId,
          condition: validated.condition,
          recommendedDisposition: validated.recommendedDisposition,
          notes: validated.notes ?? null,
        },
      });

      const updatedLine = await tx.salesReturnLine.update({
        where: { id: salesReturnLineId },
        data: {
          condition: validated.condition,
          disposition: validated.recommendedDisposition,
          ...(validated.destinationWarehouseId
            ? { destinationWarehouseId: BigInt(validated.destinationWarehouseId) }
            : {}),
        },
      });

      return {
        inspectionId: inspection.id.toString(),
        salesReturnLineId: updatedLine.id.toString(),
        condition: updatedLine.condition,
        disposition: updatedLine.disposition,
        targetStockStatus: this.resolveStockStatus(
          updatedLine.condition,
          updatedLine.disposition
        ),
        inspectionDate: inspection.inspectionDate.toISOString(),
      };
    });
  }
}

export const returnInspectionService = new ReturnInspectionService();

