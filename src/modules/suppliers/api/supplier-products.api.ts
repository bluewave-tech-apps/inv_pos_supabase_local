/**
 * Supplier Product Catalog Server Functions & API
 * Feature: 009-supplier-management (US4: T041)
 * @module modules/suppliers/api/supplier-products.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { prisma } from '@/lib/db/prisma';
import { SupplierProductService } from '../services/supplier-product.service';
import {
  CreateSupplierProductSchema,
  UpdateSupplierProductSchema,
} from '../schemas/supplier-product.schema';

const getProductService = () => new SupplierProductService();

/**
 * Link catalog product to supplier
 */
export const linkSupplierProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierProductSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.product.manage', {
      isMutation: true,
    });
    return await getProductService().linkProduct(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * Update supplier product mapping
 */
export const updateSupplierProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierProductSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.product.manage', {
      isMutation: true,
    });
    return await getProductService().updateProductMapping(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * List products linked to a supplier
 */
export const listSupplierProductsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.product.manage',
    ]);
    return await getProductService().listSupplierProducts(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * Delete a supplier-product mapping
 */
export const deleteSupplierProductServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z.object({ id: z.string().min(1), supplierId: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.product.manage', {
      isMutation: true,
    });
    await getProductService().deleteProductMapping(
      parseBigIntId(data.id, 'mappingId'),
      parseBigIntId(data.supplierId, 'supplierId'),
      {
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
      }
    );
    return { success: true };
  });

/**
 * Search central catalog products for the Link Product dialog
 */
export const searchCatalogProductsServerFn = createServerFn({ method: 'GET' })
  .validator((query: unknown) => z.string().optional().parse(query))
  .handler(async ({ data: query }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.product.manage',
    ]);
    const products = await prisma.product.findMany({
      where: {
        companyId: ctx.companyId,
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: 'insensitive' } },
                { productCode: { contains: query, mode: 'insensitive' } },
                { primarySku: { contains: query, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        baseUom: true,
        variants: true,
      },
      take: 20,
    });

    return products.map((p) => ({
      id: p.id.toString(),
      productCode: p.productCode,
      name: p.name,
      primarySku: p.primarySku,
      baseUomId: p.baseUomId.toString(),
      baseUomName: p.baseUom.name,
      variants: p.variants.map((v) => ({
        id: v.id.toString(),
        variantCode: v.variantCode,
        variantName: v.variantName,
        sku: v.sku,
      })),
    }));
  });

/**
 * List available Units of Measure for selection
 */
export const listUnitOfMeasuresServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.product.manage',
    ]);
    const uoms = await prisma.unitOfMeasure.findMany({
      where: { isActive: true },
      include: { category: true },
      orderBy: { name: 'asc' },
    });

    return uoms.map((u) => ({
      id: u.id.toString(),
      code: u.code,
      name: u.name,
      symbol: u.symbol,
      categoryName: u.category.name,
      isBaseUnit: u.isBaseUnit,
      factorToBase: u.factorToBase.toString(),
    }));
  });

