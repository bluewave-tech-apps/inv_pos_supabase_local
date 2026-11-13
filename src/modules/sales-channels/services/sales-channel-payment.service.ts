/**
 * Sales Channel Canonical Payment Methods Service (T036 / US3 — Q2 Option A)
 * Manages canonical `payment_methods` catalog + `sales_channel_payment_methods` enablement & checkout gating.
 * Feature: 015-sales-channels-management
 */

import type { PaymentMethod } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  ConfigureChannelPaymentMethodsContractSchema,
  CreatePaymentMethodCatalogContractSchema,
} from '../schemas/sales-channels-fulfillment.schema'
import type {
  PaymentMethodCatalogDto,
  SalesChannelPaymentMethodDto,
} from '../types/sales-channels.types'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export class SalesChannelPaymentError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelPaymentError'
  }
}

export class SalesChannelPaymentService {
  /**
   * Lists canonical payment_methods registered for the company.
   */
  async listPaymentMethodCatalog(
    companyId: string | bigint,
    includeInactive = false
  ): Promise<PaymentMethodCatalogDto[]> {
    const cid = BigInt(String(companyId))
    const rows = await prisma.paymentMethodCatalog.findMany({
      where: {
        companyId: cid,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
    })
    return rows.map((r) => this.mapCatalogDto(r))
  }

  /**
   * Registers a custom non-system payment method in canonical payment_methods.
   */
  async createCatalogPaymentMethod(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<PaymentMethodCatalogDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = CreatePaymentMethodCatalogContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
      })
    }

    const existing = await prisma.paymentMethodCatalog.findUnique({
      where: { companyId_code: { companyId, code: validated.code } },
      select: { id: true },
    })
    if (existing) {
      throw new SalesChannelPaymentError(
        `DUPLICATE_PAYMENT_METHOD: Code '${validated.code}' already exists in company catalog.`,
        'DUPLICATE_PAYMENT_METHOD'
      )
    }

    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.paymentMethodCatalog.create({
        data: {
          companyId,
          code: validated.code,
          name: validated.name,
          nameAr: validated.nameAr ?? null,
          legacyEnumValue: validated.legacyEnumValue as PaymentMethod,
          isSystem: false,
          isActive: validated.isActive,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'PAYMENT_METHOD_CATALOG',
        entityId: row.id,
        action: 'CREATED',
        newValues: {
          code: row.code,
          name: row.name,
          legacyEnumValue: row.legacyEnumValue,
          isActive: row.isActive,
        },
      })

      return row
    })

    return this.mapCatalogDto(created)
  }

  /**
   * Lists channel payment methods ordered by priority ASC, payment method code ASC.
   */
  async listChannelPaymentMethods(
    companyId: string | bigint,
    channelId: string
  ): Promise<SalesChannelPaymentMethodDto[]> {
    const cid = BigInt(String(companyId))
    const rows = await prisma.salesChannelPaymentMethod.findMany({
      where: { companyId: cid, salesChannelId: channelId },
      include: {
        paymentMethod: {
          select: {
            code: true,
            name: true,
            nameAr: true,
            legacyEnumValue: true,
          },
        },
      },
      orderBy: [{ priority: 'asc' }, { paymentMethod: { code: 'asc' } }],
    })
    return rows.map((r) => this.mapChannelMethodDto(r))
  }

  /**
   * Enables/disables & reprioritizes canonical payment methods allowed on a sales channel.
   */
  async configureChannelPaymentMethods(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelPaymentMethodDto[]> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = ConfigureChannelPaymentMethodsContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.payments.manage',
        salesChannelId: validated.channelId,
      })
    }

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      select: { id: true },
    })
    if (!channel) {
      throw new SalesChannelPaymentError(
        `Sales channel ${validated.channelId} not found.`,
        'NOT_FOUND'
      )
    }

    const methodIds = Array.from(new Set(validated.methods.map((m) => m.paymentMethodId)))
    const catalogMethods = await prisma.paymentMethodCatalog.findMany({
      where: { companyId, id: { in: methodIds } },
    })
    const catalogMap = new Map(catalogMethods.map((m) => [m.id, m]))

    for (const item of validated.methods) {
      const cat = catalogMap.get(item.paymentMethodId)
      if (!cat) {
        throw new SalesChannelPaymentError(
          `Payment method ${item.paymentMethodId} not found in company catalog.`,
          'NOT_FOUND'
        )
      }
      if (item.isActive && !cat.isActive) {
        throw new SalesChannelPaymentError(
          `INACTIVE_PAYMENT_METHOD: Payment method '${cat.code}' is disabled in the canonical catalog.`,
          'INACTIVE_PAYMENT_METHOD'
        )
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const item of validated.methods) {
        await tx.salesChannelPaymentMethod.upsert({
          where: {
            salesChannelId_paymentMethodId: {
              salesChannelId: channel.id,
              paymentMethodId: item.paymentMethodId,
            },
          },
          update: {
            isActive: item.isActive,
            priority: item.priority,
          },
          create: {
            companyId,
            salesChannelId: channel.id,
            paymentMethodId: item.paymentMethodId,
            isActive: item.isActive,
            priority: item.priority,
          },
        })
      }

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_PAYMENT_METHODS',
        entityId: channel.id,
        action: 'UPDATED',
        newValues: { methods: validated.methods },
      })
    })

    return this.listChannelPaymentMethods(companyId, channel.id)
  }

  /**
   * Fail-closed checkout & order-import helper verifying a tender code / legacyEnum is active for this channel.
   */
  async assertPaymentMethodAllowed(params: {
    companyId: string | bigint
    salesChannelId?: string | null
    channelId?: string | null
    paymentMethodCodeOrEnum?: string | null
    paymentMethodCode?: string | null
  }): Promise<{ paymentMethodId: string; code: string; legacyEnumValue: PaymentMethod }> {
    const rawCode = params.paymentMethodCodeOrEnum ?? params.paymentMethodCode ?? ''
    const normalized = rawCode.trim().toUpperCase()
    const companyIdBig = BigInt(String(params.companyId))
    const targetChannelId = params.salesChannelId ?? params.channelId!

    const rows = await prisma.salesChannelPaymentMethod.findMany({
      where: {
        companyId: companyIdBig,
        salesChannelId: targetChannelId,
        isActive: true,
        paymentMethod: { isActive: true },
      },
      include: { paymentMethod: true },
    })

    const matched = rows.find(
      (r) =>
        r.paymentMethod.code.toUpperCase() === normalized ||
        r.paymentMethod.legacyEnumValue.toUpperCase() === normalized
    )
    if (!matched) {
      throw new SalesChannelPaymentError(
        `PAYMENT_METHOD_NOT_ALLOWED_FOR_CHANNEL: Payment method '${rawCode}' is not active on channel ${targetChannelId}.`,
        'PAYMENT_METHOD_NOT_ALLOWED_FOR_CHANNEL'
      )
    }

    return {
      paymentMethodId: matched.paymentMethodId,
      code: matched.paymentMethod.code,
      legacyEnumValue: matched.paymentMethod.legacyEnumValue,
    }
  }

  private mapCatalogDto(row: {
    id: string
    companyId: bigint
    code: string
    name: string
    nameAr: string | null
    legacyEnumValue: PaymentMethod
    isSystem: boolean
    isActive: boolean
    createdAt: Date
    updatedAt: Date
  }): PaymentMethodCatalogDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      code: row.code,
      name: row.name,
      nameAr: row.nameAr,
      legacyEnumValue: row.legacyEnumValue,
      isSystem: row.isSystem,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapChannelMethodDto(row: {
    id: string
    companyId: bigint
    salesChannelId: string
    paymentMethodId: string
    isActive: boolean
    priority: number
    createdAt: Date
    updatedAt: Date
    paymentMethod: {
      code: string
      name: string
      nameAr: string | null
      legacyEnumValue: PaymentMethod
    }
  }): SalesChannelPaymentMethodDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      salesChannelId: row.salesChannelId,
      paymentMethodId: row.paymentMethodId,
      paymentMethodCode: row.paymentMethod.code,
      paymentMethodName: row.paymentMethod.name,
      paymentMethodNameAr: row.paymentMethod.nameAr,
      legacyEnumValue: row.paymentMethod.legacyEnumValue,
      isActive: row.isActive,
      priority: row.priority,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelPaymentService = new SalesChannelPaymentService()

