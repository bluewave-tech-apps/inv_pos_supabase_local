/**
 * Sales Orders, Split Warehouse Fulfillment & Invoicing Server Functions
 * Feature: 010-transactions-management (US2: T025)
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from "@/modules/warehouse/utils/warehouse-filters";
import { getTenantContext } from "@/modules/products/api/tenant-context.server";
import { salesOrderService } from "../services/sales-order.service";
import { salesCancellationService } from "../services/sales-cancellation.service";
import { salesFulfillmentService } from "../services/sales-fulfillment.service";
import { salesInvoiceService } from "../services/sales-invoice.service";
import { salesPolicyService } from "../services/sales-policy.service";
import { salesApprovalService } from "../services/sales-approval.service";
import {
  CreateSalesOrderRequestSchema,
  UpdateSalesOrderRequestSchema,
  ConfirmSalesOrderRequestSchema,
  FulfillSalesOrderRequestSchema,
  CreateSalesInvoiceRequestSchema,
  SalesOrderApprovalDecisionSchema,
} from "../schemas/sales.schema";

async function getSalesActorContext(): Promise<{
  companyId: string;
  employeeId: string | undefined;
}> {
  const ctx = await getTenantContext();
  return {
    companyId: ctx.companyId.toString(),
    employeeId: ctx.employeeId ? ctx.employeeId.toString() : undefined,
  };
}

export const createSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesOrderService.createSalesOrder(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId,
    );
  });

export const confirmSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => ConfirmSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesOrderService.confirmSalesOrder(data, ctx.employeeId);
  });

export const cancelSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({
        salesOrderId: z.string(),
        reason: z
          .string()
          .min(5, "Cancellation reason must be at least 5 characters"),
        bypassApproval: z.boolean().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesCancellationService.cancelSalesOrder(
      {
        salesOrderId: data.salesOrderId,
        reason: data.reason,
        bypassApproval: data.bypassApproval,
      },
      ctx.employeeId,
    );
  });

export const fulfillSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => FulfillSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesFulfillmentService.fulfillSalesOrder(
      data,
      ctx.employeeId,
    );
  });

export const getSalesOrderByIdServerFn = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    z.object({ salesOrderId: z.string() }).parse(data),
  )
  .handler(async ({ data }) => {
    await getSalesActorContext();
    return await salesOrderService.getSalesOrderById(data.salesOrderId);
  });

export const listSalesOrdersServerFn = createServerFn({ method: "GET" })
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
      .parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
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

export const updateDraftOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => UpdateSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesOrderService.updateDraftOrder(data, ctx.employeeId);
  });

export const submitOrderForApprovalServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({ salesOrderId: z.string(), reason: z.string().optional() })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesOrderService.submitForApproval(data, ctx.employeeId);
  });

export const decideSalesApprovalServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => SalesOrderApprovalDecisionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    if (!ctx.employeeId) {
      throw new Error(
        "Active employee context required to decide sales approvals.",
      );
    }
    return await salesApprovalService.decideApproval({
      approvalId: data.approvalId,
      decidedByEmployeeId: ctx.employeeId,
      decision: data.decision,
      decisionNotes: data.decisionNotes,
    });
  });

export const listSalesApprovalsServerFn = createServerFn({
  method: "GET",
}).handler(async () => {
  const ctx = await getSalesActorContext();
  return await salesApprovalService.listPendingApprovals(ctx.companyId);
});

export const listSalesTypesServerFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const ctx = await getSalesActorContext();
    return await salesPolicyService.listSalesTypes(ctx.companyId);
  },
);

export const listSalesPoliciesServerFn = createServerFn({
  method: "GET",
}).handler(async () => {
  const ctx = await getSalesActorContext();
  return await salesPolicyService.listPolicies(ctx.companyId);
});

export const getSalesOrderFormOptionsServerFn = createServerFn({
  method: "GET",
}).handler(async () => {
  const ctx = await getSalesActorContext();
  const companyId = BigInt(ctx.companyId);

  const [customers, branches, warehouses, items, salesTypes, salesChannels] =
    await Promise.all([
      prisma.customer.findMany({
        where: { companyId, isActive: true },
        orderBy: { name: "asc" },
        take: 200,
      }),
      prisma.branch.findMany({
        where: { companyId, isActive: true },
        orderBy: { name: "asc" },
      }),
      prisma.warehouse.findMany({
        where: { branch: { companyId }, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
        orderBy: [{ isCentral: "desc" }, { name: "asc" }],
      }),
      prisma.inventoryItem.findMany({
        where: { companyId, status: "ACTIVE" },
        include: { productVariant: { include: { product: true } } },
        orderBy: { id: "asc" },
        take: 200,
      }),
      prisma.salesType.findMany({
        where: { companyId, isActive: true },
        orderBy: { code: "asc" },
      }),
      prisma.salesChannel.findMany({
        where: { companyId },
        orderBy: { code: "asc" },
      }),
    ]);

  return {
    customers: customers.map((c) => ({
      id: c.id.toString(),
      name: c.name,
      code: c.customerCode,
    })),
    branches: branches.map((b) => ({
      id: b.id.toString(),
      name: b.name,
    })),
    warehouses: warehouses.map((w) => ({
      id: w.id.toString(),
      name: w.name,
      isCentral: w.isCentral,
    })),
    items: items.map((item) => ({
      id: item.id.toString(),
      name: item.productVariant?.product?.name || item.inventoryCode,
      sku: item.productVariant?.sku || item.inventoryCode,
      defaultPrice: "0.00",
    })),
    salesTypes: salesTypes.map((st) => ({
      id: st.id.toString(),
      code: st.code,
      name: st.name,
    })),
    salesChannels: salesChannels.map((sc) => ({
      id: sc.id,
      code: sc.code,
      name: sc.name,
    })),
  };
});

export const createSalesInvoiceServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateSalesInvoiceRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
    return await salesInvoiceService.createAndPostSalesInvoice(
      {
        ...data,
        companyId: data.companyId || ctx.companyId,
      },
      ctx.employeeId,
    );
  });

export const getSalesInvoiceByIdServerFn = createServerFn({ method: "GET" })
  .validator((data: unknown) => z.object({ invoiceId: z.string() }).parse(data))
  .handler(async ({ data }) => {
    await getSalesActorContext();
    return await salesInvoiceService.getSalesInvoiceById(data.invoiceId);
  });

export const listSalesInvoicesServerFn = createServerFn({ method: "GET" })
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
      .parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext();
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
