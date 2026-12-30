/**
 * Sales Orders, Split Warehouse Fulfillment & Invoicing Server Functions
 * Feature: 010-transactions-management (US2: T025)
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from "@/modules/warehouse/utils/warehouse-filters";
import { AuthGuardError, requireAuthenticatedContext } from "@/modules/auth/services/request-guard.server";
import { authorizeOperation } from "@/modules/rbac/services/operation-authorizer.server";
import { salesOrderService } from "../services/sales-order.service";
import { salesCancellationService } from "../services/sales-cancellation.service";
import { salesFulfillmentService } from "../services/sales-fulfillment.service";
import { salesInvoiceService } from "../services/sales-invoice.service";
import { salesPolicyService } from "../services/sales-policy.service";
import { salesApprovalService } from "../services/sales-approval.service";
import {
  salesStockAvailabilityService,
  isProductStockTracked,
} from "../services/sales-stock-availability.service";
import { PricingResolutionService } from "@/modules/pricing/services/pricing-resolution.service";
import {
  CreateSalesOrderRequestSchema,
  UpdateSalesOrderRequestSchema,
  ConfirmSalesOrderRequestSchema,
  FulfillSalesOrderRequestSchema,
  CreateSalesInvoiceRequestSchema,
  SalesOrderApprovalDecisionSchema,
  CheckSalesOrderStockRequestSchema,
  ResolveSalesOrderLinePriceRequestSchema,
} from "../schemas/sales.schema";

async function getSalesActorContext(
  requiredPermission: string | string[],
  isMutation = false,
): Promise<{
  companyId: string;
  employeeId: string;
  authUserId: string;
}> {
  const ctx = await requireAuthenticatedContext({
    requiredPermission,
    isMutation,
  });
  return {
    companyId: ctx.companyId.toString(),
    employeeId: ctx.employeeId.toString(),
    authUserId: ctx.authUserId,
  };
}

async function assertSalesOrderOwnedByCompany(
  salesOrderId: string,
  companyId: string,
): Promise<void> {
  const found = await prisma.salesOrder.findFirst({
    where: { id: BigInt(salesOrderId), companyId: BigInt(companyId) },
    select: { id: true },
  });
  if (!found) {
    throw new AuthGuardError(
      "FORBIDDEN: Sales order not found in your company.",
      403,
      "FORBIDDEN",
    );
  }
}

export const createSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext("sales.orders.create", true);
    return await salesOrderService.createSalesOrder(
      {
        ...data,
        companyId: ctx.companyId,
      },
      ctx.employeeId,
    );
  });

export const confirmSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => ConfirmSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext("sales.orders.confirm", true);
    await assertSalesOrderOwnedByCompany(data.salesOrderId, ctx.companyId);

    let bypassApproval = false;
    if (data.bypassApproval) {
      const canBypass = await authorizeOperation({
        requiredPermission: "sales.orders.approve",
        employeeId: ctx.employeeId,
        authUserId: ctx.authUserId,
        throwOnDenied: false,
      });
      if (!canBypass.allowed) {
        throw new AuthGuardError(
          "FORBIDDEN: Manager approval permission (sales.orders.approve) is required to bypass approval.",
          403,
          "FORBIDDEN",
        );
      }
      bypassApproval = true;
    }

    return await salesOrderService.confirmSalesOrder(
      { ...data, bypassApproval },
      ctx.employeeId,
    );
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
    const ctx = await getSalesActorContext("sales.orders.cancel", true);
    await assertSalesOrderOwnedByCompany(data.salesOrderId, ctx.companyId);

    let bypassApproval = false;
    if (data.bypassApproval) {
      const canBypass = await authorizeOperation({
        requiredPermission: "sales.orders.approve",
        employeeId: ctx.employeeId,
        authUserId: ctx.authUserId,
        throwOnDenied: false,
      });
      if (!canBypass.allowed) {
        throw new AuthGuardError(
          "FORBIDDEN: Manager approval permission (sales.orders.approve) is required to bypass cancellation approval.",
          403,
          "FORBIDDEN",
        );
      }
      bypassApproval = true;
    }

    return await salesCancellationService.cancelSalesOrder(
      {
        salesOrderId: data.salesOrderId,
        reason: data.reason,
        bypassApproval,
      },
      ctx.employeeId,
    );
  });

export const fulfillSalesOrderServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => FulfillSalesOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext(
      ["sales.order.fulfill", "sales.fulfillment.create"],
      true,
    );
    await assertSalesOrderOwnedByCompany(data.salesOrderId, ctx.companyId);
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
    const ctx = await getSalesActorContext("sales.orders.view");
    await assertSalesOrderOwnedByCompany(data.salesOrderId, ctx.companyId);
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
    const ctx = await getSalesActorContext("sales.orders.view");
    return await salesOrderService.listSalesOrders({
      companyId: ctx.companyId,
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
    const ctx = await getSalesActorContext("sales.orders.update", true);
    await assertSalesOrderOwnedByCompany(data.salesOrderId, ctx.companyId);
    return await salesOrderService.updateDraftOrder(data, ctx.employeeId);
  });

export const submitOrderForApprovalServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({ salesOrderId: z.string(), reason: z.string().optional() })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext(
      ["sales.orders.update", "sales.orders.confirm"],
      true,
    );
    await assertSalesOrderOwnedByCompany(data.salesOrderId, ctx.companyId);
    return await salesOrderService.submitForApproval(data, ctx.employeeId);
  });

export const decideSalesApprovalServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => SalesOrderApprovalDecisionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext("sales.orders.approve", true);
    if (!ctx.employeeId || ctx.employeeId === "0") {
      throw new AuthGuardError(
        "Active employee context required to decide sales approvals.",
        403,
        "FORBIDDEN",
      );
    }
    const approval = await prisma.salesOrderApproval.findFirst({
      where: { id: BigInt(data.approvalId), companyId: BigInt(ctx.companyId) },
      select: { id: true },
    });
    if (!approval) {
      throw new AuthGuardError(
        "FORBIDDEN: Sales approval not found in your company.",
        403,
        "FORBIDDEN",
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
  const ctx = await getSalesActorContext(["sales.orders.approve", "sales.orders.view"]);
  return await salesApprovalService.listPendingApprovals(ctx.companyId);
});

export const listSalesTypesServerFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const ctx = await getSalesActorContext(["sales.orders.view", "sales.orders.create"]);
    return await salesPolicyService.listSalesTypes(ctx.companyId);
  },
);

export const listSalesPoliciesServerFn = createServerFn({
  method: "GET",
}).handler(async () => {
  const ctx = await getSalesActorContext(["sales.orders.view", "sales.settings.view"]);
  return await salesPolicyService.listPolicies(ctx.companyId);
});

export const getSalesOrderFormOptionsServerFn = createServerFn({
  method: "GET",
}).handler(async () => {
  const ctx = await getSalesActorContext(["sales.orders.create", "sales.orders.view"]);
  const companyId = BigInt(ctx.companyId);
  const now = new Date();

  const taxRateInclude = {
    taxRates: {
      where: {
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      orderBy: { effectiveFrom: "desc" as const },
      take: 1,
    },
  };

  const [
    customers,
    branches,
    warehouses,
    items,
    salesTypes,
    salesChannels,
    company,
    fallbackCurrency,
    effectivePolicy,
  ] = await Promise.all([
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
      include: {
        branch: { select: { id: true, name: true } },
        serviceBranches: {
          where: { isActive: true, approvalStatus: "APPROVED" },
          select: { branchId: true },
        },
      },
      orderBy: [{ isCentral: "desc" }, { name: "asc" }],
    }),
    prisma.inventoryItem.findMany({
      where: { companyId, status: "ACTIVE" },
      include: {
        stockUom: true,
        productVariant: {
          include: {
            tax: { include: taxRateInclude },
            product: {
              include: {
                defaultTax: { include: taxRateInclude },
              },
            },
          },
        },
      },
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
    prisma.company.findUnique({
      where: { id: companyId },
      include: { defaultCurrency: true },
    }),
    prisma.currency.findFirst({
      where: { isActive: true },
      orderBy: { id: "asc" },
    }),
    salesPolicyService.resolveEffectivePolicy({ companyId }),
  ]);

  const resolvedCurrency = company?.defaultCurrency ?? fallbackCurrency;

  return {
    customers: customers.map((c) => ({
      id: c.id.toString(),
      name: c.name,
      code: c.customerCode,
    })),
    branches: branches.map((b) => ({
      id: b.id.toString(),
      name: b.name,
      code: b.branchCode,
    })),
    warehouses: warehouses.map((w) => ({
      id: w.id.toString(),
      name: w.name,
      code: w.warehouseCode,
      branchId: w.branchId.toString(),
      branchName: w.branch.name,
      isCentral: w.isCentral,
      allowNegativeStock: w.allowNegativeStock,
      servicedBranchIds: w.serviceBranches.map((sb) => sb.branchId.toString()),
    })),
    items: items.map((item) => {
      const variant = item.productVariant;
      const product = variant?.product;
      const productType = product?.productType ?? "STOCKABLE";
      const rawTaxRate =
        variant?.tax?.taxRates?.[0]?.rate ?? product?.defaultTax?.taxRates?.[0]?.rate ?? null;
      const defaultTaxRate = rawTaxRate !== null ? Number(rawTaxRate).toFixed(2) : "0.00";
      const displayName =
        product && variant && variant.variantName !== "Default Variant"
          ? `${product.name} — ${variant.variantName}`
          : product?.name || item.inventoryCode;

      return {
        id: item.id.toString(),
        productId: variant?.productId?.toString() ?? "",
        variantId: item.productVariantId.toString(),
        name: displayName,
        variantName: variant?.variantName ?? "",
        sku: variant?.sku || item.inventoryCode,
        uomId: item.stockUomId.toString(),
        uomCode: item.stockUom?.code || "UNIT",
        productType,
        isStockTracked: isProductStockTracked(productType),
        defaultPrice: "0.00",
        defaultTaxRate,
      };
    }),
    currency: {
      id: resolvedCurrency?.id ?? 1,
      code: resolvedCurrency?.code ?? "EGP",
      symbol: resolvedCurrency?.symbol ?? resolvedCurrency?.code ?? "$",
      decimalPlaces: resolvedCurrency?.decimalPlaces ?? 2,
    },
    policy: {
      allowBackorders: effectivePolicy.allowBackorders,
      insufficientStockPolicy: effectivePolicy.insufficientStockPolicy,
      requiresManagerApprovalForDiscount: effectivePolicy.requiresManagerApprovalForDiscount,
      maxUnapprovedDiscountPercent: effectivePolicy.maxUnapprovedDiscountPercent,
    },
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

export const getSalesOrderStockAvailabilityServerFn = createServerFn({
  method: "GET",
})
  .validator((data: unknown) => CheckSalesOrderStockRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext(["sales.orders.create", "sales.orders.view"]);
    return await salesStockAvailabilityService.getItemStockByWarehouses({
      companyId: ctx.companyId,
      inventoryItemIds: data.inventoryItemIds,
      warehouseIds: data.warehouseIds,
      salesChannelId: data.salesChannelId ?? null,
      salesTypeId: data.salesTypeId ?? null,
      salesTypeCode: data.salesTypeCode ?? null,
    });
  });

export interface ResolvedSalesOrderLinePriceDTO {
  status: string;
  unitPrice: string | null;
  basePrice: string | null;
  priceListId: string | null;
  priceListVersionId: string | null;
  priceListCode: string | null;
  priceListName: string | null;
  priceSource: string | null;
  pricingSnapshot: Record<string, string | number | boolean | null> | null;
}

export const resolveSalesOrderLinePriceServerFn = createServerFn({
  method: "POST",
})
  .validator((data: unknown) => ResolveSalesOrderLinePriceRequestSchema.parse(data))
  .handler(async ({ data }): Promise<ResolvedSalesOrderLinePriceDTO> => {
    const ctx = await getSalesActorContext(["sales.orders.create", "sales.pricing.resolve"]);
    const invItem = await prisma.inventoryItem.findFirst({
      where: {
        id: BigInt(data.inventoryItemId),
        companyId: BigInt(ctx.companyId),
      },
      include: {
        productVariant: { select: { id: true, productId: true } },
      },
    });

    const emptyResult: ResolvedSalesOrderLinePriceDTO = {
      status: "MISSING_PRICE",
      unitPrice: null,
      basePrice: null,
      priceListId: null,
      priceListVersionId: null,
      priceListCode: null,
      priceListName: null,
      priceSource: null,
      pricingSnapshot: null,
    };

    if (!invItem?.productVariant?.productId) {
      return emptyResult;
    }

    try {
      const priceRes = await PricingResolutionService.resolvePrice({
        companyId: ctx.companyId,
        productId: invItem.productVariant.productId.toString(),
        variantId: invItem.productVariantId.toString(),
        unitOfMeasureId: invItem.stockUomId.toString(),
        quantity: data.quantity,
        customerId: data.customerId || undefined,
        branchId: data.branchId || undefined,
        salesChannelId: data.salesChannelId ?? undefined,
      });

      if (priceRes.status === "RESOLVED" || priceRes.finalUnitPrice) {
        return {
          status: priceRes.status,
          unitPrice: priceRes.finalUnitPrice,
          basePrice: priceRes.baseUnitPrice,
          priceListId: priceRes.priceListId ?? null,
          priceListVersionId: priceRes.versionId ?? null,
          priceListCode: priceRes.priceListCode ?? null,
          priceListName: priceRes.priceListName ?? null,
          priceSource: priceRes.priceSource ?? null,
          pricingSnapshot: {
            priceListId: priceRes.priceListId ?? null,
            priceListCode: priceRes.priceListCode ?? null,
            priceListName: priceRes.priceListName ?? null,
            versionId: priceRes.versionId ?? null,
            baseUnitPrice: priceRes.baseUnitPrice ?? null,
            finalUnitPrice: priceRes.finalUnitPrice ?? null,
            currencyCode: priceRes.currencyCode ?? null,
            priceSource: priceRes.priceSource ?? null,
            appliedScope: priceRes.appliedScope ?? null,
            pricingTimestamp: priceRes.pricingTimestamp ?? null,
          },
        };
      }
    } catch {
      // Fallback cleanly when company pricing settings or price lists are not configured
    }

    return emptyResult;
  });

export const createSalesInvoiceServerFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateSalesInvoiceRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext("sales.invoices.create", true);
    return await salesInvoiceService.createAndPostSalesInvoice(
      {
        ...data,
        companyId: ctx.companyId,
      },
      ctx.employeeId,
    );
  });

export const getSalesInvoiceByIdServerFn = createServerFn({ method: "GET" })
  .validator((data: unknown) => z.object({ invoiceId: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getSalesActorContext("sales.invoices.view");
    const owned = await prisma.salesInvoice.findFirst({
      where: { id: BigInt(data.invoiceId), companyId: BigInt(ctx.companyId) },
      select: { id: true },
    });
    if (!owned) {
      throw new AuthGuardError(
        "FORBIDDEN: Sales invoice not found in your company.",
        403,
        "FORBIDDEN",
      );
    }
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
    const ctx = await getSalesActorContext("sales.invoices.view");
    return await salesInvoiceService.listSalesInvoices({
      companyId: ctx.companyId,
      branchId: data?.branchId,
      customerId: data?.customerId,
      status: data?.status,
      paymentStatus: data?.paymentStatus,
      search: data?.search,
      page: data?.page,
      pageSize: data?.pageSize,
    });
  });
