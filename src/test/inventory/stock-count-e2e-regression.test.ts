/**
 * End-to-End Regression Test Suite: Stock Count & Adjacent Subsystems
 * Feature: 019-stock-count-management (T074)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countPlanService } from '@/modules/stock-count/services/count-plan.service';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import { countLockService } from '@/modules/stock-count/services/count-lock.service';
import { countExecutionService } from '@/modules/stock-count/services/count-execution.service';
import { countVarianceEngineService } from '@/modules/stock-count/services/count-variance-engine.service';
import { countRecountService } from '@/modules/stock-count/services/count-recount.service';
import { countApprovalService } from '@/modules/stock-count/services/count-approval.service';
import { countReportsService } from '@/modules/stock-count/services/count-reports.service';
import { formatQty4 } from '@/modules/stock-count/utils/count-math';

describe('Stock Count End-to-End Lifecycle & Regression Suite (T074)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let counterAId: bigint;
  let counterBId: bigint;
  let managerId: bigint;
  let inventoryItemId: bigint;
  let planId: string;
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
      throw new Error('Test requires at least 3 active employees');
    }

    counterAId = employees[0].id;
    counterBId = employees[1].id;
    managerId = employees[2].id;

    const item = await prisma.inventoryItem.findFirstOrThrow({
      where: { companyId, status: 'ACTIVE' },
    });
    inventoryItemId = item.id;

    // Seed stock balance with 100 units
    const existingBal = await prisma.stockBalance.findFirst({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
        locationId: null,
        batchId: null,
        stockStatus: 'AVAILABLE',
      },
    });

    if (existingBal) {
      await prisma.stockBalance.update({
        where: { id: existingBal.id },
        data: { quantityOnHand: 100.0 },
      });
    } else {
      await prisma.stockBalance.create({
        data: {
          companyId,
          inventoryItemId,
          warehouseId,
          stockStatus: 'AVAILABLE',
          quantityOnHand: 100.0,
        },
      });
    }

    // Clean up stale sessions on this warehouse
    await prisma.inventoryCountSession.deleteMany({
      where: { warehouseId },
    });
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }

    if (planId) {
      await prisma.inventoryCountPlan.deleteMany({
        where: { id: planId },
      });
    }
  });

  it('Step 1: Create Count Plan and Session in DRAFT state', async () => {
    const plan = await countPlanService.createPlan(
      {
        companyId: companyId.toString(),
        name: 'E2E Full Inventory Audit Plan',
        countType: 'FULL_PHYSICAL',
        defaultLockMode: 'HARD_FREEZE',
        isBlindCount: true,
        varianceThresholdQty: '5.0000',
        varianceThresholdPct: '5.00',
        recountThresholdPct: '5.00',
        scopes: [{ scopeType: 'WAREHOUSE', warehouseId: warehouseId.toString() }],
      },
      managerId.toString()
    );
    planId = plan.id;
    expect(plan.id).toBeDefined();

    const session = await countSessionService.createSession(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        planId: plan.id,
        name: 'E2E Annual Physical Count Session',
        countType: 'FULL_PHYSICAL',
        lockMode: 'HARD_FREEZE',
        isBlindCount: true,
      },
      managerId.toString()
    );
    sessionId = session.id;
    createdSessionIds.push(sessionId);

    expect(session.status).toBe('DRAFT');
  });

  it('Step 2: Release Session -> Activates Operational HARD_FREEZE and captures baseline snapshot', async () => {
    await countSessionService.transitionStatus(
      {
        sessionId,
        targetStatus: 'RELEASED',
        reason: 'Launch annual physical count',
      },
      managerId.toString()
    );

    // Verify operational lock is active
    const lock = await countLockService.evaluateLock({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      inventoryItemId: inventoryItemId.toString(),
    });

    expect(lock.isLocked).toBe(true);
    expect(lock.actionPermitted).toBe(false); // HARD_FREEZE blocks completely

    // Verify baseline snapshot item exists
    const snapshots = await prisma.inventoryCountSnapshotItem.findMany({
      where: { countSessionId: sessionId },
    });
    expect(snapshots.length).toBeGreaterThanOrEqual(1);
    const snap = snapshots.find((s) => s.inventoryItemId === inventoryItemId) || snapshots[0];
    snapshotItemId = snap.id;
    inventoryItemId = snap.inventoryItemId;
  });

  it('Step 3: Blind Count Execution -> Counter A counts 80 units (-20 shortage) without visibility of expected balance', async () => {
    // Counter retrieves sheet -> expectedQuantity must be strictly undefined
    const tasks = await countExecutionService.getTasksForSession({
      sessionId,
      counterEmployeeId: counterAId.toString(),
      isSupervisor: false,
    });
    const task = tasks.find((t) => t.id === snapshotItemId);
    expect((task as any)?.expectedQuantity).toBeUndefined();

    // Counter A enters physical count of 80
    const entry = await countExecutionService.submitEntry(
      {
        sessionId,
        snapshotItemId,
        inventoryItemId: inventoryItemId.toString(),
        roundNumber: 1,
        physicalQuantity: '80.0000',
        notes: 'Round 1 Initial Count',
      },
      counterAId.toString()
    );

    expect(entry.roundNumber).toBe(1);
    expect(formatQty4(entry.physicalQuantity)).toBe('80.0000');
  });

  it('Step 4: Variance Reconciliation -> Evaluates shortage of -20 units and flags for recount', async () => {
    // Ensure session snapshot has unit cost for valuation
    await prisma.inventoryCountSnapshotItem.update({
      where: { id: snapshotItemId },
      data: { snapshotQuantity: 100.0, unitCost: 15.0, valuationValue: 1500.0 },
    });

    const variances = await countVarianceEngineService.evaluateVariancesForSession(sessionId);
    const variance = variances.find((v) => v.snapshotItemId === snapshotItemId);

    expect(variance).toBeDefined();
    expect(variance?.finalCountedQuantity).toBe('80.0000');
    expect(variance?.varianceQuantity).toBe('-20.0000');
    expect(variance?.requiresRecount).toBe(true);
    varianceId = variance!.id;
  });

  it('Step 5: Segregated Recount -> Rejects Counter A; Counter B counts 98 units for Round 2; supervisor resolves', async () => {
    // Attempting to assign Counter A must fail
    await expect(
      countRecountService.requestRecount(
        {
          varianceId,
          countSessionId: sessionId,
          assigneeEmployeeId: counterAId.toString(),
          recountReason: 'Shortage of 20 units exceeds tolerance',
          isBlindRecount: true,
          roundNumber: 2,
        },
        managerId.toString()
      )
    ).rejects.toThrow(/Segregation of duties violation/i);

    // Assign Counter B
    const recount = await countRecountService.requestRecount(
      {
        varianceId,
        countSessionId: sessionId,
        assigneeEmployeeId: counterBId.toString(),
        recountReason: 'Assigned independent counter for recount',
        isBlindRecount: true,
        roundNumber: 2,
      },
      managerId.toString()
    );

    expect(recount.status).toBe('REQUESTED');

    // Counter B records Round 2 entry: 98 units (only 2 missing)
    await countRecountService.recordRecountEntry({
      countSessionId: sessionId,
      varianceId,
      physicalQuantity: 98.0,
      counterEmployeeId: counterBId.toString(),
      roundNumber: 2,
      notes: 'Found misallocated box on top shelf',
    });

    // Supervisor accepts Round 2
    const resolved = await countRecountService.resolveRecount(
      {
        recountId: recount.id,
        resolutionReason: 'Supervisor confirmed box on top shelf',
        selectedRound: 2,
      },
      managerId.toString()
    );

    expect(resolved.variance.recountStatus).toBe('RESOLVED');
    expect(formatQty4(resolved.variance.finalCountedQuantity)).toBe('98.0000');
    expect(formatQty4(resolved.variance.varianceQuantity)).toBe('-2.0000'); // Final shortage = -2
  });

  it('Step 6: Segregated Approval & Atomic Adjustment Posting -> Counter self-approval rejected; Manager approves & posts', async () => {
    // Submit for approval
    await countApprovalService.submitForApproval(
      { sessionId, notes: 'Recount complete, discrepancies resolved' },
      managerId.toString()
    );

    // Counter A self-approval must fail
    await expect(
      countApprovalService.approveSession(
        { sessionId, notes: 'Attempted counter approval', approvalTier: 1 },
        counterAId.toString()
      )
    ).rejects.toThrow(/Segregation of duties violation/i);

    // Manager approves
    await countApprovalService.approveSession(
      { sessionId, notes: 'Authorized by warehouse manager', approvalTier: 1 },
      managerId.toString()
    );

    // Post adjustments into StockPostingEngine
    const posting = await countApprovalService.postAdjustments(
      {
        sessionId,
        idempotencyKey: `E2E-ADJ-${sessionId}`,
        notes: 'Final E2E count posting',
      },
      managerId.toString()
    );

    expect(posting.success).toBe(true);

    // Verify session status is POSTED
    const postedSession = await prisma.inventoryCountSession.findUnique({
      where: { id: sessionId },
    });
    expect(postedSession?.status).toBe('POSTED');

    // Verify operational lock was completely released
    const lockCheck = await countLockService.evaluateLock({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      inventoryItemId: inventoryItemId.toString(),
    });
    expect(lockCheck.isLocked).toBe(false);
    expect(lockCheck.actionPermitted).toBe(true);

    // Verify stock balance was adjusted by -2 (100 -> 98)
    const finalBal = await prisma.stockBalance.findFirst({
      where: {
        companyId,
        inventoryItemId,
        warehouseId,
        locationId: null,
        batchId: null,
        stockStatus: 'AVAILABLE',
      },
    });
    expect(formatQty4(finalBal?.quantityOnHand)).toBe('98.0000');
  });

  it('Step 7: Reporting -> Verify Accuracy Rate (IRA) and Audit Trail', async () => {
    const report = await countReportsService.generateAccuracyReport({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });

    expect(report).toBeDefined();
    expect(report.totalLinesCounted).toBeGreaterThanOrEqual(1);

    // Verify audit log has complete status transition records
    const auditLogs = await prisma.securityAuditLog.findMany({
      where: {
        targetEntityType: 'STOCK_COUNT_SESSION',
        targetEntityId: sessionId,
      },
    });

    expect(auditLogs.length).toBeGreaterThanOrEqual(2);
  });
});
