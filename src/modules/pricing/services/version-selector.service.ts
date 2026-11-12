/**
 * Price List Version Selector Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/version-selector.service
 */

import { prisma } from '@/lib/db/prisma'
import type { PriceListVersionDTO, VersionStatus } from '../types/pricing.types'

export class VersionSelectorService {
  /**
   * Find the latest published version whose effectiveFrom is at or before the transaction timestamp.
   */
  static async selectEffectiveVersion(
    priceListId: string | bigint,
    transactionTimestamp?: string | Date
  ): Promise<PriceListVersionDTO | null> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(priceListId)
    const targetTime = transactionTimestamp ? new Date(transactionTimestamp) : new Date()

    const version = await p.priceListVersion.findFirst({
      where: {
        priceListId: priceListIdBigInt,
        status: 'PUBLISHED',
        effectiveFrom: { lte: targetTime },
      },
      include: {
        currency: { select: { code: true } },
        _count: { select: { items: true } },
      },
      orderBy: [
        { effectiveFrom: 'desc' },
        { versionNumber: 'desc' },
      ],
    })

    if (!version) {
      return null
    }

    return {
      id: version.id.toString(),
      priceListId: version.priceListId.toString(),
      versionNumber: version.versionNumber,
      currencyId: version.currencyId.toString(),
      currencyCode: version.currency?.code ?? 'EGP',
      status: version.status as VersionStatus,
      effectiveFrom: version.effectiveFrom.toISOString(),
      taxInclusive: version.taxInclusive,
      notes: version.notes,
      createdByEmployeeId: version.createdByEmployeeId?.toString() ?? null,
      submittedByEmployeeId: version.submittedByEmployeeId?.toString() ?? null,
      submittedAt: version.submittedAt?.toISOString() ?? null,
      approvedByEmployeeId: version.approvedByEmployeeId?.toString() ?? null,
      approvedAt: version.approvedAt?.toISOString() ?? null,
      publishedByEmployeeId: version.publishedByEmployeeId?.toString() ?? null,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString(),
      itemsCount: version._count?.items ?? 0,
    }
  }
}
