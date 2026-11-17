/**
 * Stock Count Recount & Discrepancy Investigation Service
 * Feature: 019-stock-count-management (T046)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import {
  RequestRecountSchema,
  ResolveRecountSchema,
  LogVarianceInvestigationSchema,
  type RequestRecountInput,
  type ResolveRecountInput,
  type LogVarianceInvestigationInput,
} from '../schemas/count-recount.schema';
import {
  calculateVarianceQuantity,
  calculateVariancePercentage,
  calculateVarianceValue,
  toCountDecimal,
  formatQty4,
  formatCost4,
} from '../utils/count-math';

export class CountRecountService {
  /**
   * Request a recount for a variance item with independent counter assignment
   */
  async requestRecount(input: RequestRecountInput, requestedByEmployeeId: string) {
    const validated = RequestRecountSchema.parse(input);

    const variance = await prisma.inventoryCountVariance.findUnique({
      where: { id: validated.varianceId },
      include: {
        snapshotItem: true,
      },
    });

    if (!variance) {
      throw new Error(`Variance record not found: ${validated.varianceId}`);
    }

    // Check round 1 counters to enforce independent counting
    const round1Entries = await prisma.inventoryCountEntry.findMany({
      where: {
        snapshotItemId: variance.snapshotItemId,
        roundNumber: 1,
      },
      select: { counterEmployeeId: true },
    });

    const initialCounterIds = new Set(round1Entries.map((e) => e.counterEmployeeId.toString()));
    if (initialCounterIds.has(validated.assigneeEmployeeId)) {
      throw new Error(
        'Segregation of duties violation: Recount must be assigned to an independent counter who did not perform Round 1.'
      );
    }

    return prisma.$transaction(async (tx) => {
      // 1. Create recount request
      const recount = await tx.inventoryCountRecount.create({
        data: {
          countSessionId: validated.countSessionId,
          varianceId: validated.varianceId,
          roundNumber: validated.roundNumber,
          assigneeEmployeeId: BigInt(validated.assigneeEmployeeId),
          requestedByEmployeeId: BigInt(requestedByEmployeeId),
          recountReason: validated.recountReason,
          isBlindRecount: validated.isBlindRecount,
          status: 'REQUESTED',
        },
      });

      // 2. Update variance status
      await tx.inventoryCountVariance.update({
        where: { id: validated.varianceId },
        data: {
          requiresRecount: true,
          recountStatus: 'REQUESTED',
        },
      });

      // 3. Create count assignment for the independent counter
      await tx.inventoryCountAssignment.create({
        data: {
          countSessionId: validated.countSessionId,
          assigneeEmployeeId: BigInt(validated.assigneeEmployeeId),
          locationId: variance.locationId,
          assignedByEmployeeId: BigInt(requestedByEmployeeId),
          notes: `Recount Round ${validated.roundNumber}: ${validated.recountReason}`,
          status: 'PENDING',
        },
      });

      return recount;
    });
  }

  /**
   * Record recount physical count entry without mutating previous round entries
   */
  async recordRecountEntry(
    params: {
      countSessionId: string;
      varianceId: string;
      physicalQuantity: number | string;
      counterEmployeeId: string;
      roundNumber: number;
      notes?: string;
    },
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;

    const variance = await client.inventoryCountVariance.findUnique({
      where: { id: params.varianceId },
    });

    if (!variance) {
      throw new Error(`Variance record not found: ${params.varianceId}`);
    }

    const entry = await client.inventoryCountEntry.create({
      data: {
        countSessionId: params.countSessionId,
        snapshotItemId: variance.snapshotItemId,
        inventoryItemId: variance.inventoryItemId,
        locationId: variance.locationId,
        batchId: variance.batchId,
        roundNumber: params.roundNumber,
        physicalQuantity: formatQty4(params.physicalQuantity),
        counterEmployeeId: BigInt(params.counterEmployeeId),
        notes: params.notes,
      },
    });

    // Update recount status to COMPLETED
    await client.inventoryCountRecount.updateMany({
      where: {
        varianceId: params.varianceId,
        roundNumber: params.roundNumber,
      },
      data: {
        status: 'COMPLETED',
      },
    });

    return entry;
  }

  /**
   * Resolve recount by accepting a selected round's count and updating variance figures
   */
  async resolveRecount(input: ResolveRecountInput, resolverEmployeeId: string) {
    const validated = ResolveRecountSchema.parse(input);

    const recount = await prisma.inventoryCountRecount.findUnique({
      where: { id: validated.recountId },
      include: {
        variance: true,
      },
    });

    if (!recount) {
      throw new Error(`Recount not found: ${validated.recountId}`);
    }

    // Find the count entry for the selected round
    const selectedEntry = await prisma.inventoryCountEntry.findFirst({
      where: {
        snapshotItemId: recount.variance.snapshotItemId,
        roundNumber: validated.selectedRound,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!selectedEntry) {
      throw new Error(
        `No count entry found for Round ${validated.selectedRound} to resolve recount.`
      );
    }

    const expectedQty = formatQty4(recount.variance.expectedQuantity);
    const finalCountedQty = formatQty4(selectedEntry.physicalQuantity);
    const newVarianceQty = calculateVarianceQuantity(finalCountedQty, expectedQty);
    const newVariancePct = calculateVariancePercentage(newVarianceQty, expectedQty);
    const newVarianceVal = calculateVarianceValue(
      newVarianceQty,
      formatCost4(recount.variance.unitCost)
    );

    return prisma.$transaction(async (tx) => {
      const now = new Date();

      // 1. Mark recount as RESOLVED
      const updatedRecount = await tx.inventoryCountRecount.update({
        where: { id: validated.recountId },
        data: {
          status: 'RESOLVED',
          resolvedAt: now,
          notes: validated.resolutionReason,
        },
      });

      // 2. Update variance figures
      const updatedVariance = await tx.inventoryCountVariance.update({
        where: { id: recount.varianceId },
        data: {
          recountStatus: 'RESOLVED',
          finalCountedQuantity: finalCountedQty,
          varianceQuantity: newVarianceQty,
          variancePercentage: newVariancePct,
          varianceValue: newVarianceVal,
          resolutionReason: `Round ${validated.selectedRound} accepted: ${validated.resolutionReason}`,
        },
      });

      return { recount: updatedRecount, variance: updatedVariance };
    });
  }

  /**
   * Log root cause investigation findings for a variance
   */
  async logInvestigation(input: LogVarianceInvestigationInput, investigatorEmployeeId: string) {
    const validated = LogVarianceInvestigationSchema.parse(input);

    return prisma.inventoryCountVariance.update({
      where: { id: validated.varianceId },
      data: {
        investigationStatus: validated.investigationStatus,
        investigationNotes: validated.investigationNotes,
        investigatorId: BigInt(investigatorEmployeeId),
        resolutionReason: validated.resolutionReason ?? undefined,
      },
    });
  }

  /**
   * Fetch multi-round side-by-side comparison for a variance
   */
  async getMultiRoundComparison(varianceId: string) {
    const variance = await prisma.inventoryCountVariance.findUnique({
      where: { id: varianceId },
      include: {
        inventoryItem: {
          include: {
            productVariant: {
              include: { product: true },
            },
          },
        },
        location: true,
        batch: true,
        countSession: true,
      },
    });

    if (!variance) {
      throw new Error(`Variance not found: ${varianceId}`);
    }

    const entries = await prisma.inventoryCountEntry.findMany({
      where: { snapshotItemId: variance.snapshotItemId },
      include: {
        counterEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
      },
      orderBy: [{ roundNumber: 'asc' }, { createdAt: 'asc' }],
    });

    const recounts = await prisma.inventoryCountRecount.findMany({
      where: { varianceId },
      include: {
        assigneeEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
        requestedByEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      variance: {
        ...variance,
        inventoryItemId: variance.inventoryItemId.toString(),
        locationId: variance.locationId?.toString() ?? null,
        batchId: variance.batchId?.toString() ?? null,
        investigatorId: variance.investigatorId?.toString() ?? null,
        snapshotQuantity: formatQty4(variance.snapshotQuantity),
        expectedQuantity: formatQty4(variance.expectedQuantity),
        subsequentMovements: formatQty4(variance.subsequentMovements),
        finalCountedQuantity: formatQty4(variance.finalCountedQuantity),
        varianceQuantity: formatQty4(variance.varianceQuantity),
        variancePercentage: variance.variancePercentage.toFixed(2),
        unitCost: formatCost4(variance.unitCost),
        varianceValue: formatCost4(variance.varianceValue),
      },
      entries: entries.map((e) => ({
        ...e,
        inventoryItemId: e.inventoryItemId.toString(),
        locationId: e.locationId?.toString() ?? null,
        batchId: e.batchId?.toString() ?? null,
        counterEmployeeId: e.counterEmployeeId.toString(),
        physicalQuantity: formatQty4(e.physicalQuantity),
        counterName: `${e.counterEmployee.firstName} ${e.counterEmployee.lastName}`.trim(),
      })),
      recounts: recounts.map((r) => ({
        ...r,
        assigneeEmployeeId: r.assigneeEmployeeId.toString(),
        requestedByEmployeeId: r.requestedByEmployeeId?.toString() ?? null,
        assigneeName: `${r.assigneeEmployee.firstName} ${r.assigneeEmployee.lastName}`.trim(),
        requestedByName: r.requestedByEmployee
          ? `${r.requestedByEmployee.firstName} ${r.requestedByEmployee.lastName}`.trim()
          : null,
      })),
    };
  }

  /**
   * List all recounts for a session
   */
  async getRecountsForSession(sessionId: string) {
    const recounts = await prisma.inventoryCountRecount.findMany({
      where: { countSessionId: sessionId },
      include: {
        variance: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: true },
                },
              },
            },
            location: true,
          },
        },
        assigneeEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
        requestedByEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeNumber: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return recounts.map((r) => ({
      id: r.id,
      countSessionId: r.countSessionId,
      varianceId: r.varianceId,
      roundNumber: r.roundNumber,
      recountReason: r.recountReason,
      isBlindRecount: r.isBlindRecount,
      status: r.status,
      resolvedAt: r.resolvedAt,
      notes: r.notes,
      createdAt: r.createdAt,
      assigneeName: `${r.assigneeEmployee.firstName} ${r.assigneeEmployee.lastName}`.trim(),
      requestedByName: r.requestedByEmployee
        ? `${r.requestedByEmployee.firstName} ${r.requestedByEmployee.lastName}`.trim()
        : null,
      itemCode: r.variance.inventoryItem.inventoryCode,
      productName: r.variance.inventoryItem.productVariant.product.name,
      variantName: r.variance.inventoryItem.productVariant.variantName,
      locationName: r.variance.location?.name ?? null,
      varianceQuantity: r.variance.varianceQuantity.toString(),
      varianceValue: r.variance.varianceValue.toString(),
    }));
  }
}

export const countRecountService = new CountRecountService();
