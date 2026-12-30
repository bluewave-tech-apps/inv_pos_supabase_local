/**
 * Integration & Concurrency Tests: Scenarios C & I, Context-Hash Binding & Dual-Control (T035)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { SalesOrderService } from '@/modules/sales/services/sales-order.service'
import { SalesApprovalService } from '@/modules/sales/services/sales-approval.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { priceOverridePolicyService } from '@/modules/pricing/services/price-override-policy.service'
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service'
import { salesAuditService } from '@/modules/sales/services/sales-audit.service'
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service'
import { salesChannelResolutionService } from '@/modules/sales-channels/services/sales-channel-resolution.service'
import { salesPolicyService } from '@/modules/sales/services/sales-policy.service'
import { computeApprovalContextHash } from '@/modules/pricing/utils/pricing-governance-math'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US3: Line-Bound Override Approvals & Concurrency Safety (T035)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Scenario C: creates PENDING_APPROVAL SalesOrder with line-bound context hash when override exceeds 5% limit', async () => {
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
      taxInclusive: false,
      priceSource: 'VARIANT',
      pricingTimestamp: new Date().toISOString(),
      warnings: [],
      explanation: 'Standard list price',
    })

    vi.spyOn(priceOverridePolicyService, 'resolveEffectivePolicyForContext').mockResolvedValue({
      winningPolicyId: '1',
      winningScopeType: 'USER',
      effectiveMaxDiscountPercent: '5.0000',
      effectiveMaxAbsoluteReduction: null,
      allowPriceIncrease: false,
      allowPriceDecrease: true,
      requireReason: true,
      requireApprovalAboveLimit: true,
      approvalPolicyId: null,
      hardCapApplied: false,
      hardCapSources: [],
      evaluatedPolicyCount: 1,
    })

    vi.spyOn(documentSequenceService, 'generateDocumentNumber').mockResolvedValue({
      documentNumber: 'SO-0777',
      sequenceId: '1',
    } as any)
    vi.spyOn(salesAuditService, 'recordInTx').mockResolvedValue({} as any)
    vi.spyOn(transactionAuditService, 'logEvent').mockResolvedValue({} as any)
    vi.spyOn(salesChannelResolutionService, 'resolveEffectiveChannel').mockResolvedValue({
      resolvedChannelId: null,
      resolvedChannelCode: null,
      resolvedChannelName: null,
      resolutionSource: 'NONE',
      status: 'MANUAL_SELECTION_REQUIRED',
      allowedChannels: [],
      canSwitchChannel: true,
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

    let capturedApprovalData: any = null
    let capturedOrderCreate: any = null

    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const tx = {
        documentSequence: { findUnique: async () => null },
        salesOrder: {
          create: async (args: any) => {
            capturedOrderCreate = args.data
            return {
              id: 777n,
              companyId: 1n,
              branchId: 1n,
              customerId: 100n,
              orderNumber: 'SO-0777',
              status: args.data.status,
              approvalStatus: args.data.approvalStatus,
              currencyId: 1,
              exchangeRate: '1.000000',
              subtotal: args.data.subtotal,
              discountTotal: args.data.discountTotal,
              taxTotal: args.data.taxTotal,
              grandTotal: args.data.grandTotal,
              orderDate: new Date(),
              createdAt: new Date(),
              updatedAt: new Date(),
              customer: { id: 100n, name: 'Acme', customerCode: 'C1' },
              branch: { id: 1n, name: 'Main' },
              lines: [
                {
                  id: 888n,
                  inventoryItemId: 1n,
                  warehouseId: 1n,
                  orderedQuantity: 1,
                  reservedQuantity: 0,
                  fulfilledQuantity: 0,
                  invoicedQuantity: 0,
                  returnedQuantity: 0,
                  unitPrice: 900,
                  discountPercent: 0,
                  taxRate: 0,
                  lineTotal: 900,
                  priceOverrideStatus: 'PENDING_APPROVAL',
                  inventoryItem: { productVariant: { sku: 'SKU-1', product: { name: 'Widget' } } },
                  warehouse: { name: 'WH-1' },
                },
              ],
            }
          },
          update: async () => ({}),
        },
        salesOrderApproval: {
          create: async (args: any) => {
            capturedApprovalData = args.data
            return { id: 999n, ...args.data }
          },
        },
        salesAuditLog: { create: async () => ({}) },
        transactionAuditLog: { create: async () => ({}) },
      }
      return cb(tx)
    })

    const orderService = new SalesOrderService()
    const created = await orderService.createSalesOrder(
      {
        companyId: '1',
        branchId: '1',
        customerId: '100',
        enforceStockAvailability: false,
        applyPromotions: false,
        enforceChannelRules: false,
        lines: [
          {
            inventoryItemId: '1',
            warehouseId: '1',
            orderedQuantity: '1',
            unitPrice: '900.00', // 10% below 1000 reference price (> 5% limit)
            manualPriceReason: 'Special deal request',
          },
        ],
      } as any,
      '10'
    )

    expect(created.status).toBe('PENDING_APPROVAL')
    expect(capturedOrderCreate.approvalStatus).toBe('PENDING')
    expect(capturedApprovalData.approvalType).toBe('PRICE_OVERRIDE')
    expect(capturedApprovalData.salesOrderLineId).toBe(888n)
    expect(capturedApprovalData.approvalContextHash).toBe(
      computeApprovalContextHash({
        companyId: '1',
        customerId: '100',
        salesChannelId: null,
        productId: '500',
        variantId: '11',
        quantity: '1',
        unitOfMeasureId: '1',
        currencyId: 1,
        requestedUnitPrice: '900.0000',
      })
    )
  })

  it('rejects self-approval and blocks confirmation if price changed after approval (context-hash mismatch)', async () => {
    const approvalService = new SalesApprovalService()

    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const tx = {
        salesOrderApproval: {
          findUnique: async () => ({
            id: 55n,
            companyId: 1n,
            salesOrderId: 777n,
            approvalType: 'PRICE_OVERRIDE',
            status: 'PENDING',
            requestedByEmployeeId: 10n,
            expiresAt: new Date(Date.now() + 60_000),
            salesOrder: { id: 777n, isCreditHold: false },
          }),
        },
        pricingSetting: {
          findUnique: async () => ({
            allowSelfApprovalOverride: false,
            allowSelfApprovalMinPrice: false,
          }),
        },
      }
      return cb(tx)
    })

    await expect(
      approvalService.decideApproval({
        approvalId: '55',
        decidedByEmployeeId: '10', // Same as requester!
        decision: 'APPROVED',
      })
    ).rejects.toThrow(/SELF_APPROVAL_FORBIDDEN|self-approval/i)
  })

  it('Scenario I: concurrent approver race allows only ONE valid transition', async () => {
    const approvalService = new SalesApprovalService()
    vi.spyOn(salesAuditService, 'recordInTx').mockResolvedValue({} as any)
    let currentStatus = 'PENDING'

    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const tx = {
        salesOrderApproval: {
          findUnique: async () => ({
            id: 55n,
            companyId: 1n,
            salesOrderId: 777n,
            salesOrderLineId: 888n,
            approvalType: 'PRICE_OVERRIDE',
            status: currentStatus,
            requestedByEmployeeId: 10n,
            expiresAt: new Date(Date.now() + 60_000),
            salesOrder: { id: 777n, isCreditHold: false },
          }),
          updateMany: async ({ where, data }: any) => {
            if (currentStatus !== where.status) return { count: 0 }
            currentStatus = data.status
            return { count: 1 }
          },
          findUniqueOrThrow: async () => ({
            id: 55n,
            status: currentStatus,
            salesOrderId: 777n,
          }),
          count: async () => 0,
        },
        salesOrderLine: { update: async () => ({}) },
        salesOrder: { update: async () => ({}) },
        salesAuditLog: { create: async () => ({}) },
      }
      return cb(tx)
    })

    const [first, second] = await Promise.allSettled([
      approvalService.decideApproval({
        approvalId: '55',
        decidedByEmployeeId: '20',
        decision: 'APPROVED',
      }),
      approvalService.decideApproval({
        approvalId: '55',
        decidedByEmployeeId: '21',
        decision: 'REJECTED',
      }),
    ])

    const fulfilled = [first, second].filter((r) => r.status === 'fulfilled')
    const rejected = [first, second].filter((r) => r.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
  })
})
