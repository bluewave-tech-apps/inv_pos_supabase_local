/**
 * POS Hierarchical Settings & Terminal Payment Methods Server Functions (US6: T050)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import {
  BulkUpsertPosSettingsSchema,
  ConfigureTerminalPaymentMethodSchema,
  PosSettingGroupSchema,
  PosSettingScopeSchema,
  UpsertPosSettingSchema,
} from '../schemas/pos-terminals.schema'
import { POS_SETTING_DEFAULTS, posSettingsService } from '../services/pos-settings.service'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'

export const getPosSettingsHierarchyOptionsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.settings.view',
      legacyAliasPermission: 'pos.payment_method.view',
      requireAssignedToTerminal: false,
    })

    const [branches, stores, warehouses, terminals] = await Promise.all([
      prisma.branch.findMany({
        where: { companyId: ctx.companyId, isActive: true },
        select: { id: true, branchCode: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.store.findMany({
        where: { branch: { companyId: ctx.companyId }, isActive: true },
        select: { id: true, storeCode: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
      prisma.warehouse.findMany({
        where: { branch: { companyId: ctx.companyId }, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
        select: { id: true, warehouseCode: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
      prisma.posTerminal.findMany({
        where: { companyId: ctx.companyId, deletedAt: null },
        select: {
          id: true,
          terminalCode: true,
          name: true,
          branchId: true,
          storeId: true,
          status: true,
        },
        orderBy: { terminalCode: 'asc' },
      }),
    ])

    return {
      branches: branches.map((b) => ({
        id: b.id.toString(),
        code: b.branchCode,
        name: b.name,
      })),
      stores: stores.map((s) => ({
        id: s.id,
        code: s.storeCode,
        name: s.name,
        branchId: s.branchId.toString(),
      })),
      warehouses: warehouses.map((w) => ({
        id: w.id.toString(),
        code: w.warehouseCode,
        name: w.name,
        branchId: w.branchId.toString(),
      })),
      terminals: terminals.map((t) => ({
        id: t.id,
        code: t.terminalCode,
        name: t.name,
        branchId: t.branchId.toString(),
        storeId: t.storeId,
        status: t.status,
      })),
      defaults: POS_SETTING_DEFAULTS,
    }
  }
)

export const listScopedPosSettingsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        scopeType: PosSettingScopeSchema.optional(),
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        posTerminalId: z.string().optional(),
        settingGroup: PosSettingGroupSchema.optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.settings.view',
      terminalId: data?.posTerminalId,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.listScopedSettings({
      companyId: ctx.companyId,
      ...data,
    })
  })

export const resolveEffectivePosSettingsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        posTerminalId: z.string().optional(),
        settingGroup: PosSettingGroupSchema.optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.settings.view',
      legacyAliasPermission: 'pos.sale.create',
      terminalId: data?.posTerminalId,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.resolveEffectiveSettings({
      companyId: ctx.companyId,
      ...data,
    })
  })

export const upsertPosSettingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpsertPosSettingSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.settings.manage',
      terminalId: data.posTerminalId ?? undefined,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.upsertSetting({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      data,
    })
  })

export const bulkUpsertPosSettingsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => BulkUpsertPosSettingsSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.settings.manage',
      terminalId: data.posTerminalId ?? undefined,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.bulkUpsertSettings({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      data,
    })
  })

export const listTerminalPaymentMethodsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ terminalId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.payment_method.view',
      legacyAliasPermission: 'pos.sale.create',
      terminalId: data.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.listTerminalPaymentMethods({
      companyId: ctx.companyId,
      terminalId: data.terminalId,
    })
  })

export const getPosEffectivePaymentMethodsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ terminalId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.payment_method.view',
      legacyAliasPermission: 'pos.sale.create',
      terminalId: data.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.resolveEffectiveTerminalPaymentMethods({
      companyId: ctx.companyId,
      terminalId: data.terminalId,
    })
  })

export const configureTerminalPaymentMethodServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ConfigureTerminalPaymentMethodSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.payment_method.manage',
      terminalId: data.posTerminalId,
      requireAssignedToTerminal: false,
    })
    return await posSettingsService.configureTerminalPaymentMethod({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      data,
    })
  })

