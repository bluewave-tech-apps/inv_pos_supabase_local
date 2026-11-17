/**
 * Vitest Tests: Stock Accuracy (IRA), Shrinkage & Operational Lock Reporting (US8)
 * Feature: 019-stock-count-management (T064)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countReportsService } from '@/modules/stock-count/services/count-reports.service';

describe('Stock Accuracy (IRA), Shrinkage & Operational Lock Reporting (US8)', () => {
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

    const items = await prisma.inventoryItem.findMany({
      where: { companyId, status: 'ACTIVE' },
      take: 4,
    });

    if (items.length < 4) {
      throw new Error(`Test requires at least 4 items, found ${items.length}`);
    }

    // Create a POSTED session for reporting tests
    const session = await prisma.inventoryCountSession.create({
      data: {
        companyId,
        warehouseId,
        sessionNumber: `CNT-REP-${Date.now()}`,
        name: 'Reports Verification Test Session',
        countType: 'FULL_PHYSICAL',
        status: 'POSTED',
        isBlindCount: true,
        completedAt: new Date(),
        startedAt: new Date(),
        snapshotCapturedAt: new Date(),
      },
    });
    sessionId = session.id;
    createdSessionIds.push(sessionId);

    // Create 4 snapshot items: 3 matching lines, 1 shortage line
    const snap1 = await prisma.inventoryCountSnapshotItem.create({
      data: {
        countSessionId: sessionId,
        inventoryItemId: items[0].id,
        warehouseId,
        snapshotQuantity: 50.0,
        unitCost: 10.0,
        valuationValue: 500.0,
      },
    });

    const snap2 = await prisma.inventoryCountSnapshotItem.create({
      data: {
        countSessionId: sessionId,
        inventoryItemId: items[1].id,
        warehouseId,
        snapshotQuantity: 30.0,
        unitCost: 20.0,
        valuationValue: 600.0,
      },
    });

    const snap3 = await prisma.inventoryCountSnapshotItem.create({
      data: {
        countSessionId: sessionId,
        inventoryItemId: items[2].id,
        warehouseId,
        snapshotQuantity: 20.0,
        unitCost: 15.0,
        valuationValue: 300.0,
      },
    });

    const snap4 = await prisma.inventoryCountSnapshotItem.create({
      data: {
        countSessionId: sessionId,
        inventoryItemId: items[3].id,
        warehouseId,
        snapshotQuantity: 100.0,
        unitCost: 25.0,
        valuationValue: 2500.0,
      },
    });

    // Variances: 3 matching (0 variance), 1 shortage (-10 variance, -250 value)
    await prisma.inventoryCountVariance.createMany({
      data: [
        {
          countSessionId: sessionId,
          snapshotItemId: snap1.id,
          inventoryItemId: items[0].id,
          snapshotQuantity: 50.0,
          expectedQuantity: 50.0,
          finalCountedQuantity: 50.0,
          varianceQuantity: 0.0,
          variancePercentage: 0.0,
          unitCost: 10.0,
          varianceValue: 0.0,
          isApproved: true,
        },
        {
          countSessionId: sessionId,
          snapshotItemId: snap2.id,
          inventoryItemId: items[1].id,
          snapshotQuantity: 30.0,
          expectedQuantity: 30.0,
          finalCountedQuantity: 30.0,
          varianceQuantity: 0.0,
          variancePercentage: 0.0,
          unitCost: 20.0,
          varianceValue: 0.0,
          isApproved: true,
        },
        {
          countSessionId: sessionId,
          snapshotItemId: snap3.id,
          inventoryItemId: items[2].id,
          snapshotQuantity: 20.0,
          expectedQuantity: 20.0,
          finalCountedQuantity: 20.0,
          varianceQuantity: 0.0,
          variancePercentage: 0.0,
          unitCost: 15.0,
          varianceValue: 0.0,
          isApproved: true,
        },
        {
          countSessionId: sessionId,
          snapshotItemId: snap4.id,
          inventoryItemId: items[3].id,
          snapshotQuantity: 100.0,
          expectedQuantity: 100.0,
          finalCountedQuantity: 90.0,
          varianceQuantity: -10.0, // Shortage of 10
          variancePercentage: 10.0,
          unitCost: 25.0,
          varianceValue: -250.0,
          isApproved: true,
        },
      ],
    });

    // Create an operational lock entry
    await prisma.inventoryCountOperationalLock.create({
      data: {
        countSessionId: sessionId,
        companyId,
        warehouseId,
        lockMode: 'SOFT_LOCK',
        status: 'RELEASED',
        activatedAt: new Date(Date.now() - 3600000), // 1 hour ago
        releasedAt: new Date(),
        releaseReason: 'Count finalized',
        isEmergencyRelease: false,
      },
    });

    // Create count entries for employee throughput
    await prisma.inventoryCountEntry.create({
      data: {
        countSessionId: sessionId,
        snapshotItemId: snap1.id,
        inventoryItemId: items[0].id,
        roundNumber: 1,
        physicalQuantity: 50.0,
        counterEmployeeId: employeeId,
      },
    });
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  it('should accurately calculate Inventory Record Accuracy (IRA) = 75% for 3 matches out of 4 lines', async () => {
    const report = await countReportsService.generateAccuracyReport({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });

    expect(report).toBeDefined();
    expect(report.totalLinesCounted).toBe(4);
    expect(report.perfectMatchLines).toBe(3);
    expect(report.discrepancyLinesCount).toBe(1);
    expect(report.overallIra).toBe('75.00'); // 3 / 4 * 100 = 75.00%
    expect(report.totalDiscrepancyValue).toBe('250.0000');
  });

  it('should aggregate shrinkage and loss values ranked by loss amount', async () => {
    const shrinkage = await countReportsService.generateShrinkageReport({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });

    expect(shrinkage).toBeDefined();
    expect(shrinkage.items.length).toBeGreaterThanOrEqual(1);
    expect(shrinkage.totalShrinkageValue).toBe('250.0000');
    expect(shrinkage.items[0].shortageQuantity).toBe('10.0000');
    expect(shrinkage.items[0].totalLossValue).toBe('250.0000');
  });

  it('should aggregate employee count entries and units accurately', async () => {
    const empReport = await countReportsService.generateEmployeePerformanceReport({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });

    expect(empReport.length).toBeGreaterThanOrEqual(1);
    const counter = empReport.find((e) => e.employeeId === employeeId.toString());
    expect(counter).toBeDefined();
    expect(counter?.totalEntries).toBe(1);
    expect(counter?.totalUnitsCounted).toBe('50.0000');
  });

  it('should aggregate POS lock duration metrics and emergency release counts', async () => {
    const lockReport = await countReportsService.generatePosLockImpactReport({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });

    expect(lockReport).toBeDefined();
    expect(lockReport.totalLocksRecorded).toBeGreaterThanOrEqual(1);
    expect(lockReport.averageDurationMinutes).toBeGreaterThanOrEqual(55);
    expect(lockReport.totalEmergencyReleases).toBe(0);
  });

  it('should export report datasets into RFC 4180 compliant CSV', () => {
    const headers = ['Session #', 'Warehouse', 'Accuracy Rate', 'Notes'];
    const rows = [
      ['CNT-001', 'Main Warehouse', '98.50%', 'All good'],
      ['CNT-002', 'Store, Central "A"', '100.00%', 'Clean, verified'],
    ];

    const csv = countReportsService.exportToCsv(headers, rows);
    expect(csv).toContain('Session #,Warehouse,Accuracy Rate,Notes');
    expect(csv).toContain('CNT-001,Main Warehouse,98.50%,All good');
    expect(csv).toContain('"Store, Central ""A"""'); // Escaped quotes and commas
  });
});
