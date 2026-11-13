/**
 * Contracts: Employee Terminal Assignments, PIN Auth, RBAC Catalog & ABAC Context
 * Feature: 014-pos-management-module
 */

import { z } from 'zod'

export const AssignTerminalEmployeeContractSchema = z.object({
  terminalId: z.string().uuid(),
  employeeId: z.string().min(1),
  validFrom: z.string().datetime(),
  validUntil: z.string().datetime().optional().nullable(),
  isPrimary: z.boolean().default(false),
  notes: z.string().max(500).optional().nullable(),
})

export const UnassignTerminalEmployeeContractSchema = z.object({
  assignmentId: z.string().uuid(),
  reason: z.string().trim().min(3).max(500),
})

export const SetEmployeePosPinContractSchema = z.object({
  employeeId: z.string().min(1),
  pin: z
    .string()
    .regex(/^\d{4,12}$/, 'PIN must be 4 to 12 digits')
    .refine((p) => !/^(\d)\1+$/.test(p), 'PIN cannot consist of repeated identical digits')
    .refine(
      (p) => !'01234567890123456789'.includes(p) && !'98765432109876543210'.includes(p),
      'PIN cannot be a simple sequential pattern'
    ),
})

export const VerifyEmployeePosPinContractSchema = z.object({
  terminalId: z.string().uuid(),
  employeeNumberOrId: z.string().min(1),
  pin: z.string().min(4).max(12),
  purpose: z.enum(['CASHIER_SWITCH', 'SENSITIVE_REAUTH', 'SUPERVISOR_OVERRIDE']),
})

export const PosAbacContextSchema = z.object({
  authUserId: z.string().uuid(),
  employeeId: z.string().min(1),
  requiredPermission: z.string().min(3),
  legacyAliasPermission: z.string().optional(),
  terminalId: z.string().uuid().optional(),
  storeId: z.string().uuid().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  posSessionId: z.string().optional(),
  registerSessionId: z.string().optional(),
  operationAmount: z.string().optional(),
  discountPercent: z.string().optional(),
  requireActiveTerminal: z.boolean().default(false),
  requireTerminalAssignment: z.boolean().default(false),
  requireOpenPosSession: z.boolean().default(false),
  requireOpenRegisterSession: z.boolean().default(false),
})

export type PosRoleTemplateKey =
  | 'pos_administrator'
  | 'pos_manager'
  | 'senior_cashier'
  | 'cashier'
  | 'sales_associate'
  | 'stock_controller'
  | 'pos_auditor'

/**
 * All 88+ POS permissions (preserving 10 existing pos.* keys + full Section 8 catalog)
 * mapped to screens, sensitivity levels, and approval policies in permissions.catalog.ts & SQL seed.
 */
export const POS_PERMISSION_GROUPS = [
  'TERMINALS',
  'EMPLOYEES',
  'SESSIONS',
  'CHECKOUT',
  'PAYMENTS',
  'RETURNS',
  'CASH_REGISTER',
  'WAREHOUSE',
  'REPORTS_AUDIT',
  'DEVICES',
] as const

