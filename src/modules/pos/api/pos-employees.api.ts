/**
 * POS Terminal Employees, PIN Authentication & Role Governance Server Functions
 * Feature: 014-pos-management-module (US2: T026)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { posEmployeeService } from '../services/pos-employee.service'
import { posPinService } from '../services/pos-pin.service'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'
import {
  AssignTerminalEmployeeSchema,
  SetEmployeePinSchema,
  VerifyEmployeePinSchema,
} from '../schemas/pos-rbac.schema'

export const listTerminalEmployeesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().min(1),
        includeInactive: z.boolean().default(false),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.employee.view',
    })
    return posEmployeeService.listTerminalEmployees(
      ctx.companyId,
      data.terminalId,
      data.includeInactive
    )
  })

export const listEligiblePosEmployeesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        search: z.string().optional(),
      })
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.employee.view',
    })
    return posEmployeeService.listEligibleEmployees(ctx.companyId, data.search)
  })

export const assignTerminalEmployeeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AssignTerminalEmployeeSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.employee.assign',
    })
    return posEmployeeService.assignEmployee({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const revokeTerminalEmployeeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        assignmentId: z.string().uuid(),
        reason: z.string().max(500).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.employee.revoke',
    })
    return posEmployeeService.revokeAssignment({
      companyId: ctx.companyId,
      assignmentId: data.assignmentId,
      actorEmployeeId: ctx.employeeId,
      reason: data.reason,
    })
  })

export const listMyAssignedTerminalsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.view',
    })
    const terminals = await posEmployeeService.listAssignedActiveTerminals(
      ctx.companyId,
      ctx.employeeId
    )
    const pinSummary = await posPinService.getPinStatusSummary(ctx.companyId, ctx.employeeId)
    return {
      employeeId: ctx.employeeId.toString(),
      pinConfigured: pinSummary.isConfigured,
      terminals,
    }
  }
)

export const setEmployeePinServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SetEmployeePinSchema.parse(data))
  .handler(async ({ data }) => {
    const selfCtx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.pin.set_own',
    }).catch(async () =>
      requireAuthorizedPosContext({ requiredPermission: 'pos.pin.reset_others' })
    )

    if (data.employeeId !== selfCtx.employeeId.toString()) {
      await requireAuthorizedPosContext({
        requiredPermission: 'pos.pin.reset_others',
      })
    }

    return posEmployeeService.setEmployeePin({
      companyId: selfCtx.companyId,
      actorEmployeeId: selfCtx.employeeId,
      data,
    })
  })

export const verifyEmployeePinServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => VerifyEmployeePinSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.pin.verify',
    })
    return posEmployeeService.verifyOperatorPin({
      companyId: ctx.companyId,
      requesterEmployeeId: ctx.employeeId,
      data,
    })
  })

export const unlockEmployeePinServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ employeeId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.pin.unlock',
    })
    return posEmployeeService.unlockEmployeePin({
      companyId: ctx.companyId,
      employeeId: data.employeeId,
      actorEmployeeId: ctx.employeeId,
    })
  })

export const getPosRolesMatrixServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  const ctx = await requireAuthorizedPosContext({
    requiredPermission: 'pos.admin.roles.view',
  })
  return posEmployeeService.getPosRolesAndMatrix(ctx.companyId)
})

