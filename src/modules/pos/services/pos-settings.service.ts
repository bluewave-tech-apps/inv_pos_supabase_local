/**
 * POS Hierarchical Settings & Payment Method Configuration Service
 * Feature: 014-pos-management-module (US6: T049)
 *
 * Resolves 4-level hierarchical precedence:
 *   COMPANY -> BRANCH -> STORE -> TERMINAL
 * across all 7 POS setting groups with Zod-validated schema rules per group.
 */

import { z } from 'zod'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  BulkUpsertPosSettingsSchema,
  ConfigureTerminalPaymentMethodSchema,
  UpsertPosSettingSchema,
} from '../schemas/pos-terminals.schema'
import type {
  PaymentMethod,
  PosEffectivePaymentMethodsResponse,
  PosJsonObject,
  PosSettingGroup,
  PosSettingScope,
  PosTerminalPaymentMethodDto,
} from '../types/pos.types'
import { resolveEffectivePaymentMethodsList } from '../utils/pos-payment-methods'
import { posAuditService } from './pos-audit.service'

export type PosSettingPrimitive = string | number | boolean | null
export type PosSettingValue =
  | PosSettingPrimitive
  | PosJsonObject
  | Array<PosSettingPrimitive | PosJsonObject>

export interface PosSettingRecordDto {
  id: string
  companyId: string
  scopeType: PosSettingScope
  branchId: string | null
  storeId: string | null
  posTerminalId: string | null
  settingGroup: PosSettingGroup
  settingKey: string
  settingValue: PosSettingValue
  updatedByEmployeeId: string | null
  updatedAt: string
}

export interface ResolvedPosSettingEntry {
  value: PosSettingValue
  sourceScope: PosSettingScope | 'SYSTEM_DEFAULT'
  settingGroup: PosSettingGroup
  settingKey: string
}

export const POS_SETTING_DEFAULTS: Record<PosSettingGroup, Record<string, PosSettingValue>> = {
  GENERAL: {
    default_currency_code: 'EGP',
    require_customer_on_sale: false,
    auto_logout_minutes: 30,
    pin_max_attempts: 5,
    pin_lockout_minutes: 15,
    max_cashier_refund_amount: 1000,
    max_refund_without_approval: 500,
  },
  CHECKOUT: {
    max_cashier_discount_percent: 15,
    require_price_list: false,
    allow_price_override: false,
    require_reason_on_discount: true,
    allow_suspended_carts: true,
    enable_barcode_auto_add: true,
    rounding_increment: 0,
  },
  PAYMENT: {
    allow_split_payments: true,
    max_payment_methods_per_sale: 4,
    allow_over_tender_cash_only: true,
    require_reference_for_card: false,
    gift_card_provider: 'default-reference',
  },
  INVENTORY: {
    return_window_days: 30,
    quarantine_warehouse_id: null,
    default_stock_check_mode: 'STRICT',
    allow_cross_branch_warehouse_view: false,
  },
  REGISTER: {
    cash_variance_tolerance_amount: 5,
    require_blind_cash_count: false,
    require_denomination_breakdown: false,
    allow_shared_store_registers: true,
  },
  RECEIPT: {
    receipt_header: 'Thank you for shopping with us',
    receipt_footer: 'Returns accepted with original receipt within policy window',
    show_cashier_name: true,
    show_tax_breakdown: true,
    auto_print_after_checkout: true,
    default_paper_size: 'THERMAL_80MM',
    reprint_requires_manager: false,
  },
  OFFLINE: {
    max_offline_sale_amount: 1500,
    max_offline_queue_count: 50,
    max_offline_hours: 24,
    sync_batch_size: 20,
  },
}

const KNOWN_KEY_VALIDATORS: Record<PosSettingGroup, Record<string, z.ZodTypeAny>> = {
  GENERAL: {
    default_currency_code: z.string().trim().min(3).max(5),
    require_customer_on_sale: z.boolean(),
    auto_logout_minutes: z.number().int().min(0).max(1440),
    pin_max_attempts: z.number().int().min(1).max(20),
    pin_lockout_minutes: z.number().int().min(1).max(1440),
    max_cashier_refund_amount: z.number().nonnegative(),
    max_refund_without_approval: z.number().nonnegative(),
  },
  CHECKOUT: {
    max_cashier_discount_percent: z.number().min(0).max(100),
    require_price_list: z.boolean(),
    allow_price_override: z.boolean(),
    require_reason_on_discount: z.boolean(),
    allow_suspended_carts: z.boolean(),
    enable_barcode_auto_add: z.boolean(),
    rounding_increment: z.number().nonnegative().max(100),
  },
  PAYMENT: {
    allow_split_payments: z.boolean(),
    max_payment_methods_per_sale: z.number().int().min(1).max(10),
    allow_over_tender_cash_only: z.boolean(),
    require_reference_for_card: z.boolean(),
    gift_card_provider: z.string().trim().min(2).max(60),
  },
  INVENTORY: {
    return_window_days: z.number().int().min(0).max(3650),
    quarantine_warehouse_id: z.string().trim().min(1).nullable(),
    default_stock_check_mode: z.enum(['STRICT', 'WARN']),
    allow_cross_branch_warehouse_view: z.boolean(),
  },
  REGISTER: {
    cash_variance_tolerance_amount: z.number().nonnegative(),
    require_blind_cash_count: z.boolean(),
    require_denomination_breakdown: z.boolean(),
    allow_shared_store_registers: z.boolean(),
  },
  RECEIPT: {
    receipt_header: z.string().max(500),
    receipt_footer: z.string().max(500),
    show_cashier_name: z.boolean(),
    show_tax_breakdown: z.boolean(),
    auto_print_after_checkout: z.boolean(),
    default_paper_size: z.enum(['A4', 'A5', 'THERMAL_80MM', 'THERMAL_58MM']),
    reprint_requires_manager: z.boolean(),
  },
  OFFLINE: {
    max_offline_sale_amount: z.number().nonnegative(),
    max_offline_queue_count: z.number().int().min(0).max(5000),
    max_offline_hours: z.number().int().min(1).max(720),
    sync_batch_size: z.number().int().min(1).max(100),
  },
}

const SCOPE_ORDER: PosSettingScope[] = ['COMPANY', 'BRANCH', 'STORE', 'TERMINAL']

export class PosSettingsService {
  validateSettingValue(
    settingGroup: PosSettingGroup,
    settingKey: string,
    value: unknown
  ): Prisma.InputJsonValue {
    const validator = KNOWN_KEY_VALIDATORS[settingGroup]?.[settingKey]
    if (validator) {
      return validator.parse(value) as Prisma.InputJsonValue
    }
    return z
      .union([z.string(), z.number(), z.boolean(), z.null(), z.record(z.unknown()), z.array(z.unknown())])
      .parse(value) as Prisma.InputJsonValue
  }

  private async resolveScopeIds(
    companyId: bigint,
    input: {
      scopeType: PosSettingScope
      branchId?: string | null
      storeId?: string | null
      posTerminalId?: string | null
    }
  ): Promise<{ branchId: bigint | null; storeId: string | null; posTerminalId: string | null }> {
    if (input.scopeType === 'COMPANY') {
      return { branchId: null, storeId: null, posTerminalId: null }
    }

    if (input.scopeType === 'BRANCH') {
      if (!input.branchId) {
        throw new Error('branchId is required for BRANCH-scoped POS settings.')
      }
      const br = await prisma.branch.findFirst({
        where: { id: BigInt(input.branchId), companyId },
        select: { id: true },
      })
      if (!br) {
        throw new Error(`Branch #${input.branchId} not found in company.`)
      }
      return { branchId: br.id, storeId: null, posTerminalId: null }
    }

    if (input.scopeType === 'STORE') {
      if (!input.storeId) {
        throw new Error('storeId is required for STORE-scoped POS settings.')
      }
      const st = await prisma.store.findFirst({
        where: { id: input.storeId, branch: { companyId } },
        select: { id: true, branchId: true },
      })
      if (!st) {
        throw new Error(`Store #${input.storeId} not found in company.`)
      }
      return { branchId: st.branchId, storeId: st.id, posTerminalId: null }
    }

    // TERMINAL
    if (!input.posTerminalId) {
      throw new Error('posTerminalId is required for TERMINAL-scoped POS settings.')
    }
    const term = await prisma.posTerminal.findFirst({
      where: { id: input.posTerminalId, companyId, deletedAt: null },
      select: { id: true, branchId: true, storeId: true },
    })
    if (!term) {
      throw new Error(`POS Terminal #${input.posTerminalId} not found in company.`)
    }
    return { branchId: term.branchId, storeId: term.storeId, posTerminalId: term.id }
  }

  async upsertSetting(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    data: unknown
  }): Promise<PosSettingRecordDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null
    const validated = UpsertPosSettingSchema.parse(params.data)
    const validatedVal = this.validateSettingValue(
      validated.settingGroup,
      validated.settingKey,
      validated.settingValue
    )
    const scopeIds = await this.resolveScopeIds(companyId, validated)

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.posSetting.findFirst({
        where: {
          companyId,
          scopeType: validated.scopeType,
          branchId: scopeIds.branchId,
          storeId: scopeIds.storeId,
          posTerminalId: scopeIds.posTerminalId,
          settingGroup: validated.settingGroup,
          settingKey: validated.settingKey,
        },
      })

      const row = existing
        ? await tx.posSetting.update({
            where: { id: existing.id },
            data: {
              settingValue: validatedVal,
              updatedByEmployeeId: actorId,
            },
          })
        : await tx.posSetting.create({
            data: {
              companyId,
              scopeType: validated.scopeType,
              branchId: scopeIds.branchId,
              storeId: scopeIds.storeId,
              posTerminalId: scopeIds.posTerminalId,
              settingGroup: validated.settingGroup,
              settingKey: validated.settingKey,
              settingValue: validatedVal,
              updatedByEmployeeId: actorId,
            },
          })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: actorId,
        eventType: 'POS_SETTINGS_UPDATED',
        targetEntityType: 'POS_SETTINGS',
        targetEntityId: row.id,
        terminalId: scopeIds.posTerminalId,
        oldValues: existing
          ? {
              companyId: companyId.toString(),
              scopeType: existing.scopeType,
              settingGroup: existing.settingGroup,
              settingKey: existing.settingKey,
              settingValue: existing.settingValue,
            }
          : null,
        newValues: {
          companyId: companyId.toString(),
          scopeType: row.scopeType,
          settingGroup: row.settingGroup,
          settingKey: row.settingKey,
          settingValue: row.settingValue,
        },
      })

      return row
    })

    return this.mapSettingDto(saved)
  }

  async bulkUpsertSettings(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    authUserId?: string | null
    data: unknown
  }): Promise<PosSettingRecordDto[]> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null
    const validated = BulkUpsertPosSettingsSchema.parse(params.data)
    const scopeIds = await this.resolveScopeIds(companyId, validated)

    const results = await prisma.$transaction(async (tx) => {
      const updatedRows = []
      for (const entry of validated.entries) {
        const val = this.validateSettingValue(
          validated.settingGroup,
          entry.settingKey,
          entry.settingValue
        )
        const existing = await tx.posSetting.findFirst({
          where: {
            companyId,
            scopeType: validated.scopeType,
            branchId: scopeIds.branchId,
            storeId: scopeIds.storeId,
            posTerminalId: scopeIds.posTerminalId,
            settingGroup: validated.settingGroup,
            settingKey: entry.settingKey,
          },
        })
        const row = existing
          ? await tx.posSetting.update({
              where: { id: existing.id },
              data: { settingValue: val, updatedByEmployeeId: actorId },
            })
          : await tx.posSetting.create({
              data: {
                companyId,
                scopeType: validated.scopeType,
                branchId: scopeIds.branchId,
                storeId: scopeIds.storeId,
                posTerminalId: scopeIds.posTerminalId,
                settingGroup: validated.settingGroup,
                settingKey: entry.settingKey,
                settingValue: val,
                updatedByEmployeeId: actorId,
              },
            })
        updatedRows.push(row)
      }

      await posAuditService.recordInTx(tx, {
        companyId,
        actorAuthId: params.authUserId ?? undefined,
        actorEmployeeId: actorId,
        eventType: 'POS_SETTINGS_BULK_UPDATED',
        targetEntityType: 'POS_SETTINGS',
        targetEntityId:
          scopeIds.posTerminalId ??
          scopeIds.storeId ??
          scopeIds.branchId?.toString() ??
          companyId.toString(),
        terminalId: scopeIds.posTerminalId,
        newValues: {
          companyId: companyId.toString(),
          scopeType: validated.scopeType,
          settingGroup: validated.settingGroup,
          keys: validated.entries.map((e) => e.settingKey),
        },
      })

      return updatedRows
    })

    return results.map((r) => this.mapSettingDto(r))
  }

  /**
   * Resolves effective POS settings using 4-tier hierarchy:
   * SYSTEM_DEFAULT -> COMPANY -> BRANCH -> STORE -> TERMINAL.
   */
  async resolveEffectiveSettings(params: {
    companyId: string | bigint
    branchId?: string | bigint
    storeId?: string
    posTerminalId?: string
    settingGroup?: PosSettingGroup
  }): Promise<{
    values: Record<PosSettingGroup, Record<string, PosSettingValue>>
    entries: Record<string, ResolvedPosSettingEntry>
  }> {
    const companyId = BigInt(String(params.companyId))
    let resolvedBranchId = params.branchId !== undefined ? BigInt(String(params.branchId)) : null
    let resolvedStoreId = params.storeId ?? null
    const resolvedTerminalId = params.posTerminalId ?? null

    if (resolvedTerminalId) {
      const t = await prisma.posTerminal.findFirst({
        where: { id: resolvedTerminalId, companyId },
        select: { branchId: true, storeId: true },
      })
      if (t) {
        resolvedBranchId = t.branchId
        resolvedStoreId = t.storeId
      }
    } else if (resolvedStoreId && resolvedBranchId === null) {
      const s = await prisma.store.findFirst({
        where: { id: resolvedStoreId, branch: { companyId } },
        select: { branchId: true },
      })
      if (s) {
        resolvedBranchId = s.branchId
      }
    }

    const scopeClauses: Prisma.PosSettingWhereInput[] = [{ scopeType: 'COMPANY' }]
    if (resolvedBranchId !== null) {
      scopeClauses.push({ scopeType: 'BRANCH', branchId: resolvedBranchId })
    }
    if (resolvedStoreId !== null) {
      scopeClauses.push({ scopeType: 'STORE', storeId: resolvedStoreId })
    }
    if (resolvedTerminalId !== null) {
      scopeClauses.push({ scopeType: 'TERMINAL', posTerminalId: resolvedTerminalId })
    }

    const dbRows = await prisma.posSetting.findMany({
      where: {
        companyId,
        ...(params.settingGroup ? { settingGroup: params.settingGroup } : {}),
        OR: scopeClauses,
      },
    })

    const values: Record<PosSettingGroup, Record<string, PosSettingValue>> = {
      GENERAL: { ...POS_SETTING_DEFAULTS.GENERAL },
      CHECKOUT: { ...POS_SETTING_DEFAULTS.CHECKOUT },
      PAYMENT: { ...POS_SETTING_DEFAULTS.PAYMENT },
      INVENTORY: { ...POS_SETTING_DEFAULTS.INVENTORY },
      REGISTER: { ...POS_SETTING_DEFAULTS.REGISTER },
      RECEIPT: { ...POS_SETTING_DEFAULTS.RECEIPT },
      OFFLINE: { ...POS_SETTING_DEFAULTS.OFFLINE },
    }
    const entries: Record<string, ResolvedPosSettingEntry> = {}

    const targetGroups = params.settingGroup
      ? [params.settingGroup]
      : (Object.keys(POS_SETTING_DEFAULTS) as PosSettingGroup[])

    for (const grp of targetGroups) {
      for (const [key, defVal] of Object.entries(POS_SETTING_DEFAULTS[grp])) {
        entries[`${grp}.${key}`] = {
          value: defVal,
          sourceScope: 'SYSTEM_DEFAULT',
          settingGroup: grp,
          settingKey: key,
        }
      }
    }

    // Apply in strict precedence order: COMPANY -> BRANCH -> STORE -> TERMINAL
    for (const scope of SCOPE_ORDER) {
      for (const row of dbRows) {
        if (row.scopeType !== scope) continue
        const grp = row.settingGroup as PosSettingGroup
        const typedVal = row.settingValue as PosSettingValue
        values[grp][row.settingKey] = typedVal
        entries[`${grp}.${row.settingKey}`] = {
          value: typedVal,
          sourceScope: scope,
          settingGroup: grp,
          settingKey: row.settingKey,
        }
      }
    }

    return { values, entries }
  }

  async listScopedSettings(params: {
    companyId: string | bigint
    scopeType?: PosSettingScope
    branchId?: string | bigint
    storeId?: string
    posTerminalId?: string
    settingGroup?: PosSettingGroup
  }): Promise<PosSettingRecordDto[]> {
    const companyId = BigInt(String(params.companyId))
    const rows = await prisma.posSetting.findMany({
      where: {
        companyId,
        ...(params.scopeType ? { scopeType: params.scopeType } : {}),
        ...(params.branchId !== undefined ? { branchId: BigInt(String(params.branchId)) } : {}),
        ...(params.storeId ? { storeId: params.storeId } : {}),
        ...(params.posTerminalId ? { posTerminalId: params.posTerminalId } : {}),
        ...(params.settingGroup ? { settingGroup: params.settingGroup } : {}),
      },
      orderBy: [{ settingGroup: 'asc' }, { scopeType: 'asc' }, { settingKey: 'asc' }],
    })
    return rows.map((r) => this.mapSettingDto(r))
  }

  async configureTerminalPaymentMethod(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosTerminalPaymentMethodDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId =
      params.actorEmployeeId !== undefined && params.actorEmployeeId !== null
        ? BigInt(String(params.actorEmployeeId))
        : null
    const validated = ConfigureTerminalPaymentMethodSchema.parse(params.data)

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.posTerminalId, companyId, deletedAt: null },
      select: { id: true },
    })
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.posTerminalId} not found.`)
    }

    const minNum = validated.minAmount ? Number(validated.minAmount) : null
    const maxNum = validated.maxAmount ? Number(validated.maxAmount) : null
    if (minNum !== null && maxNum !== null && minNum > maxNum) {
      throw new Error('Minimum tender amount cannot exceed maximum tender amount.')
    }

    const row = await prisma.$transaction(async (tx) => {
      const pm = await tx.posTerminalPaymentMethod.upsert({
        where: {
          posTerminalId_paymentMethod: {
            posTerminalId: terminal.id,
            paymentMethod: validated.paymentMethod,
          },
        },
        update: {
          isEnabled: validated.isEnabled,
          requiresReference: validated.requiresReference,
          allowRefund: validated.allowRefund,
          minAmount: validated.minAmount ? new Prisma.Decimal(validated.minAmount) : null,
          maxAmount: validated.maxAmount ? new Prisma.Decimal(validated.maxAmount) : null,
          gatewayProvider: validated.gatewayProvider ?? null,
          gatewayConfig: (validated.gatewayConfig as Prisma.InputJsonValue) ?? Prisma.JsonNull,
          displayOrder: validated.displayOrder,
          updatedByEmployeeId: actorId,
        },
        create: {
          companyId,
          posTerminalId: terminal.id,
          paymentMethod: validated.paymentMethod,
          isEnabled: validated.isEnabled,
          requiresReference: validated.requiresReference,
          allowRefund: validated.allowRefund,
          minAmount: validated.minAmount ? new Prisma.Decimal(validated.minAmount) : null,
          maxAmount: validated.maxAmount ? new Prisma.Decimal(validated.maxAmount) : null,
          gatewayProvider: validated.gatewayProvider ?? null,
          gatewayConfig: (validated.gatewayConfig as Prisma.InputJsonValue) ?? undefined,
          displayOrder: validated.displayOrder,
          updatedByEmployeeId: actorId,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_PAYMENT_METHOD_CONFIGURED',
        targetEntityType: 'POS_PAYMENT_METHOD',
        targetEntityId: pm.id,
        terminalId: terminal.id,
        newValues: {
          companyId: companyId.toString(),
          paymentMethod: pm.paymentMethod,
          isEnabled: pm.isEnabled,
          allowRefund: pm.allowRefund,
          minAmount: pm.minAmount?.toString() ?? null,
          maxAmount: pm.maxAmount?.toString() ?? null,
        },
      })

      return pm
    })

    return this.mapPaymentMethodDto(row)
  }

  async listTerminalPaymentMethods(params: {
    companyId: string | bigint
    terminalId: string
  }): Promise<PosTerminalPaymentMethodDto[]> {
    const companyId = BigInt(String(params.companyId))
    const rows = await prisma.posTerminalPaymentMethod.findMany({
      where: { companyId, posTerminalId: params.terminalId },
      orderBy: [{ displayOrder: 'asc' }, { paymentMethod: 'asc' }],
    })
    return rows.map((r) => this.mapPaymentMethodDto(r))
  }

  /**
   * Resolves effective payment methods for a POS terminal:
   * - Sales Channel active methods are the primary source of truth when configured on the channel,
   *   intersected with terminal capability toggles & explicit PosTerminalPaymentMethod overrides.
   * - Falls back to terminal rules / system defaults only when the channel has 0 configured rows.
   */
  async resolveEffectiveTerminalPaymentMethods(params: {
    companyId: string | bigint
    terminalId: string
  }): Promise<PosEffectivePaymentMethodsResponse> {
    const companyId = BigInt(String(params.companyId))
    const terminal = await prisma.posTerminal.findFirst({
      where: { id: params.terminalId, companyId, deletedAt: null },
      select: {
        id: true,
        salesChannelId: true,
        allowCashSales: true,
        allowCardSales: true,
        salesChannelRef: {
          select: {
            id: true,
            code: true,
            name: true,
            nameAr: true,
          },
        },
      },
    })

    if (!terminal) {
      throw new Error(`POS Terminal #${params.terminalId} not found.`)
    }

    const terminalMethods = await prisma.posTerminalPaymentMethod.findMany({
      where: { companyId, posTerminalId: terminal.id },
      orderBy: [{ displayOrder: 'asc' }, { paymentMethod: 'asc' }],
    })

    let channelTotalConfiguredCount = 0
    let activeChannelMethods: Array<{
      id: string
      paymentMethodId: string
      code: string
      name: string
      nameAr: string | null
      legacyEnumValue: PaymentMethod
      priority: number
      requiresReference: boolean
      supportsRefund: boolean
    }> = []

    if (terminal.salesChannelId) {
      const [totalCount, activeRows] = await Promise.all([
        prisma.salesChannelPaymentMethod.count({
          where: {
            companyId,
            salesChannelId: terminal.salesChannelId,
          },
        }),
        prisma.salesChannelPaymentMethod.findMany({
          where: {
            companyId,
            salesChannelId: terminal.salesChannelId,
            isActive: true,
            paymentMethod: { isActive: true },
          },
          include: {
            paymentMethod: {
              select: {
                code: true,
                name: true,
                nameAr: true,
                legacyEnumValue: true,
                requiresReference: true,
                supportsRefund: true,
              },
            },
          },
          orderBy: [{ priority: 'asc' }, { paymentMethod: { code: 'asc' } }],
        }),
      ])

      channelTotalConfiguredCount = totalCount
      activeChannelMethods = activeRows.map((r) => ({
        id: r.id,
        paymentMethodId: r.paymentMethodId,
        code: r.paymentMethod.code,
        name: r.paymentMethod.name,
        nameAr: r.paymentMethod.nameAr,
        legacyEnumValue: r.paymentMethod.legacyEnumValue as PaymentMethod,
        priority: r.priority,
        requiresReference: r.paymentMethod.requiresReference,
        supportsRefund: r.paymentMethod.supportsRefund,
      }))
    }

    const resolved = resolveEffectivePaymentMethodsList({
      channelMethods: activeChannelMethods,
      channelTotalConfiguredCount,
      terminalMethods: terminalMethods.map((tm) => ({
        paymentMethod: tm.paymentMethod as PaymentMethod,
        isEnabled: tm.isEnabled,
        requiresReference: tm.requiresReference,
        allowRefund: tm.allowRefund,
        minAmount: tm.minAmount?.toString() ?? null,
        maxAmount: tm.maxAmount?.toString() ?? null,
        displayOrder: tm.displayOrder,
      })),
      allowCashSales: terminal.allowCashSales ?? true,
      allowCardSales: terminal.allowCardSales ?? true,
    })

    return {
      terminalId: terminal.id,
      salesChannelId: terminal.salesChannelId ?? terminal.salesChannelRef?.id ?? null,
      salesChannelCode: terminal.salesChannelRef?.code ?? null,
      salesChannelName: terminal.salesChannelRef?.name ?? null,
      salesChannelNameAr: terminal.salesChannelRef?.nameAr ?? null,
      channelHasConfiguredMethods: resolved.channelHasConfiguredMethods,
      methods: resolved.methods,
    }
  }

  private mapSettingDto(row: any): PosSettingRecordDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      scopeType: row.scopeType as PosSettingScope,
      branchId: row.branchId?.toString() ?? null,
      storeId: row.storeId ?? null,
      posTerminalId: row.posTerminalId ?? null,
      settingGroup: row.settingGroup as PosSettingGroup,
      settingKey: row.settingKey,
      settingValue: row.settingValue as PosSettingValue,
      updatedByEmployeeId: row.updatedByEmployeeId?.toString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapPaymentMethodDto(row: any): PosTerminalPaymentMethodDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      posTerminalId: row.posTerminalId,
      paymentMethod: row.paymentMethod as PaymentMethod,
      isEnabled: row.isEnabled,
      requiresReference: row.requiresReference,
      allowRefund: row.allowRefund,
      minAmount: row.minAmount ? Number(row.minAmount) : null,
      maxAmount: row.maxAmount ? Number(row.maxAmount) : null,
      gatewayProvider: row.gatewayProvider ?? null,
      gatewayConfig: (row.gatewayConfig as PosJsonObject) ?? null,
      displayOrder: row.displayOrder,
      updatedByEmployeeId: row.updatedByEmployeeId?.toString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const posSettingsService = new PosSettingsService()
