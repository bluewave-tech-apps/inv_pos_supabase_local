/**
 * Sales Channel Settings & Order Workflow Configuration Service (T022)
 * Feature: 015-sales-channels-management
 */

import {
  Prisma,
  type SalesChannelReservationPolicy,
  type SalesChannelShipmentTriggerStage,
} from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import {
  UpsertSalesChannelOrderSettingsContractSchema,
  UpsertSalesChannelSettingsContractSchema,
} from '../schemas/sales-channels-core.schema'
import type {
  SalesChannelOrderSettingsDto,
  SalesChannelSettingsDto,
} from '../types/sales-channels.types'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export class SalesChannelSettingsService {
  /**
   * Returns 1:1 commercial settings and order workflow settings for a channel.
   */
  async getSettings(
    companyId: string | bigint,
    channelId: string
  ): Promise<{
    settings: SalesChannelSettingsDto | null
    orderSettings: SalesChannelOrderSettingsDto | null
  }> {
    const cid = BigInt(String(companyId))
    const channel = await prisma.salesChannel.findFirst({
      where: { id: channelId, companyId: cid },
      include: { settings: true, orderSettings: true },
    })

    if (!channel) {
      throw new Error(`Sales channel ${channelId} not found.`)
    }

    return {
      settings: channel.settings ? this.mapSettingsDto(channel.settings) : null,
      orderSettings: channel.orderSettings
        ? this.mapOrderSettingsDto(channel.orderSettings)
        : null,
    }
  }

  /**
   * Validates and upserts general commercial settings (guest vs. customer exclusivity & order amount bounds).
   */
  async upsertSettings(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelSettingsDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpsertSalesChannelSettingsContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: validated.channelId,
      })
    }

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      include: { channelType: { select: { code: true } }, settings: true },
    })
    if (!channel) {
      throw new Error(`Sales channel ${validated.channelId} not found.`)
    }

    const minAmount =
      validated.minimumOrderAmount !== undefined &&
      validated.minimumOrderAmount !== null
        ? new Prisma.Decimal(validated.minimumOrderAmount)
        : null
    const maxAmount =
      validated.maximumOrderAmount !== undefined &&
      validated.maximumOrderAmount !== null
        ? new Prisma.Decimal(validated.maximumOrderAmount)
        : null

    const saved = await prisma.$transaction(async (tx) => {
      const row = await tx.salesChannelSettings.upsert({
        where: { salesChannelId: channel.id },
        create: {
          companyId,
          salesChannelId: channel.id,
          allowGuestCheckout: validated.allowGuestCheckout,
          requireCustomer: validated.requireCustomer,
          allowDiscount: validated.allowDiscount,
          allowReturns: validated.allowReturns,
          allowBackorders: validated.allowBackorders,
          minimumOrderAmount: minAmount,
          maximumOrderAmount: maxAmount,
        },
        update: {
          allowGuestCheckout: validated.allowGuestCheckout,
          requireCustomer: validated.requireCustomer,
          allowDiscount: validated.allowDiscount,
          allowReturns: validated.allowReturns,
          allowBackorders: validated.allowBackorders,
          minimumOrderAmount: minAmount,
          maximumOrderAmount: maxAmount,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_SETTINGS',
        entityId: row.id,
        action: channel.settings ? 'UPDATED' : 'CREATED',
        previousValues: channel.settings
          ? {
              allowGuestCheckout: channel.settings.allowGuestCheckout,
              requireCustomer: channel.settings.requireCustomer,
              allowDiscount: channel.settings.allowDiscount,
              allowReturns: channel.settings.allowReturns,
              allowBackorders: channel.settings.allowBackorders,
              minimumOrderAmount: channel.settings.minimumOrderAmount?.toString() ?? null,
              maximumOrderAmount: channel.settings.maximumOrderAmount?.toString() ?? null,
            }
          : null,
        newValues: {
          allowGuestCheckout: row.allowGuestCheckout,
          requireCustomer: row.requireCustomer,
          allowDiscount: row.allowDiscount,
          allowReturns: row.allowReturns,
          allowBackorders: row.allowBackorders,
          minimumOrderAmount: row.minimumOrderAmount?.toString() ?? null,
          maximumOrderAmount: row.maximumOrderAmount?.toString() ?? null,
        },
        domainEvent: {
          eventType: 'sales_channel.updated',
          aggregateType: 'SalesChannel',
          aggregateId: channel.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: channel.id,
            salesChannelCode: channel.code,
            channelTypeCode: channel.channelType.code,
            status: channel.status,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })

      return row
    })

    return this.mapSettingsDto(saved)
  }

  /**
   * Validates and upserts order workflow, reservation policy, and shipment trigger settings.
   */
  async upsertOrderSettings(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelOrderSettingsDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpsertSalesChannelOrderSettingsContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.settings.update',
        salesChannelId: validated.channelId,
      })
    }

    const channel = await prisma.salesChannel.findFirst({
      where: { id: validated.channelId, companyId },
      include: { channelType: { select: { code: true } }, orderSettings: true },
    })
    if (!channel) {
      throw new Error(`Sales channel ${validated.channelId} not found.`)
    }

    const saved = await prisma.$transaction(async (tx) => {
      const row = await tx.salesChannelOrderSettings.upsert({
        where: { salesChannelId: channel.id },
        create: {
          companyId,
          salesChannelId: channel.id,
          requirePaymentBeforeConfirmation:
            validated.requirePaymentBeforeConfirmation,
          reservationPolicy:
            validated.reservationPolicy as SalesChannelReservationPolicy,
          reservationExpiryMinutes: validated.reservationExpiryMinutes,
          allowPartialFulfillment: validated.allowPartialFulfillment,
          allowOrderCancellation: validated.allowOrderCancellation,
          autoConfirmOrders: validated.autoConfirmOrders,
          shipmentTriggerStage:
            validated.shipmentTriggerStage as SalesChannelShipmentTriggerStage,
        },
        update: {
          requirePaymentBeforeConfirmation:
            validated.requirePaymentBeforeConfirmation,
          reservationPolicy:
            validated.reservationPolicy as SalesChannelReservationPolicy,
          reservationExpiryMinutes: validated.reservationExpiryMinutes,
          allowPartialFulfillment: validated.allowPartialFulfillment,
          allowOrderCancellation: validated.allowOrderCancellation,
          autoConfirmOrders: validated.autoConfirmOrders,
          shipmentTriggerStage:
            validated.shipmentTriggerStage as SalesChannelShipmentTriggerStage,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: channel.id,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_ORDER_SETTINGS',
        entityId: row.id,
        action: channel.orderSettings ? 'UPDATED' : 'CREATED',
        previousValues: channel.orderSettings
          ? {
              requirePaymentBeforeConfirmation:
                channel.orderSettings.requirePaymentBeforeConfirmation,
              reservationPolicy: channel.orderSettings.reservationPolicy,
              reservationExpiryMinutes:
                channel.orderSettings.reservationExpiryMinutes,
              allowPartialFulfillment:
                channel.orderSettings.allowPartialFulfillment,
              allowOrderCancellation: channel.orderSettings.allowOrderCancellation,
              autoConfirmOrders: channel.orderSettings.autoConfirmOrders,
              shipmentTriggerStage: channel.orderSettings.shipmentTriggerStage,
            }
          : null,
        newValues: {
          requirePaymentBeforeConfirmation: row.requirePaymentBeforeConfirmation,
          reservationPolicy: row.reservationPolicy,
          reservationExpiryMinutes: row.reservationExpiryMinutes,
          allowPartialFulfillment: row.allowPartialFulfillment,
          allowOrderCancellation: row.allowOrderCancellation,
          autoConfirmOrders: row.autoConfirmOrders,
          shipmentTriggerStage: row.shipmentTriggerStage,
        },
        domainEvent: {
          eventType: 'sales_channel.updated',
          aggregateType: 'SalesChannel',
          aggregateId: channel.id,
          payload: {
            companyId: companyId.toString(),
            salesChannelId: channel.id,
            salesChannelCode: channel.code,
            channelTypeCode: channel.channelType.code,
            status: channel.status,
            actorEmployeeId: actorEmployeeId.toString(),
          },
        },
      })

      return row
    })

    return this.mapOrderSettingsDto(saved)
  }

  private mapSettingsDto(row: {
    id: string
    salesChannelId: string
    allowGuestCheckout: boolean
    requireCustomer: boolean
    allowDiscount: boolean
    allowReturns: boolean
    allowBackorders: boolean
    minimumOrderAmount: Prisma.Decimal | null
    maximumOrderAmount: Prisma.Decimal | null
    createdAt: Date
    updatedAt: Date
  }): SalesChannelSettingsDto {
    return {
      id: row.id,
      salesChannelId: row.salesChannelId,
      allowGuestCheckout: row.allowGuestCheckout,
      requireCustomer: row.requireCustomer,
      allowDiscount: row.allowDiscount,
      allowReturns: row.allowReturns,
      allowBackorders: row.allowBackorders,
      minimumOrderAmount: row.minimumOrderAmount?.toString() ?? null,
      maximumOrderAmount: row.maximumOrderAmount?.toString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapOrderSettingsDto(row: {
    id: string
    salesChannelId: string
    requirePaymentBeforeConfirmation: boolean
    reservationPolicy: SalesChannelReservationPolicy
    reservationExpiryMinutes: number
    allowPartialFulfillment: boolean
    allowOrderCancellation: boolean
    autoConfirmOrders: boolean
    shipmentTriggerStage: SalesChannelShipmentTriggerStage
    createdAt: Date
    updatedAt: Date
  }): SalesChannelOrderSettingsDto {
    return {
      id: row.id,
      salesChannelId: row.salesChannelId,
      requirePaymentBeforeConfirmation: row.requirePaymentBeforeConfirmation,
      reservationPolicy: row.reservationPolicy,
      reservationExpiryMinutes: row.reservationExpiryMinutes,
      allowPartialFulfillment: row.allowPartialFulfillment,
      allowOrderCancellation: row.allowOrderCancellation,
      autoConfirmOrders: row.autoConfirmOrders,
      shipmentTriggerStage: row.shipmentTriggerStage,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelSettingsService = new SalesChannelSettingsService()

