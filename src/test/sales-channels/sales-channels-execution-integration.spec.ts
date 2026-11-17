/**
 * Integration Tests: Channel Execution & Cross-Module Sales Orchestration
 * Tasks: T040 / US4 (Feature: 015-sales-channels-management)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { customerService } from '@/modules/sales/services/customer.service'
import { salesOrderService } from '@/modules/sales/services/sales-order.service'
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service'
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service'
import { salesReturnService } from '@/modules/returns/services/sales-return.service'
import { paymentService } from '@/modules/payments/services/payment.service'
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service'
import { salesChannelService } from '@/modules/sales-channels/services/sales-channel.service'
import { salesChannelPaymentService } from '@/modules/sales-channels/services/sales-channel-payment.service'
import { conditionEvaluatorService } from '@/modules/promotions/services/condition-evaluator.service'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'

describe.sequential('US4: Sales Channel Execution & Orchestration Integration (T040)', () => {
  const suffix = `${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`

  let companyId: bigint
  let branchId: bigint
  let warehouseId: bigint
  let currencyId: number
  let cashierEmpId: bigint

  let posChannelId: string
  let ecomChannelId: string
  let catalogPaymentMethodId: string

  let categoryId: bigint
  let productId: bigint
  let variantId: bigint
  let stockUomId: bigint
  let invItemId: bigint

  let customerId: bigint
  let addressTypeId: number
  let countryId: number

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

    const [currency, cashier, category, uom, addrType, country, posType, ecomType] = await Promise.all([
      prisma.currency.findFirstOrThrow({ where: { isActive: true } }),
      prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } }),
      prisma.productCategory.findFirstOrThrow({ where: { companyId } }),
      prisma.unitOfMeasure.findFirstOrThrow(),
      prisma.addressType.findFirstOrThrow(),
      prisma.country.findFirstOrThrow(),
      prisma.salesChannelType.findFirstOrThrow({ where: { code: 'POS', isActive: true } }),
      prisma.salesChannelType.findFirstOrThrow({ where: { code: 'E_COMMERCE', isActive: true } }),
    ])

    currencyId = currency.id
    cashierEmpId = cashier.id
    categoryId = category.id
    stockUomId = uom.id
    addressTypeId = addrType.id
    countryId = country.id

    // Create POS Channel
    const posCh = await salesChannelService.createChannel({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        channelTypeCode: posType.code,
        code: `POS_CH_${suffix}`,
        name: `POS Channel ${suffix}`,
        status: 'ACTIVE',
        defaultCurrencyId: currencyId,
        fulfillmentType: 'IN_STORE_PICKUP',
        operatingModel: 'DIRECT',
        orderSettings: {
          requireCustomerForOrders: false,
          allowBackorders: false,
          allowReturns: true,
          allowOrderCancellation: true,
          autoConfirmOrders: false,
          shipmentTriggerStage: 'ON_ORDER_CONFIRMED',
          reservationExpiryMinutes: 60,
        },
      },
    })
    posChannelId = posCh.id
    await prisma.salesChannel.update({
      where: { id: posChannelId },
      data: { status: 'ACTIVE', activatedAt: new Date() },
    })
    await prisma.salesChannelOrderSettings.update({
      where: { salesChannelId: posChannelId },
      data: {
        shipmentTriggerStage: 'ON_ORDER_CONFIRMATION',
        reservationExpiryMinutes: 60,
      },
    })

    // Create E-Commerce Channel
    const ecomCh = await salesChannelService.createChannel({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        channelTypeCode: ecomType.code,
        code: `ECOM_CH_${suffix}`,
        name: `E-Commerce Channel ${suffix}`,
        status: 'ACTIVE',
        defaultCurrencyId: currencyId,
        fulfillmentType: 'DELIVERY',
        operatingModel: 'DIRECT',
        orderSettings: {
          requireCustomerForOrders: true,
          allowBackorders: false,
          allowReturns: true,
          allowOrderCancellation: true,
          autoConfirmOrders: false,
          shipmentTriggerStage: 'ON_PAYMENT_CAPTURED',
          reservationExpiryMinutes: 120,
        },
      },
    })
    ecomChannelId = ecomCh.id
    await prisma.salesChannel.update({
      where: { id: ecomChannelId },
      data: { status: 'ACTIVE', activatedAt: new Date() },
    })
    await prisma.salesChannelOrderSettings.update({
      where: { salesChannelId: ecomChannelId },
      data: {
        shipmentTriggerStage: 'ON_PAYMENT_CAPTURED',
        reservationExpiryMinutes: 120,
      },
    })

    // Configure BANK_TRANSFER on E-Commerce channel
    const catalogMethod = await salesChannelPaymentService.createCatalogPaymentMethod({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        code: `PAY_BT_${suffix}`,
        name: `Bank Transfer ${suffix}`,
        legacyEnumValue: 'BANK_TRANSFER',
        isActive: true,
      },
    })
    catalogPaymentMethodId = catalogMethod.id

    await salesChannelPaymentService.configureChannelPaymentMethods({
      companyId: companyId.toString(),
      actorEmployeeId: cashierEmpId.toString(),
      enforceRbac: false,
      data: {
        channelId: ecomChannelId,
        methods: [{ paymentMethodId: catalogMethod.id, isActive: true, priority: 1 }],
      },
    })

    // Create Test Product, Variant & Inventory Item
    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `PROD_EX_${suffix}`,
        name: `Test Execution Product ${suffix}`,
        primarySku: `SKU_EX_PRI_${suffix}`,
        hasVariants: true,
        categoryId,
        status: 'ACTIVE',
        baseUomId: stockUomId,
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId,
        productId: prod.id,
        variantCode: `VAR_EX_${suffix}`,
        sku: `SKU_EX_${suffix}`,
        variantName: `Variant ${suffix}`,
        baseUomId: stockUomId,
        isActive: true,
      },
    })
    variantId = variant.id

    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        inventoryCode: `INV_EX_${suffix}`,
        productVariantId: variant.id,
        stockUomId,
        status: 'ACTIVE',
      },
    })
    invItemId = inv.id

    // Seed stock balance in warehouse
    await prisma.stockBalance.create({
      data: {
        companyId,
        inventoryItemId: inv.id,
        warehouseId,
        quantityOnHand: 100,
        quantityReserved: 0,
        stockStatus: 'AVAILABLE',
      },
    })

    // Create shared Customer
    const cust = await prisma.customer.create({
      data: {
        companyId,
        customerCode: `CUST_EX_${suffix}`,
        name: `Shared Customer ${suffix}`,
        email: `cust_${suffix}@example.com`,
        creditLimit: 5000,
        currentBalance: 0,
        allowCreditSales: true,
        individualDetails: {
          create: { firstName: 'Shared', lastName: `Customer ${suffix}` },
        },
        isActive: true,
      },
    })
    customerId = cust.id
  })

  afterAll(async () => {
    // Clean up channel configurations and soft test data safely
    try {
      await prisma.salesChannelPaymentMethod.deleteMany({
        where: { salesChannelId: { in: [posChannelId, ecomChannelId] } },
      })
      await prisma.salesChannelInventoryPolicy.deleteMany({
        where: { salesChannelId: { in: [posChannelId, ecomChannelId] } },
      })
      await prisma.salesChannelOrderSettings.deleteMany({
        where: { salesChannelId: { in: [posChannelId, ecomChannelId] } },
      })
      await prisma.salesChannelSettings.deleteMany({
        where: { salesChannelId: { in: [posChannelId, ecomChannelId] } },
      })
      await prisma.salesChannel.updateMany({
        where: { id: { in: [posChannelId, ecomChannelId] } },
        data: { status: 'INACTIVE', deactivatedAt: new Date() },
      })
    } catch {
      // Ignore
    }
  })

  it('1. POS terminal salesChannelId attribution & dynamic pricing resolution', async () => {
    // Create POS Terminal assigned to posChannelId
    let store = await prisma.store.findFirst({ where: { branchId } })
    if (!store) {
      store = await prisma.store.create({
        data: {
          branchId,
          storeCode: `STR_${suffix}`,
          name: `Test Store ${suffix}`,
          currencyId,
        },
      })
    }
    const term = await prisma.posTerminal.create({
      data: {
        companyId,
        branchId,
        storeId: store.id,
        assignedWarehouseId: warehouseId,
        terminalCode: `TERM_EX_${suffix}`,
        name: `POS Terminal Execution ${suffix}`,
        salesChannel: 'POS',
        salesChannelId: posChannelId,
        isActive: true,
        status: 'ACTIVE',
      },
    })

    const resolvedChannel = await PosPricingService.resolveEffectiveSalesChannelId(
      companyId.toString(),
      term.id
    )
    expect(resolvedChannel).toBe(posChannelId)

    // Pricing resolution with custom channel ID matches context
    const priceRes = await PosPricingService.resolveScannedItemPrice({
      companyId: companyId.toString(),
      productId: productId.toString(),
      productVariantId: variantId.toString(),
      unitOfMeasureId: stockUomId.toString(),
      quantity: '2.0000',
      posTerminalId: term.id,
      salesChannelId: posChannelId,
    })

    expect(priceRes).toBeDefined()
    expect(priceRes.status).toBeDefined()

    // Clean up terminal
    await prisma.posTerminal.delete({ where: { id: term.id } })
  })

  it('2. Shared customer + CustomerAddress reuse across POS and E-Commerce without duplicate customer', async () => {
    // Add default shipping address
    const shippingAddr = await customerService.upsertCustomerAddress({
      companyId: companyId.toString(),
      customerId: customerId.toString(),
      addressTypeId,
      label: 'HQ Shipping',
      recipientName: 'Lead Receiver',
      recipientPhone: '+1-555-0199',
      isDefaultShipping: true,
      countryId,
      cityName: 'Metropolis',
      street: '100 Commerce Boulevard',
      postalCode: '10001',
    })

    expect(shippingAddr.isDefaultShipping).toBe(true)
    expect(shippingAddr.cityName).toBe('Metropolis')

    // Add billing address and assert single-default enforcement
    const billingAddr = await customerService.upsertCustomerAddress({
      companyId: companyId.toString(),
      customerId: customerId.toString(),
      addressTypeId,
      label: 'Finance Billing',
      isDefaultBilling: true,
      countryId,
      cityName: 'Gotham',
      street: '50 Wall Street',
      postalCode: '10005',
    })

    expect(billingAddr.isDefaultBilling).toBe(true)

    // List addresses
    const addrList = await customerService.listCustomerAddresses(
      companyId.toString(),
      customerId.toString()
    )
    expect(addrList.length).toBeGreaterThanOrEqual(2)

    // Validate customer for channel checkout
    const validResult = await customerService.validateCustomerForChannelOrder({
      companyId: companyId.toString(),
      customerId: customerId.toString(),
      orderAmount: '250.0000',
      allowCreditSales: true,
    })
    expect(validResult.isValid).toBe(true)
    expect(validResult.customer.id).toBe(customerId.toString())
  })

  it('3. Channel-restricted Promotions (promotion_channel_map)', async () => {
    // Condition Evaluator channel check
    const mockCtx = {
      companyId: companyId.toString(),
      channel: 'ONLINE_STORE',
      salesChannelId: ecomChannelId,
      salesChannelCode: `ECOM_CH_${suffix}`,
      lines: [],
    }

    // Explicit allow for ONLINE_STORE
    const allowRes = conditionEvaluatorService.evaluateScopesAndChannels(
      [],
      [{ channel: 'ONLINE_STORE', isAllowed: true }],
      mockCtx as any
    )
    expect(allowRes.matched).toBe(true)

    // Explicit deny for POS when requesting ONLINE_STORE
    const denyRes = conditionEvaluatorService.evaluateScopesAndChannels(
      [],
      [{ channel: 'POS', isAllowed: true }],
      mockCtx as any
    )
    expect(denyRes.matched).toBe(false)
    expect(denyRes.reasons[0]).toContain('is not enabled for this promotion')
  })

  it('4. SalesOrder checkout validation + reservation expiry + fulfillment + EventOutbox emission', async () => {
    // Create Sales Order on E-Commerce channel
    const so = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        channel: 'ONLINE_STORE',
        salesChannelId: ecomChannelId,
        lines: [
          {
            inventoryItemId: invItemId.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '5.0000',
            unitPrice: '50.0000',
          },
        ],
        notes: `Ecom order test ${suffix}`,
      },
      cashierEmpId.toString()
    )

    expect(so.status).toBe('DRAFT')
    expect(so.salesChannelId).toBe(ecomChannelId)

    // Confirm Sales Order: creates soft reservation and respects channel reservation expiry
    const confirmedSo = await salesOrderService.confirmSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: so.id,
        reservationExpiryHours: 24,
      },
      cashierEmpId.toString()
    )

    expect(confirmedSo.status).toBe('CONFIRMED')

    // Verify stock reservation was created
    const activeRes = await prisma.stockReservation.findFirst({
      where: {
        companyId,
        referenceId: confirmedSo.orderNumber,
        status: 'ACTIVE',
      },
    })
    expect(activeRes).toBeDefined()
    expect(activeRes?.expiresAt).toBeDefined()

    // Test releaseExpiredReservations utility
    // Force reservation to have expired in past
    await prisma.stockReservation.update({
      where: { id: activeRes!.id },
      data: { expiresAt: new Date(Date.now() - 3600 * 1000) },
    })

    const releaseResult = await salesChannelExecutionService.releaseExpiredReservations(
      companyId.toString()
    )
    expect(releaseResult.releasedCount).toBeGreaterThanOrEqual(1)

    // Restore order reservation for fulfillment test
    await prisma.stockReservation.update({
      where: { id: activeRes!.id },
      data: { status: 'ACTIVE', expiresAt: new Date(Date.now() + 3600 * 1000) },
    })

    // Fulfill Sales Order partially (3 of 5 units)
    const fulfillRes = await salesFulfillmentService.fulfillSalesOrder(
      {
        companyId: companyId.toString(),
        salesOrderId: so.id,
        fulfillments: [
          {
            salesOrderLineId: confirmedSo.lines[0].id,
            warehouseId: warehouseId.toString(),
            fulfillQuantity: '3.0000',
          },
        ],
        idempotencyKey: `FULFILL_${suffix}_1`,
      },
      cashierEmpId.toString()
    )

    expect(fulfillRes.order.status).toBe('PARTIALLY_FULFILLED')
    expect(fulfillRes.invoice).toBeDefined()
    expect(fulfillRes.invoice.salesChannelId).toBe(ecomChannelId)

    // Pay invoice to trigger ready for shipment event (ecom channel shipmentTriggerStage = ON_PAYMENT_CAPTURED)
    await paymentService.recordCustomerPayment(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        paymentMethod: 'BANK_TRANSFER',
        amount: fulfillRes.invoice.grandTotal,
        exchangeRate: '1.000000',
        allocations: [
          {
            salesInvoiceId: fulfillRes.invoice.id,
            allocatedAmount: fulfillRes.invoice.grandTotal,
          },
        ],
        idempotencyKey: `PAY_${suffix}_1`,
      },
      cashierEmpId.toString()
    )

    // Verify EventOutbox received non-PII shipment readiness event
    const outboxEvent = await prisma.eventOutbox.findFirst({
      where: {
        eventType: 'sales_channel.order.ready_for_shipment',
        aggregateId: so.id,
      },
      orderBy: { createdAt: 'desc' },
    })

    expect(outboxEvent).toBeDefined()
    const payload = outboxEvent!.payload as any
    expect(payload.salesOrderId).toBe(so.id)
    expect(payload.salesChannelId).toBe(ecomChannelId)
    expect(payload.triggeredStage).toBe('ON_PAYMENT_CAPTURED')
    expect(payload.customerName).toBeUndefined() // Non-PII check
    expect(payload.customerEmail).toBeUndefined() // Non-PII check
  })

  it('5. Return salesChannelId preservation', async () => {
    // Create direct invoice with salesChannelId
    const inv = await salesInvoiceService.createAndPostSalesInvoice(
      {
        companyId: companyId.toString(),
        customerId: customerId.toString(),
        branchId: branchId.toString(),
        warehouseId: warehouseId.toString(),
        channel: 'ONLINE_STORE',
        salesChannelId: ecomChannelId,
        items: [
          {
            inventoryItemId: invItemId.toString(),
            warehouseId: warehouseId.toString(),
            quantity: '2.0000',
            unitOfMeasureId: stockUomId.toString(),
            unitPrice: '100.0000',
          },
        ],
        idempotencyKey: `INV_RET_${suffix}`,
      },
      cashierEmpId.toString()
    )

    expect(inv.salesChannelId).toBe(ecomChannelId)

    // Create and post return
    const ret = await salesReturnService.createSalesReturn(
      {
        companyId: companyId.toString(),
        salesInvoiceId: inv.id,
        branchId: branchId.toString(),
        lines: [
          {
            salesInvoiceLineId: inv.lines[0].id,
            inventoryItemId: invItemId.toString(),
            quantity: '1.0000',
            condition: 'GOOD',
            disposition: 'RESTOCK_SELLABLE',
            destinationWarehouseId: warehouseId.toString(),
            reasonNotes: 'Customer return test',
          },
        ],
        autoPost: true,
        refundMode: 'STORE_CREDIT',
        idempotencyKey: `RET_${suffix}`,
      },
      cashierEmpId.toString()
    )

    expect(ret.salesChannelId).toBe(ecomChannelId)
    expect(ret.status).toBe('POSTED')
  })

  it('6. Promise.all concurrent checkout race across 2 channels on last 1 unit (only 1 succeeds, zero negative stock)', async () => {
    // Create dedicated single-unit product
    const raceProd = await prisma.product.create({
      data: {
        companyId,
        productCode: `RACE_PROD_${suffix}`,
        name: `Race Product ${suffix}`,
        primarySku: `RACE_SKU_PRI_${suffix}`,
        hasVariants: true,
        categoryId,
        status: 'ACTIVE',
        baseUomId: stockUomId,
      },
    })
    const raceVar = await prisma.productVariant.create({
      data: {
        companyId,
        productId: raceProd.id,
        variantCode: `RACE_VAR_${suffix}`,
        sku: `RACE_SKU_${suffix}`,
        variantName: 'Single Stock',
        baseUomId: stockUomId,
        isActive: true,
      },
    })
    const raceInv = await prisma.inventoryItem.create({
      data: {
        companyId,
        inventoryCode: `RACE_INV_${suffix}`,
        productVariantId: raceVar.id,
        stockUomId,
        status: 'ACTIVE',
      },
    })

    // Exactly 1 unit in stock
    await prisma.stockBalance.create({
      data: {
        companyId,
        inventoryItemId: raceInv.id,
        warehouseId,
        quantityOnHand: 1,
        quantityReserved: 0,
        stockStatus: 'AVAILABLE',
      },
    })

    // Prepare 2 draft orders from 2 channels competing for the 1 unit
    const order1 = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        channel: 'POS',
        salesChannelId: posChannelId,
        lines: [
          {
            inventoryItemId: raceInv.id.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '1.0000',
            unitPrice: '150.0000',
          },
        ],
      },
      cashierEmpId.toString()
    )

    const order2 = await salesOrderService.createSalesOrder(
      {
        companyId: companyId.toString(),
        branchId: branchId.toString(),
        customerId: customerId.toString(),
        channel: 'ONLINE_STORE',
        salesChannelId: ecomChannelId,
        lines: [
          {
            inventoryItemId: raceInv.id.toString(),
            warehouseId: warehouseId.toString(),
            orderedQuantity: '1.0000',
            unitPrice: '150.0000',
          },
        ],
      },
      cashierEmpId.toString()
    )

    // Execute concurrent confirmations
    const results = await Promise.allSettled([
      salesOrderService.confirmSalesOrder(
        { companyId: companyId.toString(), salesOrderId: order1.id },
        cashierEmpId.toString()
      ),
      salesOrderService.confirmSalesOrder(
        { companyId: companyId.toString(), salesOrderId: order2.id },
        cashierEmpId.toString()
      ),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')

    // Exactly 1 must win, exactly 1 must fail due to stock depletion
    expect(fulfilled.length).toBe(1)
    expect(rejected.length).toBe(1)

    // Verify stock balance has not gone negative
    const finalBalance = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: raceInv.id, warehouseId },
    })
    expect(Number(finalBalance.quantityOnHand)).toBe(1)
    expect(Number(finalBalance.quantityReserved)).toBe(1)
    expect(Number(finalBalance.quantityOnHand) - Number(finalBalance.quantityReserved)).toBe(0)

    // Clean up race test items
    try {
      await prisma.salesOrderLine.deleteMany({ where: { inventoryItemId: raceInv.id } })
      await prisma.salesOrder.deleteMany({ where: { id: { in: [BigInt(order1.id), BigInt(order2.id)] } } })
      await prisma.stockReservationLine.deleteMany({ where: { inventoryItemId: raceInv.id } })
      await prisma.stockBalance.deleteMany({ where: { inventoryItemId: raceInv.id } })
      await prisma.inventoryItem.deleteMany({ where: { id: raceInv.id } })
      await prisma.productVariant.deleteMany({ where: { id: raceVar.id } })
      await prisma.product.deleteMany({ where: { id: raceProd.id } })
    } catch {
      // Ignore
    }
  })
})
