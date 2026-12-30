import { z } from 'zod'

export const PosRoleTemplateKeySchema = z.enum([
  'pos_administrator',
  'pos_manager',
  'senior_cashier',
  'cashier',
  'sales_associate',
  'stock_controller',
  'pos_auditor',
])

export const PosApprovalOperationTypeSchema = z.enum([
  'MANUAL_DISCOUNT',
  'PRICE_OVERRIDE',
  'MINIMUM_PRICE_EXCEPTION',
  'STOCK_OVERRIDE',
  'REFUND_OVERRIDE',
  'PAYMENT_VOID',
  'REGISTER_VARIANCE',
  'FORCE_CLOSE_SESSION',
  'FORCE_CLOSE_REGISTER',
  'OFFLINE_CONFLICT',
])

export const PosApprovalStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
])

export const AssignTerminalEmployeeSchema = z.object({
  terminalId: z.string().min(1),
  employeeId: z.string().min(1),
  validFrom: z.string().datetime().optional(),
  validUntil: z.string().datetime().optional().nullable(),
  isPrimary: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
})

export const SetEmployeePinSchema = z.object({
  employeeId: z.string().min(1),
  pin: z.string().regex(/^\d{4,12}$/, 'PIN must be 4 to 12 digits'),
})

export const VerifyEmployeePinSchema = z.object({
  terminalId: z.string().min(1),
  employeeId: z.string().min(1),
  pin: z.string().regex(/^\d{4,12}$/, 'PIN must be 4 to 12 digits'),
  purpose: z
    .enum(['CASHIER_SWITCH', 'SENSITIVE_REAUTH', 'SUPERVISOR_OVERRIDE'])
    .default('SENSITIVE_REAUTH'),
  operationType: PosApprovalOperationTypeSchema.optional(),
  reason: z.string().trim().max(500).optional(),
  inventoryItemId: z.string().optional().nullable(),
})

export const RequestPosApprovalSchema = z.object({
  terminalId: z.string().min(1),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  operationType: PosApprovalOperationTypeSchema,
  referenceEntityType: z.string().trim().min(1).max(60),
  referenceEntityId: z.string().trim().max(100).default(''),
  requestedAmount: z.string().optional().nullable(),
  requestedPercent: z.string().optional().nullable(),
  inventoryItemId: z.string().optional().nullable(),
  expectedUnitPrice: z.string().optional().nullable(),
  minimumSellingPrice: z.string().optional().nullable(),
  approvalContextHash: z.string().max(64).optional().nullable(),
  reason: z.string().trim().min(3).max(500),
  metadata: z.record(z.unknown()).optional().nullable(),
})

export const GrantPosActionApprovalSchema = z.object({
  terminalId: z.string().min(1),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  operationType: PosApprovalOperationTypeSchema,
  referenceEntityType: z.string().trim().min(1).max(60),
  referenceEntityId: z.string().trim().max(100),
  requestedAmount: z.string().optional().nullable(),
  requestedPercent: z.string().optional().nullable(),
  inventoryItemId: z.string().optional().nullable(),
  expectedUnitPrice: z.string().optional().nullable(),
  minimumSellingPrice: z.string().optional().nullable(),
  approvalContextHash: z.string().max(64).optional().nullable(),
  reason: z.string().trim().min(3).max(500),
  approverEmployeeId: z.string().min(1),
  approverPin: z.string().regex(/^\d{4,12}$/, 'Supervisor PIN must be 4 to 12 digits'),
})

export const RespondPosApprovalSchema = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(['APPROVED', 'REJECTED']),
  decisionNotes: z.string().trim().max(500).optional().nullable(),
  approverPin: z.string().regex(/^\d{4,12}$/).optional(),
})

export const PosAbacContextSchema = z.object({
  authUserId: z.string().uuid().optional(),
  employeeId: z.string().min(1),
  requiredPermission: z.string().min(3),
  legacyAliasPermission: z.string().optional(),
  terminalId: z.string().min(1).optional(),
  storeId: z.string().min(1).optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  posSessionId: z.string().optional(),
  registerSessionId: z.string().optional(),
  requestedDiscountPercent: z.number().min(0).max(100).optional(),
  requestedRefundAmount: z.number().nonnegative().optional(),
  isOfflineOperation: z.boolean().default(false),
})
