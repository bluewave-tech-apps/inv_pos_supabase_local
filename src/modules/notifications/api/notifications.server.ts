import { createServerFn } from '@tanstack/react-start'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { serializeJsonSafe } from '@/modules/refunds/utils/api-response'

export const getNotificationsFn = createServerFn({ method: 'GET' })
  .validator((data: { limit?: number } | undefined) => data ?? {})
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    if (!ctx.employeeId) {
      return { items: [], unreadCount: 0 }
    }
    const { notificationService } = await import('../services/notification.service')
    const result = await notificationService.listForActor(
      {
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? null,
        branchId: ctx.branchId ?? null,
        userType: ctx.userType,
      },
      data.limit ?? 20,
    )
    return serializeJsonSafe(result)
  })

export const markNotificationReadFn = createServerFn({ method: 'POST' })
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    if (!ctx.employeeId) return { updated: 0 }
    const { notificationService } = await import('../services/notification.service')
    const res = await notificationService.markRead(
      {
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? null,
        branchId: ctx.branchId ?? null,
      },
      data.id,
    )
    return { updated: res.count }
  })

export const markAllNotificationsReadFn = createServerFn({ method: 'POST' }).handler(
  async () => {
    const ctx = await getTenantContext()
    if (!ctx.employeeId) return { updated: 0 }
    const { notificationService } = await import('../services/notification.service')
    const res = await notificationService.markAllRead({
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
      authUserId: ctx.userId ?? null,
      branchId: ctx.branchId ?? null,
    })
    return { updated: res.count }
  },
)
