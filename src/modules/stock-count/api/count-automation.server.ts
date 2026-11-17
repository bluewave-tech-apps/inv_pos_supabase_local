/**
 * Server Functions for Stock Count Automation Rules
 * Feature: 019-stock-count-management (T061)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreateAutomationRuleSchema,
  UpdateAutomationRuleSchema,
  ExecuteRuleSchema,
} from '../schemas/count-automation.schema';

function serializeBigInt<T>(obj: T): any {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  );
}

export const createAutomationRuleServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreateAutomationRuleSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countAutomationService } = await import('../services/count-automation.service');
      const rule = await countAutomationService.createRule(payload.data, payload.actorEmployeeId);
      return serializeBigInt({ success: true, data: rule });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to create automation rule' };
    }
  });

export const updateAutomationRuleServerFn = createServerFn({ method: 'POST' })
  .validator(UpdateAutomationRuleSchema)
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countAutomationService } = await import('../services/count-automation.service');
      const rule = await countAutomationService.updateRule(data);
      return serializeBigInt({ success: true, data: rule });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update automation rule' };
    }
  });

export const deleteAutomationRuleServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ ruleId: z.string() }))
  .handler(async ({ data }): Promise<{ success: boolean; error?: string }> => {
    try {
      const { countAutomationService } = await import('../services/count-automation.service');
      await countAutomationService.deleteRule(data.ruleId);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to delete automation rule' };
    }
  });

export const listAutomationRulesServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string() }))
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countAutomationService } = await import('../services/count-automation.service');
      const rules = await countAutomationService.listRules(data.companyId);
      return serializeBigInt({ success: true, data: rules });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to list automation rules' };
    }
  });

export const executeRuleServerFn = createServerFn({ method: 'POST' })
  .validator(ExecuteRuleSchema)
  .handler(async ({ data }): Promise<{ success: boolean; data?: any; error?: string }> => {
    try {
      const { countAutomationService } = await import('../services/count-automation.service');
      const result = await countAutomationService.executeRule(data);
      return serializeBigInt({ success: true, data: result });
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to execute automation rule' };
    }
  });
