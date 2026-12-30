/**
 * Cross-Module Sales Channel Execution Guard & Orchestration Service (T044 / US4)
 * Centralizes channel status validation, listing eligibility, guest/customer & min/max order rules,
 * canonical payment tender validation, deterministic non-negative stock availability checks,
 * reservation expiry release, and non-PII shipment readiness outbox hooks.
 * Feature: 015-sales-channels-management
 */

import { randomUUID } from 'node:crypto'
import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import type { OrderReadyForShipmentPayload } from '@/lib/events/domain-events'
import { prisma } from '@/lib/db/prisma'
import type { PromotionChannelType } from '@/modules/promotions/types/promotions.types'
import { computeCentralAvailable } from '../utils/inventory-policy-math'
import { salesChannelPaymentService } from './sales-channel-payment.service'
import { salesChannelResolutionService } from './sales-channel-resolution.service'

export class SalesChannelExecutionError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelExecutionError'
  }
}

export interface ResolvedChannelContext {
  id: string
  companyId: bigint
  code: string
  name: string
  channelTypeCode: string
  status: string
  defaultCurrencyId: number | null
  promotionChannel: PromotionChannelType
  settings: {
    allowGuestCheckout: boolean
    requireCustomer: boolean
    allowDiscount: boolean
    allowReturns: boolean
    allowBackorders: boolean
    minimumOrderAmount: Prisma.Decimal | null
    maximumOrderAmount: Prisma.Decimal | null
  } | null
  orderSettings: {
    requirePaymentBeforeConfirmation: boolean
    reservationPolicy: string
    reservationExpiryMinutes: number
    allowPartialFulfillment: boolean
    allowOrderCancellation: boolean
    autoConfirmOrders: boolean
    shipmentTriggerStage: string
  } | null
}

const VALID_PROMO_CHANNELS = new Set<string>([
  'POS',
  'ONLINE_STORE',
  'MOBILE_APP',
  'DIRECT_SALES',
  'B2B_WHOLESALE',
  'ALL',
])

export function mapChannelTypeToPromotionChannel(
  channelTypeCode?: string | null,
  promotionChannelMap?: string | null
): PromotionChannelType {
  if (promotionChannelMap && VALID_PROMO_CHANNELS.has(promotionChannelMap)) {
    return promotionChannelMap as PromotionChannelType
  }
  const normalized = (channelTypeCode ?? '').toUpperCase()
  if (VALID_PROMO_CHANNELS.has(normalized)) {
    return normalized as PromotionChannelType
  }
  if (normalized === 'E_COMMERCE' || normalized === 'ECOMMERCE' || normalized === 'MARKETPLACE' || normalized === 'SOCIAL_COMMERCE') {
    return 'ONLINE_STORE'
  }
  if (normalized === 'B2B' || normalized === 'WHOLESALE') {
    return 'B2B_WHOLESALE'
  }
  if (normalized === 'PHONE_ORDER' || normalized === 'MANUAL_ORDER') {
    return 'DIRECT_SALES'
  }
  return 'ALL'
}

export class SalesChannelExecutionService {
  /**
   * Resolves a channel by UUID (strict) or code/type fallback (best-effort unless requireActive).
   */
  async resolveChannelContext(
    db: Prisma.TransactionClient | typeof prisma,
    params: {
      companyId: string | bigint
      salesChannelId?: string | null
      channelId?: string | null
      channelCode?: string | null
      enforceActiveChannel?: boolean
    }
  ): Promise<ResolvedChannelContext | null> {
    const targetChannelId = params.salesChannelId ?? params.channelId
    if (!targetChannelId && !params.channelCode) {
      return null
    }

    const companyIdBig = BigInt(String(params.companyId))

    const row = targetChannelId
      ? await db.salesChannel.findFirst({
          where: {
            id: targetChannelId,
            companyId: companyIdBig,
            deactivatedAt: null,
          },
          include: {
            channelType: { select: { code: true, promotionChannelMap: true } },
            settings: true,
            orderSettings: true,
          },
        })
      : await db.salesChannel.findFirst({
          where: {
            companyId: companyIdBig,
            deactivatedAt: null,
            OR: [
              { code: params.channelCode! },
              { channelType: { code: params.channelCode! } },
            ],
          },
          include: {
            channelType: { select: { code: true, promotionChannelMap: true } },
            settings: true,
            orderSettings: true,
          },
          orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
        })

    if (!row) {
      if (targetChannelId || params.enforceActiveChannel) {
        throw new SalesChannelExecutionError(
          `CHANNEL_NOT_FOUND: Sales channel '${targetChannelId ?? params.channelCode}' was not found.`,
          'CHANNEL_NOT_FOUND'
        )
      }
      return null
    }

    if (params.enforceActiveChannel && row.status !== 'ACTIVE') {
      throw new SalesChannelExecutionError(
        `CHANNEL_NOT_ACTIVE: Sales channel '${row.code}' is ${row.status} and cannot accept transactions.`,
        'CHANNEL_NOT_ACTIVE'
      )
    }

    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      name: row.name,
      channelTypeCode: row.channelType.code,
      status: row.status,
      defaultCurrencyId: row.defaultCurrencyId,
      promotionChannel: mapChannelTypeToPromotionChannel(
        row.channelType.code,
        row.channelType.promotionChannelMap ?? null
      ),
      settings: row.settings,
      orderSettings: row.orderSettings,
    }
  }

  /**
   * Enforces active status, customer/guest rules, min/max totals, published listing eligibility,
   * allowed fulfillment warehouses, and canonical payment methods for a channel transaction.
   */
  async validateChannelCheckoutRules(
    db: Prisma.TransactionClient | typeof prisma,
    params: {
      companyId: string | bigint
      salesChannelId?: string | null
      channelId?: string | null
      actorEmployeeId?: string | bigint | null
      posTerminalId?: string | null
      customer?: { id: bigint | string; isActive: boolean } | null
      customerId?: string | bigint | null
      orderTotal?: Decimal | string | number
      grandTotal?: Decimal | string | number
      currencyId?: number
      lines?: Array<{
        productId?: bigint | string | null
        productVariantId?: bigint | string | null
        warehouseId?: bigint | string | null
        inventoryItemId?: bigint | string | null
        quantity?: Decimal | string | number
      }>
      items?: Array<{
        productId?: bigint | string | null
        productVariantId?: bigint | string | null
        warehouseId?: bigint | string | null
        inventoryItemId?: bigint | string | null
        quantity?: Decimal | string | number
      }>
      payments?: Array<{
        paymentMethodCode?: string | null
        paymentMethod?: string | null
        paymentMethodId?: string | null
        salesChannelPaymentMethodId?: string | null
        amount?: Decimal | string | number
      }>
      paymentMethodCodes?: string[]
      enforcePublishedListings?: boolean
      enforceConfiguredPaymentMethods?: boolean
    }
  ): Promise<ResolvedChannelContext> {
    const targetChannelId = params.salesChannelId ?? params.channelId!
    const companyIdBig = BigInt(String(params.companyId))

    const ctx = await this.resolveChannelContext(db, {
      companyId: companyIdBig,
      salesChannelId: targetChannelId,
      enforceActiveChannel: true,
    })

    if (!ctx) {
      throw new SalesChannelExecutionError('Sales channel not found.', 'CHANNEL_NOT_FOUND')
    }

    if (params.actorEmployeeId) {
      await salesChannelResolutionService.assertUserChannelAccess(db, {
        companyId: companyIdBig,
        employeeId: params.actorEmployeeId,
        salesChannelId: ctx.id,
        posTerminalId: params.posTerminalId ?? null,
      })
    }

    let customerObj = params.customer ?? null
    if (!customerObj && params.customerId) {
      const c = await db.customer.findFirst({
        where: { id: BigInt(String(params.customerId)), companyId: companyIdBig },
        select: { id: true, isActive: true },
      })
      if (c) {
        customerObj = { id: c.id, isActive: c.isActive }
      }
    }

    // 1. Guest vs Customer rule
    if (ctx.settings) {
      if ((ctx.settings.requireCustomer || !ctx.settings.allowGuestCheckout) && !customerObj) {
        throw new SalesChannelExecutionError(
          `CUSTOMER_REQUIRED: Channel '${ctx.code}' requires an active customer for checkout.`,
          'CUSTOMER_REQUIRED'
        )
      }
      if (customerObj && !customerObj.isActive) {
        throw new SalesChannelExecutionError(
          `CUSTOMER_INACTIVE: Customer #${customerObj.id.toString()} is inactive.`,
          'CUSTOMER_INACTIVE'
        )
      }

      // 2. Min / Max order total bounds
      const rawTotal = params.grandTotal ?? params.orderTotal ?? '0'
      const totalDec = new Decimal(rawTotal.toString())
      if (
        ctx.settings.minimumOrderAmount !== null &&
        totalDec.lt(ctx.settings.minimumOrderAmount.toString())
      ) {
        throw new SalesChannelExecutionError(
          `ORDER_BELOW_MINIMUM: Order total ${totalDec.toFixed(4)} is below channel '${ctx.code}' minimum (${ctx.settings.minimumOrderAmount.toString()}).`,
          'ORDER_BELOW_MINIMUM'
        )
      }
      if (
        ctx.settings.maximumOrderAmount !== null &&
        totalDec.gt(ctx.settings.maximumOrderAmount.toString())
      ) {
        throw new SalesChannelExecutionError(
          `ORDER_ABOVE_MAXIMUM: Order total ${totalDec.toFixed(4)} exceeds channel '${ctx.code}' maximum (${ctx.settings.maximumOrderAmount.toString()}).`,
          'ORDER_ABOVE_MAXIMUM'
        )
      }
    }

    const inputLines = params.lines ?? params.items ?? []
    // 3. Published listing eligibility
    if (params.enforcePublishedListings !== false && inputLines.length > 0) {
      const checkableLines = inputLines.filter((l) => l.productId || l.productVariantId)
      if (checkableLines.length > 0) {
        const listings = await db.salesChannelListing.findMany({
          where: {
            companyId: companyIdBig,
            salesChannelId: ctx.id,
            listingStatus: 'PUBLISHED',
          },
          select: {
            productId: true,
            productVariantId: true,
          },
        })

        for (const line of checkableLines) {
          const lVarId = line.productVariantId ? BigInt(String(line.productVariantId)) : null
          const lProdId = line.productId ? BigInt(String(line.productId)) : null

          const matched = listings.some(
            (lst) =>
              (lVarId && lst.productVariantId === lVarId) ||
              (lProdId && lst.productId === lProdId && lst.productVariantId === null)
          )
          if (!matched) {
            throw new SalesChannelExecutionError(
              `LISTING_NOT_PUBLISHED: Product/Variant (${lVarId?.toString() ?? lProdId?.toString()}) is not published on active channel '${ctx.code}'.`,
              'LISTING_NOT_PUBLISHED'
            )
          }
        }
      }
    }

    // 4. Configured fulfillment warehouse whitelist (if locations are configured for channel)
    const configuredLocations = await db.salesChannelFulfillmentLocation.findMany({
      where: {
        companyId: companyIdBig,
        salesChannelId: ctx.id,
        isActive: true,
      },
      select: { warehouseId: true },
    })

    if (configuredLocations.length > 0) {
      const allowedWhSet = new Set(configuredLocations.map((l) => l.warehouseId.toString()))
      for (const line of inputLines) {
        if (line.warehouseId && !allowedWhSet.has(line.warehouseId.toString())) {
          throw new SalesChannelExecutionError(
            `FULFILLMENT_WAREHOUSE_NOT_ALLOWED: Warehouse #${line.warehouseId.toString()} is not an active fulfillment location for channel '${ctx.code}'.`,
            'FULFILLMENT_WAREHOUSE_NOT_ALLOWED'
          )
        }
      }
    }

    // 5. Canonical payment method check (whenever channel has configured tenders or explicitly required)
    const paymentChecks: Array<{
      salesChannelPaymentMethodId?: string | null
      paymentMethodId?: string | null
      paymentMethodCodeOrEnum?: string | null
    }> = []
    if (params.paymentMethodCodes) {
      for (const code of params.paymentMethodCodes) {
        if (code) paymentChecks.push({ paymentMethodCodeOrEnum: code })
      }
    }
    if (params.payments) {
      for (const p of params.payments) {
        const code = p.paymentMethodCode ?? p.paymentMethod
        if (code || p.salesChannelPaymentMethodId || p.paymentMethodId) {
          paymentChecks.push({
            salesChannelPaymentMethodId: p.salesChannelPaymentMethodId ?? null,
            paymentMethodId: p.paymentMethodId ?? null,
            paymentMethodCodeOrEnum: code ?? null,
          })
        }
      }
    }

    if (paymentChecks.length > 0) {
      const configuredMethodCount = await db.salesChannelPaymentMethod.count({
        where: { companyId: companyIdBig, salesChannelId: ctx.id },
      })
      if (configuredMethodCount > 0 || params.enforceConfiguredPaymentMethods) {
        for (const chk of paymentChecks) {
          await salesChannelPaymentService.assertPaymentMethodAllowed({
            companyId: companyIdBig,
            salesChannelId: ctx.id,
            salesChannelPaymentMethodId: chk.salesChannelPaymentMethodId,
            paymentMethodId: chk.paymentMethodId,
            paymentMethodCodeOrEnum: chk.paymentMethodCodeOrEnum,
            db,
          })
        }
      }
    }

    return ctx
  }

  /**
   * Acquires deterministic FOR UPDATE locks ordered by (inventory_item_id ASC, warehouse_id ASC)
   * and verifies central StockBalance availability >= requested + safetyStock + buffer without
   * ever permitting negative stock (allowNegativeOverride = false).
   */
  async assertChannelStockAvailabilityForUpdate(
    tx: Prisma.TransactionClient,
    params: {
      companyId: string | bigint
      salesChannelId?: string | null
      channelId?: string | null
      lines?: Array<{
        inventoryItemId: bigint | string
        productVariantId?: bigint | string | null
        warehouseId: bigint | string
        quantity: Decimal | string | number
      }>
      items?: Array<{
        inventoryItemId: bigint | string
        productVariantId?: bigint | string | null
        warehouseId: bigint | string
        quantity: Decimal | string | number
      }>
    }
  ): Promise<void> {
    const rawLines = params.lines ?? params.items ?? []
    if (rawLines.length === 0) return

    const companyIdBig = BigInt(String(params.companyId))
    const targetChannelId = params.salesChannelId ?? params.channelId!

    const formattedLines = rawLines.map((l) => ({
      inventoryItemId: BigInt(String(l.inventoryItemId)),
      productVariantId: l.productVariantId ? BigInt(String(l.productVariantId)) : null,
      warehouseId: BigInt(String(l.warehouseId)),
      quantity: new Decimal(l.quantity.toString()),
    }))

    // Aggregate quantities per (inventoryItemId, warehouseId) & sort deterministically to prevent deadlocks
    const groupedMap = new Map<
      string,
      { inventoryItemId: bigint; productVariantId: bigint | null; warehouseId: bigint; quantity: Decimal }
    >()
    for (const l of formattedLines) {
      const key = `${l.inventoryItemId.toString()}:${l.warehouseId.toString()}`
      const existing = groupedMap.get(key)
      if (existing) {
        existing.quantity = existing.quantity.plus(l.quantity)
      } else {
        groupedMap.set(key, {
          inventoryItemId: l.inventoryItemId,
          productVariantId: l.productVariantId ?? null,
          warehouseId: l.warehouseId,
          quantity: new Decimal(l.quantity),
        })
      }
    }

    const sortedLines = Array.from(groupedMap.values()).sort((a, b) => {
      if (a.inventoryItemId !== b.inventoryItemId) {
        return a.inventoryItemId < b.inventoryItemId ? -1 : 1
      }
      if (a.warehouseId !== b.warehouseId) {
        return a.warehouseId < b.warehouseId ? -1 : 1
      }
      return 0
    })

    const policy = await tx.salesChannelInventoryPolicy.findFirst({
      where: { companyId: companyIdBig, salesChannelId: targetChannelId },
    })

    const safetyAndBuffer = policy
      ? new Decimal(policy.safetyStock.toString()).plus(policy.bufferQuantity.toString())
      : new Decimal(0)

    for (const item of sortedLines) {
      const lockedBalances: Array<{
        id: bigint
        quantity_on_hand: Prisma.Decimal
        quantity_reserved: Prisma.Decimal
      }> = await tx.$queryRaw`
        SELECT id, quantity_on_hand, quantity_reserved
        FROM stock_balances
        WHERE company_id = ${companyIdBig}
          AND inventory_item_id = ${item.inventoryItemId}
          AND warehouse_id = ${item.warehouseId}
          AND stock_status = 'AVAILABLE'::"StockStatus"
        ORDER BY id ASC
        FOR UPDATE
      `

      let centralAvailable = new Decimal(0)
      for (const row of lockedBalances) {
        centralAvailable = centralAvailable.plus(
          computeCentralAvailable(row.quantity_on_hand.toString(), row.quantity_reserved.toString())
        )
      }

      let effectiveAvailable = centralAvailable
      if (policy?.inventoryPolicy === 'ALLOCATED' && item.productVariantId) {
        const alloc = await tx.salesChannelInventoryAllocation.findFirst({
          where: {
            companyId: BigInt(String(params.companyId)),
            salesChannelId: String(params.salesChannelId),
            warehouseId: item.warehouseId,
            productVariantId: item.productVariantId,
            isActive: true,
          },
          select: { allocatedQuantity: true },
        })
        const cap = alloc ? new Decimal(alloc.allocatedQuantity.toString()) : new Decimal(0)
        effectiveAvailable = Decimal.min(effectiveAvailable, cap)
      }

      const sellable = Decimal.max(0, effectiveAvailable.minus(safetyAndBuffer))
      if (sellable.lt(item.quantity)) {
        throw new SalesChannelExecutionError(
          `INSUFFICIENT_CHANNEL_STOCK: Requested ${item.quantity.toFixed(4)} for item #${item.inventoryItemId.toString()} at warehouse #${item.warehouseId.toString()}, sellable=${sellable.toFixed(4)} (allowNegativeOverride=false).`,
          'INSUFFICIENT_CHANNEL_STOCK'
        )
      }
    }
  }

  /**
   * Expires timed-out ACTIVE StockReservations deterministically under FOR UPDATE locking,
   * decrementing StockBalance.quantity_reserved and releasing SalesOrderLine.reservedQuantity.
   */
  async releaseExpiredReservations(
    params:
      | {
          companyId: string | bigint
          asOf?: Date
          salesOrderId?: string | bigint | null
        }
      | string
      | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<{ expiredCount: number; releasedQuantity: string; releasedCount?: number }> {
    const resolvedParams =
      typeof params === 'string' || typeof params === 'bigint'
        ? { companyId: params }
        : params
    const companyId = BigInt(String(resolvedParams.companyId))
    const cutoff = resolvedParams.asOf ?? new Date()

    let referenceNumberFilter: string | undefined
    if (resolvedParams.salesOrderId) {
      const so = await prisma.salesOrder.findFirst({
        where: { id: BigInt(String(resolvedParams.salesOrderId)), companyId },
        select: { orderNumber: true },
      })
      referenceNumberFilter = so?.orderNumber
    }

    const execute = async (tx: Prisma.TransactionClient) => {
      const expiredHeaders = await tx.stockReservation.findMany({
        where: {
          companyId,
          status: 'ACTIVE',
          expiresAt: { lte: cutoff },
          ...(referenceNumberFilter ? { referenceId: referenceNumberFilter } : {}),
        },
        include: { lines: true },
        orderBy: { id: 'asc' },
      })

      if (expiredHeaders.length === 0) {
        return { expiredCount: 0, releasedQuantity: '0.0000' }
      }

      let totalReleased = new Decimal(0)

      for (const header of expiredHeaders) {
        const sortedLines = [...header.lines].sort((a, b) => {
          if (a.inventoryItemId !== b.inventoryItemId) {
            return a.inventoryItemId < b.inventoryItemId ? -1 : 1
          }
          if (a.warehouseId !== b.warehouseId) {
            return a.warehouseId < b.warehouseId ? -1 : 1
          }
          return 0
        })

        for (const rLine of sortedLines) {
          const remaining = Decimal.max(
            0,
            new Decimal(rLine.quantityReserved.toString())
              .minus(rLine.quantityFulfilled.toString())
              .minus(rLine.quantityReleased.toString())
          )
          if (remaining.lte(0)) continue

          const lockedRows: Array<{ id: bigint; quantity_reserved: Prisma.Decimal }> =
            await tx.$queryRaw`
              SELECT id, quantity_reserved
              FROM stock_balances
              WHERE company_id = ${companyId}
                AND inventory_item_id = ${rLine.inventoryItemId}
                AND warehouse_id = ${rLine.warehouseId}
                AND stock_status = 'AVAILABLE'::"StockStatus"
              ORDER BY id ASC
              FOR UPDATE
            `

          let toRelease = remaining
          for (const row of lockedRows) {
            if (toRelease.lte(0)) break
            const curRes = new Decimal(row.quantity_reserved.toString())
            if (curRes.lte(0)) continue
            const step = Decimal.min(toRelease, curRes)
            toRelease = toRelease.minus(step)
            totalReleased = totalReleased.plus(step)
            const nextRes = Decimal.max(0, curRes.minus(step))

            await tx.$executeRaw`
              UPDATE stock_balances
              SET quantity_reserved = ${nextRes.toFixed(4)}::numeric,
                  version = version + 1,
                  updated_at = now()
              WHERE id = ${row.id}
            `
          }

          await tx.stockReservationLine.update({
            where: { id: rLine.id },
            data: {
              quantityReleased: new Prisma.Decimal(
                new Decimal(rLine.quantityReleased.toString()).plus(remaining).toFixed(4)
              ),
            },
          })
        }

        await tx.stockReservation.update({
          where: { id: header.id },
          data: { status: 'EXPIRED' },
        })

        if (header.referenceType === 'SALES_ORDER' && header.referenceId) {
          const order = await tx.salesOrder.findFirst({
            where: { companyId, orderNumber: header.referenceId },
            include: { lines: true },
          })
          if (order && (order.status === 'CONFIRMED' || order.status === 'DRAFT')) {
            for (const oLine of order.lines) {
              const fulfilled = new Decimal(oLine.fulfilledQuantity.toString())
              await tx.salesOrderLine.update({
                where: { id: oLine.id },
                data: { reservedQuantity: new Prisma.Decimal(fulfilled.toFixed(4)) },
              })
            }
          }
        }
      }

      return {
        expiredCount: expiredHeaders.length,
        releasedCount: expiredHeaders.length,
        releasedQuantity: totalReleased.toFixed(4),
      }
    }

    if (externalTx) {
      return execute(externalTx)
    }
    return prisma.$transaction(async (tx) => execute(tx))
  }

  /**
   * Emits strictly non-PII `sales_channel.order.ready_for_shipment` EventOutbox notification
   * when channel order settings match the lifecycle trigger stage.
   */
  async emitReadyForShipmentEventIfEligible(
    tx: Prisma.TransactionClient,
    params: {
      companyId: string | bigint
      salesOrderId: string | bigint
      triggerStage: 'ON_ORDER_CONFIRMED' | 'ON_PAYMENT_CAPTURED' | 'MANUAL'
    }
  ): Promise<boolean> {
    const companyIdBig = BigInt(String(params.companyId))
    const salesOrderIdBig = BigInt(String(params.salesOrderId))

    const order = await tx.salesOrder.findFirst({
      where: { id: salesOrderIdBig, companyId: companyIdBig },
      include: {
        salesChannelRef: {
          include: { orderSettings: true },
        },
        lines: { select: { warehouseId: true }, take: 1 },
      },
    })

    if (!order || !order.salesChannelId || !order.salesChannelRef) {
      return false
    }

    const configuredStage =
      order.salesChannelRef.orderSettings?.shipmentTriggerStage ?? 'ON_PAYMENT_CAPTURED'

    const isStageMatch =
      params.triggerStage === 'MANUAL' ||
      configuredStage === params.triggerStage ||
      (configuredStage === 'ON_ORDER_CONFIRMATION' && (params.triggerStage as string) === 'ON_ORDER_CONFIRMED')

    if (!isStageMatch) {
      return false
    }

    const alreadyEmitted = await tx.eventOutbox.findFirst({
      where: {
        eventType: 'sales_channel.order.ready_for_shipment',
        aggregateId: order.id.toString(),
      },
      select: { id: true },
    })
    if (alreadyEmitted) {
      return false
    }

    const payload: OrderReadyForShipmentPayload = {
      companyId: order.companyId.toString(),
      salesOrderId: order.id.toString(),
      orderNumber: order.orderNumber,
      salesChannelId: order.salesChannelId,
      salesChannelCode: order.salesChannelRef.code,
      branchId: order.branchId.toString(),
      warehouseId: order.lines[0]?.warehouseId.toString() ?? null,
      shippingAddressId: order.shippingAddressId ? order.shippingAddressId.toString() : null,
      deliveryMethodCode: order.deliveryMethodCode ?? null,
      triggeredStage: params.triggerStage,
      triggeredAt: new Date().toISOString(),
    }

    await tx.eventOutbox.create({
      data: {
        id: randomUUID(),
        eventType: 'sales_channel.order.ready_for_shipment',
        aggregateType: 'SALES_ORDER',
        aggregateId: order.id.toString(),
        payload: payload as unknown as Prisma.InputJsonValue,
        status: 'PENDING',
      },
    })

    return true
  }
}

export const salesChannelExecutionService = new SalesChannelExecutionService()

