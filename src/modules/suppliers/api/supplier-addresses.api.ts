/**
 * Supplier Addresses Server Functions & API
 * Feature: 009-supplier-management (US2: T027)
 * @module modules/suppliers/api/supplier-addresses.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierAddressService } from '../services/supplier-address.service';
import {
  CreateSupplierAddressRequestSchema,
  UpdateSupplierAddressRequestSchema,
} from '../schemas/supplier-address.schema';

const getAddressService = () => new SupplierAddressService();

async function assertSupplierCompany(supplierId: string, companyId: bigint) {
  const supplier = await prisma.supplier.findFirst({
    where: { id: parseBigIntId(supplierId, 'supplierId'), companyId },
    select: { id: true },
  });
  if (!supplier) {
    throw new Error('FORBIDDEN: Supplier not found in your company');
  }
}

/**
 * List active countries for supplier address forms
 */
export const listCountriesServerFn = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAuthorizedSupplierContext([
    'suppliers.supplier.view',
    'suppliers.address.manage',
  ]);
  return await prisma.country.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      iso2: true,
      name: true,
    },
  });
});

/**
 * Create a new supplier address
 */
export const createSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierAddressRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.address.manage', {
      isMutation: true,
    });
    await assertSupplierCompany(data.supplierId, ctx.companyId);
    return await getAddressService().createAddress(data);
  });

/**
 * Update an existing address
 */
export const updateSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierAddressRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.address.manage', {
      isMutation: true,
    });
    const existing = await prisma.supplierAddress.findFirst({
      where: {
        id: parseBigIntId(data.id, 'addressId'),
        supplier: { companyId: ctx.companyId },
      },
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
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.address.manage',
    ]);
    const safeId = parseBigIntId(supplierId, 'supplierId').toString();
    await assertSupplierCompany(safeId, ctx.companyId);
    return await getAddressService().listAddresses(safeId);
  });

/**
 * Delete an address
 */
export const deleteSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.address.manage', {
      isMutation: true,
    });
    const safeId = parseBigIntId(id, 'addressId');
    const existing = await prisma.supplierAddress.findFirst({
      where: { id: safeId, supplier: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Supplier address not found in your company');
    }
    await getAddressService().deleteAddress(safeId.toString());
    return { success: true };
  });

