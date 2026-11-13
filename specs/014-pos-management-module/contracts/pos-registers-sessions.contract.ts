/**
 * Contracts: Cash Registers, Register Sessions, Cash Movements, POS Sessions & Employee Shifts
 * Feature: 014-pos-management-module
 */

import { z } from 'zod'

export const CreateCashRegisterContractSchema = z.object({
  storeId: z.string().uuid(),
  registerCode: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
  currencyId: z.number().int().positive(),
  terminalIds: z.array(z.string().uuid()).optional().default([]),
})

export const OpenRegisterSessionContractSchema = z.object({
  cashRegisterId: z.string().uuid(),
  posTerminalId: z.string().uuid().optional().nullable(),
  openingBalance: z.string().refine((v) => Number(v) >= 0, 'Opening balance cannot be negative'),
  notes: z.string().max(500).optional().nullable(),
})

export const CloseRegisterSessionContractSchema = z.object({
  registerSessionId: z.string().min(1),
  actualCash: z.string().refine((v) => Number(v) >= 0, 'Actual cash cannot be negative'),
  cashDenominations: z.record(z.string(), z.number().int().nonnegative()).optional().nullable(),
  closingNotes: z.string().max(500).optional().nullable(),
  forceClose: z.boolean().default(false),
  forceCloseReason: z.string().max(500).optional().nullable(),
})

export const RecordRegisterCashMovementContractSchema = z.object({
  registerSessionId: z.string().min(1),
  movementType: z.enum(['CASH_IN', 'CASH_OUT', 'ADJUSTMENT']),
  amount: z.string().refine((v) => Number(v) !== 0, 'Amount must be non-zero'),
  reason: z.string().trim().min(3).max(500),
  authorizedByEmployeeId: z.string().optional().nullable(),
})

export const OpenPosSessionContractSchema = z.object({
  terminalId: z.string().uuid(),
  deviceId: z.string().uuid().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
})

export const ClosePosSessionContractSchema = z.object({
  posSessionId: z.string().min(1),
  forceClose: z.boolean().default(false),
  reason: z.string().max(500).optional().nullable(),
})

export const StartEmployeeShiftContractSchema = z.object({
  terminalId: z.string().uuid(),
  posSessionId: z.string().optional().nullable(),
  registerSessionId: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
})

export const HandoverEmployeeShiftContractSchema = z.object({
  currentShiftId: z.string().min(1),
  incomingEmployeeId: z.string().min(1),
  incomingEmployeePin: z.string().min(4).max(12),
  notes: z.string().max(500).optional().nullable(),
})

