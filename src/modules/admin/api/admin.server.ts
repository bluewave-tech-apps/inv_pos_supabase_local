import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type { AuditLogItem, SystemMetrics } from '../types/admin.types'

/**
 * Server function: Fetch administrative telemetry metrics
 */
export const getAdminMetricsServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<SystemMetrics> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['system.settings.view', 'security.overview.view'],
    })

    let dbHealthy = true
    const [productsCount, invoiceStats, pendingOutboxCount] = await Promise.all([
      prisma.product.count({
        where: { companyId: ctx.companyId, status: 'ACTIVE', deletedAt: null },
      }),
      prisma.salesInvoice.aggregate({
        where: {
          companyId: ctx.companyId,
          status: 'POSTED',
        },
        _count: { _all: true },
        _sum: { grandTotal: true },
      }),
      prisma.eventOutbox.count({ where: { status: 'PENDING' } }),
      prisma.$queryRaw`SELECT 1`.catch(() => {
        dbHealthy = false
        return []
      }),
    ])

    const totalRevenue = Number(invoiceStats._sum.grandTotal ?? 0)
    const totalOrders = invoiceStats._count._all ?? 0
    const systemHealth: SystemMetrics['systemHealth'] = !dbHealthy
      ? 'CRITICAL'
      : pendingOutboxCount > 100
        ? 'DEGRADED'
        : 'HEALTHY'

    return {
      totalRevenue,
      totalOrders,
      activeStockSKUs: productsCount,
      pendingOutboxEvents: pendingOutboxCount,
      systemHealth,
      postgresPoolConnections: dbHealthy ? 1 : 0,
    }
  })

/**
 * Server function: Fetch system audit trail
 */
export const getSystemAuditServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<AuditLogItem[]> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.audit_logs.view', 'system.settings.view', 'security.overview.view'],
    })

    const rows = await prisma.securityAuditLog.findMany({
      where: {
        OR: [
          { actorEmployee: { primaryBranch: { companyId: ctx.companyId } } },
          { targetEmployee: { primaryBranch: { companyId: ctx.companyId } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        eventType: true,
        actorAuthId: true,
        actorEmployeeId: true,
        targetEntityType: true,
        targetEntityId: true,
        reason: true,
        createdAt: true,
      },
    })

    return rows.map((row) => ({
      id: row.id.toString(),
      action: row.eventType,
      userId: row.actorEmployeeId?.toString() ?? row.actorAuthId ?? 'SYSTEM',
      details:
        row.reason || `${row.targetEntityType} #${row.targetEntityId}`,
      createdAt: row.createdAt.toISOString(),
    }))
  })
