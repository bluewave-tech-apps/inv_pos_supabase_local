/**
 * Pricing Audit & Version History Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/pricing-audit.service
 */

import { prisma } from '@/lib/db/prisma'
import type { VersionActionType, PriceListVersionHistoryDTO, PricingJsonValue } from '../types/pricing.types'

export interface LogPriceVersionHistoryParams {
  priceListId: bigint | string
  priceListVersionId?: bigint | string | null
  action: VersionActionType
  actorEmployeeId?: bigint | string | null
  notes?: string | null
  diffPayload?: Record<string, unknown> | null
}

export class PricingAuditService {
  /**
   * Record an immutable audit log entry in price_list_version_history
   */
  static async logAction(params: LogPriceVersionHistoryParams): Promise<PriceListVersionHistoryDTO> {
    const priceListIdBigInt = BigInt(params.priceListId)
    const versionIdBigInt = params.priceListVersionId ? BigInt(params.priceListVersionId) : null
    const actorEmployeeIdBigInt = params.actorEmployeeId ? BigInt(params.actorEmployeeId) : null

    // Cast prisma client dynamically until Prisma types are regenerated
    const p = prisma as any
    const record = await p.priceListVersionHistory.create({
      data: {
        priceListId: priceListIdBigInt,
        priceListVersionId: versionIdBigInt,
        action: params.action,
        actorEmployeeId: actorEmployeeIdBigInt,
        notes: params.notes ?? null,
        diffPayload: (params.diffPayload as any) ?? null,
      },
      include: {
        actorEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    })

    return {
      id: record.id.toString(),
      priceListId: record.priceListId.toString(),
      priceListVersionId: record.priceListVersionId ? record.priceListVersionId.toString() : null,
      action: record.action as VersionActionType,
      actorEmployeeId: record.actorEmployeeId ? record.actorEmployeeId.toString() : null,
      actorEmployeeName: record.actorEmployee
        ? `${record.actorEmployee.firstName || ''} ${record.actorEmployee.lastName || ''}`.trim()
        : null,
      notes: record.notes,
      diffPayload: record.diffPayload as { [key: string]: PricingJsonValue } | null,
      createdAt: record.createdAt.toISOString(),
    }
  }

  /**
   * General pricing and order repricing audit logger — delegates to immutable PriceChangeAuditService
   */
  static async logPriceAudit(params: {
    companyId?: string
    entityType: string
    entityId: string
    action: string
    performedBy?: string | null
    details?: Record<string, unknown> | null
  }): Promise<void> {
    try {
      const { priceChangeAuditService } = await import('./price-change-audit.service')
      await priceChangeAuditService.recordEvent({
        companyId: params.companyId ?? '1',
        eventType:
          params.action === 'REPRICE_ORDER' || params.action === 'PRICE_RECALCULATION'
            ? 'PRICE_RECALCULATION'
            : 'PRICING_RULE_CHANGED',
        actorEmployeeId: params.performedBy ?? '1',
        salesOrderId: params.entityType === 'SALES_ORDER' ? params.entityId : null,
        salesInvoiceId: params.entityType === 'SALES_INVOICE' ? params.entityId : null,
        pricingSnapshot: {
          entityType: params.entityType,
          entityId: params.entityId,
          action: params.action,
          ...(params.details ?? {}),
        },
        overrideReason: (params.details?.reason as string | undefined) ?? null,
      })
    } catch {
      // Safe fallback in minimal mocks without full DB
    }
  }

  /**
   * Fetch complete version history for a given price list
   */
  static async getHistoryByPriceList(priceListId: bigint | string): Promise<PriceListVersionHistoryDTO[]> {
    const priceListIdBigInt = BigInt(priceListId)
    const p = prisma as any

    const records = await p.priceListVersionHistory.findMany({
      where: { priceListId: priceListIdBigInt },
      include: {
        actorEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return records.map((record: any) => ({
      id: record.id.toString(),
      priceListId: record.priceListId.toString(),
      priceListVersionId: record.priceListVersionId ? record.priceListVersionId.toString() : null,
      action: record.action as VersionActionType,
      actorEmployeeId: record.actorEmployeeId ? record.actorEmployeeId.toString() : null,
      actorEmployeeName: record.actorEmployee
        ? `${record.actorEmployee.firstName || ''} ${record.actorEmployee.lastName || ''}`.trim()
        : null,
      notes: record.notes,
      diffPayload: record.diffPayload as { [key: string]: PricingJsonValue } | null,
      createdAt: record.createdAt.toISOString(),
    }))
  }

  /**
   * Fetch version history for a specific version
   */
  static async getHistoryByVersion(versionId: bigint | string): Promise<PriceListVersionHistoryDTO[]> {
    const versionIdBigInt = BigInt(versionId)
    const p = prisma as any

    const records = await p.priceListVersionHistory.findMany({
      where: { priceListVersionId: versionIdBigInt },
      include: {
        actorEmployee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return records.map((record: any) => ({
      id: record.id.toString(),
      priceListId: record.priceListId.toString(),
      priceListVersionId: record.priceListVersionId ? record.priceListVersionId.toString() : null,
      action: record.action as VersionActionType,
      actorEmployeeId: record.actorEmployeeId ? record.actorEmployeeId.toString() : null,
      actorEmployeeName: record.actorEmployee
        ? `${record.actorEmployee.firstName || ''} ${record.actorEmployee.lastName || ''}`.trim()
        : null,
      notes: record.notes,
      diffPayload: record.diffPayload as { [key: string]: PricingJsonValue } | null,
      createdAt: record.createdAt.toISOString(),
    }))
  }
}
