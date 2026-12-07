/**
 * Supplier Addresses Server Functions & API
 * Feature: 009-supplier-management (US2: T027)
 * @module modules/suppliers/api/supplier-addresses.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { SupplierAddressService } from '../services/supplier-address.service';
import {
  CreateSupplierAddressRequestSchema,
  UpdateSupplierAddressRequestSchema,
} from '../schemas/supplier-address.schema';

const getAddressService = () => new SupplierAddressService();

async function assertSupplierCompany(supplierId: string, companyId: bigint) {
  const supplier = await prisma.supplier.findFirst({
    where: { id: BigInt(supplierId), companyId },
    select: { id: true },
  });
  if (!supplier) {
    throw new Error('FORBIDDEN: Supplier not found in your company');
  }
}

/**
 * Create a new supplier address
 */
export const createSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierAddressRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.address.manage' });
    await assertSupplierCompany(data.supplierId, ctx.companyId);
    return await getAddressService().createAddress(data);
  });

/**
 * Update an existing address
 */
export const updateSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierAddressRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.address.manage' });
    const existing = await prisma.supplierAddress.findFirst({
      where: { id: BigInt(data.id), supplier: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Supplier address not found in your company');
    }
    return await getAddressService().updateAddress(data);
  });

/**
 * List all addresses for a supplier
 */
export const listSupplierAddressesServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.supplier.view' });
    await assertSupplierCompany(supplierId, ctx.companyId);
    return await getAddressService().listAddresses(supplierId);
  });

/**
 * Delete an address
 */
export const deleteSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.address.manage' });
    const existing = await prisma.supplierAddress.findFirst({
      where: { id: BigInt(id), supplier: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Supplier address not found in your company');
    }
    await getAddressService().deleteAddress(id);
    return { success: true };
  });

