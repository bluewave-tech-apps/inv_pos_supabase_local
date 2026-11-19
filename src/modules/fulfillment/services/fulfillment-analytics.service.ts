/**
 * Fulfillment Dashboard & Analytics Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T072
 * @module modules/fulfillment/services/fulfillment-analytics.service
 */

import { prisma } from '@/lib/db/prisma';

export interface FulfillmentDashboardKPIs {
  pendingAllocations: number;
  activePickingTasks: number;
  readyForPacking: number;
  readyForDispatch: number;
  inTransitDeliveries: number;
  pendingDeliveryReviews: number;
  openExceptions: number;
  completedToday: number;
  statusBreakdown: Record<string, number>;
}

export class FulfillmentAnalyticsService {
  /**
   * Computes scoped KPI counts and operational status distributions
   */
  async getDashboardKPIs(params: {
    companyId: string;
    branchId?: string | null;
    warehouseId?: string | null;
  }): Promise<FulfillmentDashboardKPIs> {
    const companyIdBig = BigInt(params.companyId);
    const branchIdBig = params.branchId ? BigInt(params.branchId) : undefined;
    const warehouseIdBig = params.warehouseId ? BigInt(params.warehouseId) : undefined;

    const fulfillmentWhere: any = { companyId: companyIdBig };
    if (branchIdBig) fulfillmentWhere.branchId = branchIdBig;
    if (warehouseIdBig) fulfillmentWhere.warehouseId = warehouseIdBig;

    const shipmentWhere: any = { companyId: companyIdBig };
    if (branchIdBig) shipmentWhere.branchId = branchIdBig;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [
      pendingAllocations,
      activePickingTasks,
      readyForPacking,
      readyForDispatch,
      inTransitDeliveries,
      pendingDeliveryReviews,
      openExceptions,
      completedToday,
      allFulfillmentsGrouped,
    ] = await Promise.all([
      prisma.fulfillment.count({
        where: { ...fulfillmentWhere, status: 'PENDING_ALLOCATION' },
      }),
      prisma.pickingTask.count({
        where: {
          companyId: companyIdBig,
          status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] },
          ...(warehouseIdBig ? { warehouseId: warehouseIdBig } : {}),
        },
      }),
      prisma.fulfillment.count({
        where: { ...fulfillmentWhere, status: { in: ['PICKED', 'QUALITY_PASSED'] } },
      }),
      prisma.shipment.count({
        where: { ...shipmentWhere, status: 'READY_FOR_DISPATCH' },
      }),
      prisma.shipment.count({
        where: { ...shipmentWhere, status: { in: ['DISPATCHED', 'IN_TRANSIT'] } },
      }),
      prisma.shipment.count({
        where: { ...shipmentWhere, status: 'AWAITING_REVIEW' },
      }),
      prisma.fulfillmentException.count({
        where: { companyId: companyIdBig, status: 'OPEN' },
      }),
      prisma.fulfillment.count({
        where: {
          ...fulfillmentWhere,
          status: 'DELIVERED',
          updatedAt: { gte: todayStart },
        },
      }),
      prisma.fulfillment.groupBy({
        by: ['status'],
        where: fulfillmentWhere,
        _count: { status: true },
      }),
    ]);

    const statusBreakdown: Record<string, number> = {};
    for (const group of allFulfillmentsGrouped) {
      statusBreakdown[group.status] = group._count.status;
    }

    return {
      pendingAllocations,
      activePickingTasks,
      readyForPacking,
      readyForDispatch,
      inTransitDeliveries,
      pendingDeliveryReviews,
      openExceptions,
      completedToday,
      statusBreakdown,
    };
  }
}

export const fulfillmentAnalyticsService = new FulfillmentAnalyticsService();
