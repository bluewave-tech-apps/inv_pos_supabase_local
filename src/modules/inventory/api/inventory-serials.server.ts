/**
 * Serial Number Server Functions
 * Feature: 006-inventory-items-tracking (US6 / T053)
 */

import { createServerFn } from '@tanstack/react-start'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  RegisterSerialNumbersSchema,
  TransitionSerialStatusSchema,
  ListSerialNumbersQuerySchema,
  LookupSerialInputSchema,
} from '../schemas/inventory-serial.schema'
import {
  getSerialNumbers,
  registerSerialNumbers,
  transitionSerialStatus,
  lookupSerialNumber,
} from '../services/inventory-serial.service'

export const getSerialNumbersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListSerialNumbersQuerySchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return getSerialNumbers(ctx.companyId, data)
  })

export const registerSerialNumbersServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RegisterSerialNumbersSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.serials.manage',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return registerSerialNumbers(ctx.companyId, data, ctx.employeeId)
  })

export const transitionSerialStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TransitionSerialStatusSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.serials.manage',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return transitionSerialStatus(ctx.companyId, data, ctx.employeeId)
  })

export const lookupSerialServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => LookupSerialInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    return lookupSerialNumber(ctx.companyId, data.serialNumber)
  })

