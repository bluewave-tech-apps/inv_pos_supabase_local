/**
 * Supplier Master Server Functions & API
 * Feature: 009-supplier-management (US1: T015)
 * @module modules/suppliers/api/suppliers.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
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
    const employeeId = ctx.employeeId ? ctx.employeeId.toString() : '1';
    return await getSupplierService().transitionStatus(data, employeeId);
  });

/**
 * Get supplier details by ID
 */
export const getSupplierServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    return await getSupplierService().getSupplierById(id);
  });

/**
 * List suppliers with filtering and pagination
 */
export const listSuppliersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => SupplierFilterSchema.parse(data || {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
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
    return await getSupplierService().getStatusHistory(supplierId);
  });

/**
 * List supplier categories
 */
export const listSupplierCategoriesServerFn = createServerFn({ method: 'GET' })
  .validator((search: unknown) => (typeof search === 'string' ? search : undefined))
  .handler(async ({ data: search }) => {
    const ctx = await getTenantContext();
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
    const ctx = await getTenantContext();
    return await getCategoryService().createCategory({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

