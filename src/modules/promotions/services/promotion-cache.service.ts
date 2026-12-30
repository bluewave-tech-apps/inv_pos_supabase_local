import { prisma } from '@/lib/db/prisma'

interface CacheEntry {
  expiresAt: number
  promotions: any[]
}

const DEFAULT_TTL_MS = 15_000

/**
 * Short-lived non-authoritative read-through cache for active promotion rules
 * to sustain P95 <= 200ms at high POS checkout concurrency.
 */
export class PromotionCacheService {
  private cache = new Map<string, CacheEntry>()

  invalidateCompany(companyId: string) {
    this.cache.delete(companyId)
  }

  invalidateAll() {
    this.cache.clear()
  }

  async getActivePromotions(companyId: string, now = new Date()): Promise<any[]> {
    const cached = this.cache.get(companyId)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promotions
    }

    const rows = await prisma.promotion.findMany({
      where: {
        companyId: BigInt(companyId),
        status: 'ACTIVE',
        deletedAt: null,
        validFrom: { lte: now },
        validTo: { gte: now },
      },
      include: {
        exclusions: true,
        couponCampaigns: {
          where: { status: 'ACTIVE' },
          select: { id: true },
          take: 1,
        },
        versions: {
          where: { isLocked: true },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: {
            conditionGroups: {
              include: { conditions: { orderBy: { sortOrder: 'asc' } } },
              orderBy: { sortOrder: 'asc' },
            },
            rewards: { orderBy: { sortOrder: 'asc' } },
            scopes: true,
            channels: true,
            schedules: true,
          },
        },
      },
      orderBy: [{ priority: 'asc' }, { id: 'asc' }],
    })

    this.cache.set(companyId, {
      promotions: rows,
      expiresAt: Date.now() + DEFAULT_TTL_MS,
    })

    return rows
  }
}

export const promotionCacheService = new PromotionCacheService()

