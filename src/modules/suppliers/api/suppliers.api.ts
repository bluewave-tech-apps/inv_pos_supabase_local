/**
 * Supplier Master Server Functions & API
 * Feature: 009-supplier-management (US1: T015)
 * @module modules/suppliers/api/suppliers.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierService } from '../services/supplier.service';
import { SupplierCategoryService } from '../services/supplier-category.service';
import {
  CreateSupplierRequestSchema,
  UpdateSupplierRequestSchema,
  TransitionSupplierStatusRequestSchema,
  SupplierFilterSchema,
  CreateSupplierCategoryRequestSchema,
} from '../schemas/supplier.schema';

const getSupplierService = () => new SupplierService();
const getCategoryService = () => new SupplierCategoryService();

export function resolveTransitionStatusPermission(toStatus: string): string {
  if (toStatus === 'ACTIVE') {
    return 'suppliers.supplier.approve';
  }
  if (toStatus === 'SUSPENDED' || toStatus === 'BLOCKED') {
    return 'suppliers.supplier.suspend';
  }
  return 'suppliers.supplier.edit';
}

/**
 * Create a new supplier in DRAFT status
 */
export const createSupplierServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.supplier.create', {
      isMutation: true,
    });
    return await getSupplierService().createSupplier(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    );
  });

/**
 * Update supplier details
 */
export const updateSupplierServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.supplier.edit', {
      isMutation: true,
    });
    return await getSupplierService().updateSupplier(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId.toString()
    );
  });

/**
 * Transition supplier lifecycle status
 */
export const transitionSupplierStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TransitionSupplierStatusRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const requiredPerm = resolveTransitionStatusPermission(data.toStatus);
    const ctx = await requireAuthorizedSupplierContext(requiredPerm, {
      isMutation: true,
    });
    return await getSupplierService().transitionStatus(
      data,
      ctx.employeeId.toString(),
      ctx.companyId.toString()
    );
  });

/**
 * Get supplier details by ID
 */
export const getSupplierServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.supplier.view');
    const supplierId = parseBigIntId(id, 'supplierId').toString();
    return await getSupplierService().getSupplierById(supplierId, ctx.companyId.toString());
  });

/**
 * List suppliers with filtering and pagination
 */
export const listSuppliersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => SupplierFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.supplier.view');
    return await getSupplierService().listSuppliers({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

/**
 * Get status transition history
 */
export const getSupplierStatusHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.supplier.view');
    const safeId = parseBigIntId(supplierId, 'supplierId').toString();
    const supplier = await getSupplierService().getSupplierById(safeId, ctx.companyId.toString());
    if (!supplier) {
      throw new Error('Supplier not found in your company');
    }
    return await getSupplierService().getStatusHistory(safeId, ctx.companyId.toString());
  });

/**
 * List supplier categories
 */
export const listSupplierCategoriesServerFn = createServerFn({ method: 'GET' })
  .validator((search: unknown) => (typeof search === 'string' ? search : undefined))
  .handler(async ({ data: search }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.category.manage',
    ]);
    return await getCategoryService().listCategories({
      companyId: ctx.companyId.toString(),
      search,
    });
  });

/**
 * Create a new supplier category
 */
export const createSupplierCategoryServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierCategoryRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.category.manage', {
      isMutation: true,
    });
    return await getCategoryService().createCategory({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

