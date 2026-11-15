/**
 * Sales Analytics & Executive KPI Dashboard Server Function
 * Feature: 016-sales-management (T070)
 */

import { createServerFn } from '@tanstack/react-start';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { salesAuthService } from '../services/sales-auth.service';

export const getSalesDashboardMetricsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await getTenantContext();
    await salesAuthService.assertAuthorized({
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
      requiredPermission: 'sales.orders.view',
    });

    const companyId = BigInt(ctx.companyId);

    const [orders, invoices, dispatchedFulfillments, pendingApprovals, activeHolds] =
      await Promise.all([
        prisma.salesOrder.findMany({
          where: { companyId },
          select: {
            id: true,
            status: true,
            salesChannel: true,
            grandTotal: true,
            createdAt: true,
          },
        }),
        prisma.salesInvoice.findMany({
          where: { companyId, status: 'POSTED' },
          select: {
            id: true,
            salesChannel: true,
            grandTotal: true,
            paidAmount: true,
            outstandingAmount: true,
          },
        }),
        prisma.salesFulfillment.findMany({
          where: { companyId, status: 'DISPATCHED', dispatchedAt: { not: null } },
          include: {
            salesOrder: { select: { createdAt: true } },
          },
          take: 200,
          orderBy: { dispatchedAt: 'desc' },
        }),
        prisma.salesOrderApproval.count({
          where: { companyId, status: 'PENDING' },
        }),
        prisma.customerCreditHold.count({
          where: { companyId, status: 'ACTIVE' },
        }),
      ]);

    const totalRevenue = invoices.reduce(
      (sum, inv) => sum.plus(inv.grandTotal.toString()),
      new Decimal(0)
    );
    const outstandingReceivables = invoices.reduce(
      (sum, inv) => sum.plus(inv.outstandingAmount.toString()),
      new Decimal(0)
    );

    const statusCounts: Record<string, number> = {};
    const channelStats: Record<string, { orders: number; revenue: number }> = {};

    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
      const ch = o.salesChannel || 'DIRECT_SALES';
      if (!channelStats[ch]) channelStats[ch] = { orders: 0, revenue: 0 };
      channelStats[ch].orders += 1;
    }

    for (const inv of invoices) {
      const ch = inv.salesChannel || 'DIRECT_SALES';
      if (!channelStats[ch]) channelStats[ch] = { orders: 0, revenue: 0 };
      channelStats[ch].revenue += Number(inv.grandTotal);
    }

    let avgFulfillmentCycleHours = 0;
    if (dispatchedFulfillments.length > 0) {
      const totalHours = dispatchedFulfillments.reduce((acc, f) => {
        const diffMs = Math.max(
          0,
          (f.dispatchedAt?.getTime() ?? f.createdAt.getTime()) -
            f.salesOrder.createdAt.getTime()
        );
        return acc + diffMs / (1000 * 60 * 60);
      }, 0);
      avgFulfillmentCycleHours = Number(
        (totalHours / dispatchedFulfillments.length).toFixed(2)
      );
    }

    return {
      totalRevenue: totalRevenue.toFixed(2),
      ordersCount: orders.length,
      postedInvoicesCount: invoices.length,
      outstandingReceivables: outstandingReceivables.toFixed(2),
      avgFulfillmentCycleHours,
      pendingApprovalsCount: pendingApprovals,
      activeCreditHoldsCount: activeHolds,
      statusBreakdown: Object.entries(statusCounts).map(([status, count]) => ({
        status,
        count,
      })),
      channelBreakdown: Object.entries(channelStats).map(([channel, stats]) => ({
        channel,
        orders: stats.orders,
        revenue: Number(stats.revenue.toFixed(2)),
      })),
    };
  }
);
