/**
 * Vitest Tests: Blind Count Security & Mobile Barcode Execution (US3)
 * Feature: 019-stock-count-management (T029)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import { countExecutionService } from '@/modules/stock-count/services/count-execution.service';

describe('Blind Count Backend Security & Execution (US3)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let inventoryItemId: bigint;
  let productSku: string;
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
      include: { productVariant: true },
    });
    inventoryItemId = item.id;
    productSku = item.productVariant.sku;

    // Clean up stale sessions on this warehouse
    await prisma.inventoryCountSession.deleteMany({
      where: { warehouseId },
    });

    // Create and release a blind count session
    const session = await countSessionService.createSession(
      {
        companyId: companyId.toString(),
        warehouseId: warehouseId.toString(),
        name: 'Blind Count Security Test Session',
        countType: 'FULL_PHYSICAL',
        isBlindCount: true,
      },
      employeeId.toString()
    );
    sessionId = session.id;
    createdSessionIds.push(sessionId);

    // Create a snapshot item manually for testing task projection
    await prisma.inventoryCountSnapshotItem.create({
      data: {
        countSessionId: sessionId,
        inventoryItemId,
        warehouseId,
        stockStatus: 'AVAILABLE',
        snapshotQuantity: 100.0,
        unitCost: 15.5,
        valuationValue: 1550.0,
      },
    });

    await countSessionService.transitionStatus(
      {
        sessionId,
        targetStatus: 'RELEASED',
        reason: 'Release for blind count test',
      },
      employeeId.toString()
    );
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
  });

  describe('Server-Level Blind Count Projection Security', () => {
    it('should strictly strip expected quantities from API response for standard floor counters', async () => {
      const counterTasks = await countExecutionService.getTasksForSession({
        sessionId,
        hasSupervisorPrivileges: false, // Standard counter
      });

      expect(counterTasks.length).toBeGreaterThanOrEqual(1);
      const task = counterTasks[0] as any;

      // Verify essential task fields exist
      expect(task.inventoryItemId).toBe(inventoryItemId.toString());
      expect(task.sku).toBeDefined();
      expect(task.productName).toBeDefined();

      // STRICT BLIND SECURITY ASSERTIONS: Sensitive figures must be undefined
      expect(task.expectedQuantity).toBeUndefined();
      expect(task.systemQuantityOnHand).toBeUndefined();
      expect(task.quantityReserved).toBeUndefined();
      expect(task.varianceQuantity).toBeUndefined();
      expect(task.varianceValue).toBeUndefined();
    });

    it('should expose expected quantities and system balances to supervisors and auditors only', async () => {
      const supervisorTasks = await countExecutionService.getTasksForSession({
        sessionId,
        hasSupervisorPrivileges: true, // Supervisor
      });

      expect(supervisorTasks.length).toBeGreaterThanOrEqual(1);
      const task = supervisorTasks[0] as any;

      // Privileged supervisor fields MUST be present
      expect(task.expectedQuantity).toBeDefined();
      expect(task.systemQuantityOnHand).toBe('100.0000');
      expect(task.quantityReserved).toBe('0.0000');
    });
  });

  describe('Barcode Resolution & Physical Count Entries', () => {
    it('should resolve product barcode and SKU accurately', async () => {
      const result = await countExecutionService.resolveBarcodeTarget({
        barcode: productSku,
        warehouseId: warehouseId.toString(),
        sessionId,
      });

      expect(result.found).toBe(true);
      expect(result.inventoryItemId).toBe(inventoryItemId.toString());
      expect(result.sku).toBe(productSku);
    });

    it('should record immutable physical count entries and increment session counter', async () => {
      const entry = await countExecutionService.submitEntry(
        {
          sessionId,
          inventoryItemId: inventoryItemId.toString(),
          physicalQuantity: '98.0000',
          roundNumber: 1,
          scannedBarcode: productSku,
          deviceInfo: 'Zebra TC57 Handheld',
        },
        employeeId.toString()
      );

      expect(entry.id).toBeDefined();
      expect(entry.physicalQuantity).toBe('98');

      // Verify session counter incremented
      const sessionUpdated = await countSessionService.getSessionById(sessionId);
      expect(sessionUpdated?.totalItemsCounted).toBeGreaterThanOrEqual(1);
      expect(sessionUpdated?.status).toBe('IN_PROGRESS');
    });

    it('should reject count submissions when session is in non-executable state', async () => {
      // Create a draft session (not yet released)
      const nonExecSession = await prisma.inventoryCountSession.create({
        data: {
          companyId,
          warehouseId,
          sessionNumber: `CNT-SESS-TEST-${Date.now()}`,
          name: 'Draft Session Non Executable',
          countType: 'CYCLE',
          status: 'DRAFT',
        },
      });
      createdSessionIds.push(nonExecSession.id);

      await expect(
        countExecutionService.submitEntry(
          {
            sessionId: nonExecSession.id,
            inventoryItemId: inventoryItemId.toString(),
            physicalQuantity: '10.0000',
          },
          employeeId.toString()
        )
      ).rejects.toThrow(/Cannot record count entries/);
    });
  });
});
