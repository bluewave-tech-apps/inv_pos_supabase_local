/**
 * Fulfillment Settings, Scoped RBAC & Dashboard KPI Tests
 * Feature: 020-fulfillment-shipment-management
 * Task: T069
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FulfillmentSettingsService } from '@/modules/fulfillment/services/fulfillment-settings.service';
import { FulfillmentAnalyticsService } from '@/modules/fulfillment/services/fulfillment-analytics.service';
import { prisma } from '@/lib/db/prisma';
import { FULFILLMENT_ROLES } from '../../../scripts/seed-fulfillment-roles';

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    fulfillmentConfiguration: {
      findFirst: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    fulfillment: {
      count: vi.fn(),
      groupBy: vi.fn(),
    },
    pickingTask: {
      count: vi.fn(),
    },
    shipment: {
      count: vi.fn(),
    },
    fulfillmentException: {
      count: vi.fn(),
    },
    role: {
      upsert: vi.fn(),
    },
    rolePermission: {
      upsert: vi.fn(),
    },
    permission: {
      findMany: vi.fn(),
    },
  },
}));

describe('Fulfillment Settings, Scoped RBAC & Dashboard KPI Tests', () => {
  let settingsService: FulfillmentSettingsService;
  let analyticsService: FulfillmentAnalyticsService;

  beforeEach(() => {
    vi.clearAllMocks();
    settingsService = new FulfillmentSettingsService();
    analyticsService = new FulfillmentAnalyticsService();
  });

  describe('FulfillmentSettingsService', () => {
    it('resolves effective settings with fallback hierarchy: Warehouse -> Branch -> Company', async () => {
      // 1. When warehouse config exists, return warehouse config
      vi.mocked(prisma.fulfillmentConfiguration.findFirst).mockResolvedValueOnce({
        id: 101n,
        warehouseId: 5n,
        requireQualityInspection: true,
      } as any);

      const whSettings = await settingsService.resolveEffectiveSettings('1', '10', '5');
      expect(whSettings.requireQualityInspection).toBe(true);

      // 2. When warehouse config does not exist but branch does
      vi.mocked(prisma.fulfillmentConfiguration.findFirst)
        .mockResolvedValueOnce(null) // warehouse check
        .mockResolvedValueOnce({
          id: 102n,
          branchId: 10n,
          requireQualityInspection: false,
          allowPartialFulfillment: true,
        } as any);

      const branchSettings = await settingsService.resolveEffectiveSettings('1', '10', '99');
      expect(branchSettings.allowPartialFulfillment).toBe(true);
    });

    it('updates existing configuration settings cleanly', async () => {
      vi.mocked(prisma.fulfillmentConfiguration.findFirst).mockResolvedValue({
        id: 101n,
        companyId: 1n,
      } as any);

      vi.mocked(prisma.fulfillmentConfiguration.update).mockResolvedValue({
        id: 101n,
        podRequirePhoto: true,
      } as any);

      const result = await settingsService.updateSettings({
        companyId: '1',
        podRequirePhoto: true,
        podRequireSignature: true,
      });

      expect(result.podRequirePhoto).toBe(true);
      expect(prisma.fulfillmentConfiguration.update).toHaveBeenCalled();
    });
  });

  describe('FulfillmentAnalyticsService Dashboard KPIs', () => {
    it('aggregates scoped KPI counts accurately', async () => {
      vi.mocked(prisma.fulfillment.count)
        .mockResolvedValueOnce(4) // pendingAllocations
        .mockResolvedValueOnce(2) // readyForPacking
        .mockResolvedValueOnce(10); // completedToday

      vi.mocked(prisma.pickingTask.count).mockResolvedValueOnce(5); // activePickingTasks
      vi.mocked(prisma.shipment.count)
        .mockResolvedValueOnce(3) // readyForDispatch
        .mockResolvedValueOnce(6) // inTransitDeliveries
        .mockResolvedValueOnce(1); // pendingDeliveryReviews

      vi.mocked(prisma.fulfillmentException.count).mockResolvedValueOnce(2); // openExceptions

      vi.mocked(prisma.fulfillment.groupBy).mockResolvedValue([
        { status: 'ALLOCATED', _count: { status: 4 } },
        { status: 'COMPLETED', _count: { status: 10 } },
      ] as any);

      const kpis = await analyticsService.getDashboardKPIs({
        companyId: '1',
        branchId: '10',
      });

      expect(kpis.pendingAllocations).toBe(4);
      expect(kpis.activePickingTasks).toBe(5);
      expect(kpis.readyForPacking).toBe(2);
      expect(kpis.readyForDispatch).toBe(3);
      expect(kpis.inTransitDeliveries).toBe(6);
      expect(kpis.pendingDeliveryReviews).toBe(1);
      expect(kpis.openExceptions).toBe(2);
      expect(kpis.completedToday).toBe(10);
      expect(kpis.statusBreakdown['ALLOCATED']).toBe(4);
      expect(kpis.statusBreakdown['COMPLETED']).toBe(10);
      expect(prisma.fulfillment.count).toHaveBeenNthCalledWith(3, {
        where: expect.objectContaining({
          status: 'COMPLETED',
        }),
      });
    });
  });

  describe('Scoped Predefined Business Roles', () => {
    it('defines exactly 9 business roles with expected scoped permissions', () => {
      expect(FULFILLMENT_ROLES).toHaveLength(9);

      const roleKeys = FULFILLMENT_ROLES.map((r) => r.key);
      expect(roleKeys).toContain('fulfillment_manager');
      expect(roleKeys).toContain('warehouse_supervisor');
      expect(roleKeys).toContain('picker');
      expect(roleKeys).toContain('quality_controller');
      expect(roleKeys).toContain('packer');
      expect(roleKeys).toContain('dispatch_officer');
      expect(roleKeys).toContain('store_manager');
      expect(roleKeys).toContain('inventory_manager');
      expect(roleKeys).toContain('delivery_reviewer');

      // Verify Picker has picking permissions but not dispatch or review
      const picker = FULFILLMENT_ROLES.find((r) => r.key === 'picker')!;
      expect(picker.permissions).toContain('fulfillment_delivery.picking.view');
      expect(picker.permissions).toContain('fulfillment_delivery.picking.manage');
      expect(picker.permissions).not.toContain('fulfillment_delivery.shipments.manage');
      expect(picker.permissions).not.toContain('fulfillment_delivery.review.manage');
    });
  });
});
