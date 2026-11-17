/**
 * Vitest Tests: Discrepancy Investigation, Recounts & Multi-Round Comparisons (US5)
 * Feature: 019-stock-count-management (T044)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import { countRecountService } from '@/modules/stock-count/services/count-recount.service';
import { formatQty4, formatCost4 } from '@/modules/stock-count/utils/count-math';

describe('Discrepancy Investigation, Recounts & Multi-Round Comparisons (US5)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let counterAId: bigint;
  let counterBId: bigint;
  let supervisorId: bigint;
  let inventoryItemId: bigint;
  let sessionId: string;
  let snapshotItemId: string;
  let varianceId: string;
  const createdSessionIds: string[] = [];

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    companyId = company.id;

    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: { branch: { companyId } },
      orderBy: { id: 'asc' },
    });
    warehouseId = warehouse.id;

    const employees = await prisma.employee.findMany({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
      take: 3,
      orderBy: { id: 'asc' },
    });

    if (employees.length < 3) {
      throw new Error('Test requires at least 3 active employees for segregation tests');
    }

    counterAId = employees[0].id;
    counterBId = employees[1].id;
    supervisorId = employees[2].id;

    const item = await prisma.inventoryItem.findFirstOrThrow({
      where: { companyId, status: 'ACTIVE' },
    });
    inventoryItemId = item.id;

    // Clean up existing sessions for this warehouse
    await prisma.inventoryCountSession.deleteMany({
      where: { warehouseId },
    });

    // Create session
    const session = await countSessionService.createSession(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        name: 'Recount Test Session',
        countType: 'FULL_PHYSICAL',
        isBlindCount: true,
      },
      supervisorId.toString()
    );
    sessionId = session.id;
    createdSessionIds.push(sessionId);

    // Release session
    await countSessionService.transitionStatus(
      {
        sessionId,
        targetStatus: 'RELEASED',
        reason: 'Ready for recount testing',
      },
      supervisorId.toString()
    );

    // Obtain or update snapshot item (100 units expected, unit cost 10)
    const existingSnap = await prisma.inventoryCountSnapshotItem.findFirst({
      where: { countSessionId: sessionId, inventoryItemId },
    });

    if (existingSnap) {
      await prisma.inventoryCountSnapshotItem.update({
        where: { id: existingSnap.id },
        data: { snapshotQuantity: 100.0, unitCost: 10.0, valuationValue: 1000.0 },
      });
      snapshotItemId = existingSnap.id;
    } else {
      const snap = await prisma.inventoryCountSnapshotItem.create({
        data: {
          countSessionId: sessionId,
          inventoryItemId,
          warehouseId,
          stockStatus: 'AVAILABLE',
          snapshotQuantity: 100.0,
          unitCost: 10.0,
          valuationValue: 1000.0,
        },
      });
      snapshotItemId = snap.id;
    }

    // Counter A counts Round 1: 70 units (-30 variance)
    await prisma.inventoryCountEntry.create({
      data: {
        countSessionId: sessionId,
        snapshotItemId,
        inventoryItemId,
        roundNumber: 1,
        physicalQuantity: 70.0,
        counterEmployeeId: counterAId,
        notes: 'Round 1 Initial Count',
      },
    });

    // Create variance record
    const variance = await prisma.inventoryCountVariance.create({
      data: {
        countSessionId: sessionId,
        snapshotItemId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
        snapshotQuantity: 100.0,
        subsequentMovements: 0.0,
        expectedQuantity: 100.0,
        finalCountedQuantity: 70.0,
        varianceQuantity: -30.0,
        variancePercentage: 30.0,
        unitCost: 10.0,
        varianceValue: -300.0,
        requiresRecount: true,
        recountStatus: 'NONE',
      },
    });
    varianceId = variance.id;
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  it('should enforce segregation of duties by rejecting assigning Counter A (original counter) for Round 2', async () => {
    await expect(
      countRecountService.requestRecount(
        {
          varianceId,
          countSessionId: sessionId,
          assigneeEmployeeId: counterAId.toString(), // Same as Round 1!
          recountReason: 'Variance exceeds threshold',
          isBlindRecount: true,
          roundNumber: 2,
        },
        supervisorId.toString()
      )
    ).rejects.toThrow(/Segregation of duties violation/i);
  });

  it('should successfully assign independent Counter B for Round 2 recount', async () => {
    const recount = await countRecountService.requestRecount(
      {
        varianceId,
        countSessionId: sessionId,
        assigneeEmployeeId: counterBId.toString(),
        recountReason: 'Variance exceeds threshold - Requesting independent count',
        isBlindRecount: true,
        roundNumber: 2,
      },
      supervisorId.toString()
    );

    expect(recount).toBeDefined();
    expect(recount.status).toBe('REQUESTED');
    expect(recount.roundNumber).toBe(2);
    expect(recount.assigneeEmployeeId).toBe(counterBId);

    // Verify variance status updated
    const variance = await prisma.inventoryCountVariance.findUnique({
      where: { id: varianceId },
    });
    expect(variance?.recountStatus).toBe('REQUESTED');
    expect(variance?.requiresRecount).toBe(true);
  });

  it('should record Round 2 physical entry without mutating Round 1 entry', async () => {
    // Counter B counts 98 units for Round 2
    const entry2 = await countRecountService.recordRecountEntry({
      countSessionId: sessionId,
      varianceId,
      physicalQuantity: 98.0,
      counterEmployeeId: counterBId.toString(),
      roundNumber: 2,
      notes: 'Found missing box behind pallet rack 4',
    });

    expect(entry2.roundNumber).toBe(2);
    expect(formatQty4(entry2.physicalQuantity)).toBe('98.0000');

    // Verify Round 1 entry is strictly untouched
    const round1Entry = await prisma.inventoryCountEntry.findFirst({
      where: {
        snapshotItemId,
        roundNumber: 1,
      },
    });
    expect(round1Entry).toBeDefined();
    expect(formatQty4(round1Entry?.physicalQuantity)).toBe('70.0000');
    expect(round1Entry?.counterEmployeeId).toBe(counterAId);

    // Recount should now be COMPLETED
    const recount = await prisma.inventoryCountRecount.findFirst({
      where: { varianceId, roundNumber: 2 },
    });
    expect(recount?.status).toBe('COMPLETED');
  });

  it('should provide complete side-by-side multi-round comparison', async () => {
    const comparison = await countRecountService.getMultiRoundComparison(varianceId);

    expect(comparison.entries).toHaveLength(2);
    expect(comparison.entries.find((e) => e.roundNumber === 1)?.physicalQuantity).toBe('70.0000');
    expect(comparison.entries.find((e) => e.roundNumber === 2)?.physicalQuantity).toBe('98.0000');
    expect(comparison.recounts).toHaveLength(1);
    expect(comparison.recounts[0].status).toBe('COMPLETED');
  });

  it('should resolve recount by accepting Round 2 and recomputing variance figures', async () => {
    const recount = await prisma.inventoryCountRecount.findFirstOrThrow({
      where: { varianceId, roundNumber: 2 },
    });

    const result = await countRecountService.resolveRecount(
      {
        recountId: recount.id,
        resolutionReason: 'Supervisor verified second box in rack 4',
        selectedRound: 2,
      },
      supervisorId.toString()
    );

    expect(result.recount.status).toBe('RESOLVED');
    expect(result.variance.recountStatus).toBe('RESOLVED');
    expect(formatQty4(result.variance.finalCountedQuantity)).toBe('98.0000');
    expect(formatQty4(result.variance.varianceQuantity)).toBe('-2.0000'); // Shortage of only 2 now
    expect(formatCost4(result.variance.varianceValue)).toBe('-20.0000');
  });

  it('should log root cause investigation findings', async () => {
    const updated = await countRecountService.logInvestigation(
      {
        varianceId,
        investigationStatus: 'RESOLVED_NORMAL',
        investigationNotes: 'Box was misplaced temporarily during morning replenishment; 2 missing units damaged.',
        resolutionReason: 'Damaged 2 units written off',
      },
      supervisorId.toString()
    );

    expect(updated.investigationStatus).toBe('RESOLVED_NORMAL');
    expect(updated.investigationNotes).toContain('misplaced temporarily');
    expect(updated.investigatorId).toBe(supervisorId);
  });
});
