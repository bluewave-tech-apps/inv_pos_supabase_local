import { z } from 'zod'

export const PosRegisterStatusSchema = z.enum([
  'ACTIVE',
  'INACTIVE',
  'MAINTENANCE',
  'RETIRED',
])

export const PosRegisterSessionStatusSchema = z.enum([
  'OPEN',
  'CLOSING',
  'CLOSED',
  'PENDING_VARIANCE_APPROVAL',
  'RECONCILED',
  'FORCE_CLOSED',
])

export const PosShiftStatusSchema = z.enum([
  'ACTIVE',
  'HANDED_OVER',
  'ENDED',
  'FORCE_ENDED',
])

export const PosCashMovementTypeV2Schema = z.enum([
  'OPENING_FLOAT',
  'CASH_SALE',
  'CASH_REFUND',
  'CASH_IN',
  'CASH_OUT',
  'ADJUSTMENT',
])

export const CreateCashRegisterSchema = z.object({
  storeId: z.string().min(1),
  registerCode: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
  currencyId: z.number().int().positive(),
})

export const UpdateCashRegisterSchema = CreateCashRegisterSchema.partial()
  .omit({ storeId: true })
  .extend({
    status: PosRegisterStatusSchema.optional(),
    isActive: z.boolean().optional(),
  })

export const PairTerminalRegisterSchema = z.object({
  posTerminalId: z.string().min(1),
  cashRegisterId: z.string().uuid(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

export const OpenRegisterSessionSchema = z.object({
  cashRegisterId: z.string().uuid(),
  posTerminalId: z.string().min(1).optional().nullable(),
  openingBalance: z
    .string()
    .refine((v) => Number(v) >= 0, 'Opening balance must be non-negative'),
  notes: z.string().max(500).optional().nullable(),
})

export const CloseRegisterSessionSchema = z.object({
  registerSessionId: z.string().min(1),
  actualCash: z
    .string()
    .refine((v) => Number(v) >= 0, 'Actual counted cash cannot be negative'),
  closingNotes: z.string().max(500).optional().nullable(),
  varianceApprovalId: z.string().uuid().optional().nullable(),
})

export const ReconcileRegisterSessionSchema = z.object({
  registerSessionId: z.string().min(1),
  adjustmentAmount: z.string().optional().nullable(),
  decisionNotes: z.string().trim().max(500).optional().nullable(),
})

export const RegisterCashMovementSchema = z.object({
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  movementType: z.enum(['CASH_IN', 'CASH_OUT', 'ADJUSTMENT']),
  amount: z.string().refine((v) => Number(v) !== 0, 'Amount must be non-zero'),
  reason: z.string().trim().min(3).max(500),
  authorizedByEmployeeId: z.string().optional().nullable(),
})

export const OpenPosSessionV2Schema = z.object({
  terminalId: z.string().min(1),
  deviceId: z.string().uuid().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  openingFloat: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
})

export const ClosePosSessionV2Schema = z.object({
  posSessionId: z.string().min(1),
  actualCash: z.string().optional().nullable(),
  closingNotes: z.string().max(500).optional().nullable(),
  forceClose: z.boolean().default(false),
  forceCloseReason: z.string().max(500).optional().nullable(),
})

export const StartEmployeeShiftSchema = z.object({
  terminalId: z.string().min(1),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
})

export const HandoverShiftSchema = z.object({
  shiftId: z.string().min(1),
  targetEmployeeId: z.string().min(1),
  targetEmployeePin: z.string().regex(/^\d{4,12}$/),
  notes: z.string().max(500).optional().nullable(),
})
