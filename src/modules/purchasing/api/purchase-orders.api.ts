/**
 * Purchase Orders Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/purchase-orders.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { VIRTUAL_TRANSIT_WAREHOUSE_CODE } from '@/modules/transfers/services/transfer-settings.service';
import { PurchaseOrderService } from '../services/purchase-order.service';
import {
  CreatePurchaseOrderServerInputSchema,
  UpdateDraftPurchaseOrderServerInputSchema,
  PurchaseOrderFilterSchema,
  SubmitPurchaseOrderRequestSchema,
  ApprovePurchaseOrderRequestSchema,
  RejectPurchaseOrderRequestSchema,
  ReturnPurchaseOrderRequestSchema,
  RevisePurchaseOrderRequestSchema,
  ClosePurchaseOrderRequestSchema,
  ReassignPurchaseOrderWarehouseSchema,
} from '../schemas/purchase-order.schema';

const getPoService = () => new PurchaseOrderService();

/**
 * Create a new draft Purchase Order
 */
export const createPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePurchaseOrderServerInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().createPurchaseOrder(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Update an existing DRAFT Purchase Order (header and lines)
 */
export const updateDraftPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateDraftPurchaseOrderServerInputSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.order.edit', 'purchasing.order.create'],
    });
    return await getPoService().updateDraftPurchaseOrder(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    );
  });

/**
 * Get single Purchase Order by ID
 */
export const getPurchaseOrderServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.order.view', 'purchasing.orders.view'],
    });
    return await getPoService().getPurchaseOrderById(id, ctx.companyId.toString());
  });

/**
 * List Purchase Orders with filtering and pagination
 */
export const listPurchaseOrdersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => PurchaseOrderFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().listPurchaseOrders({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

/**
 * Submit Purchase Order for Approval (US2)
 */
export const submitPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SubmitPurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.order.create', 'purchasing.order.edit'],
    });
    return await getPoService().submitPurchaseOrder(
      data.purchaseOrderId,
      data.comments,
      ctx.employeeId.toString(),
      ctx.companyId.toString()
    );
  });

/**
 * Approve Purchase Order (US2)
 */
export const approvePurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ApprovePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.order.approve', 'purchasing.orders.approve'],
    });
    return await getPoService().approvePurchaseOrder(
      data.purchaseOrderId,
      data.comments,
      ctx.employeeId.toString(),
      ctx.companyId.toString()
    );
  });

/**
 * Reject Purchase Order (US2)
 */
export const rejectPurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RejectPurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.order.approve', 'purchasing.orders.approve'],
    });
    return await getPoService().rejectPurchaseOrder(
      data.purchaseOrderId,
      data.rejectionReason,
      ctx.employeeId.toString(),
      ctx.companyId.toString()
    );
  });

/**
 * Return Purchase Order for Correction (US2)
 */
export const returnPurchaseOrderForCorrectionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReturnPurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.order.approve', 'purchasing.orders.approve'],
    });
    return await getPoService().returnForCorrection(
      data.purchaseOrderId,
      data.comments,
      ctx.employeeId.toString(),
      ctx.companyId.toString()
    );
  });

/**
 * Revise approved Purchase Order (US9)
 */
export const revisePurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RevisePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().revisePurchaseOrder(
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Get Purchase Order revisions history (US9)
 */
export const getPurchaseOrderRevisionsServerFn = createServerFn({ method: 'GET' })
  .validator((poId: unknown) => z.string().min(1).parse(poId))
  .handler(async ({ data: poId }) => {
    return await getPoService().getPurchaseOrderRevisions(poId);
  });

/**
 * Close Purchase Order
 */
export const closePurchaseOrderServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ClosePurchaseOrderRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().closePurchaseOrder(
      data.purchaseOrderId,
      data.closureReason,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Reassign a Purchase Order's warehouse (e.g. moving off Virtual Transit Warehouse)
 */
export const reassignPurchaseOrderWarehouseServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ReassignPurchaseOrderWarehouseSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getPoService().reassignPurchaseOrderWarehouse(ctx.companyId, data);
  });

/**
 * Lookup active branches for PO Header selection
 */
export const listPurchasingBranchesServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await getTenantContext();
    const branches = await prisma.branch.findMany({
      where: { companyId: ctx.companyId, isActive: true },
      include: { branchType: true },
      orderBy: { name: 'asc' },
    });
    return branches.map((b) => ({
      id: b.id.toString(),
      branchCode: b.branchCode,
      name: b.name,
      branchTypeName: b.branchType?.name ?? 'Branch',
      email: b.email,
      phone: b.phone,
    }));
  });

/**
 * Lookup active physical warehouses scoped to a specific branch for PO Header
 * (Explicitly excludes Virtual Transit Warehouses reserved for inter-warehouse transfers)
 */
export const listPurchasingWarehousesServerFn = createServerFn({ method: 'GET' })
  .validator((branchId: unknown) => (typeof branchId === 'string' && branchId ? branchId : undefined))
  .handler(async ({ data: branchId }) => {
    if (!branchId) return [];
    const warehouses = await prisma.warehouse.findMany({
      where: {
        branchId: BigInt(branchId),
        deletedAt: null,
        warehouseStatus: { isActive: true, code: { not: 'DELETED' } },
        warehouseCode: { not: VIRTUAL_TRANSIT_WAREHOUSE_CODE },
        transitWarehouseSettings: { none: {} },
      },
      include: {
        warehouseType: true,
        warehouseStatus: true,
      },
      orderBy: { name: 'asc' },
    });
    return warehouses.map((w) => ({
      id: w.id.toString(),
      warehouseCode: w.warehouseCode,
      name: w.name,
      warehouseTypeName: w.warehouseType?.name ?? 'Standard',
      warehouseStatusName: w.warehouseStatus?.name ?? 'Active',
      isCentral: w.isCentral,
    }));
  });

/**
 * Lookup active suppliers eligible for commercial procurement
 */
export const listPurchasingSuppliersServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await getTenantContext();
    const suppliers = await prisma.supplier.findMany({
      where: {
        companyId: ctx.companyId,
        isActive: true,
        status: 'ACTIVE',
      },
      orderBy: { name: 'asc' },
    });
    return suppliers.map((s) => ({
      id: s.id.toString(),
      code: s.code,
      name: s.name,
      paymentTerms: s.paymentTerms,
      paymentMode: s.paymentMode,
      taxNumber: s.taxNumber,
      complianceStatus: s.complianceStatus,
      rating: s.rating,
    }));
  });

/**
 * Lookup active products with base UOM and variant summary for PO Line selection
 */
export const listPurchasingProductsServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await getTenantContext();
    const products = await prisma.product.findMany({
      where: {
        companyId: ctx.companyId,
        status: 'ACTIVE',
        deletedAt: null,
      },
      include: {
        category: { select: { name: true } },
        baseUom: { select: { id: true, code: true, name: true } },
        variants: {
          where: { isActive: true, deletedAt: null },
          select: {
            id: true,
            inventoryItems: {
              where: { companyId: ctx.companyId, isArchived: false },
              select: { id: true, inventoryCode: true },
              take: 1,
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return products.map((p) => {
      const standaloneInv =
        !p.hasVariants && p.variants.length === 1 ? p.variants[0].inventoryItems[0] : undefined;
      return {
        id: p.id.toString(),
        productCode: p.productCode,
        name: p.name,
        primarySku: p.primarySku,
        hasVariants: p.hasVariants && p.variants.length > 0,
        variantCount: p.variants.length,
        categoryName: p.category?.name ?? 'General',
        baseUomId: p.baseUom.id.toString(),
        baseUomCode: p.baseUom.code,
        baseUomName: p.baseUom.name,
        inventoryItemId: standaloneInv ? standaloneInv.id.toString() : null,
        inventoryCode: standaloneInv ? standaloneInv.inventoryCode : null,
      };
    });
  });

/**
 * Lookup active variants for a selected product
 */
export const listPurchasingProductVariantsServerFn = createServerFn({ method: 'GET' })
  .validator((productId: unknown) => z.string().min(1).parse(productId))
  .handler(async ({ data: productId }) => {
    const ctx = await getTenantContext();
    const variants = await prisma.productVariant.findMany({
      where: {
        productId: BigInt(productId),
        isActive: true,
        deletedAt: null,
      },
      include: {
        baseUom: { select: { id: true, code: true, name: true } },
        inventoryItems: {
          where: { companyId: ctx.companyId, isArchived: false },
          select: { id: true, inventoryCode: true },
          take: 1,
        },
        attributeValues: {
          include: {
            attribute: { select: { name: true } },
            attributeValue: { select: { value: true } },
          },
        },
      },
      orderBy: { variantName: 'asc' },
    });
    return variants.map((v) => ({
      id: v.id.toString(),
      productId: v.productId.toString(),
      variantCode: v.variantCode,
      variantName: v.variantName,
      sku: v.sku,
      baseUomId: v.baseUom ? v.baseUom.id.toString() : null,
      baseUomCode: v.baseUom?.code ?? null,
      baseUomName: v.baseUom?.name ?? null,
      inventoryItemId: v.inventoryItems[0] ? v.inventoryItems[0].id.toString() : null,
      inventoryCode: v.inventoryItems[0] ? v.inventoryItems[0].inventoryCode : null,
      attributesSummary: v.attributeValues
        .map((av) => `${av.attribute.name}: ${av.attributeValue.value}`)
        .join(', '),
    }));
  });

/**
 * Lookup Product Base UOM, configured ProductUnitConversions, and all active global UOMs
 */
export const lookupProductUomsAndConversionsServerFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) =>
    z
      .object({
        productId: z.string().min(1),
        variantId: z.string().nullable().optional(),
      })
      .parse(input)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const productId = BigInt(data.productId);
    const variantId = data.variantId ? BigInt(data.variantId) : null;

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { baseUom: true },
    });

    const allUoms = await prisma.unitOfMeasure.findMany({
      where: { isActive: true },
      include: { category: true },
      orderBy: [{ isBaseUnit: 'desc' }, { name: 'asc' }],
    });

    const conversions = await prisma.productUnitConversion.findMany({
      where: {
        companyId: ctx.companyId,
        productId,
        ...(variantId ? { variantId } : {}),
        isActive: true,
      },
      include: {
        fromUom: true,
        toUom: true,
      },
    });

    return {
      baseUom: product?.baseUom
        ? {
            id: product.baseUom.id.toString(),
            code: product.baseUom.code,
            name: product.baseUom.name,
          }
        : null,
      conversions: conversions.map((c) => ({
        id: c.id.toString(),
        fromUomId: c.fromUomId.toString(),
        fromUomCode: c.fromUom.code,
        fromUomName: c.fromUom.name,
        toUomId: c.toUomId.toString(),
        toUomCode: c.toUom.code,
        toUomName: c.toUom.name,
        conversionFactor: c.conversionFactor.toString(),
      })),
      allUoms: allUoms.map((u) => ({
        id: u.id.toString(),
        code: u.code,
        name: u.name,
        symbol: u.symbol,
        isBaseUnit: u.isBaseUnit,
        categoryName: u.category?.name ?? 'General',
      })),
    };
  });

