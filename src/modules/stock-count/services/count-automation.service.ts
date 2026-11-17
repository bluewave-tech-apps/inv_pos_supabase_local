/**
 * Stock Count Automation Rules Engine Service
 * Executes scheduled cycle counting and event-driven count session generation.
 * Feature: 019-stock-count-management (T060)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { countSessionService } from './count-session.service';
import {
  CreateAutomationRuleSchema,
  UpdateAutomationRuleSchema,
  ExecuteRuleSchema,
  type CreateAutomationRuleInput,
  type UpdateAutomationRuleInput,
  type ExecuteRuleInput,
} from '../schemas/count-automation.schema';

export class CountAutomationService {
  /**
   * Create an automation rule
   */
  async createRule(input: CreateAutomationRuleInput, actorEmployeeId?: string) {
    const validated = CreateAutomationRuleSchema.parse(input);

    return prisma.inventoryCountAutomationRule.create({
      data: {
        companyId: BigInt(validated.companyId),
        name: validated.name,
        description: validated.description,
        triggerType: validated.triggerType,
        planId: validated.planId,
        targetWarehouseId: BigInt(validated.targetWarehouseId),
        cronSchedule: validated.cronSchedule,
        conditions: validated.conditions,
        isActive: validated.isActive,
      },
    });
  }

  /**
   * Update an existing automation rule
   */
  async updateRule(input: UpdateAutomationRuleInput) {
    const validated = UpdateAutomationRuleSchema.parse(input);

    return prisma.inventoryCountAutomationRule.update({
      where: { id: validated.id },
      data: {
        name: validated.name,
        description: validated.description,
        cronSchedule: validated.cronSchedule,
        conditions: validated.conditions,
        isActive: validated.isActive,
      },
    });
  }

  /**
   * Delete an automation rule
   */
  async deleteRule(ruleId: string) {
    return prisma.inventoryCountAutomationRule.delete({
      where: { id: ruleId },
    });
  }

  /**
   * List automation rules for a company
   */
  async listRules(companyId: string) {
    const rules = await prisma.inventoryCountAutomationRule.findMany({
      where: { companyId: BigInt(companyId) },
      include: {
        plan: { select: { planNumber: true, name: true, countType: true } },
        targetWarehouse: { select: { name: true, warehouseCode: true } },
        _count: { select: { logs: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rules.map((r: any) => ({
      id: r.id,
      companyId: r.companyId.toString(),
      name: r.name,
      description: r.description,
      triggerType: r.triggerType,
      planId: r.planId,
      planName: r.plan.name,
      planNumber: r.plan.planNumber,
      countType: r.plan.countType,
      targetWarehouseId: r.targetWarehouseId.toString(),
      warehouseName: r.targetWarehouse.name,
      warehouseCode: r.targetWarehouse.warehouseCode,
      cronSchedule: r.cronSchedule,
      conditions: r.conditions as Record<string, any>,
      isActive: r.isActive,
      lastRunAt: r.lastRunAt,
      lastRunStatus: r.lastRunStatus,
      totalLogsCount: r._count.logs,
      createdAt: r.createdAt,
    }));
  }

  /**
   * Execute an automation rule: generates session safely with duplicate prevention
   */
  async executeRule(input: ExecuteRuleInput, actorEmployeeId?: string) {
    const validated = ExecuteRuleSchema.parse(input);

    const rule = await prisma.inventoryCountAutomationRule.findUnique({
      where: { id: validated.ruleId },
      include: {
        plan: {
          include: {
            scopes: true,
          },
        },
      },
    });

    if (!rule) {
      throw new Error(`Automation rule not found: ${validated.ruleId}`);
    }

    if (!rule.isActive && !validated.forceRun) {
      throw new Error(`Automation rule "${rule.name}" is currently inactive`);
    }

    const now = new Date();

    // Check for duplicate active sessions for this warehouse
    const activeSession = await prisma.inventoryCountSession.findFirst({
      where: {
        warehouseId: rule.targetWarehouseId,
        status: { in: ['RELEASED', 'IN_PROGRESS', 'PENDING_APPROVAL'] },
      },
    });

    if (activeSession && !validated.forceRun) {
      const log = await prisma.inventoryCountAutomationLog.create({
        data: {
          ruleId: rule.id,
          status: 'SKIPPED',
          message: `Execution skipped: Warehouse already has active session ${activeSession.sessionNumber} (${activeSession.status}).`,
          executedAt: now,
        },
      });

      await prisma.inventoryCountAutomationRule.update({
        where: { id: rule.id },
        data: { lastRunAt: now, lastRunStatus: 'SKIPPED' },
      });

      return {
        success: false,
        status: 'SKIPPED',
        reason: `Active session ${activeSession.sessionNumber} already running on target warehouse.`,
        logId: log.id,
      };
    }

    try {
      // Create automated count session
      const dateStr = now.toISOString().split('T')[0];
      const session = await countSessionService.createSession(
        {
          companyId: rule.companyId.toString(),
          warehouseId: rule.targetWarehouseId.toString(),
          planId: rule.planId,
          name: `${rule.name} - Auto ${dateStr}`,
          countType: rule.plan.countType,
          lockMode: rule.plan.defaultLockMode,
          isBlindCount: rule.plan.isBlindCount,
          scopes: rule.plan.scopes.map((s) => ({
            scopeType: (s.locationId
              ? 'LOCATION'
              : s.zoneId
              ? 'ZONE'
              : s.categoryId
              ? 'CATEGORY'
              : s.productId
              ? 'PRODUCT'
              : 'WAREHOUSE') as any,
            warehouseId: rule.targetWarehouseId.toString(),
            locationId: s.locationId?.toString() ?? null,
            zoneId: s.zoneId?.toString() ?? null,
            categoryId: s.categoryId?.toString() ?? null,
            productId: s.productId?.toString() ?? null,
            variantId: s.variantId?.toString() ?? null,
          })),
        },
        actorEmployeeId
      );

      // Log success
      const log = await prisma.inventoryCountAutomationLog.create({
        data: {
          ruleId: rule.id,
          status: 'SUCCESS',
          generatedSessionId: session.id,
          message: `Generated session ${session.sessionNumber} successfully.`,
          executedAt: now,
        },
      });

      await prisma.inventoryCountAutomationRule.update({
        where: { id: rule.id },
        data: { lastRunAt: now, lastRunStatus: 'SUCCESS' },
      });

      return {
        success: true,
        status: 'SUCCESS',
        sessionId: session.id,
        sessionNumber: session.sessionNumber,
        logId: log.id,
      };
    } catch (err: any) {
      const log = await prisma.inventoryCountAutomationLog.create({
        data: {
          ruleId: rule.id,
          status: 'FAILED',
          message: `Execution failed: ${err.message}`,
          executedAt: now,
        },
      });

      await prisma.inventoryCountAutomationRule.update({
        where: { id: rule.id },
        data: { lastRunAt: now, lastRunStatus: 'FAILED' },
      });

      throw err;
    }
  }

  /**
   * Evaluate event triggers (e.g. high-value movement, repeated manual adjustments)
   */
  async evaluateEventTrigger(params: {
    companyId: string;
    warehouseId: string;
    triggerType: 'REPEATED_ADJUSTMENT_TRIGGER' | 'HIGH_VALUE_MOVEMENT_TRIGGER' | 'SAFETY_STOCK_VIOLATION_TRIGGER';
    inventoryItemId?: string;
    movementValue?: number | string;
    notes?: string;
  }) {
    const matchingRules = await prisma.inventoryCountAutomationRule.findMany({
      where: {
        companyId: BigInt(params.companyId),
        targetWarehouseId: BigInt(params.warehouseId),
        triggerType: params.triggerType,
        isActive: true,
      },
    });

    const executionResults = [];

    for (const rule of matchingRules) {
      const conditions = (rule.conditions as Record<string, any>) || {};

      // Check conditions (e.g. threshold value)
      if (conditions.thresholdValue && params.movementValue) {
        const threshold = parseFloat(conditions.thresholdValue);
        const actual = parseFloat(params.movementValue.toString());
        if (actual < threshold) {
          continue; // Does not meet threshold
        }
      }

      // Execute rule safely
      const res = await this.executeRule({ ruleId: rule.id, forceRun: false });
      executionResults.push({ ruleId: rule.id, ...res });
    }

    return executionResults;
  }

  /**
   * Get logs for an automation rule
   */
  async getRuleLogs(ruleId: string, limit = 20) {
    return prisma.inventoryCountAutomationLog.findMany({
      where: { ruleId },
      orderBy: { executedAt: 'desc' },
      take: limit,
    });
  }
}

export const countAutomationService = new CountAutomationService();
