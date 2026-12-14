/**
 * Purchasing Analytics & Reporting Server Functions
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/purchasing-reports.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { PurchasingReportsService } from '../services/purchasing-reports.service';

const getReportsService = () => new PurchasingReportsService();

/**
 * Fetch executive dashboard KPIs
 */
export const getPurchasingDashboardKPIsServerFn = createServerFn({ method: 'GET' })
  .validator((params: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
      })
      .parse(params || {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.reports.view', 'purchasing.dashboard.view'],
    });
    return await getReportsService().getDashboardKPIs(
      ctx.companyId.toString(),
      data.branchId
    );
  });

/**
 * Fetch supplier performance scorecards
 */
export const getSupplierScorecardsServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.reports.view', 'purchasing.supplier_performance'],
    });
    return await getReportsService().getSupplierScorecards(ctx.companyId.toString());
  });

/**
 * Fetch damaged and rejected goods breakdown report
 */
export const getDamagedGoodsBreakdownServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.reports.view',
    });
    return await getReportsService().getDamagedGoodsBreakdown(ctx.companyId.toString());
  });

