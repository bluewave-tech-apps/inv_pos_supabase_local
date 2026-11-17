/**
 * Split / Allocated Sales Invoicing Server Functions
 * Feature: 016-sales-management (T044)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { prisma } from '@/lib/db/prisma';
import { salesInvoiceService } from '../services/sales-invoice.service';
import { salesAuthService, SalesAuthError } from '../services/sales-auth.service';
import { CreateAllocatedInvoiceRequestSchema } from '../schemas/sales.schema';
import Decimal from 'decimal.js';

async function assertInvoiceReadAccess(
  companyId: bigint,
  employeeId: bigint | null,
  branchId?: string | null
) {
  const evalPlural = await salesAuthService.evaluate({
    companyId,
    employeeId,
    requiredPermission: 'sales.invoices.view',
    branchId: branchId ?? null,
  });
  if (evalPlural.allowed) return evalPlural;

  const evalAll = await salesAuthService.evaluate({
    companyId,
    employeeId,
    requiredPermission: 'sales.invoices.view_all',
    branchId: branchId ?? null,
  });
  if (evalAll.allowed) return evalAll;

  const evalSingular = await salesAuthService.evaluate({
    companyId,
    employeeId,
    requiredPermission: 'sales.invoice.view',
    branchId: branchId ?? null,
  });
  if (evalSingular.allowed) return evalSingular;

  throw new SalesAuthError(evalPlural.reason, evalPlural.code ?? 'RBAC_DENIED');
}

export const createAllocatedInvoiceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateAllocatedInvoiceRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesInvoiceService.createAllocatedInvoice(
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const issueInvoiceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ invoiceId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesInvoiceService.issueInvoice(
      data.invoiceId,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const voidInvoiceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        invoiceId: z.string().min(1),
        reason: z.string().min(3, 'Void reason must be at least 3 characters'),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await salesInvoiceService.voidInvoice(
      data.invoiceId,
      data.reason,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

export const getSalesInvoiceDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ invoiceId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const invoice = await salesInvoiceService.getSalesInvoiceById(data.invoiceId);
    if (invoice.companyId !== ctx.companyId.toString()) {
      throw new SalesAuthError('Invoice does not belong to your active company.', 'COMPANY_MISMATCH');
    }
    await assertInvoiceReadAccess(ctx.companyId, ctx.employeeId, invoice.branchId);
    return invoice;
  });

export const listSalesInvoicesGovServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
        customerId: z.string().optional(),
        salesOrderId: z.string().optional(),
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
    const access = await assertInvoiceReadAccess(
      ctx.companyId,
      ctx.employeeId,
      data?.branchId ?? null
    );
    const scopedBranchId =
      data?.branchId ||
      (!access.isCompanyWide && access.allowedBranchIds.length > 0
        ? access.allowedBranchIds[0].toString()
        : undefined);

    return await salesInvoiceService.listSalesInvoices({
      companyId: ctx.companyId.toString(),
      branchId: scopedBranchId,
      customerId: data?.customerId,
      salesOrderId: data?.salesOrderId,
      status: data?.status,
      paymentStatus: data?.paymentStatus,
      search: data?.search,
      page: data?.page,
      pageSize: data?.pageSize,
    });
  });

export const getBillableOrdersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        salesOrderId: z.string().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const access = await assertInvoiceReadAccess(ctx.companyId, ctx.employeeId);
    const companyId = BigInt(ctx.companyId);

    const orders = await prisma.salesOrder.findMany({
      where: {
        companyId,
        ...(!access.isCompanyWide && access.allowedBranchIds.length > 0
          ? { branchId: { in: access.allowedBranchIds } }
          : {}),
        status: {
          in: ['CONFIRMED', 'PROCESSING', 'PARTIALLY_FULFILLED', 'FULFILLED'],
        },
        ...(data?.salesOrderId ? { id: BigInt(data.salesOrderId) } : {}),
      },
      include: {
        customer: { select: { id: true, name: true } },
        lines: {
          include: {
            inventoryItem: {
              include: { productVariant: { include: { product: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return orders
      .map((o) => {
        const lines = o.lines
          .map((l) => {
            const ordered = new Decimal(l.orderedQuantity.toString());
            const invoiced = new Decimal(l.invoicedQuantity.toString());
            const remaining = Decimal.max(0, ordered.minus(invoiced));
            const fulfilled = new Decimal(l.fulfilledQuantity.toString());
            return {
              salesOrderLineId: l.id.toString(),
              itemName:
                l.inventoryItem?.productVariant?.product?.name ||
                l.inventoryItem?.inventoryCode ||
                'Item',
              itemSku:
                l.inventoryItem?.productVariant?.sku ||
                l.inventoryItem?.inventoryCode ||
                '',
              orderedQuantity: ordered.toFixed(4),
              fulfilledQuantity: fulfilled.toFixed(4),
              invoicedQuantity: invoiced.toFixed(4),
              remainingToInvoice: remaining.toFixed(4),
              unitPrice: new Decimal(l.unitPrice.toString()).toFixed(4),
            };
          })
          .filter((l) => new Decimal(l.remainingToInvoice).gt(0));

        return {
          id: o.id.toString(),
          orderNumber: o.orderNumber,
          customerName: o.customer.name,
          status: o.status,
          grandTotal: new Decimal(o.grandTotal.toString()).toFixed(4),
          lines,
        };
      })
      .filter((o) => o.lines.length > 0);
  });
