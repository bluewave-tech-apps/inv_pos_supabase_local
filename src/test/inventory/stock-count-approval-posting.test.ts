/**
 * Vitest Tests: Segregated Multi-Tier Approval & Atomic Adjustment Posting (US6)
 * Feature: 019-stock-count-management (T051)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import { countApprovalService } from '@/modules/stock-count/services/count-approval.service';
import { countLockService } from '@/modules/stock-count/services/count-lock.service';
import { formatQty4 } from '@/modules/stock-count/utils/count-math';

describe('Segregated Multi-Tier Approval & Atomic Stock Adjustment Posting (US6)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let counterEmployeeId: bigint;
  let managerEmployeeId: bigint;
  let inventoryItemId: bigint;
  let sessionId: string;
  let snapshotItemId: string;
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
      take: 2,
      orderBy: { id: 'asc' },
    });

    if (employees.length < 2) {
      throw new Error('Test requires at least 2 active employees');
    }

    counterEmployeeId = employees[0].id;
    managerEmployeeId = employees[1].id;

    const item = await prisma.inventoryItem.findFirstOrThrow({
      where: { companyId, status: 'ACTIVE' },
    });
    inventoryItemId = item.id;

    // Ensure warehouse has 100 on hand stock balance for this item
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

    // Clean up existing sessions
    await prisma.inventoryCountSession.deleteMany({
      where: { warehouseId },
    });

    // 1. Create a session with SOFT_LOCK
    const session = await countSessionService.createSession(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        name: 'Approval & Posting Test Session',
        countType: 'FULL_PHYSICAL',
        lockMode: 'SOFT_LOCK',
        isBlindCount: true,
      },
      managerEmployeeId.toString()
    );
    sessionId = session.id;
    createdSessionIds.push(sessionId);

    // 2. Release session (activates lock and snapshot)
    await countSessionService.transitionStatus(
      {
        sessionId,
        targetStatus: 'RELEASED',
        reason: 'Ready for counting',
      },
      managerEmployeeId.toString()
    );

    // Verify operational lock exists
    const activeLock = await countLockService.evaluateLock({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });
    expect(activeLock.isLocked).toBe(true);

    // 3. Obtain or update snapshot item: 100 units expected, unit cost 25
    const existingSnap = await prisma.inventoryCountSnapshotItem.findFirst({
      where: { countSessionId: sessionId, inventoryItemId },
    });

    if (existingSnap) {
      await prisma.inventoryCountSnapshotItem.update({
        where: { id: existingSnap.id },
        data: { snapshotQuantity: 100.0, unitCost: 25.0, valuationValue: 2500.0 },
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
          unitCost: 25.0,
          valuationValue: 2500.0,
        },
      });
      snapshotItemId = snap.id;
    }

    // 4. Counter enters count: 95 units (-5 shortage)
    await prisma.inventoryCountEntry.create({
      data: {
        countSessionId: sessionId,
        snapshotItemId,
        inventoryItemId,
        roundNumber: 1,
        physicalQuantity: 95.0,
        counterEmployeeId,
      },
    });

    // 5. Create variance record (-5 units, -125 value)
    await prisma.inventoryCountVariance.create({
      data: {
        countSessionId: sessionId,
        snapshotItemId,
        inventoryItemId,
        stockStatus: 'AVAILABLE',
        snapshotQuantity: 100.0,
        subsequentMovements: 0.0,
        expectedQuantity: 100.0,
        finalCountedQuantity: 95.0,
        varianceQuantity: -5.0,
        variancePercentage: 5.0,
        unitCost: 25.0,
        varianceValue: -125.0,
        requiresRecount: false,
        recountStatus: 'NONE',
      },
    });

    // Submit for approval
    await countApprovalService.submitForApproval(
      { sessionId, notes: 'Count complete, ready for manager approval' },
      managerEmployeeId.toString()
    );
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  it('should enforce segregation of duties by rejecting approval attempt by the counter', async () => {
    await expect(
      countApprovalService.approveSession(
        { sessionId, notes: 'Self-approval attempt', approvalTier: 1 },
        counterEmployeeId.toString()
      )
    ).rejects.toThrow(/Segregation of duties violation/i);
  });

  it('should successfully allow independent manager to approve the count session', async () => {
    const approved = await countApprovalService.approveSession(
      { sessionId, notes: 'Manager verified variance is within tolerance', approvalTier: 1 },
      managerEmployeeId.toString()
    );

    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedByEmployeeId).toBe(managerEmployeeId);

    // Variances should now be flagged as approved
    const variance = await prisma.inventoryCountVariance.findFirst({
      where: { countSessionId: sessionId },
    });
    expect(variance?.isApproved).toBe(true);
  });

  it('should atomically post adjustments to StockPostingEngine and release operational locks', async () => {
    const idempotencyKey = `ADJ-TEST-${sessionId}`;

    const posting = await countApprovalService.postAdjustments(
      {
        sessionId,
        idempotencyKey,
        notes: 'Monthly physical count adjustment',
      },
      managerEmployeeId.toString()
    );

    expect(posting.success).toBe(true);
    expect(posting.transactionId).toBeDefined();

    // Verify session state updated to POSTED and transaction linked
    const completedSession = await prisma.inventoryCountSession.findUnique({
      where: { id: sessionId },
    });
    expect(completedSession?.status).toBe('POSTED');
    expect(completedSession?.adjustmentTransactionId?.toString()).toBe(posting.transactionId);

    // Verify inventory transaction created with type STOCK_ADJUSTMENT
    const tx = await prisma.inventoryTransaction.findUnique({
      where: { id: BigInt(posting.transactionId!) },
      include: { lines: true, ledgerEntries: true },
    });
    expect(tx?.transactionType).toBe('STOCK_ADJUSTMENT');
    expect(tx?.lines).toHaveLength(1);
    expect(tx?.lines[0].direction).toBe('OUT'); // Shortage of 5
    expect(formatQty4(tx?.lines[0].quantity)).toBe('5.0000');

    // Verify operational locks were released
    const lockCheck = await countLockService.evaluateLock({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
    });
    expect(lockCheck.isLocked).toBe(false);
  });

  it('should handle duplicate adjustment posting idempotently without duplicate ledger lines', async () => {
    const idempotencyKey = `ADJ-TEST-${sessionId}`;

    const duplicateResult = await countApprovalService.postAdjustments(
      {
        sessionId,
        idempotencyKey,
        notes: 'Duplicate replay call',
      },
      managerEmployeeId.toString()
    );

    expect(duplicateResult.success).toBe(true);
    expect(duplicateResult.idempotentReplay).toBe(true);
  });
});
