/**
 * POS Offline Pricing Cache Service
 * Feature: 012-price-list-engine (US5: T053)
 *
 * Synchronizes active published price lists to local client storage (localStorage / memory)
 * to ensure uninterrupted POS operation during network disconnections.
 */

export interface OfflineCachedPriceItem {
  productId: string
  productVariantId?: string | null
  unitOfMeasureId: string
  unitPrice: string
  priceListId: string
  priceListCode: string
  effectiveFrom: string
  effectiveTo?: string | null
  tiers?: Array<{
    minQuantity: string
    unitPrice: string
  }>
}

export interface OfflinePricingPayload {
  companyId: string
  timestamp: string
  expiresAt: string
  items: OfflineCachedPriceItem[]
}

const STORAGE_KEY_PREFIX = 'pos_pricing_cache_'

export class PosOfflinePricingService {
  /**
   * Save pricing data to client cache
   */
  public static cachePricing(
    companyId: string,
    items: OfflineCachedPriceItem[],
    ttlHours: number = 24
  ): void {
    if (typeof window === 'undefined') return

    const now = new Date()
    const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000)

    const payload: OfflinePricingPayload = {
      companyId,
      timestamp: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      items,
    }

    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${companyId}`, JSON.stringify(payload))
    } catch (err) {
      console.warn('Failed to persist POS pricing cache to localStorage:', err)
    }
  }

  /**
   * Check if offline pricing cache exists and is within TTL
   */
  public static isCacheValid(companyId: string): boolean {
    if (typeof window === 'undefined') return false

    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${companyId}`)
      if (!raw) return false

      const payload: OfflinePricingPayload = JSON.parse(raw)
      return new Date(payload.expiresAt).getTime() > Date.now()
    } catch {
      return false
    }
  }

  /**
   * Retrieve cached price for an item when offline
   */
  public static getOfflinePrice(params: {
    companyId: string
    productId: string
    productVariantId?: string | null
    quantity: string
  }): { unitPrice: string; priceListCode: string } | null {
    if (typeof window === 'undefined') return null

    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${params.companyId}`)
      if (!raw) return null

      const payload: OfflinePricingPayload = JSON.parse(raw)
      if (new Date(payload.expiresAt).getTime() <= Date.now()) {
        return null // expired
      }

      // 1. Try exact variant match
      let match = payload.items.find(
        (i) =>
          i.productId === params.productId &&
          params.productVariantId &&
          i.productVariantId === params.productVariantId
      )

      // 2. Try base product fallback
      if (!match) {
        match = payload.items.find(
          (i) => i.productId === params.productId && !i.productVariantId
        )
      }

      if (!match) return null

      let unitPrice = match.unitPrice

      // Check tier
      if (match.tiers && match.tiers.length > 0) {
        const qtyNum = Number(params.quantity)
        const sortedTiers = [...match.tiers].sort(
          (a, b) => Number(b.minQuantity) - Number(a.minQuantity)
        )
        for (const tier of sortedTiers) {
          if (qtyNum >= Number(tier.minQuantity)) {
            unitPrice = tier.unitPrice
            break
          }
        }
      }

      return {
        unitPrice,
        priceListCode: match.priceListCode,
      }
    } catch {
      return null
    }
  }

  /**
   * Clear cache for company
   */
  public static clearCache(companyId: string): void {
    if (typeof window === 'undefined') return
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}${companyId}`)
  }
}
