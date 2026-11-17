/**
 * Vitest Integration Tests: Stock Count Lifecycle, Plans & Sessions
 * Feature: 019-stock-count-management (T011)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countPlanService } from '@/modules/stock-count/services/count-plan.service';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import {
  CreateCountPlanSchema,
  UpdateCountPlanSchema,
} from '@/modules/stock-count/schemas/count-plan.schema';
import {
  CreateCountSessionSchema,
  TransitionSessionStatusSchema,
  isValidSessionTransition,
} from '@/modules/stock-count/schemas/count-session.schema';
import { countAuditService } from '@/modules/stock-count/services/count-audit.service';

describe('Stock Count Lifecycle & Plans Management (US1)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  const createdPlanIds: string[] = [];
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

    // Clean up any stale sessions on the test warehouse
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
    if (createdPlanIds.length > 0) {
      await prisma.inventoryCountPlan.deleteMany({
        where: { id: { in: createdPlanIds } },
      });
    }
  });

  describe('Validation Schemas', () => {
    it('should validate valid count plan input', () => {
      const valid = CreateCountPlanSchema.safeParse({
        companyId: companyId.toString(),
        name: 'Quarterly Full Count 2026',
        countType: 'FULL_PHYSICAL',
        defaultLockMode: 'HARD_FREEZE',
        isBlindCount: true,
        varianceThresholdPct: '5.00',
        varianceThresholdVal: '100.0000',
        scopes: [{ warehouseId: warehouseId.toString() }],
      });
      expect(valid.success).toBe(true);
    });

    it('should reject plan without scopes', () => {
      const invalid = CreateCountPlanSchema.safeParse({
        companyId: companyId.toString(),
        name: 'Invalid Scope Plan',
        countType: 'FULL_PHYSICAL',
        scopes: [],
      });
      expect(invalid.success).toBe(false);
    });

    it('should validate state transition rules accurately', () => {
      expect(isValidSessionTransition('DRAFT', 'RELEASED')).toBe(true);
      expect(isValidSessionTransition('DRAFT', 'SCHEDULED')).toBe(true);
      expect(isValidSessionTransition('RELEASED', 'IN_PROGRESS')).toBe(true);
      expect(isValidSessionTransition('IN_PROGRESS', 'COUNT_COMPLETED')).toBe(true);
      expect(isValidSessionTransition('COUNT_COMPLETED', 'UNDER_REVIEW')).toBe(true);
      expect(isValidSessionTransition('UNDER_REVIEW', 'PENDING_APPROVAL')).toBe(true);
      expect(isValidSessionTransition('PENDING_APPROVAL', 'APPROVED')).toBe(true);
      expect(isValidSessionTransition('APPROVED', 'POSTED')).toBe(true);
      expect(isValidSessionTransition('POSTED', 'CLOSED')).toBe(true);

      // Illegal jumps
      expect(isValidSessionTransition('DRAFT', 'APPROVED')).toBe(false);
      expect(isValidSessionTransition('DRAFT', 'CLOSED')).toBe(false);
      expect(isValidSessionTransition('IN_PROGRESS', 'POSTED')).toBe(false);
      expect(isValidSessionTransition('CLOSED', 'DRAFT')).toBe(false);
    });
  });

  describe('Count Plan Service Execution', () => {
    it('should create a reusable count plan with generated sequence number', async () => {
      const plan = await countPlanService.createPlan(
        {
          companyId: companyId.toString(),
          name: 'Annual Retail Full Physical Plan',
          description: 'Comprehensive physical inventory count for all retail warehouses',
          countType: 'FULL_PHYSICAL',
          defaultLockMode: 'HARD_FREEZE',
          isBlindCount: true,
          varianceThresholdPct: '3.00',
          recountThresholdPct: '10.00',
          requireSegregation: true,
          scopes: [{ warehouseId: warehouseId.toString() }],
        },
        employeeId.toString()
      );

      createdPlanIds.push(plan.id);
      expect(plan.id).toBeDefined();
      expect(plan.planNumber).toMatch(/CNT-PLAN/);
      expect(plan.name).toBe('Annual Retail Full Physical Plan');
      expect(plan.scopesCount).toBe(1);
      expect(plan.isActive).toBe(true);
    });

    it('should update an existing count plan', async () => {
      const plan = await countPlanService.createPlan(
        {
          companyId: companyId.toString(),
          name: 'Temporary Test Plan',
          countType: 'PARTIAL',
          scopes: [{ warehouseId: warehouseId.toString() }],
        },
        employeeId.toString()
      );
      createdPlanIds.push(plan.id);

      const updated = await countPlanService.updatePlan(
        {
          id: plan.id,
          name: 'Updated Partial Plan',
          description: 'Updated description',
          varianceThresholdVal: '50.0000',
        },
        employeeId.toString()
      );

      expect(updated.name).toBe('Updated Partial Plan');
      expect(updated.description).toBe('Updated description');
      expect(updated.varianceThresholdVal).toBe('50.0000');
    });
  });

  describe('Count Session Lifecycle Execution', () => {
    it('should create a session in DRAFT status and advance through controlled lifecycle', async () => {
      const session = await countSessionService.createSession(
        {
          companyId: companyId.toString(),
          warehouseId: warehouseId.toString(),
          name: 'W1 Physical Count Session Q4',
          countType: 'FULL_PHYSICAL',
          lockMode: 'SOFT_LOCK',
          isBlindCount: true,
          supervisorEmployeeId: employeeId.toString(),
          notes: 'Testing lifecycle transitions',
        },
        employeeId.toString()
      );

      createdSessionIds.push(session.id);
      expect(session.id).toBeDefined();
      expect(session.sessionNumber).toMatch(/CNT-SESS/);
      expect(session.status).toBe('DRAFT');

      // 1. Advance to RELEASED
      const released = await countSessionService.transitionStatus(
        {
          sessionId: session.id,
          targetStatus: 'RELEASED',
          reason: 'Count plan released for floor counters',
        },
        employeeId.toString()
      );
      expect(released.status).toBe('RELEASED');
      expect(released.startedAt).toBeDefined();

      // 2. Advance to IN_PROGRESS
      const inProgress = await countSessionService.transitionStatus(
        {
          sessionId: session.id,
          targetStatus: 'IN_PROGRESS',
          reason: 'Counters started scanning items',
        },
        employeeId.toString()
      );
      expect(inProgress.status).toBe('IN_PROGRESS');

      // 3. Complete counting -> COUNT_COMPLETED
      const completed = await countSessionService.transitionStatus(
        {
          sessionId: session.id,
          targetStatus: 'COUNT_COMPLETED',
          reason: 'All aisle sections submitted',
        },
        employeeId.toString()
      );
      expect(completed.status).toBe('COUNT_COMPLETED');
      expect(completed.completedAt).toBeDefined();

      // 4. Send to review -> UNDER_REVIEW
      const underReview = await countSessionService.transitionStatus(
        {
          sessionId: session.id,
          targetStatus: 'UNDER_REVIEW',
          reason: 'Variance engine analysis initiated',
        },
        employeeId.toString()
      );
      expect(underReview.status).toBe('UNDER_REVIEW');

      // 5. Send to pending approval -> PENDING_APPROVAL
      const pendingApproval = await countSessionService.transitionStatus(
        {
          sessionId: session.id,
          targetStatus: 'PENDING_APPROVAL',
          reason: 'Discrepancies evaluated and submitted to manager',
        },
        employeeId.toString()
      );
      expect(pendingApproval.status).toBe('PENDING_APPROVAL');

      // Verify audit logs were generated for every step
      const auditHistory = await countAuditService.getSessionAuditHistory(session.id);
      expect(auditHistory.length).toBeGreaterThanOrEqual(5);

      // Finalize session to CANCELLED so it does not block subsequent tests on this warehouse
      await prisma.inventoryCountSession.update({
        where: { id: session.id },
        data: { status: 'CANCELLED' },
      });
    });

    it('should reject invalid lifecycle transitions', async () => {
      const session = await countSessionService.createSession(
        {
          companyId: companyId.toString(),
          warehouseId: warehouseId.toString(),
          name: 'Illegal Transition Test Session',
          countType: 'CYCLE',
        },
        employeeId.toString()
      );
      createdSessionIds.push(session.id);

      // Attempt illegal jump from DRAFT to APPROVED
      await expect(
        countSessionService.transitionStatus(
          {
            sessionId: session.id,
            targetStatus: 'APPROVED',
            reason: 'Illegal direct approval',
          },
          employeeId.toString()
        )
      ).rejects.toThrow(/Invalid status transition/);

      // Clean up draft session
      await prisma.inventoryCountSession.delete({
        where: { id: session.id },
      });
    });

    it('should prevent duplicate active sessions on the same warehouse', async () => {
      // Create session A and release it
      const sessionA = await countSessionService.createSession(
        {
          companyId: companyId.toString(),
          warehouseId: warehouseId.toString(),
          name: 'Active Session A',
          countType: 'FULL_PHYSICAL',
        },
        employeeId.toString()
      );
      createdSessionIds.push(sessionA.id);

      await countSessionService.transitionStatus(
        {
          sessionId: sessionA.id,
          targetStatus: 'RELEASED',
          reason: 'Released for counting',
        },
        employeeId.toString()
      );

      // Attempting to create Session B for the same warehouse should be rejected
      await expect(
        countSessionService.createSession(
          {
            companyId: companyId.toString(),
            warehouseId: warehouseId.toString(),
            name: 'Conflicting Session B',
            countType: 'FULL_PHYSICAL',
          },
          employeeId.toString()
        )
      ).rejects.toThrow(/already has an active count session/);
    });
  });
});
