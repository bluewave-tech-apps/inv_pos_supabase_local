/**
 * Supplier Master Server Functions & API
 * Feature: 009-supplier-management (US1: T015)
 * @module modules/suppliers/api/suppliers.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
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

/**
 * Create a new supplier in DRAFT status
 */
export const createSupplierServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await authorizeOperation({
        requiredPermission: 'suppliers.supplier.create',
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: true,
      });
    }
    return await getSupplierService().createSupplier(
      {
        ...data,
        companyId: ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Update supplier details
 */
export const updateSupplierServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await authorizeOperation({
        requiredPermission: 'suppliers.supplier.edit',
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: true,
      });
    }
    return await getSupplierService().updateSupplier(
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Transition supplier lifecycle status
 */
export const transitionSupplierStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => TransitionSupplierStatusRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      let requiredPerm = 'suppliers.supplier.edit';
      if (data.toStatus === 'ACTIVE') {
        requiredPerm = 'suppliers.supplier.approve';
      } else if (data.toStatus === 'SUSPENDED') {
        requiredPerm = 'suppliers.supplier.suspend';
      }
      await authorizeOperation({
        requiredPermission: requiredPerm,
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: true,
      });
    }
    const employeeId = ctx.employeeId ? ctx.employeeId.toString() : undefined;
    if (!employeeId) {
      throw new Error('FORBIDDEN: Active employee profile is required.');
    }
    return await getSupplierService().transitionStatus(data, employeeId);
  });

/**
 * Get supplier details by ID
 */
export const getSupplierServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await authorizeOperation({
        requiredPermission: 'suppliers.supplier.view',
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: true,
      });
    }
    return await getSupplierService().getSupplierById(id);
  });

/**
 * List suppliers with filtering and pagination
 */
export const listSuppliersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => SupplierFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await authorizeOperation({
        requiredPermission: 'suppliers.supplier.view',
        employeeId: ctx.employeeId.toString(),
        throwOnDenied: true,
      });
    }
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'suppliers.supplier.view',
    });
    const supplier = await getSupplierService().getSupplierById(supplierId);
    if (!supplier || supplier.companyId !== ctx.companyId.toString()) {
      throw new Error('Supplier not found in your company');
    }
    return await getSupplierService().getStatusHistory(supplierId);
  });

/**
 * List supplier categories
 */
export const listSupplierCategoriesServerFn = createServerFn({ method: 'GET' })
  .validator((search: unknown) => (typeof search === 'string' ? search : undefined))
  .handler(async ({ data: search }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['suppliers.supplier.view', 'suppliers.category.manage'],
    });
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
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'suppliers.category.manage',
      isMutation: true,
    });
    return await getCategoryService().createCategory({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

