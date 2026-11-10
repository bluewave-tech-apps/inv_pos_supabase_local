/**
 * Sales Returns, Inspections & Credit Notes Server Functions
 * Feature: 010-transactions-management (US4: T037)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { salesReturnService } from '../services/sales-return.service';
import { returnInspectionService } from '../services/return-inspection.service';
import {
  CreateSalesReturnRequestSchema,
  PostSalesReturnRequestSchema,
  RecordReturnInspectionRequestSchema,
} from '../schemas/returns.schema';

export const createSalesReturnServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSalesReturnRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesReturnService.createSalesReturn(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const postSalesReturnServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => PostSalesReturnRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesReturnService.postSalesReturn(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const recordReturnInspectionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RecordReturnInspectionRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await returnInspectionService.recordInspection(data, ctx.employeeId);
  });

export const listSalesReturnsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().optional(),
        status: z.string().optional(),
        search: z.string().optional(),
        limit: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesReturnService.listSalesReturns({
      companyId: data?.companyId || ctx.companyId,
      branchId: data?.branchId,
      status: data?.status,
      search: data?.search,
      limit: data?.limit,
    });
  });

