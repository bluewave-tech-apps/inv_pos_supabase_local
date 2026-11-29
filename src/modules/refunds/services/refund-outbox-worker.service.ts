/**
 * Outbox Worker for Refund Management (`refund.*` events).
 * Uses `FOR UPDATE SKIP LOCKED` with exponential backoff and dispatches
 * localized in-app notifications and typed in-process domain events.
 */

import { prisma } from '@/lib/db/prisma'
import { eventBus } from '@/lib/events/event-bus'
import type { AppDomainEvent } from '@/lib/events/domain-events'
import { notificationService } from '@/modules/notifications/services/notification.service'
import { refundPaymentService } from './refund-payment.service'

const MAX_RETRIES = 6

interface OutboxRow {
  id: string
  event_type: string
  aggregate_type: string
  aggregate_id: string
  payload: Record<string, unknown>
  retry_count: number
}

function buildNotificationSpec(eventType: string, payload: Record<string, unknown>) {
  const refundNum = String(payload.refundNumber ?? payload.refundId ?? '')
  const refundId = String(payload.refundId ?? '')
  const amount = String(payload.totalAmount ?? payload.amount ?? '')

  switch (eventType) {
    case 'refund.approval_required':
      return {
        permission: 'refunds.approval.approve',
        titleEn: `Approval Needed: ${refundNum}`,
        titleAr: `مطلوب اعتماد: ${refundNum}`,
        bodyEn: `Refund request ${refundNum} (${amount}) requires supervisor approval.`,
        bodyAr: `طلب الاسترجاع ${refundNum} بمبلغ (${amount}) يتطلب اعتماد المشرف.`,
        actionUrl: `/refunds/${refundId}/approve`,
      }
    case 'refund.approved':
      return {
        permission: 'refunds.request.view',
        titleEn: `Refund Approved: ${refundNum}`,
        titleAr: `تم اعتماد الاسترجاع: ${refundNum}`,
        bodyEn: `Refund ${refundNum} has been approved and is ready for fulfillment/payout.`,
        bodyAr: `تم اعتماد طلب الاسترجاع ${refundNum} وهو جاهز للتنفيذ.`,
        actionUrl: `/refunds/${refundId}`,
      }
    case 'refund.rejected':
      return {
        permission: 'refunds.request.view',
        titleEn: `Refund Rejected: ${refundNum}`,
        titleAr: `تم رفض الاسترجاع: ${refundNum}`,
        bodyEn: `Refund request ${refundNum} was rejected.`,
        bodyAr: `تم رفض طلب الاسترجاع ${refundNum}.`,
        actionUrl: `/refunds/${refundId}`,
      }
    case 'refund.items_received':
    case 'refund.inspected':
      return {
        permission: 'refunds.inspection.inspect_items',
        titleEn: `Inspection Update: ${refundNum}`,
        titleAr: `تحديث الفحص: ${refundNum}`,
        bodyEn: `Warehouse inspection status updated for refund ${refundNum}.`,
        bodyAr: `تم تحديث حالة الفحص المخزني لطلب الاسترجاع ${refundNum}.`,
        actionUrl: `/refunds/${refundId}/inspect`,
      }
    case 'refund.payment_failed':
      return {
        permission: 'refunds.payment.retry',
        titleEn: `Payout Failed: ${refundNum}`,
        titleAr: `فشل الدفع: ${refundNum}`,
        bodyEn: `Refund payout failed for ${refundNum} and requires manual retry.`,
        bodyAr: `فشل تنفيذ دفع الاسترجاع ${refundNum} ويحتاج إلى إعادة المحاولة.`,
        actionUrl: `/refunds/${refundId}/payment`,
      }
    case 'refund.completed':
      return {
        permission: 'refunds.request.view',
        titleEn: `Refund Completed: ${refundNum}`,
        titleAr: `اكتمل الاسترجاع: ${refundNum}`,
        bodyEn: `Refund ${refundNum} (${amount}) has been completed.`,
        bodyAr: `اكتمل طلب الاسترجاع ${refundNum} بمبلغ (${amount}).`,
        actionUrl: `/refunds/${refundId}`,
      }
    default:
      return null
  }
}

export class RefundOutboxWorkerService {
  async processPendingBatch(batchSize = 25): Promise<{ processed: number; failed: number }> {
    let processed = 0
    let failed = 0

    const claimed = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<OutboxRow[]>`
        SELECT id, event_type, aggregate_type, aggregate_id, payload, retry_count
        FROM public.event_outbox
        WHERE status = 'PENDING'::"OutboxStatus"
          AND event_type LIKE 'refund.%'
          AND retry_count < ${MAX_RETRIES}
        ORDER BY created_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `

      if (rows.length > 0) {
        const ids = rows.map((r) => r.id)
        await tx.eventOutbox.updateMany({
          where: { id: { in: ids } },
          data: { status: 'PROCESSING' },
        })
      }

      return rows
    })

    for (const row of claimed) {
      try {
        const payload = row.payload ?? {}

        if (row.event_type === 'refund.payment_requested' && payload.refundPaymentId) {
          await refundPaymentService.executePaymentAttempt(String(payload.refundPaymentId), {
            actorEmployeeId: payload.actorEmployeeId
              ? BigInt(String(payload.actorEmployeeId))
              : undefined,
            simulateFailure: Boolean(payload.simulateFailure),
            externalReference: payload.externalReference ? String(payload.externalReference) : null,
            giftCardNumber: payload.giftCardNumber ? String(payload.giftCardNumber) : null,
            posSessionId: payload.posSessionId ? String(payload.posSessionId) : null,
            registerSessionId: payload.registerSessionId ? String(payload.registerSessionId) : null,
          })
        }

        const notif = buildNotificationSpec(row.event_type, payload)

        if (notif && payload.companyId) {
          const recipientEmployeeId =
            row.event_type === 'refund.approval_required' && payload.assignedApproverId
              ? BigInt(String(payload.assignedApproverId))
              : null

          await notificationService.createNotification({
            companyId: BigInt(String(payload.companyId)),
            branchId: payload.branchId ? BigInt(String(payload.branchId)) : null,
            recipientEmployeeId,
            targetPermissionKey: notif.permission,
            eventType: row.event_type,
            entityType: row.aggregate_type,
            entityId: row.aggregate_id,
            titleEn: notif.titleEn,
            titleAr: notif.titleAr,
            bodyEn: notif.bodyEn,
            bodyAr: notif.bodyAr,
            actionUrl: notif.actionUrl,
          })
        }

        await eventBus.publish({
          eventId: row.id,
          eventType: row.event_type,
          aggregateType: row.aggregate_type,
          aggregateId: row.aggregate_id,
          occurredAt: new Date().toISOString(),
          payload,
        } as unknown as AppDomainEvent)

        await prisma.eventOutbox.update({
          where: { id: row.id },
          data: { status: 'PUBLISHED', publishedAt: new Date(), error: null },
        })
        processed++
      } catch (err) {
        const nextRetry = row.retry_count + 1
        const backoffMs = Math.min(60_000, Math.pow(2, nextRetry) * 1000)
        await prisma.eventOutbox.update({
          where: { id: row.id },
          data: {
            status: nextRetry >= MAX_RETRIES ? 'FAILED' : 'PENDING',
            retryCount: nextRetry,
            error: `${err instanceof Error ? err.message : String(err)} (backoffMs=${backoffMs})`,
          },
        })
        failed++
      }
    }

    return { processed, failed }
  }
}

export const refundOutboxWorkerService = new RefundOutboxWorkerService()
