import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockState = vi.hoisted(() => ({
  promotions: [] as any[],
  versions: [] as any[],
  auditLogs: [] as any[],
  outboxEvents: [] as any[],
  settings: {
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
    fallbackCalculationBehavior: 'USE_LAST_SYNCED_SNAPSHOT',
    requirePromotionApproval: true,
    autoExpireEnabled: true,
  },
  nextPromoId: 100n,
  nextVersionId: 200n,
}))

vi.mock('@/lib/events/outbox', () => ({
  stageEventInOutbox: vi.fn(async (event: any) => {
    mockState.outboxEvents.push(event)
    return { id: 'evt-1', ...event }
  }),
}))

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async () => ({
    allowed: true,
    reason: 'AUTHORIZED',
    employeeId: '10',
  })),
}))

vi.mock('@/lib/db/prisma', () => {
  const buildTx = (): any => ({
    promotion: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.promotions.find(
          (p) =>
            (where.id === undefined || p.id === BigInt(where.id)) &&
            (where.companyId === undefined || p.companyId === BigInt(where.companyId)) &&
            (where.code === undefined || p.code === where.code)
        ) ?? null
      ),
      findMany: vi.fn(async () => mockState.promotions),
      count: vi.fn(async () => mockState.promotions.length),
      create: vi.fn(async ({ data }: any) => {
        const id = mockState.nextPromoId++
        const row = {
          id,
          ...data,
          currentTotalUses: 0,
          currentDiscountSpent: '0.0000',
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        mockState.promotions.push(row)
        return row
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = mockState.promotions.findIndex((p) => p.id === BigInt(where.id))
        if (idx < 0) throw new Error('Promotion not found')
        mockState.promotions[idx] = { ...mockState.promotions[idx], ...data, updatedAt: new Date() }
        return mockState.promotions[idx]
      }),
    },
    promotionVersion: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.versions.find(
          (v) =>
            (where.id === undefined || v.id === BigInt(where.id)) &&
            (where.promotionId === undefined || v.promotionId === BigInt(where.promotionId)) &&
            (where.versionNumber === undefined || v.versionNumber === where.versionNumber)
        ) ?? null
      ),
      findUnique: vi.fn(async ({ where }: any) => {
        const row = mockState.versions.find((v) => v.id === BigInt(where.id))
        if (!row) return null
        return {
          ...row,
          promotion: mockState.promotions.find((p) => p.id === row.promotionId) ?? null,
          conditionGroups: row.conditionGroups ?? [],
          rewards: row.rewards ?? [],
          scopes: row.scopes ?? [],
          channels: row.channels ?? [],
          schedules: row.schedules ?? [],
        }
      }),
      findMany: vi.fn(async ({ where }: any) =>
        mockState.versions.filter((v) =>
          where?.promotionId ? v.promotionId === BigInt(where.promotionId) : true
        )
      ),
      create: vi.fn(async ({ data }: any) => {
        const id = mockState.nextVersionId++
        const row = {
          id,
          ...data,
          conditionGroups: [],
          rewards: [],
          scopes: [],
          channels: [],
          schedules: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        mockState.versions.push(row)
        return row
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = mockState.versions.findIndex((v) => v.id === BigInt(where.id))
        if (idx < 0) throw new Error('Version not found')
        mockState.versions[idx] = { ...mockState.versions[idx], ...data, updatedAt: new Date() }
        return mockState.versions[idx]
      }),
    },
    promotionSetting: {
      findUnique: vi.fn(async () => mockState.settings),
      create: vi.fn(async () => mockState.settings),
    },
    promotionAuditLog: {
      create: vi.fn(async ({ data }: any) => {
        const entry = { id: BigInt(mockState.auditLogs.length + 1), ...data, createdAt: new Date() }
        mockState.auditLogs.push(entry)
        return entry
      }),
    },
    promotionConditionGroup: { create: vi.fn(async () => ({ id: 1n })) },
    promotionCondition: { createMany: vi.fn(async () => ({ count: 0 })) },
    promotionReward: { createMany: vi.fn(async () => ({ count: 0 })) },
    promotionScope: { createMany: vi.fn(async () => ({ count: 0 })) },
    promotionChannel: { createMany: vi.fn(async () => ({ count: 0 })) },
    promotionSchedule: { createMany: vi.fn(async () => ({ count: 0 })) },
  })

  const tx = buildTx()
  return {
    prisma: {
      ...tx,
      $transaction: vi.fn(async (cb: (t: any) => Promise<any>) => cb(tx)),
    },
  }
})

import { promotionManagementService } from '@/modules/promotions/services/promotion-management.service'
import { promotionApprovalService } from '@/modules/promotions/services/promotion-approval.service'
import { promotionVersioningService } from '@/modules/promotions/services/promotion-versioning.service'

describe('Promotion Lifecycle, Approval Governance & Versioning', () => {
  beforeEach(() => {
    mockState.promotions = []
    mockState.versions = []
    mockState.auditLogs = []
    mockState.outboxEvents = []
    mockState.nextPromoId = 100n
    mockState.nextVersionId = 200n
  })

  it('creates a promotion in DRAFT with v1, audit log, and outbox event', async () => {
    const result = await promotionManagementService.createPromotion({
      companyId: '1',
      code: 'SUMMER20',
      name: 'Summer Sale 20% Off',
      promotionType: 'PERCENTAGE_DISCOUNT',
      priority: 10,
      isStackable: false,
      isExclusive: false,
      validFrom: '2026-06-01T00:00:00Z',
      validTo: '2026-08-31T23:59:59Z',
      returnPolicy: 'RECALCULATE_ELIGIBILITY',
      actorEmployeeId: '11',
    })

    expect(result.status).toBe('DRAFT')
    expect(result.currentVersionNumber).toBe(1)
    expect(mockState.versions).toHaveLength(1)
    expect(mockState.versions[0].isLocked).toBe(false)
    expect(mockState.outboxEvents.some((e) => e.eventType === 'promotion.created')).toBe(true)
    expect(mockState.auditLogs.some((a) => a.action === 'PROMOTION_CREATED')).toBe(true)
  })

  it('enforces submit -> self-approval guard -> reject -> resubmit -> approve -> publish lock', async () => {
    const promo = await promotionManagementService.createPromotion({
      companyId: '1',
      code: 'VIP15',
      name: 'VIP 15%',
      promotionType: 'PERCENTAGE_DISCOUNT',
      priority: 5,
      validFrom: '2026-01-01T00:00:00Z',
      validTo: '2026-12-31T23:59:59Z',
      actorEmployeeId: '11',
    })
    const versionId = String(mockState.versions[0].id)

    await promotionApprovalService.submitVersion({
      companyId: '1',
      promotionId: promo.id,
      versionId,
      actorEmployeeId: '11',
    })
    expect(mockState.promotions[0].status).toBe('PENDING_APPROVAL')

    // Self-approval MUST fail when approver === submitter
    await expect(
      promotionApprovalService.approveVersion({
        companyId: '1',
        promotionId: promo.id,
        versionId,
        actorEmployeeId: '11',
      })
    ).rejects.toThrow(/self-approve/i)

    // Reject with reason
    await promotionApprovalService.rejectVersion({
      companyId: '1',
      promotionId: promo.id,
      versionId,
      actorEmployeeId: '22',
      reason: 'Missing discount cap',
    })
    expect(mockState.promotions[0].status).toBe('REJECTED')
    expect(mockState.outboxEvents.some((e) => e.eventType === 'promotion.rejected')).toBe(true)

    // Resubmit & approve by different employee
    await promotionApprovalService.submitVersion({
      companyId: '1',
      promotionId: promo.id,
      versionId,
      actorEmployeeId: '11',
    })
    await promotionApprovalService.approveVersion({
      companyId: '1',
      promotionId: promo.id,
      versionId,
      actorEmployeeId: '22',
    })
    expect(mockState.promotions[0].approvalStatus).toBe('APPROVED')

    // Publish locks the version
    await promotionApprovalService.publishVersion({
      companyId: '1',
      promotionId: promo.id,
      versionId,
      actorEmployeeId: '22',
    })
    expect(mockState.versions[0].isLocked).toBe(true)
    expect(mockState.promotions[0].status).toBe('ACTIVE')
    expect(mockState.outboxEvents.some((e) => e.eventType === 'promotion.published')).toBe(true)
  })

  it('prevents editing locked version and supports forking new draft version + cloning + pause/resume', async () => {
    const promo = await promotionManagementService.createPromotion({
      companyId: '1',
      code: 'FLASH10',
      name: 'Flash Deal',
      promotionType: 'FIXED_DISCOUNT',
      priority: 20,
      validFrom: '2026-01-01T00:00:00Z',
      validTo: '2026-12-31T23:59:59Z',
      actorEmployeeId: '11',
    })
    const v1Id = String(mockState.versions[0].id)
    await promotionApprovalService.submitVersion({ companyId: '1', promotionId: promo.id, versionId: v1Id, actorEmployeeId: '11' })
    await promotionApprovalService.approveVersion({ companyId: '1', promotionId: promo.id, versionId: v1Id, actorEmployeeId: '22' })
    await promotionApprovalService.publishVersion({ companyId: '1', promotionId: promo.id, versionId: v1Id, actorEmployeeId: '22' })

    await expect(
      promotionVersioningService.assertVersionEditable('1', v1Id)
    ).rejects.toThrow(/locked/i)

    // Fork new draft version (v2)
    const v2 = await promotionVersioningService.createNewVersion({
      companyId: '1',
      promotionId: promo.id,
      sourceVersionId: v1Id,
      actorEmployeeId: '11',
      notes: 'Increase discount for Q4',
    })
    expect(v2.versionNumber).toBe(2)
    expect(v2.isLocked).toBe(false)

    // Pause & resume active promotion
    const paused = await promotionManagementService.pausePromotion('1', promo.id, '11', 'Inventory audit')
    expect(paused.status).toBe('PAUSED')
    const resumed = await promotionManagementService.resumePromotion('1', promo.id, '11')
    expect(resumed.status).toBe('ACTIVE')

    // Clone promotion
    const cloned = await promotionManagementService.clonePromotion({
      companyId: '1',
      sourcePromotionId: promo.id,
      newCode: 'FLASH10_COPY',
      newName: 'Flash Deal Copy',
      actorEmployeeId: '11',
    })
    expect(cloned.code).toBe('FLASH10_COPY')
    expect(cloned.status).toBe('DRAFT')
  })

  it('allows self-approval only when allowSelfApproval is explicitly granted and records SoD bypass audit trail', async () => {
    const promo = await promotionManagementService.createPromotion({
      companyId: '1',
      code: 'SODBYPASS10',
      name: 'SoD Bypass Test Promo',
      promotionType: 'PERCENTAGE_DISCOUNT',
      priority: 10,
      validFrom: '2026-01-01T00:00:00Z',
      validTo: '2026-12-31T23:59:59Z',
      actorEmployeeId: '11',
    })
    const versionId = String(mockState.versions[0].id)

    await promotionApprovalService.submitVersion({
      companyId: '1',
      promotionId: promo.id,
      versionId,
      actorEmployeeId: '11',
    })

    // Default and explicit false still enforce SoD strictly
    await expect(
      promotionApprovalService.approveVersion({
        companyId: '1',
        promotionId: promo.id,
        versionId,
        actorEmployeeId: '11',
      })
    ).rejects.toThrow(/self-approve/i)

    await expect(
      promotionApprovalService.approveVersion(
        {
          companyId: '1',
          promotionId: promo.id,
          versionId,
          actorEmployeeId: '11',
        },
        { allowSelfApproval: false }
      )
    ).rejects.toThrow(/self-approve/i)

    // Explicit allowSelfApproval: true succeeds and records SoD bypass audit + outbox event
    const approved = await promotionApprovalService.approveVersion(
      {
        companyId: '1',
        promotionId: promo.id,
        versionId,
        actorEmployeeId: '11',
      },
      { allowSelfApproval: true }
    )

    expect(approved.status).toBe('APPROVED')
    expect(approved.approvalStatus).toBe('APPROVED')

    const auditEntry = mockState.auditLogs.find(
      (a) => a.action === 'PROMOTION_APPROVED' && a.promotionVersionId === BigInt(versionId)
    )
    expect(auditEntry).toBeTruthy()
    expect(auditEntry.reason).toContain('SoD Bypass Authorized')
    expect(auditEntry.afterState).toMatchObject({
      status: 'APPROVED',
      approvalStatus: 'APPROVED',
      sodBypassed: true,
    })

    const outboxEvent = mockState.outboxEvents.find(
      (e) => e.eventType === 'promotion.approved' && e.aggregateId === versionId
    )
    expect(outboxEvent).toBeTruthy()
    expect(outboxEvent.payload).toMatchObject({
      promotionId: promo.id,
      versionId,
      approvedByEmployeeId: '11',
      sodBypassed: true,
    })
  })
})

