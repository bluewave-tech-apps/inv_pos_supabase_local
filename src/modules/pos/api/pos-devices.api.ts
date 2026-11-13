/**
 * POS Hardware Devices & Terminal Printers Server Functions (US6: T050)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  ConfigureTerminalPrinterSchema,
  PosDeviceStatusSchema,
  RegisterPosDeviceSchema,
  UpdatePosDeviceStatusSchema,
} from '../schemas/pos-terminals.schema'
import { posDeviceService } from '../services/pos-device.service'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'

export const listPosDevicesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        terminalId: z.string().optional(),
        status: PosDeviceStatusSchema.optional(),
        search: z.string().optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.view',
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.listDevices({
      companyId: ctx.companyId,
      ...data,
    })
  })

export const registerPosDeviceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RegisterPosDeviceSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.manage',
      terminalId: data.posTerminalId ?? undefined,
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.registerDevice({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      data,
    })
  })

export const updatePosDeviceStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdatePosDeviceStatusSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.manage',
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.updateDeviceStatus({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      data,
    })
  })

export const assignPosDeviceTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        deviceId: z.string().uuid(),
        terminalId: z.string().min(1).nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.manage',
      terminalId: data.terminalId ?? undefined,
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.assignDeviceToTerminal({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      deviceId: data.deviceId,
      terminalId: data.terminalId,
    })
  })

export const recordPosDeviceHeartbeatServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        deviceId: z.string().uuid(),
        ipAddress: z.string().max(45).optional().nullable(),
        appVersion: z.string().max(40).optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.view',
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.recordHeartbeat({
      companyId: ctx.companyId,
      deviceId: data.deviceId,
      ipAddress: data.ipAddress,
      appVersion: data.appVersion,
    })
  })

export const listPosPrintersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        activeOnly: z.boolean().optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.view',
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.listPrinters({
      companyId: ctx.companyId,
      terminalId: data?.terminalId,
      activeOnly: data?.activeOnly,
    })
  })

export const configurePosPrinterServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        printerId: z.string().uuid().optional(),
      })
      .merge(ConfigureTerminalPrinterSchema)
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.manage',
      terminalId: data.posTerminalId,
      requireAssignedToTerminal: false,
    })
    const { printerId, ...printerPayload } = data
    return await posDeviceService.configurePrinter({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      printerId,
      data: printerPayload,
    })
  })

export const deactivatePosPrinterServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ printerId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.device.manage',
      requireAssignedToTerminal: false,
    })
    return await posDeviceService.deactivatePrinter({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      printerId: data.printerId,
    })
  })

