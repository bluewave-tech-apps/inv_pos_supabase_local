/**
 * Vitest: POS Pricing Integration Tests (User Story 5)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'
import { PosOfflinePricingService } from '@/modules/pos/services/pos-offline-pricing.service'
import type {
  PricingResolutionResult,
  BulkPricingResolutionResult,
} from '@/modules/pricing/types/pricing.types'

describe('User Story 5: POS Pricing Integration & Customer Diff', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    usePOSCartStore.getState().clearCart()
  })

  it('T045-1: should resolve scanned item price with snapshot and list code', async () => {
    const mockRes: PricingResolutionResult = {
      status: 'RESOLVED',
      finalUnitPrice: '85.0000',
      priceListId: '10',
      priceListCode: 'RETAIL',
      priceListName: 'Standard Retail',
      priceListVersionId: '101',
      priceSource: 'VARIANT',
      taxInclusive: false,
      snapshot: {
        snapshotVersion: 1,
        resolvedAt: '2026-01-01T00:00:00Z',
        companyId: '1',
        productId: '100',
        productVariantId: '200',
        unitOfMeasureId: '1',
        requestedQuantity: '2.0000',
        pricingQuantity: '2.0000',
        effectivePriceListId: '10',
        effectivePriceListCode: 'RETAIL',
        effectiveVersionId: '101',
        currencyId: '1',
        currencyCode: 'EGP',
        baseUnitPrice: '85.0000',
        tierApplied: null,
        finalUnitPrice: '85.0000',
        appliedScope: {
          scopeType: 'COMPANY',
          scopeEntityId: '1',
          specificityRank: 100,
          priority: 1,
        },
        ruleSummary: 'Resolved via RETAIL',
      },
    }

    vi.spyOn(PricingResolutionService, 'resolvePrice').mockResolvedValue(mockRes)

    const result = await PosPricingService.resolveScannedItemPrice({
      companyId: '1',
      productId: '100',
      productVariantId: '200',
      unitOfMeasureId: '1',
      quantity: '2.0000',
    })

    expect(result.status).toBe('RESOLVED')
    expect(result.finalUnitPrice).toBe('85.0000')
    expect(result.priceListCode).toBe('RETAIL')
    expect(result.snapshot).toBeDefined()
  })

  it('T045-2: should calculate price diff when changing customer on active cart', async () => {
    const mockBulkRes: BulkPricingResolutionResult = {
      overallStatus: 'SUCCESS',
      resolvedCount: 1,
      failedCount: 0,
      results: [
        {
          lineId: 'item-1',
          result: {
            status: 'RESOLVED',
            finalUnitPrice: '75.0000',
            priceListId: '20',
            priceListCode: 'VIP_GOLD',
            priceListName: 'VIP Gold Club',
            priceListVersionId: '201',
            priceSource: 'VARIANT',
            taxInclusive: false,
            snapshot: {
              snapshotVersion: 1,
              resolvedAt: '2026-01-01T00:00:00Z',
              companyId: '1',
              productId: '100',
              unitOfMeasureId: '1',
              requestedQuantity: '1.0000',
              pricingQuantity: '1.0000',
              effectivePriceListId: '20',
              effectivePriceListCode: 'VIP_GOLD',
              effectiveVersionId: '201',
              currencyId: '1',
              currencyCode: 'EGP',
              baseUnitPrice: '75.0000',
              tierApplied: null,
              finalUnitPrice: '75.0000',
              appliedScope: {
                scopeType: 'CUSTOMER',
                scopeEntityId: '55',
                specificityRank: 700,
                priority: 1,
              },
              ruleSummary: 'Resolved via VIP_GOLD',
            },
          },
        },
      ],
    }

    vi.spyOn(PricingResolutionService, 'resolveCartBulk').mockResolvedValue(mockBulkRes)

    const diff = await PosPricingService.calculateCustomerChangePriceDiff({
      companyId: '1',
      newCustomerId: '55',
      items: [
        {
          inventoryItemId: 'item-1',
          productId: '100',
          unitOfMeasureId: '1',
          quantity: '1.0000',
          name: 'Widget A',
          currentUnitPrice: '100.0000',
          currentPriceListCode: 'RETAIL',
        },
      ],
    })

    expect(diff.hasPriceChanges).toBe(true)
    expect(diff.totalOldSubtotal).toBe('100.0000')
    expect(diff.totalNewSubtotal).toBe('75.0000')
    expect(diff.totalVariance).toBe('-25.0000')
    expect(diff.linesDiff[0].newPriceListCode).toBe('VIP_GOLD')
    expect(diff.linesDiff[0].priceDiff).toBe('-25.0000')
  })

  it('T045-3: should update POS cart on applyPendingCustomerChange and preserve on revert', () => {
    const store = usePOSCartStore.getState()

    // Add initial item at $100
    store.addItem({
      inventoryItemId: 'inv-1',
      sku: 'WIDGET-01',
      name: 'Widget 1',
      unitOfMeasureId: '1',
      unitSymbol: 'pcs',
      unitPrice: '100.0000',
      availableStock: '50.0000',
      priceListCode: 'RETAIL',
    })

    expect(usePOSCartStore.getState().items[0].unitPrice).toBe('100.0000')

    // Stage pending change
    usePOSCartStore.getState().setPendingCustomerChange({
      customerId: 'cust-99',
      customerName: 'VIP Alice',
      diff: {
        hasPriceChanges: true,
        totalOldSubtotal: '100.0000',
        totalNewSubtotal: '80.0000',
        totalVariance: '-20.0000',
        linesDiff: [
          {
            inventoryItemId: 'inv-1',
            name: 'Widget 1',
            quantity: '1.0000',
            oldUnitPrice: '100.0000',
            newUnitPrice: '80.0000',
            priceDiff: '-20.0000',
            oldLineTotal: '100.0000',
            newLineTotal: '80.0000',
            percentChange: '-20.00',
            oldPriceListCode: 'RETAIL',
            newPriceListCode: 'VIP_PLATINUM',
            newSnapshot: null,
            status: 'RESOLVED',
          },
        ],
      },
    })

    // Revert test
    usePOSCartStore.getState().revertPendingCustomerChange()
    expect(usePOSCartStore.getState().items[0].unitPrice).toBe('100.0000')
    expect(usePOSCartStore.getState().pendingCustomerChange).toBeNull()

    // Re-stage and Apply test
    usePOSCartStore.getState().setPendingCustomerChange({
      customerId: 'cust-99',
      customerName: 'VIP Alice',
      diff: {
        hasPriceChanges: true,
        totalOldSubtotal: '100.0000',
        totalNewSubtotal: '80.0000',
        totalVariance: '-20.0000',
        linesDiff: [
          {
            inventoryItemId: 'inv-1',
            name: 'Widget 1',
            quantity: '1.0000',
            oldUnitPrice: '100.0000',
            newUnitPrice: '80.0000',
            priceDiff: '-20.0000',
            oldLineTotal: '100.0000',
            newLineTotal: '80.0000',
            percentChange: '-20.00',
            oldPriceListCode: 'RETAIL',
            newPriceListCode: 'VIP_PLATINUM',
            newSnapshot: null,
            status: 'RESOLVED',
          },
        ],
      },
    })

    usePOSCartStore.getState().applyPendingCustomerChange()
    const updated = usePOSCartStore.getState()
    expect(updated.customerId).toBe('cust-99')
    expect(updated.customerName).toBe('VIP Alice')
    expect(updated.items[0].unitPrice).toBe('80.0000')
    expect(updated.items[0].priceListCode).toBe('VIP_PLATINUM')
    expect(updated.pendingCustomerChange).toBeNull()
  })

  it('T045-4: should handle manual price override in POS cart', () => {
    const store = usePOSCartStore.getState()
    store.addItem({
      inventoryItemId: 'inv-2',
      sku: 'GADGET-01',
      name: 'Gadget 1',
      unitOfMeasureId: '1',
      unitSymbol: 'pcs',
      unitPrice: '50.0000',
      availableStock: '10.0000',
    })

    store.updateItemPriceOverride('inv-2', '40.0000', '[PRICE_MATCH] Match Competitor X', 'mgr-123')

    const item = usePOSCartStore.getState().items[0]
    expect(item.unitPrice).toBe('40.0000')
    expect(item.isManualPriceOverride).toBe(true)
    expect(item.priceSource).toBe('MANUAL_OVERRIDE')
    expect(item.manualPriceReason).toContain('PRICE_MATCH')
    expect(item.approvedByUserId).toBe('mgr-123')
  })

  it('T045-5: should support offline pricing lookup from local cache', () => {
    // Mock localStorage
    const mockStorage: Record<string, string> = {}
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mockStorage[k] ?? null,
      setItem: (k: string, v: string) => {
        mockStorage[k] = v
      },
      removeItem: (k: string) => {
        delete mockStorage[k]
      },
    })

    PosOfflinePricingService.cachePricing(
      '1',
      [
        {
          productId: '100',
          productVariantId: '200',
          unitOfMeasureId: '1',
          unitPrice: '90.0000',
          priceListId: '1',
          priceListCode: 'RETAIL',
          effectiveFrom: '2026-01-01T00:00:00Z',
          tiers: [
            { minQuantity: '10.0000', unitPrice: '80.0000' },
            { minQuantity: '50.0000', unitPrice: '70.0000' },
          ],
        },
      ],
      24
    )

    expect(PosOfflinePricingService.isCacheValid('1')).toBe(true)

    // Lookup base quantity
    const price1 = PosOfflinePricingService.getOfflinePrice({
      companyId: '1',
      productId: '100',
      productVariantId: '200',
      quantity: '2.0000',
    })
    expect(price1?.unitPrice).toBe('90.0000')

    // Lookup volume tier (qty 20 >= 10)
    const priceTier = PosOfflinePricingService.getOfflinePrice({
      companyId: '1',
      productId: '100',
      productVariantId: '200',
      quantity: '20.0000',
    })
    expect(priceTier?.unitPrice).toBe('80.0000')

    // Lookup high volume tier (qty 100 >= 50)
    const priceHighTier = PosOfflinePricingService.getOfflinePrice({
      companyId: '1',
      productId: '100',
      productVariantId: '200',
      quantity: '100.0000',
    })
    expect(priceHighTier?.unitPrice).toBe('70.0000')
  })
})
