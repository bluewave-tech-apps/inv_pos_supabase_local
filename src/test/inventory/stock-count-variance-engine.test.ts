/**
 * Vitest Tests: Cutoff-Aware Snapshot & Expected Quantity Reconciliation Engine (US4)
 * Feature: 019-stock-count-management (T038)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import { countSnapshotService } from '@/modules/stock-count/services/count-snapshot.service';
import { countVarianceEngineService } from '@/modules/stock-count/services/count-variance-engine.service';
import {
  calculateExpectedQuantity,
  calculateVarianceQuantity,
  calculateVariancePercentage,
  calculateVarianceValue,
  shouldTriggerRecount,
} from '@/modules/stock-count/utils/count-math';

describe('Cutoff-Aware Snapshot & Variance Reconciliation Engine (US4)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let inventoryItemId: bigint;
  let sessionId: string;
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

    const employee = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
      orderBy: { id: 'asc' },
    });
    employeeId = employee.id;

    const item = await prisma.inventoryItem.findFirstOrThrow({
      where: { companyId, status: 'ACTIVE' },
    });
    inventoryItemId = item.id;

    // Clean up stale sessions on this warehouse
    await prisma.inventoryCountSession.deleteMany({
      where: { warehouseId },
    });

    const session = await countSessionService.createSession(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        name: 'Variance Engine Test Session',
        countType: 'FULL_PHYSICAL',
        isBlindCount: true,
      },
      employeeId.toString()
    );
    sessionId = session.id;
    createdSessionIds.push(sessionId);
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  describe('Cutoff Math Helpers', () => {
    it('should calculate expected quantity accurately: Expected = Snapshot + Net Movements', () => {
      // Snapshot: 100, Net movement: +10 (Receipt 20 - Sales 10)
      const expected = calculateExpectedQuantity('100.0000', '10.0000');
      expect(expected).toBe('110.0000');
    });

    it('should calculate variance quantity: Variance = Physical - Expected', () => {
      // Physical: 108, Expected: 110 -> Variance = -2 (shortage)
      const variance = calculateVarianceQuantity('108.0000', '110.0000');
      expect(variance).toBe('-2.0000');

      // Physical: 115, Expected: 110 -> Variance = +5 (surplus)
      const surplus = calculateVarianceQuantity('115.0000', '110.0000');
      expect(surplus).toBe('5.0000');
    });

    it('should calculate variance percentage and valuation accurately', () => {
      const pct = calculateVariancePercentage('-2.0000', '110.0000');
      expect(pct).toBe('1.82');

      const val = calculateVarianceValue('-2.0000', '25.5000');
      expect(val).toBe('-51.0000');
    });

    it('should evaluate recount thresholds correctly', () => {
      // Variance percentage 1.82% under threshold 5% -> no recount
      expect(
        shouldTriggerRecount({
          varianceQuantity: '-2.0000',
          variancePercentage: '1.82',
          varianceValue: '-51.0000',
          thresholdPct: '5.00',
        })
      ).toBe(false);

      // Variance percentage 12% over threshold 10% -> recount required
      expect(
        shouldTriggerRecount({
          varianceQuantity: '-15.0000',
          variancePercentage: '12.00',
          varianceValue: '-300.0000',
          thresholdPct: '10.00',
        })
      ).toBe(true);
    });
  });

  describe('Snapshot Capture & Ledger Replay', () => {
    it('should capture baseline snapshot of warehouse stock balances', async () => {
      // Release session
      await countSessionService.transitionStatus(
        {
          sessionId,
          targetStatus: 'RELEASED',
          reason: 'Capture baseline snapshot',
        },
        employeeId.toString()
      );

      const snapshots = await countSnapshotService.captureBaselineSnapshot(sessionId);
      expect(Array.isArray(snapshots)).toBe(true);

      const sessionAfter = await countSessionService.getSessionById(sessionId);
      expect(sessionAfter?.startedAt).toBeDefined();
    });

    it('should evaluate session variances dynamically incorporate count entries', async () => {
      // Seed a snapshot item if empty
      const existingSnaps = await prisma.inventoryCountSnapshotItem.findMany({
        where: { countSessionId: sessionId },
      });

      let testSnapId: string;
      if (existingSnaps.length === 0) {
        const snap = await prisma.inventoryCountSnapshotItem.create({
          data: {
            countSessionId: sessionId,
            inventoryItemId,
            warehouseId,
            stockStatus: 'AVAILABLE',
            snapshotQuantity: 100.0,
            unitCost: 20.0,
            valuationValue: 2000.0,
          },
        });
        testSnapId = snap.id;
      } else {
        testSnapId = existingSnaps[0].id;
        await prisma.inventoryCountSnapshotItem.update({
          where: { id: testSnapId },
          data: {
            snapshotQuantity: 100.0,
            unitCost: 20.0,
            valuationValue: 2000.0,
          },
        });
      }

      // Counter counts 95 units
      await prisma.inventoryCountEntry.create({
        data: {
          countSessionId: sessionId,
          snapshotItemId: testSnapId,
          inventoryItemId,
          roundNumber: 1,
          physicalQuantity: 95.0,
          counterEmployeeId: employeeId,
        },
      });

      // Run variance evaluation
      const variances = await countVarianceEngineService.evaluateVariancesForSession(sessionId);
      expect(variances.length).toBeGreaterThanOrEqual(1);

      const evaluated = variances.find((v) => v.snapshotItemId === testSnapId);
      expect(evaluated).toBeDefined();
      expect(evaluated?.finalCountedQuantity).toBe('95.0000');
      expect(evaluated?.varianceQuantity).toBe('-5.0000'); // Shortage of 5
      expect(evaluated?.varianceValue).toBe('-100.0000');
    });
  });
});
