/**
 * Vitest Tests: Cycle Count Automation Rules & Scheduled ABC Execution (US7)
 * Feature: 019-stock-count-management (T058)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { countPlanService } from '@/modules/stock-count/services/count-plan.service';
import { countSessionService } from '@/modules/stock-count/services/count-session.service';
import { countAutomationService } from '@/modules/stock-count/services/count-automation.service';

describe('Cycle Count Automation Rules & Scheduled ABC Execution (US7)', () => {
  let companyId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let planId: string;
  let ruleId: string;
  let eventRuleId: string;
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

    // Clean up existing sessions on this warehouse
    await prisma.inventoryCountSession.deleteMany({
      where: { warehouseId },
    });

    // Create a base Count Plan for ABC cycle counting
    const plan = await countPlanService.createPlan(
      {
        companyId: companyId.toString(),
        name: 'Weekly ABC Class A Cycle Count Plan',
        countType: 'CYCLE',
        defaultLockMode: 'SNAPSHOT_COUNT',
        isBlindCount: true,
        scopes: [{ scopeType: 'WAREHOUSE', warehouseId: warehouseId.toString() }],
      },
      employeeId.toString()
    );
    planId = plan.id;
  });

  afterAll(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.inventoryCountSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }

    if (ruleId) {
      await prisma.inventoryCountAutomationRule.deleteMany({
        where: { id: { in: [ruleId, eventRuleId].filter(Boolean) } },
      });
    }

    if (planId) {
      await prisma.inventoryCountPlan.deleteMany({
        where: { id: planId },
      });
    }
  });

  it('should successfully create an automated ABC cycle count rule', async () => {
    const rule = await countAutomationService.createRule(
      {
        companyId: companyId.toString(),
        name: 'Weekly High Value ABC Cycle Count',
        description: 'Auto-generates weekly cycle count for Warehouse Class A inventory',
        triggerType: 'ABC_CLASSIFICATION',
        planId,
        targetWarehouseId: warehouseId.toString(),
        cronSchedule: '0 2 * * 1', // Weekly Monday at 2 AM
        conditions: { abcClass: 'A', frequencyDays: 7 },
        isActive: true,
      },
      employeeId.toString()
    );

    expect(rule).toBeDefined();
    expect(rule.triggerType).toBe('ABC_CLASSIFICATION');
    expect(rule.targetWarehouseId).toBe(warehouseId);
    expect(rule.isActive).toBe(true);
    ruleId = rule.id;
  });

  it('should execute the rule and safely generate a scheduled count session', async () => {
    const execution = await countAutomationService.executeRule(
      { ruleId, forceRun: false },
      employeeId.toString()
    );

    expect(execution.success).toBe(true);
    expect(execution.status).toBe('SUCCESS');
    expect(execution.sessionId).toBeDefined();

    createdSessionIds.push(execution.sessionId!);

    // Verify session details
    const session = await prisma.inventoryCountSession.findUnique({
      where: { id: execution.sessionId! },
    });
    expect(session).toBeDefined();
    expect(session?.planId).toBe(planId);
    expect(session?.countType).toBe('CYCLE');
    expect(session?.lockMode).toBe('SNAPSHOT_COUNT');
    expect(session?.isBlindCount).toBe(true);

    // Verify automation log
    const logs = await countAutomationService.getRuleLogs(ruleId);
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect(logs[0].status).toBe('SUCCESS');
    expect(logs[0].generatedSessionId).toBe(execution.sessionId);
  });

  it('should prevent duplicate count session generation when an active session is in progress', async () => {
    // Release the previously generated session so it becomes actively running
    const activeSessionId = createdSessionIds[createdSessionIds.length - 1];
    await countSessionService.transitionStatus(
      {
        sessionId: activeSessionId,
        targetStatus: 'RELEASED',
        reason: 'Session launched for counting',
      },
      employeeId.toString()
    );

    // Try executing the same rule again without forceRun
    const duplicateExecution = await countAutomationService.executeRule(
      { ruleId, forceRun: false },
      employeeId.toString()
    );

    expect(duplicateExecution.success).toBe(false);
    expect(duplicateExecution.status).toBe('SKIPPED');
    expect(duplicateExecution.reason).toContain('already running');

    // Verify that NO new session was created
    const currentSessions = await prisma.inventoryCountSession.findMany({
      where: { warehouseId, planId },
    });
    expect(currentSessions).toHaveLength(1);

    // Verify SKIPPED entry in logs
    const logs = await countAutomationService.getRuleLogs(ruleId);
    expect(logs[0].status).toBe('SKIPPED');
    expect(logs[0].message).toContain('Warehouse already has active session');
  });

  it('should support event-driven triggers for high-value shrinkage/movements', async () => {
    // Create event rule
    const eventRule = await countAutomationService.createRule(
      {
        companyId: companyId.toString(),
        name: 'High-Value Anomaly Event Trigger',
        description: 'Auto-triggers count when movement exceeds 10,000 threshold',
        triggerType: 'HIGH_VALUE_MOVEMENT_TRIGGER',
        planId,
        targetWarehouseId: warehouseId.toString(),
        conditions: { thresholdValue: '10000.0000' },
        isActive: true,
      },
      employeeId.toString()
    );
    eventRuleId = eventRule.id;

    // Movement below threshold -> should not trigger
    const belowThreshold = await countAutomationService.evaluateEventTrigger({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      triggerType: 'HIGH_VALUE_MOVEMENT_TRIGGER',
      movementValue: 5000,
    });
    expect(belowThreshold).toHaveLength(0);

    // Movement above threshold -> evaluates rule (warehouse already has active session, so it skips safely)
    const aboveThreshold = await countAutomationService.evaluateEventTrigger({
      companyId: companyId.toString(),
      warehouseId: warehouseId.toString(),
      triggerType: 'HIGH_VALUE_MOVEMENT_TRIGGER',
      movementValue: 25000,
    });
    expect(aboveThreshold).toHaveLength(1);
    expect(aboveThreshold[0].status).toBe('SKIPPED'); // Safely skipped due to active session
  });
});
