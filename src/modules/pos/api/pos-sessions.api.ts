/**
 * POS Cash Drawer Sessions, Operating Sessions & Independent Employee Shifts Server Functions
 * Features: 010-transactions-management + 014-pos-management-module (US3: T032)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ClosePOSSessionRequestSchema,
  GetPreviousClosedSessionInputSchema,
  OpenPOSSessionRequestSchema,
  POSCashMovementRequestSchema,
  ReconcilePOSSessionInputSchema,
} from '../schemas/pos.schema'
import {
  ClosePosSessionV2Schema,
  HandoverShiftSchema,
  OpenPosSessionV2Schema,
  StartEmployeeShiftSchema,
} from '../schemas/pos-registers.schema'
import { posSessionService } from '../services/pos-session.service'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'

// ---------------------------------------------------------------------------
// Legacy compatibility Server Functions (used by /pos/sessions & Feature 010)
// ---------------------------------------------------------------------------

export const getPreviousClosedPOSSessionServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => GetPreviousClosedSessionInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.view',
      terminalId: data.terminalId,
    })
    return posSessionService.getLastClosedSessionForTerminal({
      companyId: ctx.companyId.toString(),
      terminalId: data.terminalId,
    })
  })

export const openPOSSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => OpenPOSSessionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.open',
      terminalId: data.posTerminalId,
      requireActiveTerminal: true,
    })
    return posSessionService.openSession(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    )
  })

export const recordPOSCashMovementServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => POSCashMovementRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.cash_movement',
      posSessionId: data.posSessionId,
    })
    return posSessionService.recordCashMovement(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    )
  })

export const closePOSSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ClosePOSSessionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.close',
      posSessionId: data.posSessionId,
    })
    return posSessionService.closeSession(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    )
  })

export const reconcilePOSSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReconcilePOSSessionInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.reconcile',
      posSessionId: data.posSessionId,
    })
    return posSessionService.reconcileSession({
      posSessionId: data.posSessionId,
      companyId: ctx.companyId.toString(),
      managerEmployeeId: ctx.employeeId.toString(),
      notes: data.notes,
    })
  })

export const listPOSSessionsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        terminalId: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.view',
      terminalId: data?.terminalId,
    })
    return posSessionService.listSessions({
      companyId: ctx.companyId.toString(),
      terminalId: data?.terminalId,
      status: data?.status,
      limit: data?.limit,
    })
  })

// ---------------------------------------------------------------------------
// Feature 014 V2 Operating Sessions & Independent Employee Shifts
// ---------------------------------------------------------------------------

export const listOperatingSessionsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        registerSessionId: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.view',
      terminalId: data?.terminalId,
    })
    return posSessionService.listOperatingSessions({
      companyId: ctx.companyId,
      terminalId: data?.terminalId,
      registerSessionId: data?.registerSessionId,
      status: data?.status,
      limit: data?.limit,
    })
  })

export const openOperatingSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => OpenPosSessionV2Schema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.session.open',
      terminalId: data.terminalId,
      requireActiveTerminal: true,
    })
    return posSessionService.openOperatingSession({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const closeOperatingSessionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ClosePosSessionV2Schema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: data.forceClose ? 'pos.session.force_close' : 'pos.session.close',
    })
    return posSessionService.closeOperatingSession({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const listEmployeeShiftsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        registerSessionId: z.string().optional(),
        employeeId: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.shift.view',
      terminalId: data?.terminalId,
    })
    return posSessionService.listEmployeeShifts({
      companyId: ctx.companyId,
      terminalId: data?.terminalId,
      registerSessionId: data?.registerSessionId,
      employeeId: data?.employeeId,
      status: data?.status,
      limit: data?.limit,
    })
  })

export const startEmployeeShiftServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    StartEmployeeShiftSchema.extend({
      employeeId: z.string().optional(),
    }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.shift.start',
      terminalId: data.terminalId,
      requireActiveTerminal: true,
    })
    return posSessionService.startEmployeeShift({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      employeeId: data.employeeId,
      data,
    })
  })

export const endEmployeeShiftServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        shiftId: z.string().min(1),
        forceEnd: z.boolean().default(false),
        notes: z.string().max(500).optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: data.forceEnd ? 'pos.session.force_close' : 'pos.shift.start',
    })
    return posSessionService.endEmployeeShift({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      shiftId: data.shiftId,
      forceEnd: data.forceEnd,
      notes: data.notes,
    })
  })

export const handoverEmployeeShiftServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => HandoverShiftSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.shift.handover',
    })
    return posSessionService.handoverEmployeeShift({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })
