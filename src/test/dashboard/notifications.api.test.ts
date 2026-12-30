/**
 * Dashboard Notifications API & Per-Employee Receipt Isolation Tests (US8 - T122)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import { withDashboardRlsContext } from '@/modules/dashboard/security/rls-context.server'
import {
  invokeDashboardRoute,
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
} from './helpers/dashboard-test-fixtures'

const { tokenUserMap } = vi.hoisted(() => ({
  tokenUserMap: new Map<string, { id: string; email: string }>(),
}))

vi.mock('@/modules/auth/services/auth-session.server', async () => {
  const actual = await vi.importActual<
    typeof import('@/modules/auth/services/auth-session.server')
  >('@/modules/auth/services/auth-session.server')
  return {
    ...actual,
    resolveAuthenticatedUser: vi.fn(async (explicitToken?: string) => {
      if (!explicitToken) return null
      const u = tokenUserMap.get(explicitToken)
      return u ? ({ id: u.id, email: u.email } as any) : null
    }),
  }
})

import * as summaryRoute from '@/routes/api/dashboard/notifications/summary'
import * as listRoute from '@/routes/api/dashboard/notifications/index'
import * as detailRoute from '@/routes/api/dashboard/notifications/$notificationId'
import * as readRoute from '@/routes/api/dashboard/notifications/$notificationId.read'
import * as ackRoute from '@/routes/api/dashboard/notifications/$notificationId.acknowledge'

describe('US8: Dashboard Notifications APIs & Per-Employee Receipts', () => {
  let u: DashboardTestUniverse
  let personalNotifAId: string
  let broadcastBranchAId: string
  let broadcastBranchBId: string
  let broadcastRestrictedPermId: string

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('ntf')
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    const [pA, bA, bB, bPerm] = await Promise.all([
      prisma.appNotification.create({
        data: {
          id: randomUUID(),
          companyId: u.companyId,
          recipientEmployeeId: u.personas.branchAManager.employeeId,
          severity: 'CRITICAL',
          eventType: 'PERSONAL_ALERT',
          entityType: 'EMPLOYEE',
          entityId: u.personas.branchAManager.employeeId.toString(),
          titleEn: `Personal A ${u.suffix}`,
          titleAr: `تنبيه شخصي ${u.suffix}`,
          bodyEn: 'Personal alert for Branch A manager',
          bodyAr: 'تنبيه خاص',
        },
      }),
      prisma.appNotification.create({
        data: {
          id: randomUUID(),
          companyId: u.companyId,
          branchId: u.branchAId,
          recipientEmployeeId: null,
          targetPermissionKey: 'dashboard.inventory.view',
          severity: 'HIGH',
          eventType: 'LOW_STOCK',
          entityType: 'WAREHOUSE',
          entityId: u.warehouseA1Id.toString(),
          titleEn: `Broadcast Branch A ${u.suffix}`,
          titleAr: `بث فرع أ ${u.suffix}`,
          bodyEn: 'Low stock in Branch A',
          bodyAr: 'مخزون منخفض',
        },
      }),
      prisma.appNotification.create({
        data: {
          id: randomUUID(),
          companyId: u.companyId,
          branchId: u.branchBId,
          recipientEmployeeId: null,
          targetPermissionKey: 'dashboard.inventory.view',
          severity: 'INFO',
          eventType: 'LOW_STOCK',
          entityType: 'WAREHOUSE',
          entityId: u.warehouseB1Id.toString(),
          titleEn: `Broadcast Branch B ${u.suffix}`,
          titleAr: `بث فرع ب ${u.suffix}`,
          bodyEn: 'Low stock in Branch B',
          bodyAr: 'مخزون منخفض',
        },
      }),
      prisma.appNotification.create({
        data: {
          id: randomUUID(),
          companyId: u.companyId,
          branchId: u.branchAId,
          recipientEmployeeId: null,
          targetPermissionKey: 'dashboard.inventory.valuation.view',
          severity: 'CRITICAL',
          eventType: 'VALUATION_ANOMALY',
          entityType: 'WAREHOUSE',
          entityId: u.warehouseA1Id.toString(),
          titleEn: `Valuation Restricted ${u.suffix}`,
          titleAr: `تنبيه تقييم ${u.suffix}`,
          bodyEn: 'Requires valuation view',
          bodyAr: 'يتطلب صلاحية التقييم',
        },
      }),
    ])

    personalNotifAId = pA.id
    broadcastBranchAId = bA.id
    broadcastBranchBId = bB.id
    broadcastRestrictedPermId = bPerm.id
  })

  afterAll(async () => {
    if (!u) return
    const ids = [
      personalNotifAId,
      broadcastBranchAId,
      broadcastBranchBId,
      broadcastRestrictedPermId,
    ].filter(Boolean)
    if (ids.length > 0) {
      await prisma.appNotificationReceipt.deleteMany({
        where: { notificationId: { in: ids } },
      })
      await prisma.appNotification.deleteMany({
        where: { id: { in: ids } },
      })
      await prisma.securityAuditLog.deleteMany({
        where: { targetEntityId: { in: ids } },
      })
    }
    await u.cleanup()
  })

  it('filters notifications by recipient ownership, branch scope, and target_permission_key', async () => {
    const res = await invokeDashboardRoute(
      listRoute,
      'GET',
      '/api/dashboard/notifications?page_size=100',
      { token: u.personas.branchAManager.token },
    )
    expect(res.status).toBe(200)
    const ids = res.json.data.map((n: any) => n.id)

    expect(ids).toContain(personalNotifAId)
    expect(ids).toContain(broadcastBranchAId)
    // Branch A manager cannot see Branch B broadcast or valuation-restricted broadcast
    expect(ids).not.toContain(broadcastBranchBId)
    expect(ids).not.toContain(broadcastRestrictedPermId)
  })

  it('Persona 8: denies Employee B from reading, marking read, or acknowledging Employee A personal notification', async () => {
    const [getRes, readRes, ackRes] = await Promise.all([
      invokeDashboardRoute(
        detailRoute,
        'GET',
        `/api/dashboard/notifications/${personalNotifAId}`,
        {
          token: u.personas.employeeB.token,
          params: { notificationId: personalNotifAId },
        },
      ),
      invokeDashboardRoute(
        readRoute,
        'POST',
        `/api/dashboard/notifications/${personalNotifAId}/read`,
        {
          token: u.personas.employeeB.token,
          params: { notificationId: personalNotifAId },
        },
      ),
      invokeDashboardRoute(
        ackRoute,
        'POST',
        `/api/dashboard/notifications/${personalNotifAId}/acknowledge`,
        {
          token: u.personas.employeeB.token,
          params: { notificationId: personalNotifAId },
        },
      ),
    ])

    expect(getRes.status).toBe(403)
    expect(readRes.status).toBe(403)
    expect(ackRes.status).toBe(403)
  })

  it('isolates broadcast read & acknowledge per employee and logs security audit on acknowledge', async () => {
    // Admin reads & acknowledges broadcastBranchAId
    const adminAck = await invokeDashboardRoute(
      ackRoute,
      'POST',
      `/api/dashboard/notifications/${broadcastBranchAId}/acknowledge`,
      {
        token: u.personas.companyAdmin.token,
        params: { notificationId: broadcastBranchAId },
      },
    )
    expect(adminAck.status).toBe(200)
    expect(adminAck.json.data.acknowledged_at).toBeTruthy()

    // Branch A manager still sees broadcastBranchAId as UNREAD and UNACKNOWLEDGED!
    const branchManagerGet = await invokeDashboardRoute(
      detailRoute,
      'GET',
      `/api/dashboard/notifications/${broadcastBranchAId}`,
      {
        token: u.personas.branchAManager.token,
        params: { notificationId: broadcastBranchAId },
      },
    )
    expect(branchManagerGet.status).toBe(200)
    expect(branchManagerGet.json.data.is_read).toBe(false)
    expect(branchManagerGet.json.data.acknowledged_at).toBeNull()

    // Audit log recorded for acknowledge
    const audit = await prisma.securityAuditLog.findFirst({
      where: {
        eventType: 'NOTIFICATION_ACKNOWLEDGED',
        targetEntityId: broadcastBranchAId,
        actorEmployeeId: u.personas.companyAdmin.employeeId,
      },
    })
    expect(audit).not.toBeNull()

    // RLS isolation on app_notification_receipts: branchAManager under authenticated role sees 0 receipts of companyAdmin
    const rlsReceipts = await withDashboardRlsContext(
      u.personas.branchAManager.authUserId,
      async (tx) => {
        return tx.appNotificationReceipt.findMany({
          where: { notificationId: broadcastBranchAId },
        })
      },
    )
    expect(rlsReceipts.length).toBe(0)

    const sumRes = await invokeDashboardRoute(
      summaryRoute,
      'GET',
      '/api/dashboard/notifications/summary',
      { token: u.personas.branchAManager.token },
    )
    expect(sumRes.status).toBe(200)
    expect(sumRes.json.data.unread_count).toBeGreaterThanOrEqual(2)
  })
})
