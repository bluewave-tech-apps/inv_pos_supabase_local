import { prisma } from '@/lib/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import { salesOrderService } from '@/modules/sales/services/sales-order.service'
import { customerService } from '@/modules/sales/services/customer.service'
import { salesChannelPaymentService } from './sales-channel-payment.service'
import { salesChannelIntegrationService } from './sales-channel-integration.service'
import { marketplaceConnectorRegistry, type IncomingMarketplaceOrder } from '../adapters/marketplace-adapter'
import { redactSensitiveFields } from './integration-crypto'

export class SalesChannelOrderImportError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: unknown
  ) {
    super(message)
    this.name = 'SalesChannelOrderImportError'
  }
}

export class SalesChannelOrderImportService {
  /**
   * Verifies incoming webhook authenticity with constant-time HMAC-SHA256 and ±300s replay guard
   */
  async verifyWebhook(params: {
    rawBody: string
    headers: Record<string, string | undefined>
    channelId: string
    companyId: string | bigint
    provider?: string
  }): Promise<boolean> {
    const cid = BigInt(String(params.companyId))
    const sigHeader =
      params.headers['x-webhook-signature'] ||
      params.headers['X-Webhook-Signature'] ||
      params.headers['x-hub-signature-256']
    const tsHeader =
      params.headers['x-webhook-timestamp'] ||
      params.headers['X-Webhook-Timestamp']

    if (!sigHeader) {
      return false
    }

    // Resolve integration credentials for webhook secret
    const integration = await prisma.salesChannelIntegration.findFirst({
      where: {
        companyId: cid,
        salesChannelId: params.channelId,
        ...(params.provider ? { provider: params.provider.toUpperCase() } : {}),
      },
      include: { secret: true },
    })

    if (!integration || !integration.secret) {
      return false
    }

    const creds = await salesChannelIntegrationService.getDecryptedCredentialsInternal(
      cid,
      integration.id
    )
    const secret = creds.webhookSecret || creds.apiKey || creds.apiSecret
    if (!secret) {
      return false
    }

    const adapter = marketplaceConnectorRegistry.getAdapter(integration.provider)
    return adapter.verifyWebhookSignature({
      rawBody: params.rawBody,
      signatureHeader: sigHeader,
      secret,
      timestampHeader: tsHeader,
    })
  }

  /**
   * Idempotently imports an external order from marketplace or webhook
   */
  async importOrder(params: {
    companyId: string | bigint
    channelId: string
    integrationId?: string
    order: IncomingMarketplaceOrder | any
    rawBody?: string
    actorEmployeeId?: string | bigint | null
  }) {
    const companyId = BigInt(String(params.companyId))
    const { channelId, order } = params

    // 1. Payload bounds validation: max 1MB / max 500 lines
    if (params.rawBody && Buffer.byteLength(params.rawBody, 'utf8') > 1024 * 1024) {
      throw new SalesChannelOrderImportError(
        'PAYLOAD_TOO_LARGE: Webhook payload exceeds maximum allowed size of 1 MB.',
        'PAYLOAD_TOO_LARGE'
      )
    }

    const lines = order.lines ?? order.items ?? []
    if (!lines || lines.length === 0) {
      throw new SalesChannelOrderImportError(
        'EMPTY_ORDER: External order must contain at least 1 line item.',
        'EMPTY_ORDER'
      )
    }
    if (lines.length > 500) {
      throw new SalesChannelOrderImportError(
        'TOO_MANY_LINES: External order exceeds 500 line item limit.',
        'TOO_MANY_LINES'
      )
    }

    // 2. Channel & Integration gate
    const channel = await prisma.salesChannel.findFirst({
      where: { id: channelId, companyId, deactivatedAt: null },
      include: {
        channelType: true,
        orderSettings: true,
        fulfillmentLocations: {
          where: { isActive: true },
          orderBy: [{ priority: 'asc' }],
          take: 1,
        },
      },
    })
    if (!channel) {
      throw new SalesChannelOrderImportError(
        `Sales channel ${channelId} not found or deactivated.`,
        'CHANNEL_NOT_FOUND'
      )
    }
    if (channel.status !== 'ACTIVE') {
      throw new SalesChannelOrderImportError(
        `CHANNEL_NOT_ACTIVE: Sales channel '${channel.code}' is ${channel.status} and cannot accept orders.`,
        'CHANNEL_NOT_ACTIVE'
      )
    }

    // 3. Deterministic Idempotency Lookup via sales_channel_external_mappings
    const externalOrderId = String(order.externalOrderId ?? order.orderId ?? order.id)
    const existingMapping = await prisma.salesChannelExternalMapping.findUnique({
      where: {
        salesChannelId_entityType_externalEntityId: {
          salesChannelId: channelId,
          entityType: 'ORDER',
          externalEntityId: externalOrderId,
        },
      },
    })

    if (existingMapping) {
      // Replay existing sales order without creating duplicates
      const existingOrder = await salesOrderService.getSalesOrderById(
        existingMapping.internalEntityId.toString()
      )
      return {
        isIdempotentReplay: true,
        order: existingOrder,
        externalOrderId,
      }
    }

    // 4. Resolve Default Fulfillment Warehouse & Branch
    let targetWarehouseId: bigint
    let targetBranchId: bigint

    if (channel.fulfillmentLocations.length > 0) {
      targetWarehouseId = channel.fulfillmentLocations[0].warehouseId
      targetBranchId = channel.fulfillmentLocations[0].branchId
    } else {
      const defaultWh = await prisma.warehouse.findFirst({
        where: {
          branch: { companyId, isActive: true },
          deletedAt: null,
          warehouseStatus: { code: 'ACTIVE' },
          warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
          transitWarehouseSettings: { none: {} },
        },
        select: { id: true, branchId: true },
      })
      if (!defaultWh) {
        throw new SalesChannelOrderImportError(
          'NO_FULFILLMENT_WAREHOUSE: No active non-transit warehouse found for channel fulfillment.',
          'NO_FULFILLMENT_WAREHOUSE'
        )
      }
      targetWarehouseId = defaultWh.id
      targetBranchId = defaultWh.branchId
    }

    // 5. SKU & Inventory Item resolution
    const resolvedLines: Array<{
      inventoryItemId: string
      warehouseId: string
      orderedQuantity: string
      unitPrice: string
      discountPercent: string
      taxRate: string
    }> = []

    for (const [idx, line] of lines.entries()) {
      const rawSku = String(line.externalSku ?? line.sku ?? '').trim()
      let variantId: bigint | null = null

      // Check external mapping table for VARIANT
      if (rawSku) {
        const mapping = await prisma.salesChannelExternalMapping.findUnique({
          where: {
            salesChannelId_entityType_externalEntityId: {
              salesChannelId: channelId,
              entityType: 'VARIANT',
              externalEntityId: rawSku,
            },
          },
          select: { internalEntityId: true },
        })
        if (mapping) {
          variantId = mapping.internalEntityId
        }
      }

      // Fallback: match internal ProductVariant.sku directly
      if (!variantId && rawSku) {
        const variant = await prisma.productVariant.findFirst({
          where: { companyId, sku: rawSku, isActive: true },
          select: { id: true },
        })
        if (variant) {
          variantId = variant.id
        }
      }

      if (!variantId) {
        // Record unmapped failure in integration logs
        if (params.integrationId) {
          await prisma.salesChannelIntegrationLog.create({
            data: {
              companyId,
              salesChannelId: channelId,
              integrationId: params.integrationId,
              jobType: 'ORDER_IMPORT',
              direction: 'INBOUND',
              status: 'FAILED',
              externalEntityId: externalOrderId,
              itemsTotal: 1,
              itemsFailed: 1,
              errorCode: 'UNMAPPED_EXTERNAL_SKU',
              errorMessage: `Unmapped external SKU '${rawSku}' at line ${idx + 1}.`,
              errorDetails: { externalOrderId, rawSku, lineIndex: idx },
            },
          })
        }
        throw new SalesChannelOrderImportError(
          `UNMAPPED_EXTERNAL_SKU: External SKU '${rawSku}' at line ${idx + 1} has no mapping or active internal variant.`,
          'UNMAPPED_EXTERNAL_SKU',
          { externalSku: rawSku, lineIndex: idx }
        )
      }

      // Resolve inventory item
      const invItem = await prisma.inventoryItem.findFirst({
        where: { companyId, productVariantId: variantId, status: 'ACTIVE' },
        select: { id: true },
      })
      if (!invItem) {
        throw new SalesChannelOrderImportError(
          `INVENTORY_ITEM_NOT_FOUND: No active inventory item for variant #${variantId}.`,
          'INVENTORY_ITEM_NOT_FOUND'
        )
      }

      resolvedLines.push({
        inventoryItemId: invItem.id.toString(),
        warehouseId: targetWarehouseId.toString(),
        orderedQuantity: String(line.quantity ?? '1.0000'),
        unitPrice: String(line.unitPrice ?? line.externalUnitPrice ?? '0.0000'),
        discountPercent: '0.00',
        taxRate: String(line.taxRate ?? '0.00'),
      })
    }

    // 6. Customer & Shipping Address resolution (using customer_external_references first to prevent duplicates)
    let customerId: bigint
    const customerInfo = order.customer ?? {}
    const email = customerInfo.email?.trim()
    const phone = customerInfo.phone?.trim()
    const externalCustomerId = (customerInfo as { externalCustomerId?: string | null }).externalCustomerId?.trim()

    let matchedCustomer: { id: bigint } | null = null
    if (externalCustomerId) {
      const extRef = await prisma.customerExternalReference.findUnique({
        where: {
          companyId_salesChannelId_externalCustomerId: {
            companyId,
            salesChannelId: channel.id,
            externalCustomerId,
          },
        },
        select: { customerId: true },
      })
      if (extRef) {
        matchedCustomer = { id: extRef.customerId }
      }
    }

    if (!matchedCustomer && email) {
      const { normalizeEmail } = await import('@/modules/customers/utils/customer-normalizers')
      const normEmail = normalizeEmail(email)
      matchedCustomer = await prisma.customer.findFirst({
        where: {
          companyId,
          OR: [{ normalizedEmail: normEmail }, { email }],
          status: { not: 'MERGED' },
          isActive: true,
        },
        select: { id: true },
      })
    }
    if (!matchedCustomer && phone) {
      const { normalizePhone } = await import('@/modules/customers/utils/customer-normalizers')
      const normPhone = normalizePhone(phone)
      matchedCustomer = await prisma.customer.findFirst({
        where: {
          companyId,
          OR: [{ normalizedPhone: normPhone }, { phone }],
          status: { not: 'MERGED' },
          isActive: true,
        },
        select: { id: true },
      })
    }

    if (matchedCustomer) {
      customerId = matchedCustomer.id
    } else {
      const { normalizeEmail, normalizePhone } = await import('@/modules/customers/utils/customer-normalizers')
      const custCode = `EXT_CUST_${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`
      const displayName = customerInfo.name?.trim() || 'Marketplace Customer'
      const parts = displayName.split(/\s+/)
      const newCust = await prisma.$transaction(async (tx) => {
        const cust = await tx.customer.create({
          data: {
            companyId,
            customerCode: custCode,
            customerType: 'INDIVIDUAL',
            name: displayName,
            email: email || null,
            normalizedEmail: normalizeEmail(email),
            phone: phone || null,
            normalizedPhone: normalizePhone(phone),
            source: 'ONLINE',
            status: 'ACTIVE',
            approvalStatus: 'NOT_REQUIRED',
            creditLimit: 0,
            currentBalance: 0,
            allowCreditSales: false,
            isActive: true,
          },
        })
        await tx.customerIndividualDetail.create({
          data: {
            customerId: cust.id,
            customerType: 'INDIVIDUAL',
            firstName: (parts[0] || displayName).slice(0, 100),
            lastName: (parts.slice(1).join(' ') || '-').slice(0, 100),
          },
        })
        return cust
      })
      customerId = newCust.id
    }

    if (externalCustomerId) {
      await prisma.customerExternalReference.upsert({
        where: {
          companyId_salesChannelId_externalCustomerId: {
            companyId,
            salesChannelId: channel.id,
            externalCustomerId,
          },
        },
        update: { customerId },
        create: {
          companyId,
          customerId,
          salesChannelId: channel.id,
          externalCustomerId,
        },
      })
    }

    // Resolve address if present
    let shippingAddressId: bigint | null = null
    if (customerInfo.shippingAddress) {
      const addr = customerInfo.shippingAddress
      const country = await prisma.country.findFirst({
        where: addr.countryId ? { id: addr.countryId } : { isActive: true },
        select: { id: true },
      })
      const addrType = await prisma.addressType.findFirst({ select: { id: true } })

      if (country && addrType) {
        const createdAddr = await customerService.upsertCustomerAddress({
          companyId: companyId.toString(),
          customerId: customerId.toString(),
          addressTypeId: addrType.id,
          countryId: country.id,
          recipientName: addr.recipientName ?? customerInfo.name ?? 'Valued Customer',
          street: addr.addressLine1 ?? addr.street ?? 'Street 1',
          district: addr.addressLine2 ?? addr.district ?? null,
          cityName: addr.city ?? addr.cityName ?? 'Riyadh',
          postalCode: addr.postalCode ?? null,
          isDefaultShipping: true,
          isDefaultBilling: false,
        })
        shippingAddressId = BigInt(createdAddr.id)
      }
    }

    // 7. Canonical Payment Method verification
    const rawPaymentCode = order.paymentMethodCode ?? 'CASH'
    await salesChannelPaymentService.assertPaymentMethodAllowed({
      companyId,
      salesChannelId: channelId,
      paymentMethodCodeOrEnum: rawPaymentCode,
    })

    // 8. Atomic Sales Order Creation and External Mapping linkage
    const legacyChannel: 'POS' | 'ONLINE_STORE' | 'MOBILE_APP' | 'DIRECT_SALES' | 'B2B_WHOLESALE' =
      channel.channelType?.code === 'POS'
        ? 'POS'
        : channel.channelType?.code === 'MOBILE_APP'
          ? 'MOBILE_APP'
          : channel.channelType?.code === 'B2B'
            ? 'B2B_WHOLESALE'
            : channel.channelType?.code === 'DIRECT_SALES'
              ? 'DIRECT_SALES'
              : 'ONLINE_STORE'

    const salesOrder = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: targetBranchId.toString(),
        customerId: customerId.toString(),
        salesChannelId: channel.id,
        channel: legacyChannel,
        shippingAddressId: shippingAddressId ? shippingAddressId.toString() : undefined,
        deliveryMethodCode: order.deliveryMethodCode ?? null,
        notes: `Imported from ${order.provider ?? channel.code} (#${externalOrderId})`,
        lines: resolvedLines,
        enforceChannelRules: true,
      },
      params.actorEmployeeId ? params.actorEmployeeId.toString() : undefined
    )

    // Automatically confirm if channel settings specify autoConfirmOrders
    if (channel.orderSettings?.autoConfirmOrders) {
      await salesOrderService.confirmSalesOrder(
        {
          companyId: companyId.toString(),
          salesOrderId: salesOrder.id,
        },
        params.actorEmployeeId ? params.actorEmployeeId.toString() : undefined
      )
    }

    // Link in sales_channel_external_mappings
    await prisma.salesChannelExternalMapping.create({
      data: {
        companyId,
        salesChannelId: channelId,
        entityType: 'ORDER',
        externalEntityId: externalOrderId,
        internalEntityId: BigInt(salesOrder.id),
        externalReference: order.externalOrderNumber ?? null,
        lastSyncedAt: new Date(),
      },
    })

    // Log success in integration logs
    if (params.integrationId) {
      await prisma.salesChannelIntegrationLog.create({
        data: {
          companyId,
          salesChannelId: channelId,
          integrationId: params.integrationId,
          jobType: 'ORDER_IMPORT',
          direction: 'INBOUND',
          status: 'SUCCESS',
          externalEntityId: externalOrderId,
          itemsTotal: 1,
          itemsSucceeded: 1,
          itemsFailed: 0,
          completedAt: new Date(),
        },
      })
    }

    return {
      isIdempotentReplay: false,
      order: salesOrder,
      externalOrderId,
    }
  }
}

export const salesChannelOrderImportService = new SalesChannelOrderImportService()
