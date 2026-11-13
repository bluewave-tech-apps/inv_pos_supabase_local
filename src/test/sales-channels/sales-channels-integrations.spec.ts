/**
 * Integration Tests: External Marketplace Integrations, Encrypted Vaulting & Webhook Order Ingestion
 * Tasks: T046 / US5 (Feature: 015-sales-channels-management)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHmac } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import {
  encryptPayload,
  decryptPayload,
  maskKeyHint,
  redactSensitiveFields,
} from '@/modules/sales-channels/services/integration-crypto'
import { salesChannelIntegrationService } from '@/modules/sales-channels/services/sales-channel-integration.service'
import { salesChannelExternalMappingService } from '@/modules/sales-channels/services/sales-channel-external-mapping.service'
import {
  salesChannelOrderImportService,
  SalesChannelOrderImportError,
} from '@/modules/sales-channels/services/sales-channel-order-import.service'
import { salesChannelService } from '@/modules/sales-channels/services/sales-channel.service'
import { salesChannelPaymentService } from '@/modules/sales-channels/services/sales-channel-payment.service'

describe.sequential('US5: External Marketplace Integrations & Webhook Ingestion (T046)', () => {
  const suffix = `${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`

  let companyId: bigint
  let branchId: bigint
  let warehouseId: bigint
  let currencyId: number
  let cashierEmpId: bigint

  let channelId: string
  let integrationId: string
  const webhookSecret = `whsec_${suffix}_secret_key_12345`

  let productId: bigint
  let variantId: bigint
  let invItemId: bigint
  let validSku: string

  beforeAll(async () => {
    const warehouse = await prisma.warehouse.findFirstOrThrow({
      where: {
        warehouseStatus: { code: 'ACTIVE' },
        warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
        transitWarehouseSettings: { none: {} },
        branch: { isActive: true, company: { isActive: true } },
      },
      orderBy: { id: 'asc' },
      include: {
        branch: { include: { company: true } },
      },
    })
    companyId = warehouse.branch.companyId
    branchId = warehouse.branchId
    warehouseId = warehouse.id

    const [currency, cashier, category, uom, ecomType] = await Promise.all([
      prisma.currency.findFirstOrThrow({ where: { isActive: true } }),
      prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } }),
      prisma.productCategory.findFirstOrThrow({ where: { companyId } }),
      prisma.unitOfMeasure.findFirstOrThrow(),
      prisma.salesChannelType.findFirstOrThrow({ where: { code: 'E_COMMERCE', isActive: true } }),
    ])

    currencyId = currency.id
    cashierEmpId = cashier.id

    // 1. Create Active Marketplace Channel
    const ch = await salesChannelService.createChannel({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        channelTypeCode: ecomType.code,
        code: `MKT_CH_${suffix}`,
        name: `Marketplace Channel ${suffix}`,
        status: 'ACTIVE',
        defaultCurrencyId: currencyId,
        fulfillmentType: 'DELIVERY',
        operatingModel: 'DIRECT',
      },
    })
    channelId = ch.id

    await prisma.salesChannel.update({
      where: { id: channelId },
      data: { status: 'ACTIVE', activatedAt: new Date() },
    })

    // Assign Warehouse to Channel Fulfillment
    await prisma.salesChannelFulfillmentLocation.create({
      data: {
        companyId,
        salesChannelId: channelId,
        branchId,
        warehouseId,
        isDefault: true,
        priority: 1,
        isActive: true,
      },
    })

    // Configure Payment Method on channel
    const catalogMethod = await salesChannelPaymentService.createCatalogPaymentMethod({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        code: `PAY_MKT_${suffix}`,
        name: `Marketplace Card ${suffix}`,
        legacyEnumValue: 'CARD',
        isActive: true,
      },
    })
    await salesChannelPaymentService.configureChannelPaymentMethods({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        channelId,
        methods: [{ paymentMethodId: catalogMethod.id, isActive: true, priority: 1 }],
      },
    })

    // 2. Create Test Product, Variant & Seed Inventory
    validSku = `SKU_MKT_${suffix}`
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PROD_MKT_${suffix}`,
        name: `Marketplace Product ${suffix}`,
        primarySku: `SKU_MKT_PRI_${suffix}`,
        hasVariants: true,
        categoryId: category.id,
        status: 'ACTIVE',
        baseUomId: uom.id,
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId,
        productId: prod.id,
        variantCode: `VAR_MKT_${suffix}`,
        sku: validSku,
        variantName: `Variant ${suffix}`,
        baseUomId: uom.id,
        isActive: true,
      },
    })
    variantId = variant.id

    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        inventoryCode: `INV_MKT_${suffix}`,
        productVariantId: variant.id,
        stockUomId: uom.id,
        status: 'ACTIVE',
      },
    })
    invItemId = inv.id

    await prisma.stockBalance.create({
      data: {
        companyId,
        inventoryItemId: inv.id,
        warehouseId,
        quantityOnHand: 200,
        quantityReserved: 0,
        stockStatus: 'AVAILABLE',
      },
    })
  })

  afterAll(async () => {
    try {
      await prisma.salesChannelIntegrationLog.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelIntegrationSecret.deleteMany({ where: { companyId } })
      await prisma.salesChannelIntegration.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelExternalMapping.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelFulfillmentLocation.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelPaymentMethod.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelOrderSettings.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelSettings.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannel.updateMany({
        where: { id: channelId },
        data: { status: 'INACTIVE', deactivatedAt: new Date() },
      })
    } catch {
      // Ignore
    }
  })

  it('1. AES-256-GCM encryption, decryption, secret key rotation (V1 -> V2), partial updates & keyHint masking', async () => {
    // A. Direct crypto helper verification
    const testSecret = { apiKey: 'live_key_abcdef123456', webhookSecret: 'secret99' }
    const encrypted = encryptPayload(testSecret, 1)
    expect(encrypted).toContain(':')
    const decrypted = decryptPayload(encrypted, 1)
    expect(decrypted.apiKey).toBe('live_key_abcdef123456')
    expect(decrypted.webhookSecret).toBe('secret99')

    // B. Masking rules: len >= 8 -> '••••' + last 4; len < 8 -> null
    expect(maskKeyHint('live_key_abcdef123456')).toBe('••••3456')
    expect(maskKeyHint('short')).toBeNull()
    expect(maskKeyHint(null)).toBeNull()

    // C. Create integration with write-only credentials
    const created = await salesChannelIntegrationService.upsertIntegration({
      companyId,
      actorEmployeeId: cashierEmpId,
      enforceRbac: false,
      data: {
        channelId,
        provider: 'SHOPIFY',
        externalAccountId: `acct_${suffix}`,
        externalStoreId: `store_${suffix}.myshopify.com`,
        credentials: {
          apiKey: 'key_initial_12345678',
          webhookSecret,
        },
      },
    })
    integrationId = created.id
    expect(created.hasCredentials).toBe(true)
    expect(created.keyHint).toBe('••••5678')
    expect(created.encryptionKeyVersion).toBe(1)

    // Verify raw secret row under DB has cipher text and no plain secrets
    const secretRow = await prisma.salesChannelIntegrationSecret.findUniqueOrThrow({
      where: { integrationId: created.id },
    })
    expect(secretRow.encryptedPayload).not.toContain('key_initial_12345678')
    expect(secretRow.encryptedPayload).not.toContain(webhookSecret)
    expect(secretRow.keyHint).toBe('••••5678')

    // D. Partial Update: update storeId without passing credentials -> credentials must remain preserved!
    const updatedNoCreds = await salesChannelIntegrationService.upsertIntegration({
      companyId,
      actorEmployeeId: cashierEmpId,
      enforceRbac: false,
      integrationId: created.id,
      data: {
        channelId,
        provider: 'SHOPIFY',
        externalAccountId: `acct_${suffix}`,
        externalStoreId: `store_updated_${suffix}.myshopify.com`,
      },
    })
    expect(updatedNoCreds.hasCredentials).toBe(true)
    expect(updatedNoCreds.externalStoreId).toBe(`store_updated_${suffix}.myshopify.com`)
    const decryptedAfterNoCreds = await salesChannelIntegrationService.getDecryptedCredentialsInternal(
      companyId,
      created.id
    )
    expect(decryptedAfterNoCreds.apiKey).toBe('key_initial_12345678')
    expect(decryptedAfterNoCreds.webhookSecret).toBe(webhookSecret)

    // E. Rotate encryption key (V1 -> V2)
    const rotateRes = await salesChannelIntegrationService.rotateIntegrationSecrets({
      companyId,
      integrationId: created.id,
      newKeyVersion: 2,
      actorEmployeeId: cashierEmpId,
      enforceRbac: false,
    })
    expect(rotateRes.success).toBe(true)
    expect(rotateRes.newVersion).toBe(2)

    // Verify decryption still works seamlessly on rotated V2 key
    const decryptedRotated = await salesChannelIntegrationService.getDecryptedCredentialsInternal(
      companyId,
      created.id
    )
    expect(decryptedRotated.apiKey).toBe('key_initial_12345678')

    // F. Explicit field clearing via clearCredentialFields
    await salesChannelIntegrationService.upsertIntegration({
      companyId,
      actorEmployeeId: cashierEmpId,
      enforceRbac: false,
      integrationId: created.id,
      data: {
        channelId,
        provider: 'SHOPIFY',
        externalAccountId: `acct_${suffix}`,
        clearCredentialFields: ['apiKey'],
      },
    })
    const decryptedAfterClear = await salesChannelIntegrationService.getDecryptedCredentialsInternal(
      companyId,
      created.id
    )
    expect(decryptedAfterClear.apiKey).toBeUndefined()
    expect(decryptedAfterClear.webhookSecret).toBe(webhookSecret) // other fields preserved
  })

  it('2. redactSensitiveFields removes credentials from audit and log payloads recursively', () => {
    const rawPayload = {
      orderId: 'ORD-100',
      apiKey: 'secret_key_123',
      credentials: {
        password: 'super_secret_password',
        token: 'jwt_token_abc',
      },
      clientSecret: 'secret_999',
      customer: {
        name: 'Alice',
        authorization: 'Bearer 12345',
      },
    }

    const sanitized = redactSensitiveFields(rawPayload)
    expect(sanitized.orderId).toBe('ORD-100')
    expect(sanitized.apiKey).toBe('[REDACTED]')
    expect(sanitized.clientSecret).toBe('[REDACTED]')
    expect(sanitized.credentials.password).toBe('[REDACTED]')
    expect(sanitized.credentials.token).toBe('[REDACTED]')
    expect(sanitized.customer.name).toBe('Alice')
    expect(sanitized.customer.authorization).toBe('[REDACTED]')
  })

  it('3. HMAC-SHA256 timingSafeEqual verification and ±300s replay timestamp guard', async () => {
    const rawBody = JSON.stringify({ event: 'order.created', id: 'ext-999' })
    const nowSec = Math.floor(Date.now() / 1000)

    // Compute valid HMAC
    const validSig = createHmac('sha256', webhookSecret).update(rawBody).digest('hex')

    // A. Valid signature & fresh timestamp -> PASS
    const validCheck = await salesChannelOrderImportService.verifyWebhook({
      rawBody,
      headers: {
        'x-webhook-signature': `sha256=${validSig}`,
        'x-webhook-timestamp': String(nowSec),
      },
      channelId,
      companyId,
      provider: 'SHOPIFY',
    })
    expect(validCheck).toBe(true)

    // B. Tampered signature -> FAIL
    const tamperedCheck = await salesChannelOrderImportService.verifyWebhook({
      rawBody,
      headers: {
        'x-webhook-signature': 'sha256=0000000000000000000000000000000000000000000000000000000000000000',
        'x-webhook-timestamp': String(nowSec),
      },
      channelId,
      companyId,
      provider: 'SHOPIFY',
    })
    expect(tamperedCheck).toBe(false)

    // C. Replay attack with expired timestamp (> 300s old) -> FAIL
    const expiredCheck = await salesChannelOrderImportService.verifyWebhook({
      rawBody,
      headers: {
        'x-webhook-signature': validSig,
        'x-webhook-timestamp': String(nowSec - 301), // 301 seconds ago
      },
      channelId,
      companyId,
      provider: 'SHOPIFY',
    })
    expect(expiredCheck).toBe(false)

    // D. Replay attack with future timestamp (> 300s ahead) -> FAIL
    const futureCheck = await salesChannelOrderImportService.verifyWebhook({
      rawBody,
      headers: {
        'x-webhook-signature': validSig,
        'x-webhook-timestamp': String(nowSec + 305),
      },
      channelId,
      companyId,
      provider: 'SHOPIFY',
    })
    expect(futureCheck).toBe(false)
  })

  it('4. Inbound order import: bounds validation (1MB payload & 500 lines) and channel active gate', async () => {
    // A. Payload > 1 MB rejected
    const hugeBody = 'X'.repeat(1024 * 1024 + 10)
    await expect(
      salesChannelOrderImportService.importOrder({
        companyId,
        channelId,
        order: { externalOrderId: 'HUGE_1', lines: [{ externalSku: validSku, quantity: '1.0000' }] },
        rawBody: hugeBody,
      })
    ).rejects.toThrowError(SalesChannelOrderImportError)

    // B. Order > 500 lines rejected
    const excessiveLines = Array.from({ length: 501 }, (_, i) => ({
      externalSku: validSku,
      quantity: '1.0000',
      unitPrice: '10.0000',
    }))
    await expect(
      salesChannelOrderImportService.importOrder({
        companyId,
        channelId,
        order: { externalOrderId: 'TOO_MANY_1', lines: excessiveLines },
      })
    ).rejects.toThrowError(SalesChannelOrderImportError)

    // C. DRAFT / Inactive Channel rejected
    const draftCh = await prisma.salesChannel.create({
      data: {
        companyId,
        channelTypeId: (await prisma.salesChannelType.findFirstOrThrow({ where: { companyId } })).id,
        code: `DRAFT_CH_${suffix}`,
        name: `Draft Channel ${suffix}`,
        status: 'DRAFT',
        defaultCurrencyId: currencyId,
      },
    })
    await expect(
      salesChannelOrderImportService.importOrder({
        companyId,
        channelId: draftCh.id,
        order: { externalOrderId: 'DRAFT_ORD_1', lines: [{ externalSku: validSku, quantity: '1.0000' }] },
      })
    ).rejects.toThrow(/CHANNEL_NOT_ACTIVE/)

    await prisma.salesChannel.delete({ where: { id: draftCh.id } })
  })

  it('5. Idempotent inbound order import under concurrent duplicate delivery (Promise.allSettled)', async () => {
    const extOrderId = `EXT_ORD_CONCUR_${suffix}`
    const orderPayload = {
      externalOrderId: extOrderId,
      orderPlacedAt: new Date().toISOString(),
      currencyCode: 'SAR',
      paymentMethodCode: `PAY_MKT_${suffix}`,
      customer: {
        name: `Customer ${suffix}`,
        email: `mkt_${suffix}@example.com`,
        shippingAddress: {
          recipientName: `Customer ${suffix}`,
          addressLine1: 'King Fahd Road',
          city: 'Riyadh',
        },
      },
      lines: [
        {
          externalSku: validSku,
          quantity: '2.0000',
          externalUnitPrice: '50.0000',
        },
      ],
    }

    // Fire two concurrent duplicate webhook import calls
    const results = await Promise.allSettled([
      salesChannelOrderImportService.importOrder({
        companyId,
        channelId,
        order: orderPayload,
        actorEmployeeId: cashierEmpId,
      }),
      salesChannelOrderImportService.importOrder({
        companyId,
        channelId,
        order: orderPayload,
        actorEmployeeId: cashierEmpId,
      }),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    expect(fulfilled.length).toBeGreaterThanOrEqual(1)

    // Verify exactly 1 external mapping exists for this externalOrderId
    const mappings = await prisma.salesChannelExternalMapping.findMany({
      where: { salesChannelId: channelId, entityType: 'ORDER', externalEntityId: extOrderId },
    })
    expect(mappings.length).toBe(1)

    // Sequential subsequent call returns isIdempotentReplay = true
    const replayRes = await salesChannelOrderImportService.importOrder({
      companyId,
      channelId,
      order: orderPayload,
    })
    expect(replayRes.isIdempotentReplay).toBe(true)
    expect(replayRes.order.id).toBe(mappings[0].internalEntityId.toString())
  })

  it('6. Unmapped SKU queue logging & resolution workflow', async () => {
    const unknownSku = `UNMAPPED_SKU_${suffix}`
    const failedOrderId = `FAILED_ORD_${suffix}`

    // A. Order with unknown SKU fails with UNMAPPED_EXTERNAL_SKU and records failure log
    await expect(
      salesChannelOrderImportService.importOrder({
        companyId,
        channelId,
        integrationId,
        order: {
          externalOrderId: failedOrderId,
          lines: [{ externalSku: unknownSku, quantity: '1.0000', unitPrice: '25.0000' }],
        },
      })
    ).rejects.toThrow(/UNMAPPED_EXTERNAL_SKU/)

    // B. Verify sanitized failure log was created without sensitive data
    const failLog = await prisma.salesChannelIntegrationLog.findFirst({
      where: {
        salesChannelId: channelId,
        errorCode: 'UNMAPPED_EXTERNAL_SKU',
        externalEntityId: failedOrderId,
      },
    })
    expect(failLog).toBeDefined()
    expect(failLog?.status).toBe('FAILED')

    // C. Operator resolves mapping: maps unknownSku -> variantId in ExternalMappingsQueue
    const mapping = await salesChannelExternalMappingService.upsertMapping({
      companyId,
      actorEmployeeId: cashierEmpId,
      enforceRbac: false,
      data: {
        channelId,
        entityType: 'VARIANT',
        internalEntityId: variantId.toString(),
        externalEntityId: unknownSku,
        externalReference: 'Amazon ASIN resolution',
      },
    })
    expect(mapping.externalEntityId).toBe(unknownSku)
    expect(mapping.internalEntityId).toBe(variantId.toString())

    // D. Retry import: now succeeds seamlessly!
    const retryRes = await salesChannelOrderImportService.importOrder({
      companyId,
      channelId,
      integrationId,
      order: {
        externalOrderId: failedOrderId,
        paymentMethodCode: `PAY_MKT_${suffix}`,
        lines: [{ externalSku: unknownSku, quantity: '1.0000', externalUnitPrice: '25.0000' }],
      },
      actorEmployeeId: cashierEmpId,
    })
    expect(retryRes.isIdempotentReplay).toBe(false)
    expect(retryRes.order.orderNumber).toBeDefined()

    // Verify order mapping is now established
    const orderMap = await prisma.salesChannelExternalMapping.findUnique({
      where: {
        salesChannelId_entityType_externalEntityId: {
          salesChannelId: channelId,
          entityType: 'ORDER',
          externalEntityId: failedOrderId,
        },
      },
    })
    expect(orderMap).toBeDefined()
  })
})
