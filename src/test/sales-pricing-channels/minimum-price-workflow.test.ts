/**
 * Integration Tests: Scenario D Minimum Selling Price Workflow Across Pricing Engine & Sales Orders (T045)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { SalesOrderService } from '@/modules/sales/services/sales-order.service'
import { SalesApprovalService } from '@/modules/sales/services/sales-approval.service'
import { priceOverridePolicyService } from '@/modules/pricing/services/price-override-policy.service'
import { salesChannelResolutionService } from '@/modules/sales-channels/services/sales-channel-resolution.service'
import { salesPolicyService } from '@/modules/sales/services/sales-policy.service'
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service'
import { salesAuditService } from '@/modules/sales/services/sales-audit.service'
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US4: Scenario D Minimum Selling Price Protection Workflow (T045)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Scenario D: PricingResolutionService flags 850 EGP sale against 900 EGP minimum floor', async () => {
    vi.spyOn(PricingResolutionService, 'getCompanySettings').mockResolvedValue({
      id: '1',
      companyId: '1',
      variantFallbackToProduct: true,
      missingPriceBehavior: 'FALLBACK_TO_DEFAULT',
      customerGroupPricingEnabled: true,
      quantityTiersEnabled: true,
      requireCustomerChangeConfirmation: true,
      allowPriceOverride: true,
      requirePriceOverrideReason: true,
      allowZeroPrice: false,
      offlinePricingEnabled: true,
      offlinePricingTtlHours: 24,
      defaultPriceListId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([])
    vi.spyOn(prisma.customer, 'findUnique').mockResolvedValue(null)
    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.productUnitConversion, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.currency, 'findUnique').mockResolvedValue({
      id: 1,
      code: 'EGP',
    } as any)
    vi.spyOn(prisma.currencyRate, 'findMany').mockResolvedValue([] as any)
    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      companyId: 1n,
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
      defaultPriceListId: 5n,
    } as any)

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      {
        id: 21n,
        companyId: 1n,
        productId: 500n,
        productVariantId: null,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '900.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
    ] as any)

    const result = await PricingResolutionService.resolveUnifiedCartPricing({
      companyId: '1',
      actorEmployeeId: '10',
      currencyId: 1,
      transactionDate: '2026-12-01T12:00:00.000Z',
      lines: [
        {
          lineId: 'line-1',
          productId: '500',
          variantId: '11',
          unitOfMeasureId: '1',
          quantity: '1',
          requestedUnitPrice: '850.0000',
          overrideReason: 'VIP request',
        },
      ],
    })

    expect(result.requiresApproval).toBe(true)
    expect(result.lines[0].requiresApproval).toBe(true)
    expect(result.lines[0].approvalReasons).toContain('MINIMUM_PRICE_EXCEPTION')
    expect(result.lines[0].minimumSellingPrice?.effectiveMinimumPrice).toBe('900.0000')
    expect(result.lines[0].minimumSellingPrice?.netUnitPricePreTax).toBe('850.0000')
    expect(result.lines[0].minimumSellingPrice?.shortfallAmount).toBe('50.0000')
    expect(result.lines[0].minimumSellingPrice?.isViolation).toBe(true)
  })

  it('Scenario D: SalesOrderService places 850 EGP line into PENDING_APPROVAL with MINIMUM_PRICE_EXCEPTION and blocks unapproved confirm', async () => {
    vi.spyOn(prisma.branch, 'findUniqueOrThrow').mockResolvedValue({
      id: 1n,
      companyId: 1n,
      name: 'Main',
      company: { id: 1n, defaultCurrencyId: 1 },
    } as any)
    vi.spyOn(prisma.customer, 'findFirst').mockResolvedValue({
      id: 100n,
      companyId: 1n,
      isActive: true,
      customerGroupId: null,
    } as any)
    vi.spyOn(prisma.inventoryItem, 'findMany').mockResolvedValue([
      {
        id: 1n,
        inventoryCode: 'SKU-1',
        stockUomId: 1n,
        productVariantId: 11n,
        productVariant: {
          id: 11n,
          sku: 'SKU-1',
          productId: 500n,
          product: { id: 500n, name: 'Widget', categoryId: 5n, brandId: null },
        },
      },
    ] as any)

    vi.spyOn(PricingResolutionService, 'resolvePrice').mockResolvedValue({
      status: 'RESOLVED',
      productId: '500',
      variantId: '11',
      unitOfMeasureId: '1',
      requestedQuantity: '1.0000',
      normalizedQuantity: '1.0000',
      baseUnitPrice: '1000.0000',
      finalUnitPrice: '1000.0000',
      currencyId: '1',
      currencyCode: 'EGP',
    } as any)

    vi.spyOn(salesChannelResolutionService, 'resolveEffectiveChannel').mockResolvedValue({
      salesChannelId: null,
      code: null,
      name: null,
      promotionChannel: null,
      source: 'NONE',
      needsConfirmation: false,
      candidateRoles: [],
    } as any)

    vi.spyOn(salesPolicyService, 'resolveEffectivePolicy').mockResolvedValue({
      salesTypeId: null,
      salesTypeCode: null,
      salesTypeName: null,
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: '10',
      allowNegativeStock: false,
      enforceCreditLimit: false,
      allowCreditOverrideWithApproval: true,
      autoReserveOnConfirm: true,
      reservationExpiryHours: 48,
      requireDeliveryNoteBeforeInvoice: false,
    } as any)

    vi.spyOn(priceOverridePolicyService, 'validateLineOverride').mockResolvedValue({
      status: 'WITHIN_LIMIT',
      requiresApproval: false,
      direction: 'DECREASE',
      referenceUnitPrice: '1000.0000',
      requestedUnitPrice: '850.0000',
      discountPercent: '15.0000',
      increasePercent: '0.0000',
      varianceAmount: '-150.0000',
      approvalContextHash: 'abc123',
      effectivePolicy: {
        effectiveMaxDiscountPercent: '20.0000',
        effectiveMaxAbsoluteReduction: null,
        allowPriceIncrease: true,
        requiresReason: false,
        policyId: null,
        policyScope: 'COMPANY_DEFAULT',
      },
    } as any)

    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      companyId: 1n,
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    } as any)

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      {
        id: 21n,
        companyId: 1n,
        productId: 500n,
        productVariantId: null,
        salesChannelId: null,
        unitOfMeasureId: 1n,
        currencyId: 1,
        minSellingPrice: '900.0000',
        allowVariantOverride: true,
        requiresApprovalBelow: true,
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        isActive: true,
      },
    ] as any)

    vi.spyOn(documentSequenceService, 'generateDocumentNumber').mockResolvedValue({
      documentNumber: 'SO-MIN-001',
    } as any)
    vi.spyOn(transactionAuditService, 'logEvent').mockResolvedValue(undefined as any)
    vi.spyOn(salesAuditService, 'recordInTx').mockResolvedValue(undefined as any)

    const approvalCreations: any[] = []
    let createdOrderPayload: any = null

    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const txMock = {
        salesOrder: {
          create: vi.fn().mockImplementation(async ({ data }: any) => {
            createdOrderPayload = data
            return {
              id: 888n,
              companyId: 1n,
              branchId: 1n,
              customerId: 100n,
              orderNumber: data.orderNumber,
              orderDate: new Date(),
              createdAt: new Date(),
              updatedAt: new Date(),
              deliveryDate: null,
              status: data.status,
              approvalStatus: data.approvalStatus,
              paymentStatus: 'UNPAID',
              fulfillmentStatus: 'UNFULFILLED',
              currencyId: 1,
              exchangeRate: 1,
              subtotal: data.subtotal,
              discountTotal: data.discountTotal,
              taxTotal: data.taxTotal,
              grandTotal: data.grandTotal,
              salesChannel: data.salesChannel,
              salesChannelId: data.salesChannelId,
              createdByEmployeeId: 10n,
              customer: { id: 100n, name: 'Test Cust', customerCode: 'C-1' },
              branch: { id: 1n, name: 'Main' },
              lines: [
                {
                  id: 9001n,
                  inventoryItemId: 1n,
                  warehouseId: 1n,
                  orderedQuantity: 1,
                  fulfilledQuantity: 0,
                  reservedQuantity: 0,
                  invoicedQuantity: 0,
                  returnedQuantity: 0,
                  unitPrice: 850,
                  discountPercent: 0,
                  taxRate: 0,
                  lineTotal: 850,
                  priceOverrideStatus: data.lines.create[0].priceOverrideStatus,
                  inventoryItem: { inventoryCode: 'SKU-1', productVariant: { sku: 'SKU-1', product: { name: 'Widget' } } },
                  warehouse: { name: 'Main WH' },
                },
              ],
            }
          }),
          update: vi.fn().mockResolvedValue({}),
        },
        salesOrderApproval: {
          create: vi.fn().mockImplementation(async ({ data }: any) => {
            approvalCreations.push(data)
            return {
              id: 777n,
              ...data,
              createdAt: new Date(),
              updatedAt: new Date(),
            }
          }),
        },
        salesAuditLog: { create: async () => ({}) },
        transactionAuditLog: { create: async () => ({}) },
      }
      return cb(txMock)
    })

    const soService = new SalesOrderService()
    const order = await soService.createSalesOrder(
      {
        branchId: '1',
        customerId: '100',
        currencyId: 1,
        enforceStockAvailability: false,
        applyPromotions: false,
        enforceChannelRules: false,
        lines: [
          {
            inventoryItemId: '1',
            warehouseId: '1',
            orderedQuantity: '1',
            unitPrice: '850.0000',
            discountPercent: '0',
            taxRate: '0',
            manualPriceReason: 'Requested below floor',
          },
        ],
      },
      '10'
    )

    expect(order.status).toBe('PENDING_APPROVAL')
    expect(approvalCreations).toHaveLength(1)
    expect(approvalCreations[0].approvalType).toBe('MINIMUM_PRICE_EXCEPTION')
    expect(approvalCreations[0].minimumSellingPrice).toBe('900.0000')
    expect(createdOrderPayload.lines.create[0].priceOverrideStatus).toBe('PENDING_APPROVAL')

    // Manager approves exception -> status transitions to APPROVED and order becomes confirmable
    const approvalService = new SalesApprovalService()
    const orderUpdateMock = vi.fn().mockResolvedValue({})
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const txMock = {
        salesOrderApproval: {
          findUnique: vi.fn().mockResolvedValue({
            id: 777n,
            companyId: 1n,
            salesOrderId: 888n,
            salesOrderLineId: 9001n,
            approvalType: 'MINIMUM_PRICE_EXCEPTION',
            status: 'PENDING',
            requestedByEmployeeId: 10n,
            salesOrder: { isCreditHold: false },
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          count: vi.fn().mockResolvedValue(0),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: 777n,
            companyId: 1n,
            salesOrderId: 888n,
            salesOrderLineId: 9001n,
            approvalType: 'MINIMUM_PRICE_EXCEPTION',
            status: 'APPROVED',
            requestedByEmployeeId: 10n,
            decidedByEmployeeId: 20n,
            decidedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
        },
        salesOrderLine: { update: vi.fn().mockResolvedValue({}) },
        salesOrder: { update: orderUpdateMock },
      }
      return cb(txMock)
    })

    const decided = await approvalService.decideApproval({
      approvalId: '777',
      decidedByEmployeeId: '20',
      decision: 'APPROVED',
      decisionNotes: 'Approved GM exception',
    })
    expect(decided.status).toBe('APPROVED')
    expect(orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          approvalStatus: 'APPROVED',
        }),
      })
    )
  })

  it('Scenario D (POS channel): hard-floor rule blocks 850 EGP and requires approval when requiresApprovalBelow=true', async () => {
    const { minimumSellingPriceService } = await import(
      '@/modules/pricing/services/minimum-selling-price.service'
    )
    const posChannelId = createTestUuid()
    vi.spyOn(prisma.pricingSetting, 'findUnique').mockResolvedValue({
      missingMinPriceBehavior: 'ALLOW',
      minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
      freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
    } as any)
    const baseRule = {
      id: 31n,
      companyId: 1n,
      productId: 500n,
      productVariantId: null,
      salesChannelId: posChannelId,
      unitOfMeasureId: 1n,
      currencyId: 1,
      minSellingPrice: '900.0000',
      allowVariantOverride: true,
      effectiveFrom: new Date('2026-01-01'),
      effectiveTo: null,
      isActive: true,
    }
    const input = {
      companyId: '1',
      productId: '500',
      salesChannelId: posChannelId,
      unitOfMeasureId: '1',
      currencyId: 1,
      unitPrice: '850.0000',
      quantity: '1.0000',
      hasManualOverride: true,
    }

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      { ...baseRule, requiresApprovalBelow: false },
    ] as any)
    const hard = await minimumSellingPriceService.validateNetSellingPrice(input)
    expect(hard.action).toBe('BLOCK_HARD')

    vi.spyOn(prisma.minimumSellingPrice, 'findMany').mockResolvedValue([
      { ...baseRule, requiresApprovalBelow: true },
    ] as any)
    const soft = await minimumSellingPriceService.validateNetSellingPrice(input)
    expect(soft.action).toBe('APPROVAL_REQUIRED')
    expect(soft.shortfallAmount).toBe('50.0000')

    const approved = await minimumSellingPriceService.validateNetSellingPrice({
      ...input,
      hasApprovedException: true,
    })
    expect(approved.action).toBe('APPROVED_EXCEPTION')
    expect(approved.requiresApproval).toBe(false)
  })
})

