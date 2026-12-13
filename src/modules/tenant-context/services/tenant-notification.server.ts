/**
 * Centralized Tenant Account & Subscription Notification Service (Phase 5)
 *
 * - Dual-writes idempotently via `dedup_key` to `bluewave_core.notification_events`
 *   AND the tenant schema's `app_notifications` table.
 * - Prevents duplicate notifications across page loads/requests.
 * - Restricts sensitive billing/payment alerts strictly to tenant owners,
 *   tenant admins, or users granted `billing.notifications.view`.
 *
 * @module modules/tenant-context/services/tenant-notification.server
 */

import crypto from 'node:crypto'
import { getPrismaForSchema } from '@/lib/db/prisma'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { isValidTenantSchemaName } from '@/lib/db/tenant-request-store.server'
import type { TenantContext } from '../types/tenant-context.types'

export type TenantNotificationEventType =
  | 'subscription.expiring_soon'
  | 'subscription.expires_today'
  | 'subscription.expired'
  | 'subscription.renewed'
  | 'payment.pending'
  | 'payment.failed'
  | 'tenant.suspended'
  | 'tenant.reactivated'
  | 'schema.provisioning_failed'
  | 'schema.unavailable'
  | 'subscription.plan_changed'

export interface EmitTenantNotificationInput {
  tenantId: string
  companyId?: string | null
  schemaName?: string | null
  schemaReady?: boolean
  eventType: TenantNotificationEventType
  entityType: string
  entityId: string
  dedupKey: string
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS'
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  actionUrl?: string | null
  isBillingSensitive: boolean
  notifyStaffOperationalAlerts?: boolean
  metadata?: Record<string, unknown>
}

export interface EmitTenantNotificationResult {
  coreEventInserted: boolean
  appNotificationInserted: boolean
  dedupKey: string
}

/**
 * Emits a deduplicated tenant/subscription notification across `bluewave_core`
 * and (when the tenant schema & company are ready) the tenant's `app_notifications`.
 */
export async function emitTenantNotification(
  input: EmitTenantNotificationInput,
): Promise<EmitTenantNotificationResult> {
  let coreEventInserted = false
  let appNotificationInserted = false

  // 1. Record immutable control-plane notification event idempotently
  try {
    const coreRes = await queryBluewaveCore<{ id: string }>(
      `INSERT INTO bluewave_core.notification_events (
         event_type, entity_type, entity_id, payload, status, dedup_key
       )
       VALUES ($1, $2, $3::uuid, $4::jsonb, 'dispatched', $5)
       ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        input.eventType,
        input.entityType,
        /^[0-9a-f-]{36}$/i.test(input.entityId) ? input.entityId : input.tenantId,
        JSON.stringify({
          tenant_id: input.tenantId,
          severity: input.severity,
          title_en: input.titleEn,
          title_ar: input.titleAr,
          body_en: input.bodyEn,
          body_ar: input.bodyAr,
          action_url: input.actionUrl ?? null,
          is_billing_sensitive: input.isBillingSensitive,
          ...(input.metadata ?? {}),
        }),
        input.dedupKey,
      ],
    )
    coreEventInserted = coreRes.rows.length > 0
  } catch (err) {
    console.warn('[tenant-notification] Failed to insert core notification_event:', err)
  }

  // 2. Project into tenant schema's app_notifications for NotificationBell + Dashboard
  if (
    input.schemaReady &&
    input.schemaName &&
    isValidTenantSchemaName(input.schemaName) &&
    input.companyId
  ) {
    try {
      const tenantPrisma = getPrismaForSchema(input.schemaName)
      const companyIdBigInt = BigInt(input.companyId)
      const targetPermissionKey =
        input.isBillingSensitive || input.notifyStaffOperationalAlerts === false
          ? 'billing.notifications.view'
          : null

      const inserted = await tenantPrisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO app_notifications (
          id, company_id, branch_id, recipient_employee_id, target_permission_key,
          event_type, entity_type, entity_id,
          title_en, title_ar, body_en, body_ar,
          action_url, severity, dedup_key, is_read, created_at
        )
        VALUES (
          ${crypto.randomUUID()}::uuid,
          ${companyIdBigInt},
          NULL,
          NULL,
          ${targetPermissionKey},
          ${input.eventType},
          ${input.entityType},
          ${input.entityId},
          ${input.titleEn},
          ${input.titleAr},
          ${input.bodyEn},
          ${input.bodyAr},
          ${input.actionUrl ?? null},
          ${input.severity},
          ${input.dedupKey},
          false,
          now()
        )
        ON CONFLICT (company_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING
        RETURNING id
      `
      appNotificationInserted = inserted.length > 0
    } catch (err) {
      console.warn('[tenant-notification] Failed to insert app_notification:', err)
    }
  }

  return {
    coreEventInserted,
    appNotificationInserted,
    dedupKey: input.dedupKey,
  }
}

/**
 * Evaluates a resolved TenantContext and dispatches idempotent alerts for
 * expiring/expired subscriptions, pending payments, suspension, or schema issues.
 */
export async function evaluateAndDispatchContextNotifications(
  ctx: TenantContext,
): Promise<void> {
  if (!ctx.tenantId || ctx.userType === 'system_admin') {
    return
  }

  const sub = ctx.subscription
  const schemaReady = Boolean(ctx.access.schemaValidated && ctx.schemaName)

  // Account suspension alert
  if (ctx.access.decisionCode === 'TENANT_SUSPENDED') {
    await emitTenantNotification({
      tenantId: ctx.tenantId,
      companyId: ctx.companyId,
      schemaName: ctx.schemaName,
      schemaReady,
      eventType: 'tenant.suspended',
      entityType: 'tenant',
      entityId: ctx.tenantId,
      dedupKey: `tenant_suspended:${ctx.tenantId}:${new Date().toISOString().slice(0, 10)}`,
      severity: 'CRITICAL',
      titleEn: 'Workspace Account Suspended',
      titleAr: 'تم تعليق حساب المنشأة',
      bodyEn: ctx.accountStatusReason || 'Your workspace account is currently suspended. Please contact support.',
      bodyAr: ctx.accountStatusReason || 'تم تعليق حساب منشأتك حالياً. يرجى التواصل مع الدعم الفني.',
      actionUrl: '/tenant/suspended',
      isBillingSensitive: false,
      notifyStaffOperationalAlerts: ctx.notifyStaffOperationalAlerts,
    })
    return
  }

  // Schema provisioning failed / unavailable alert
  if (
    ctx.access.decisionCode === 'SCHEMA_PROVISIONING_FAILED' ||
    ctx.access.decisionCode === 'SCHEMA_UNAVAILABLE' ||
    ctx.access.decisionCode === 'SCHEMA_NOT_FOUND'
  ) {
    const eventType =
      ctx.access.decisionCode === 'SCHEMA_PROVISIONING_FAILED'
        ? 'schema.provisioning_failed'
        : 'schema.unavailable'
    await emitTenantNotification({
      tenantId: ctx.tenantId,
      companyId: ctx.companyId,
      schemaName: ctx.schemaName,
      schemaReady: false,
      eventType,
      entityType: 'tenant_deployment',
      entityId: ctx.tenantId,
      dedupKey: `${eventType}:${ctx.tenantId}:${new Date().toISOString().slice(0, 10)}`,
      severity: 'CRITICAL',
      titleEn: 'Workspace Environment Unavailable',
      titleAr: 'بيئة عمل المنشأة غير متاحة حالياً',
      bodyEn: 'Workspace schema validation failed or provisioning requires attention.',
      bodyAr: 'تعذر التحقق من قاعدة بيانات المنشأة أو توجد مشكلة في التجهيز.',
      actionUrl: '/tenant/schema-unavailable',
      isBillingSensitive: false,
      notifyStaffOperationalAlerts: ctx.notifyStaffOperationalAlerts,
    })
    return
  }

  if (!sub) return

  const periodDateKey = sub.periodEnd.slice(0, 10)

  if (ctx.access.decisionCode === 'SUBSCRIPTION_PAYMENT_PENDING') {
    await emitTenantNotification({
      tenantId: ctx.tenantId,
      companyId: ctx.companyId,
      schemaName: ctx.schemaName,
      schemaReady,
      eventType: sub.paymentStatus === 'failed' ? 'payment.failed' : 'payment.pending',
      entityType: 'subscription',
      entityId: sub.id,
      dedupKey: `payment_pending:${ctx.tenantId}:${sub.id}:${periodDateKey}:${new Date().toISOString().slice(0, 10)}`,
      severity: 'CRITICAL',
      titleEn:
        sub.paymentStatus === 'failed'
          ? 'Subscription Payment Failed'
          : 'Subscription Payment Pending',
      titleAr:
        sub.paymentStatus === 'failed'
          ? 'فشل دفع الاشتراك'
          : 'دفع الاشتراك معلق',
      bodyEn: `Plan ${sub.planName} requires payment verification to keep workspace access active.`,
      bodyAr: `تتطلب خطة ${sub.planName} إتمام الدفع للحفاظ على تفعيل المنشأة.`,
      actionUrl: '/settings/subscription',
      isBillingSensitive: true,
    })
    return
  }

  if (ctx.access.decisionCode === 'SUBSCRIPTION_EXPIRED' || sub.isExpired) {
    await emitTenantNotification({
      tenantId: ctx.tenantId,
      companyId: ctx.companyId,
      schemaName: ctx.schemaName,
      schemaReady,
      eventType: 'subscription.expired',
      entityType: 'subscription',
      entityId: sub.id,
      dedupKey: `sub_expired:${ctx.tenantId}:${sub.id}:${periodDateKey}`,
      severity: 'CRITICAL',
      titleEn: `Subscription Expired (${sub.planName})`,
      titleAr: `انتهت صلاحية الاشتراك (${sub.planName})`,
      bodyEn: `Your ${sub.planName} subscription expired on ${periodDateKey}. Renew to restore full access.`,
      bodyAr: `انتهى اشتراكك في خطة ${sub.planName} بتاريخ ${periodDateKey}. يرجى التجديد لاستعادة الوصول.`,
      actionUrl: '/settings/subscription',
      isBillingSensitive: true,
    })
    return
  }

  if (sub.expiresToday) {
    await emitTenantNotification({
      tenantId: ctx.tenantId,
      companyId: ctx.companyId,
      schemaName: ctx.schemaName,
      schemaReady,
      eventType: 'subscription.expires_today',
      entityType: 'subscription',
      entityId: sub.id,
      dedupKey: `sub_expires_today:${ctx.tenantId}:${sub.id}:${periodDateKey}`,
      severity: 'WARNING',
      titleEn: `Subscription Expires Today (${sub.planName})`,
      titleAr: `ينتهي الاشتراك اليوم (${sub.planName})`,
      bodyEn: `Your ${sub.planName} subscription expires today (${periodDateKey}). Please renew promptly.`,
      bodyAr: `ينتهي اشتراكك في خطة ${sub.planName} اليوم (${periodDateKey}). يرجى التجديد لتجنب التوقف.`,
      actionUrl: '/settings/subscription',
      isBillingSensitive: true,
    })
    return
  }

  if (sub.isExpiringSoon && sub.warningThresholdDays !== null) {
    await emitTenantNotification({
      tenantId: ctx.tenantId,
      companyId: ctx.companyId,
      schemaName: ctx.schemaName,
      schemaReady,
      eventType: 'subscription.expiring_soon',
      entityType: 'subscription',
      entityId: sub.id,
      dedupKey: `sub_expiring:${ctx.tenantId}:${sub.id}:${periodDateKey}:${sub.warningThresholdDays}d`,
      severity: sub.remainingDays <= 3 ? 'WARNING' : 'INFO',
      titleEn: `Subscription Expiring in ${sub.remainingDays} Day(s)`,
      titleAr: `ينتهي الاشتراك خلال ${sub.remainingDays} يوم`,
      bodyEn: `Plan: ${sub.planName}. Expiry Date: ${periodDateKey}. Remaining Days: ${sub.remainingDays}.`,
      bodyAr: `الخطة: ${sub.planName}. تاريخ الانتهاء: ${periodDateKey}. الأيام المتبقية: ${sub.remainingDays}.`,
      actionUrl: '/settings/subscription',
      isBillingSensitive: true,
    })
  }
}
