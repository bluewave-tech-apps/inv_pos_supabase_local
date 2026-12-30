/**
 * Unit & Security Tests: Immutable Price Change Audit Logs & Export RBAC (T058 - Scenario F)
 */

import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { PriceChangeAuditService } from '@/modules/pricing/services/price-change-audit.service'
import { PricingAuditService } from '@/modules/pricing/services/pricing-audit.service'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US6: Immutable Price Change Audit Service & Export RBAC (T058)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Scenario F: records price override audit event with actor, reference price, requested price & reason', async () => {
    const service = new PriceChangeAuditService()
    const channelId = createTestUuid()
    const createSpy = vi.fn().mockImplementation(async ({ data }: any) => ({
      id: 501n,
      ...data,
      actorEmployee: { id: 10n, firstName: 'Jane', lastName: 'Doe' },
      approverEmployee: null,
      salesChannel: { id: channelId, code: 'B2B', name: 'B2B Direct' },
      createdAt: new Date('2026-12-01T12:00:00Z'),
    }))

    const txMock = {
      priceChangeAuditLog: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: createSpy,
      },
    }

    const entry = await service.recordEventInTx(txMock, {
      companyId: '1',
      eventType: 'MANUAL_PRICE_DECREASE',
      actorEmployeeId: '10',
      salesChannelId: channelId,
      customerId: '100',
      productId: '500',
      salesOrderId: '777',
      salesOrderLineId: '888',
      originalReferencePrice: '1000.0000',
      requestedPrice: '900.0000',
      finalPrice: '900.0000',
      discountPercent: '10.0000',
      overrideReason: 'VIP negotiation',
      correlationId: 'corr-scen-f-1',
    })

    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(entry?.eventType).toBe('MANUAL_PRICE_DECREASE')
    expect(entry?.actorName).toBe('Jane Doe')
    expect(entry?.originalReferencePrice).toBe('1000.0000')
    expect(entry?.finalPrice).toBe('900.0000')
    expect(entry?.overrideReason).toBe('VIP negotiation')
  })

  it('deduplicates duplicate retries sharing the same correlationId, eventType, and salesOrderLineId', async () => {
    const service = new PriceChangeAuditService()
    const existingRow = {
      id: 601n,
      companyId: 1n,
      eventType: 'MANUAL_PRICE_DECREASE',
      actorEmployeeId: 10n,
      actorRoleContext: [],
      salesOrderLineId: 888n,
      correlationId: 'retry-corr-123',
      createdAt: new Date(),
    }

    const createSpy = vi.fn()
    const txMock = {
      priceChangeAuditLog: {
        findFirst: vi.fn().mockResolvedValue(existingRow),
        create: createSpy,
      },
    }

    const res = await service.recordEventInTx(txMock, {
      companyId: '1',
      eventType: 'MANUAL_PRICE_DECREASE',
      actorEmployeeId: '10',
      salesOrderLineId: '888',
      correlationId: 'retry-corr-123',
    })

    expect(createSpy).not.toHaveBeenCalled()
    expect(res?.id).toBe('601')
  })

  it('routes PricingAuditService.logPriceAudit into PriceChangeAuditService', async () => {
    const recordSpy = vi
      .spyOn(
        (await import('@/modules/pricing/services/price-change-audit.service'))
          .priceChangeAuditService,
        'recordEvent'
      )
      .mockResolvedValue(null)

    await PricingAuditService.logPriceAudit({
      companyId: '1',
      entityType: 'SALES_ORDER',
      entityId: '99',
      action: 'REPRICE_ORDER',
      performedBy: '15',
      details: { reason: 'Customer switched' },
    })

    expect(recordSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'PRICE_RECALCULATION',
        actorEmployeeId: '15',
        salesOrderId: '99',
      })
    )
  })

  it('enforces sales.pricing.audit.export permission on CSV export and formats RFC-4180 CSV', async () => {
    const service = new PriceChangeAuditService()

    await expect(
      service.exportAuditLogsCsv('1', {}, { canExport: false })
    ).rejects.toThrow(/sales\.pricing\.audit\.export|FORBIDDEN/i)

    vi.spyOn(prisma.priceChangeAuditLog, 'findMany').mockResolvedValue([
      {
        id: 1n,
        companyId: 1n,
        eventType: 'APPROVAL_GRANTED',
        actorEmployeeId: 20n,
        approverEmployeeId: 20n,
        actorRoleContext: [],
        originalReferencePrice: '1000.0000',
        finalPrice: '850.0000',
        overrideReason: 'Approved, with "quotes"',
        correlationId: 'corr-csv-1',
        createdAt: new Date('2026-12-01T10:00:00Z'),
        actorEmployee: { id: 20n, firstName: 'Mgr', lastName: 'Smith' },
        approverEmployee: { id: 20n, firstName: 'Mgr', lastName: 'Smith' },
      },
    ] as any)
    vi.spyOn(prisma.priceChangeAuditLog, 'count').mockResolvedValue(1)

    const exported = await service.exportAuditLogsCsv('1', {}, { canExport: true })
    expect(exported.count).toBe(1)
    expect(exported.csv).toContain('ID,Timestamp,Event Type')
    expect(exported.csv).toContain('"Approved, with ""quotes"""')
  })

  it('verifies RLS & PostgreSQL immutability trigger migration SQL protects price_change_audit_logs', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'prisma/migrations/20261202000002_sales_pricing_channels_rls_and_immutability/migration.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8')
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/i)
    expect(sql).toMatch(/price_change_audit_logs/i)
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE ON public\.price_change_audit_logs/i)
  })
})
