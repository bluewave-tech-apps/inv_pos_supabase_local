/**
 * Sales Orders, Split Warehouse Fulfillment & Invoicing Server Functions
 * Feature: 010-transactions-management (US2: T025)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { salesOrderService } from '../services/sales-order.service';
import { salesFulfillmentService } from '../services/sales-fulfillment.service';
import { salesInvoiceService } from '../services/sales-invoice.service';
import {
  CreateSalesOrderRequestSchema,
  ConfirmSalesOrderRequestSchema,
  FulfillSalesOrderRequestSchema,
  CreateSalesInvoiceRequestSchema,
} from '../schemas/sales.schema';

export const createSalesOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesOrderService.createSalesOrder(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const confirmSalesOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ConfirmSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesOrderService.confirmSalesOrder(data, ctx.employeeId);
  });

export const cancelSalesOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        salesOrderId: z.string(),
        reason: z.string().min(3),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesOrderService.cancelSalesOrder(
      data.salesOrderId,
      data.reason,
      ctx.employeeId
    );
  });

export const fulfillSalesOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => FulfillSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesFulfillmentService.fulfillSalesOrder(data, ctx.employeeId);
  });

export const getSalesOrderByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ salesOrderId: z.string() }).parse(data))
  .handler(async ({ data }) => {
    await getTenantContext();
    return await salesOrderService.getSalesOrderById(data.salesOrderId);
  });

export const listSalesOrdersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().optional(),
        customerId: z.string().optional(),
        status: z.string().optional(),
        search: z.string().optional(),
        page: z.number().int().optional(),
        pageSize: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesOrderService.listSalesOrders({
      companyId: data?.companyId || ctx.companyId,
      branchId: data?.branchId,
      customerId: data?.customerId,
      status: data?.status,
      search: data?.search,
      page: data?.page,
      pageSize: data?.pageSize,
    });
  });

export const createSalesInvoiceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSalesInvoiceRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesInvoiceService.createAndPostSalesInvoice(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId
    );
  });

export const getSalesInvoiceByIdServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ invoiceId: z.string() }).parse(data))
  .handler(async ({ data }) => {
    await getTenantContext();
    return await salesInvoiceService.getSalesInvoiceById(data.invoiceId);
  });

export const listSalesInvoicesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().optional(),
        customerId: z.string().optional(),
        status: z.string().optional(),
        paymentStatus: z.string().optional(),
        search: z.string().optional(),
        page: z.number().int().optional(),
        pageSize: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesInvoiceService.listSalesInvoices({
      companyId: data?.companyId || ctx.companyId,
      branchId: data?.branchId,
      customerId: data?.customerId,
      status: data?.status,
      paymentStatus: data?.paymentStatus,
      search: data?.search,
      page: data?.page,
      pageSize: data?.pageSize,
    });
  });

