/**
 * Server Functions for Stock Count Automation Rules
 * Feature: 019-stock-count-management (T061)
 */

import { countAutomationService } from '../services/count-automation.service';
import type {
  CreateAutomationRuleInput,
  UpdateAutomationRuleInput,
  ExecuteRuleInput,
} from '../schemas/count-automation.schema';

export async function createAutomationRuleServer(
  input: CreateAutomationRuleInput,
  actorEmployeeId?: string
) {
  try {
    const rule = await countAutomationService.createRule(input, actorEmployeeId);
    return { success: true, data: rule };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to create automation rule' };
  }
}

export async function updateAutomationRuleServer(input: UpdateAutomationRuleInput) {
  try {
    const rule = await countAutomationService.updateRule(input);
    return { success: true, data: rule };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update automation rule' };
  }
}

export async function deleteAutomationRuleServer(ruleId: string) {
  try {
    await countAutomationService.deleteRule(ruleId);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to delete automation rule' };
  }
}

export async function listAutomationRulesServer(companyId: string) {
  try {
    const rules = await countAutomationService.listRules(companyId);
    return { success: true, data: rules };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to list automation rules' };
  }
}

export async function executeRuleServer(input: ExecuteRuleInput, actorEmployeeId?: string) {
  try {
    const result = await countAutomationService.executeRule(input, actorEmployeeId);
    return { success: true, data: result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to execute automation rule' };
  }
}

export async function getRuleLogsServer(ruleId: string) {
  try {
    const logs = await countAutomationService.getRuleLogs(ruleId);
    return { success: true, data: logs };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch rule logs' };
  }
}
