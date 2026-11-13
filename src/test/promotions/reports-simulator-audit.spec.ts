import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  applications: [
    {
      id: 1n,
      promotionId: 10n,
      branchId: 1n,
      channel: 'POS',
      discountAmount: '25.0000',
      giftValueAmount: '10.0000',
      finalNetTotal: '225.0000',
      isManualOverride: true,
      manualOverrideReason: 'VIP Price Match',
      appliedAt: new Date('2026-06-01T10:00:00Z'),
      promotion: { code: 'SUMMER25', name: 'Summer 25', promotionType: 'FIXED_DISCOUNT' },
      branch: { code: 'BR-01', name: 'Main Branch' },
      cashierEmployee: { fullName: 'Alice Cashier' },
      approvedByEmployee: { fullName: 'Bob Manager' },
    },
  ] as any[],
  appLines: [
    {
      id: 1n,
      inventoryItemId: 501n,
      quantity: '2.0000',
      discountAllocated: '25.0000',
      isGiftLine: false,
      promotionApplication: { appliedAt: new Date('2026-06-01T10:00:00Z'), promotionId: 10n, channel: 'POS' },
    },
    {
      id: 2n,
      inventoryItemId: 999n,
      quantity: '1.0000',
      discountAllocated: '0.0000',
      isGiftLine: true,
      promotionApplication: { appliedAt: new Date('2026-06-01T10:00:00Z'), promotionId: 10n, channel: 'POS' },
    },
  ] as any[],
  redemptions: [
    {
      id: 1n,
      couponId: 5n,
      promotionId: 10n,
      channel: 'POS',
      discountAmount: '25.0000',
      redeemedAt: new Date('2026-06-01T10:00:00Z'),
      coupon: { codeNormalized: 'SUMMER25-01' },
      promotion: { code: 'SUMMER25', name: 'Summer 25' },
    },
  ] as any[],
  coupons: [
    {
      id: 6n,
      codeNormalized: 'UNUSED-001',
      status: 'ISSUED',
      currentRedemptions: 0,
      validTo: new Date('2026-12-31T00:00:00Z'),
      campaign: { name: 'Holiday Batch' },
    },
  ] as any[],
  promotions: [
    {
      id: 10n,
      code: 'SUMMER25',
      name: 'Summer 25',
      promotionType: 'FIXED_DISCOUNT',
      status: 'ACTIVE',
      validTo: new Date(Date.now() + 3 * 86_400_000),
    },
  ] as any[],
  auditLogs: [
    {
      id: 1n,
      entityType: 'PromotionVersion',
      entityId: '101',
      action: 'PUBLISH',
      reason: 'Q3 launch',
      afterState: { status: 'ACTIVE' },
      createdAt: new Date('2026-06-01T08:00:00Z'),
    },
  ] as any[],
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({ allowed: true, reason: 'AUTHORIZED', employeeId: '1' })),
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    promotionSetting: {
      findUnique: vi.fn(async () => ({
        id: 1n,
        companyId: 1n,
        maxStackingDepth: 3,
        maxCombinedDiscountPercent: '50.00',
        allowManualDiscountWithPromo: false,
        manualDiscountRequiresApproval: true,
        maxManualDiscountPercent: '20.00',
        couponReservationTtlMinutes: 15,
        couponValidationRateLimitPerMin: 30,
        giftOutOfStockBehavior: 'SKIP_GIFT',
        defaultReturnPolicy: 'RECALCULATE_ELIGIBILITY',
        fallbackCalculationBehavior: 'ALLOW_WITHOUT_PROMOS',
        requirePromotionApproval: true,
        autoExpireEnabled: true,
      })),
    },
    promotion: {
      count: vi.fn(async () => mockState.promotions.length),
      findMany: vi.fn(async () => mockState.promotions),
    },
    promotionVersion: {
      count: vi.fn(async () => 1),
    },
    promotionApplication: {
      findMany: vi.fn(async () => mockState.applications),
    },
    promotionApplicationLine: {
      findMany: vi.fn(async ({ where }: any) =>
        mockState.appLines.filter((l) => l.isGiftLine === where?.isGiftLine)
      ),
    },
    couponRedemption: {
      count: vi.fn(async () => mockState.redemptions.length),
      findMany: vi.fn(async () => mockState.redemptions),
    },
    coupon: {
      count: vi.fn(async () => mockState.coupons.length),
      findMany: vi.fn(async () => mockState.coupons),
    },
    stockBalance: { findFirst: vi.fn(async () => null) },
    promotionCalculationLog: { create: vi.fn(async () => ({})) },
    promotionAuditLog: {
      findMany: vi.fn(async () => mockState.auditLogs),
      count: vi.fn(async () => mockState.auditLogs.length),
    },
  },
}))

import { promotionReportsService, type PromotionReportType } from '@/modules/promotions/services/promotion-reports.service'
import { promotionAuditService } from '@/modules/promotions/services/promotion-audit.service'
import { promotionCalculationService } from '@/modules/promotions/services/promotion-calculation.service'

describe('Simulator Dry-Run Isolation, Dashboard KPIs, 10 Reports & Audit Logs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('aggregates Dashboard KPIs accurately', async () => {
    const kpis = await promotionReportsService.getDashboardKpis({ companyId: '1' })
    expect(kpis.activePromotionsCount).toBe(1)
    expect(kpis.totalDiscountGranted).toBe('25.00')
    expect(kpis.totalAttributedNetRevenue).toBe('225.00')
    expect(kpis.channelBreakdown[0].channel).toBe('POS')
  })

  it('executes all 10 Promotion Reports and generates valid CSV output', async () => {
    const allTypes: PromotionReportType[] = [
      'PROMOTION_PERFORMANCE',
      'DISCOUNT_BY_BRANCH',
      'DISCOUNT_BY_CHANNEL',
      'COUPON_REDEMPTION',
      'PRODUCT_PROMOTION_PERFORMANCE',
      'GIFT_MOVEMENT',
      'EMPLOYEE_DISCOUNT',
      'PROMOTION_ROI',
      'EXPIRING_PROMOTIONS',
      'UNUSED_COUPONS',
    ]

    for (const reportType of allTypes) {
      const report = await promotionReportsService.runReport({
        companyId: '1',
        reportType,
      })
      expect(report.reportType).toBe(reportType)
      expect(report.columns.length).toBeGreaterThan(1)
      expect(report.rows.length).toBeGreaterThanOrEqual(1)
      const csv = promotionReportsService.exportToCsv(report)
      expect(csv.split('\n').length).toBeGreaterThan(1)
    }
  })

  it('runs simulator dry-run without mutating coupons and reads immutable audit logs', async () => {
    const sim = await promotionCalculationService.calculate({
      companyId: '1',
      branchId: '1',
      channel: 'POS',
      isSimulation: true,
      lines: [{ lineId: 's1', inventoryItemId: '501', quantity: '1', unitPrice: '100.00' }],
    })
    expect(sim.isSimulation).toBe(true)

    const logs = await promotionAuditService.listAuditLogs({ companyId: '1' })
    expect(logs.total).toBe(1)
    expect(logs.items[0].action).toBe('PUBLISH')
  })
})

