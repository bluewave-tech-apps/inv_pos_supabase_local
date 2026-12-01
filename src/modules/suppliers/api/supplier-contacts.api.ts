/**
 * Supplier Contacts Server Functions & API
 * Feature: 009-supplier-management (US2: T027)
 * @module modules/suppliers/api/supplier-contacts.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { SupplierContactService } from '../services/supplier-contact.service';
import {
  CreateSupplierContactRequestSchema,
  UpdateSupplierContactRequestSchema,
} from '../schemas/supplier-contact.schema';

const getContactService = () => new SupplierContactService();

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
 * Create a new supplier contact
 */
export const createSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierContactRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.contact.manage' });
    await assertSupplierCompany(data.supplierId, ctx.companyId);
    return await getContactService().createContact(data);
  });

/**
 * Update a supplier contact
 */
export const updateSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierContactRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.contact.manage' });
    const existing = await prisma.supplierContact.findFirst({
      where: { id: BigInt(data.id), supplier: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Supplier contact not found in your company');
    }
    return await getContactService().updateContact(data);
  });

/**
 * List contacts for a supplier
 */
export const listSupplierContactsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.supplier.view' });
    await assertSupplierCompany(supplierId, ctx.companyId);
    return await getContactService().listContacts(supplierId);
  });

/**
 * Delete a supplier contact
 */
export const deleteSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: 'suppliers.contact.manage' });
    const existing = await prisma.supplierContact.findFirst({
      where: { id: BigInt(id), supplier: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Supplier contact not found in your company');
    }
    await getContactService().deleteContact(id);
    return { success: true };
  });

