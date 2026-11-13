/**
 * POS Terminals & Warehouse Configuration Server Functions
 * Feature: 014-pos-management-module (US1: T021)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { posTerminalService } from '../services/pos-terminal.service'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'
import {
  CreatePosTerminalInputSchema,
  PosTerminalStatusSchema,
  PosTerminalTypeSchema,
  SetTerminalWarehousesSchema,
  TerminalStatusTransitionSchema,
  UpdatePosTerminalInputSchema,
} from '../schemas/pos-terminals.schema'

export const listAdminTerminalsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        status: PosTerminalStatusSchema.optional(),
        terminalType: PosTerminalTypeSchema.optional(),
        search: z.string().optional(),
        includeDeleted: z.boolean().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(20),
        sortBy: z
          .enum(['terminalCode', 'name', 'status', 'createdAt', 'updatedAt'])
          .default('terminalCode'),
        sortDir: z.enum(['asc', 'desc']).default('asc'),
      })
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.view',
    })
    return posTerminalService.listTerminalsV2({
      companyId: ctx.companyId,
      ...data,
    })
  })

export const getAdminTerminalDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ terminalId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.view',
    })
    return posTerminalService.getTerminalDetail(data.terminalId, ctx.companyId)
  })

export const getTerminalAdminLookupsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.view',
    })
    return posTerminalService.listTerminalAdminLookups(ctx.companyId)
  }
)

export const createAdminTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        payload: CreatePosTerminalInputSchema,
        initialStatus: z.enum(['DRAFT', 'ACTIVE']).default('DRAFT'),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission:
        data.initialStatus === 'ACTIVE' ? 'pos.terminal.activate' : 'pos.terminal.create',
    })
    return posTerminalService.createTerminalV2({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data: data.payload,
      initialStatus: data.initialStatus,
    })
  })

export const updateAdminTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().min(1),
        payload: UpdatePosTerminalInputSchema,
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.update',
    })
    return posTerminalService.updateTerminal({
      companyId: ctx.companyId,
      terminalId: data.terminalId,
      actorEmployeeId: ctx.employeeId,
      data: data.payload,
    })
  })

export const transitionTerminalStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TerminalStatusTransitionSchema.parse(data))
  .handler(async ({ data }) => {
    const permMap: Record<string, string> = {
      ACTIVE: 'pos.terminal.activate',
      SUSPENDED: 'pos.terminal.suspend',
      DECOMMISSIONED: 'pos.terminal.decommission',
    }
    const requiredPermission = permMap[data.targetStatus] ?? 'pos.terminal.update'
    const ctx = await requireAuthorizedPosContext({ requiredPermission })
    return posTerminalService.transitionTerminalStatus({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const softDeleteDraftTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().min(1),
        reason: z.string().max(500).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.delete',
    })
    return posTerminalService.softDeleteDraftTerminal({
      companyId: ctx.companyId,
      terminalId: data.terminalId,
      actorEmployeeId: ctx.employeeId,
      reason: data.reason,
    })
  })

export const setTerminalWarehousesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SetTerminalWarehousesSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.warehouses.manage',
    })
    return posTerminalService.setTerminalWarehouses({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

export const getTerminalActivityHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().min(1),
        limit: z.number().int().min(1).max(200).default(50),
        offset: z.number().int().min(0).default(0),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.view',
    })
    return posTerminalService.getTerminalActivityHistory(
      ctx.companyId,
      data.terminalId,
      data.limit,
      data.offset
    )
  })
