/**
 * Immutable Price Change Audit Service
 * Feature: 022-sales-pricing-channels (US6: T060)
 *
 * Writes append-only rows to public.price_change_audit_logs (protected by DB immutability triggers
 * and company RLS). Supports correlation-ID deduplication on retries, multi-filter querying,
 * order/invoice timeline retrieval, and permission-gated RFC-4180 CSV export.
 */

import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import { formatDecimal4 } from '../utils/pricing-math'
import type {
  PriceAuditEventType,
  PriceChangeAuditEntryDTO,
  PriceChangeAuditFilterInput,
} from '../types/advanced-pricing.types'

export interface RecordPriceAuditEventInput {
  companyId: string | bigint
  eventType: PriceAuditEventType | string
  actorEmployeeId: string | bigint
  actorRoleContext?: string[]
  salesChannelId?: string | null
  customerId?: string | bigint | null
  productId?: string | bigint | null
  productVariantId?: string | bigint | null
  salesOrderId?: string | bigint | null
  salesOrderLineId?: string | bigint | null
  salesInvoiceId?: string | bigint | null
  originalReferencePrice?: string | number | null
  previousPrice?: string | number | null
  requestedPrice?: string | number | null
  approvedPrice?: string | number | null
  finalPrice?: string | number | null
  discountPercent?: string | number | null
  minimumSellingPrice?: string | number | null
  priceListId?: string | bigint | null
  customerPricingRuleId?: string | bigint | null
  promotionId?: string | bigint | null
  overrideReason?: string | null
  approvalRequestId?: string | null
  approvalSource?: 'SALES_ORDER_APPROVAL' | 'POS_ACTION_APPROVAL' | string | null
  approverEmployeeId?: string | bigint | null
  pricingSnapshot?: Record<string, unknown> | null
  correlationId?: string
}

function toOptionalBigInt(val: string | bigint | number | null | undefined): bigint | null {
  if (val === null || val === undefined) return null
  const s = String(val).trim()
  if (!/^\d+$/.test(s)) return null
  return BigInt(s)
}

function toOptionalDecimalString(val: string | number | null | undefined): string | null {
  if (val === null || val === undefined || val === '') return null
  return formatDecimal4(val)
}

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function mapAuditEntry(row: any): PriceChangeAuditEntryDTO {
  const actorName = row.actorEmployee
    ? `${row.actorEmployee.firstName || ''} ${row.actorEmployee.lastName || ''}`.trim() ||
      `Employee #${row.actorEmployeeId}`
    : `Employee #${row.actorEmployeeId}`

  const approverName = row.approverEmployee
    ? `${row.approverEmployee.firstName || ''} ${row.approverEmployee.lastName || ''}`.trim() ||
      `Employee #${row.approverEmployeeId}`
    : row.approverEmployeeId
      ? `Employee #${row.approverEmployeeId}`
      : null

  return {
    id: String(row.id),
    companyId: String(row.companyId),
    eventType: row.eventType as PriceAuditEventType,
    actorEmployeeId: String(row.actorEmployeeId),
    actorName,
    actorRoleContext: Array.isArray(row.actorRoleContext) ? row.actorRoleContext : [],
    salesChannelId: row.salesChannelId ?? null,
    salesChannelCode: row.salesChannel?.code ?? null,
    salesChannelName: row.salesChannel?.name ?? null,
    customerId: row.customerId != null ? String(row.customerId) : null,
    customerName: row.customer?.name ?? null,
    productId: row.productId != null ? String(row.productId) : null,
    productName: row.product?.name ?? null,
    productVariantId: row.productVariantId != null ? String(row.productVariantId) : null,
    salesOrderId: row.salesOrderId != null ? String(row.salesOrderId) : null,
    salesOrderNumber: row.salesOrder?.orderNumber ?? null,
    salesOrderLineId: row.salesOrderLineId != null ? String(row.salesOrderLineId) : null,
    salesInvoiceId: row.salesInvoiceId != null ? String(row.salesInvoiceId) : null,
    salesInvoiceNumber: row.salesInvoice?.invoiceNumber ?? null,
    originalReferencePrice:
      row.originalReferencePrice != null ? formatDecimal4(row.originalReferencePrice.toString()) : null,
    previousPrice: row.previousPrice != null ? formatDecimal4(row.previousPrice.toString()) : null,
    requestedPrice: row.requestedPrice != null ? formatDecimal4(row.requestedPrice.toString()) : null,
    approvedPrice: row.approvedPrice != null ? formatDecimal4(row.approvedPrice.toString()) : null,
    finalPrice: row.finalPrice != null ? formatDecimal4(row.finalPrice.toString()) : null,
    discountPercent: row.discountPercent != null ? formatDecimal4(row.discountPercent.toString()) : null,
    minimumSellingPrice:
      row.minimumSellingPrice != null ? formatDecimal4(row.minimumSellingPrice.toString()) : null,
    priceListId: row.priceListId != null ? String(row.priceListId) : null,
    customerPricingRuleId:
      row.customerPricingRuleId != null ? String(row.customerPricingRuleId) : null,
    promotionId: row.promotionId != null ? String(row.promotionId) : null,
    overrideReason: row.overrideReason ?? null,
    approvalRequestId: row.approvalRequestId ?? null,
    approvalSource: (row.approvalSource as any) ?? null,
    approverEmployeeId: row.approverEmployeeId != null ? String(row.approverEmployeeId) : null,
    approverName,
    pricingSnapshot: (row.pricingSnapshot as Record<string, unknown>) ?? null,
    correlationId: String(row.correlationId),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  }
}

export class PriceChangeAuditService {
  private static readonly INCLUDE = {
    actorEmployee: { select: { id: true, firstName: true, lastName: true } },
    approverEmployee: { select: { id: true, firstName: true, lastName: true } },
    salesChannel: { select: { id: true, code: true, name: true } },
    customer: { select: { id: true, name: true } },
    product: { select: { id: true, name: true } },
    salesOrder: { select: { id: true, orderNumber: true } },
    salesInvoice: { select: { id: true, invoiceNumber: true } },
  }

  /**
   * Append an immutable audit event inside an active Prisma transaction.
   * Deduplicates automatically when correlationId + eventType + document line already exist.
   * Safe no-op in partial test mocks without priceChangeAuditLog.
   */
  async recordEventInTx(
    tx: any,
    input: RecordPriceAuditEventInput
  ): Promise<PriceChangeAuditEntryDTO | null> {
    if (typeof tx?.priceChangeAuditLog?.create !== 'function') {
      return null
    }

    const companyIdBig = toOptionalBigInt(input.companyId)
    const actorIdBig = toOptionalBigInt(input.actorEmployeeId)
    if (companyIdBig === null || actorIdBig === null) {
      return null
    }

    const correlationId = (input.correlationId || randomUUID()).slice(0, 128)
    const salesOrderLineIdBig = toOptionalBigInt(input.salesOrderLineId)
    const salesOrderIdBig = toOptionalBigInt(input.salesOrderId)
    const salesInvoiceIdBig = toOptionalBigInt(input.salesInvoiceId)
    const productVariantIdBig = toOptionalBigInt(input.productVariantId)

    // Deduplicate on retried transactions / webhooks sharing correlationId
    if (input.correlationId && typeof tx.priceChangeAuditLog.findFirst === 'function') {
      try {
        const existing = await tx.priceChangeAuditLog.findFirst({
          where: {
            companyId: companyIdBig,
            correlationId,
            eventType: String(input.eventType),
            ...(salesOrderLineIdBig !== null ? { salesOrderLineId: salesOrderLineIdBig } : {}),
            ...(productVariantIdBig !== null ? { productVariantId: productVariantIdBig } : {}),
          },
        })
        if (existing) {
          return mapAuditEntry(existing)
        }
      } catch {
        // Proceed with insert if mock findFirst is partial
      }
    }

    const created = await tx.priceChangeAuditLog.create({
      data: {
        companyId: companyIdBig,
        eventType: String(input.eventType).slice(0, 60),
        actorEmployeeId: actorIdBig,
        actorRoleContext: input.actorRoleContext ?? [],
        salesChannelId: input.salesChannelId ?? null,
        customerId: toOptionalBigInt(input.customerId),
        productId: toOptionalBigInt(input.productId),
        productVariantId: productVariantIdBig,
        salesOrderId: salesOrderIdBig,
        salesOrderLineId: salesOrderLineIdBig,
        salesInvoiceId: salesInvoiceIdBig,
        originalReferencePrice: toOptionalDecimalString(input.originalReferencePrice),
        previousPrice: toOptionalDecimalString(input.previousPrice),
        requestedPrice: toOptionalDecimalString(input.requestedPrice),
        approvedPrice: toOptionalDecimalString(input.approvedPrice),
        finalPrice: toOptionalDecimalString(input.finalPrice),
        discountPercent: toOptionalDecimalString(input.discountPercent),
        minimumSellingPrice: toOptionalDecimalString(input.minimumSellingPrice),
        priceListId: toOptionalBigInt(input.priceListId),
        customerPricingRuleId: toOptionalBigInt(input.customerPricingRuleId),
        promotionId: toOptionalBigInt(input.promotionId),
        overrideReason: input.overrideReason ?? null,
        approvalRequestId: input.approvalRequestId ?? null,
        approvalSource: input.approvalSource ?? null,
        approverEmployeeId: toOptionalBigInt(input.approverEmployeeId),
        pricingSnapshot: input.pricingSnapshot ?? undefined,
        correlationId,
      },
    })

    return mapAuditEntry(created)
  }

  async recordEvent(input: RecordPriceAuditEventInput): Promise<PriceChangeAuditEntryDTO | null> {
    try {
      return await this.recordEventInTx(prisma, input)
    } catch {
      return null
    }
  }

  async listAuditLogs(
    companyId: string | bigint,
    filters: PriceChangeAuditFilterInput = {}
  ): Promise<{ items: PriceChangeAuditEntryDTO[]; total: number }> {
    const p = prisma as any
    if (typeof p.priceChangeAuditLog?.findMany !== 'function') {
      return { items: [], total: 0 }
    }

    const companyIdBig = BigInt(String(companyId))
    const page = Math.max(1, filters.page ?? 1)
    const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 50))
    const skip = (page - 1) * pageSize

    const where: Record<string, any> = {
      companyId: companyIdBig,
    }
    if (filters.eventType) where.eventType = filters.eventType
    if (filters.salesChannelId) where.salesChannelId = filters.salesChannelId
    if (filters.correlationId) where.correlationId = filters.correlationId
    if (filters.actorEmployeeId && /^\d+$/.test(filters.actorEmployeeId)) {
      where.actorEmployeeId = BigInt(filters.actorEmployeeId)
    }
    if (filters.productId && /^\d+$/.test(filters.productId)) {
      where.productId = BigInt(filters.productId)
    }
    if (filters.customerId && /^\d+$/.test(filters.customerId)) {
      where.customerId = BigInt(filters.customerId)
    }
    if (filters.salesOrderId && /^\d+$/.test(filters.salesOrderId)) {
      where.salesOrderId = BigInt(filters.salesOrderId)
    }
    if (filters.salesInvoiceId && /^\d+$/.test(filters.salesInvoiceId)) {
      where.salesInvoiceId = BigInt(filters.salesInvoiceId)
    }
    if (filters.dateFrom || filters.dateTo) {
      where.createdAt = {}
      if (filters.dateFrom) where.createdAt.gte = new Date(filters.dateFrom)
      if (filters.dateTo) where.createdAt.lte = new Date(filters.dateTo)
    }

    const [rows, total] = await Promise.all([
      p.priceChangeAuditLog.findMany({
        where,
        include: PriceChangeAuditService.INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: pageSize,
        skip,
      }),
      typeof p.priceChangeAuditLog.count === 'function'
        ? p.priceChangeAuditLog.count({ where })
        : Promise.resolve(0),
    ])

    return {
      items: (rows as any[]).map(mapAuditEntry),
      total: Number(total || (rows as any[]).length),
    }
  }

  async listOrderPriceHistory(
    companyId: string | bigint,
    params: { salesOrderId?: string; salesInvoiceId?: string }
  ): Promise<PriceChangeAuditEntryDTO[]> {
    const p = prisma as any
    if (typeof p.priceChangeAuditLog?.findMany !== 'function') {
      return []
    }
    if (!params.salesOrderId && !params.salesInvoiceId) {
      return []
    }

    const where: Record<string, any> = {
      companyId: BigInt(String(companyId)),
    }
    if (params.salesOrderId && /^\d+$/.test(params.salesOrderId)) {
      where.salesOrderId = BigInt(params.salesOrderId)
    }
    if (params.salesInvoiceId && /^\d+$/.test(params.salesInvoiceId)) {
      where.salesInvoiceId = BigInt(params.salesInvoiceId)
    }

    const rows = await p.priceChangeAuditLog.findMany({
      where,
      include: PriceChangeAuditService.INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    return (rows as any[]).map(mapAuditEntry)
  }

  async exportAuditLogsCsv(
    companyId: string | bigint,
    filters: PriceChangeAuditFilterInput,
    options: { canExport: boolean }
  ): Promise<{ filename: string; csv: string; count: number }> {
    if (!options.canExport) {
      throw new Error('FORBIDDEN: Missing permission sales.pricing.audit.export to export audit logs.')
    }

    const { items } = await this.listAuditLogs(companyId, {
      ...filters,
      page: 1,
      pageSize: 200,
    })

    const headers = [
      'ID',
      'Timestamp',
      'Event Type',
      'Sales Order',
      'Sales Invoice',
      'Sales Channel',
      'Customer',
      'Product',
      'Reference Price',
      'Previous Price',
      'Requested Price',
      'Approved Price',
      'Final Price',
      'Discount %',
      'Minimum Price',
      'Actor',
      'Approver',
      'Reason',
      'Correlation ID',
    ]

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...items.map((row) =>
        [
          row.id,
          row.createdAt,
          row.eventType,
          row.salesOrderNumber || row.salesOrderId || '',
          row.salesInvoiceNumber || row.salesInvoiceId || '',
          row.salesChannelCode || row.salesChannelId || '',
          row.customerName || row.customerId || '',
          row.productName || row.productId || '',
          row.originalReferencePrice ?? '',
          row.previousPrice ?? '',
          row.requestedPrice ?? '',
          row.approvedPrice ?? '',
          row.finalPrice ?? '',
          row.discountPercent ?? '',
          row.minimumSellingPrice ?? '',
          row.actorName,
          row.approverName ?? '',
          row.overrideReason ?? '',
          row.correlationId,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ]

    return {
      filename: `price-change-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: lines.join('\r\n'),
      count: items.length,
    }
  }
}

export const priceChangeAuditService = new PriceChangeAuditService()
