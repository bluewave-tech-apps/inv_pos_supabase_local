import crypto from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { emitTenantNotification } from '@/modules/tenant-context/services/tenant-notification.server'
import { prisma } from '@/lib/db/prisma'

describe('Tenant Notifications & Billing Privacy (Phase 5 & 11)', () => {
  const testTenantId = crypto.randomUUID()
  const dedupKey = `test_sub_expiring:${testTenantId}:7d`

  beforeAll(async () => {
    await queryBluewaveCore(
      `INSERT INTO bluewave_core.tenants (id, tenant_code, slug, company_name, legal_name, email, status)
       VALUES ($1::uuid, $2, $3, 'Notif Tenant', 'Notif Tenant', 'notif@test.local', 'active')`,
      [testTenantId, `BW-NTF-${Date.now().toString().slice(-5)}`, `ntf-${Date.now()}`],
    )
  })

  afterAll(async () => {
    await queryBluewaveCore(
      `DELETE FROM bluewave_core.notification_events WHERE dedup_key = $1`,
      [dedupKey],
    )
    await prisma.$executeRaw`
      DELETE FROM app_notifications WHERE dedup_key = ${dedupKey}
    `
    await queryBluewaveCore(
      `DELETE FROM bluewave_core.tenants WHERE id = $1::uuid`,
      [testTenantId],
    )
  })

  it('prevents duplicate billing notifications via dedup_key and tags billing alerts with billing.notifications.view', async () => {
    const first = await emitTenantNotification({
      tenantId: testTenantId,
      companyId: '336',
      schemaName: 'public',
      schemaReady: true,
      eventType: 'subscription.expiring_soon',
      entityType: 'subscription',
      entityId: testTenantId,
      dedupKey,
      severity: 'WARNING',
      titleEn: 'Subscription Expiring Soon',
      titleAr: 'الاشتراك على وشك الانتهاء',
      bodyEn: 'Your plan expires in 7 days.',
      bodyAr: 'تنتهي خطتك خلال 7 أيام.',
      actionUrl: '/settings/subscription',
      isBillingSensitive: true,
    })

    expect(first.coreEventInserted).toBe(true)
    expect(first.appNotificationInserted).toBe(true)

    const duplicate = await emitTenantNotification({
      tenantId: testTenantId,
      companyId: '336',
      schemaName: 'public',
      schemaReady: true,
      eventType: 'subscription.expiring_soon',
      entityType: 'subscription',
      entityId: testTenantId,
      dedupKey,
      severity: 'WARNING',
      titleEn: 'Subscription Expiring Soon',
      titleAr: 'الاشتراك على وشك الانتهاء',
      bodyEn: 'Your plan expires in 7 days.',
      bodyAr: 'تنتهي خطتك خلال 7 أيام.',
      actionUrl: '/settings/subscription',
      isBillingSensitive: true,
    })

    expect(duplicate.coreEventInserted).toBe(false)
    expect(duplicate.appNotificationInserted).toBe(false)

    const stored = await prisma.appNotification.findFirst({
      where: { companyId: 336n, dedupKey },
    })
    expect(stored?.targetPermissionKey).toBe('billing.notifications.view')
  })
})
