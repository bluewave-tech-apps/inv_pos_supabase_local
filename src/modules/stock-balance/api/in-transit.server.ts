/**
 * In-Transit Shipments Tracking Server Functions
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import { InTransitService } from '../services/in-transit.service';
import type { InTransitShipmentsResponse } from '../types/stock-balance.types';

const inTransitService = new InTransitService();

export const listInTransitShipmentsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        statusView: z
          .enum(['ACTIVE', 'PENDING', 'PARTIAL', 'OVERDUE', 'SETTLED', 'ALL'])
          .optional(),
        sourceType: z.enum(['STANDALONE_DISPATCH', 'FORMAL_TRANSFER']).optional(),
        branchId: z.string().optional(),
        originWarehouseId: z.string().optional(),
        destinationWarehouseId: z.string().optional(),
        search: z.string().optional(),
        limit: z.number().int().min(1).max(300).optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }): Promise<InTransitShipmentsResponse> => {
    const ctx = await getTenantContext();
    await authorizeOperation({
      requiredPermission: 'inventory.stock.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    });

    return await inTransitService.listInTransitShipments(
      {
        companyId: ctx.companyId.toString(),
        statusView: data?.statusView,
        sourceType: data?.sourceType,
        branchId: data?.branchId,
        originWarehouseId: data?.originWarehouseId,
        destinationWarehouseId: data?.destinationWarehouseId,
        search: data?.search,
        limit: data?.limit,
      },
      ctx.employeeId?.toString()
    );
  });
