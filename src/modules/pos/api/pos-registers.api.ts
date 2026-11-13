/**
 * POS Cash Registers & Register Sessions Server Functions
 * Feature: 014-pos-management-module (US3: T032)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { posRegisterService } from '../services/pos-register.service'
import {
  CloseRegisterSessionSchema,
  CreateCashRegisterSchema,
  OpenRegisterSessionSchema,
  PairTerminalRegisterSchema,
  ReconcileRegisterSessionSchema,
  RegisterCashMovementSchema,
  UpdateCashRegisterSchema,
} from '../schemas/pos-registers.schema'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'

export const listCashRegistersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        storeId: z.string().optional(),
        branchId: z.string().optional(),
        search: z.string().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register.view',
      branchId: data?.branchId,
    })
    return posRegisterService.listCashRegisters({
      companyId: ctx.companyId,
      storeId: data?.storeId,
      branchId: data?.branchId,
      search: data?.search,
    })
  })

export const createCashRegisterServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateCashRegisterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register.create',
    })
    return posRegisterService.createCashRegister({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const updateCashRegisterServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        registerId: z.string().uuid(),
        payload: UpdateCashRegisterSchema,
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register.update',
    })
    return posRegisterService.updateCashRegister({
      companyId: ctx.companyId,
      registerId: data.registerId,
      actorEmployeeId: ctx.employeeId,
      data: data.payload,
    })
  })

export const pairTerminalRegisterServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PairTerminalRegisterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register.pair',
      terminalId: data.posTerminalId,
    })
    return posRegisterService.pairTerminalRegister({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const listRegisterSessionsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        storeId: z.string().optional(),
        branchId: z.string().optional(),
        cashRegisterId: z.string().uuid().optional(),
        status: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register_session.view',
      branchId: data?.branchId,
    })
    return posRegisterService.listRegisterSessions({
      companyId: ctx.companyId,
      storeId: data?.storeId,
      branchId: data?.branchId,
      cashRegisterId: data?.cashRegisterId,
      status: data?.status,
      limit: data?.limit,
    })
  })

export const openRegisterSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => OpenRegisterSessionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register_session.open',
      terminalId: data.posTerminalId ?? undefined,
    })
    return posRegisterService.openRegisterSession({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const closeRegisterSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    CloseRegisterSessionSchema.extend({
      denominations: z.record(z.number().int().nonnegative()).optional(),
    }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register_session.close',
    })
    const { denominations, ...payload } = data
    return posRegisterService.closeRegisterSession({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data: payload,
      denominations,
    })
  })

export const forceCloseRegisterSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        registerSessionId: z.string().min(1),
        actualCash: z.string().optional().nullable(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register_session.force_close',
    })
    return posRegisterService.forceCloseRegisterSession({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      registerSessionId: data.registerSessionId,
      actualCash: data.actualCash,
      reason: data.reason,
    })
  })

export const reconcileRegisterSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReconcileRegisterSessionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.register_session.reconcile',
    })
    return posRegisterService.reconcileRegisterSession({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const recordRegisterCashMovementServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RegisterCashMovementSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.cash_movement',
    })
    return posRegisterService.recordRegisterCashMovement({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })
