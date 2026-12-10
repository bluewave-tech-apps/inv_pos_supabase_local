/**
 * Shared Notification Service backed by PostgreSQL `app_notifications` table.
 * Enforces company, branch, recipient, and target permission visibility.
 */

import { prisma } from '@/lib/db/prisma'
import type { RefundActorContext } from '@/modules/refunds/services/refund-authorization.service'
import { refundAuthorizationService } from '@/modules/refunds/services/refund-authorization.service'
import type { TenantUserType } from '@/modules/tenant-context/types/tenant-context.types'

export interface NotificationActorContext extends RefundActorContext {
  userType?: TenantUserType
}

export interface CreateAppNotificationInput {
  companyId: bigint
  branchId?: bigint | null
  recipientEmployeeId?: bigint | null
  targetPermissionKey?: string | null
  eventType: string
  entityType: string
  entityId: string
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  actionUrl?: string | null
}

export class NotificationService {
  async createNotification(input: CreateAppNotificationInput) {
    return prisma.appNotification.create({
      data: {
        companyId: input.companyId,
        branchId: input.branchId ?? null,
        recipientEmployeeId: input.recipientEmployeeId ?? null,
        targetPermissionKey: input.targetPermissionKey ?? null,
        eventType: input.eventType,
        entityType: input.entityType,
        entityId: input.entityId,
        titleEn: input.titleEn,
        titleAr: input.titleAr,
        bodyEn: input.bodyEn,
        bodyAr: input.bodyAr,
        actionUrl: input.actionUrl ?? null,
      },
    })
  }

  async listForActor(actor: NotificationActorContext, limit = 25) {
    const scope = await refundAuthorizationService.resolveScope(actor)

    const candidates = await prisma.appNotification.findMany({
      where: {
        companyId: actor.companyId,
        OR: [
          { recipientEmployeeId: actor.employeeId },
          {
            recipientEmployeeId: null,
            ...(scope.viewLevel === 'ALL'
              ? {}
              : {
                  OR: [
                    { branchId: null },
                    ...(scope.allowedBranchIds.length > 0
                      ? [{ branchId: { in: scope.allowedBranchIds } }]
                      : []),
                  ],
                }),
          },
        ],
      },
      orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
      take: limit * 2,
    })

    const isTenantPrivileged =
      actor.userType === 'tenant_owner' || actor.userType === 'tenant_admin'

    const filtered = candidates
      .filter((n) => {
        if (n.recipientEmployeeId === actor.employeeId) return true
        if (!n.targetPermissionKey) return true
        if (
          n.targetPermissionKey === 'billing.notifications.view' &&
          isTenantPrivileged
        ) {
          return true
        }
        return (
          scope.permissions.has('*') ||
          scope.permissions.has(n.targetPermissionKey)
        )
      })
      .slice(0, limit)

    return {
      items: filtered.map((n) => ({
        id: n.id,
        eventType: n.eventType,
        entityType: n.entityType,
        entityId: n.entityId,
        titleEn: n.titleEn,
        titleAr: n.titleAr,
        bodyEn: n.bodyEn,
        bodyAr: n.bodyAr,
        actionUrl: n.actionUrl,
        isRead: n.isRead,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount: filtered.filter((n) => !n.isRead).length,
    }
  }

  async markRead(actor: RefundActorContext, notificationId: string) {
    return prisma.appNotification.updateMany({
      where: {
        id: notificationId,
        companyId: actor.companyId,
        OR: [{ recipientEmployeeId: actor.employeeId }, { recipientEmployeeId: null }],
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    })
  }

  async markAllRead(actor: RefundActorContext) {
    return prisma.appNotification.updateMany({
      where: {
        companyId: actor.companyId,
        isRead: false,
        OR: [{ recipientEmployeeId: actor.employeeId }, { recipientEmployeeId: null }],
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    })
  }
}

export const notificationService = new NotificationService()
