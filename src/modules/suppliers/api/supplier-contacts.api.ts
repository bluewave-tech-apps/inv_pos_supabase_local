/**
 * Supplier Contacts Server Functions & API
 * Feature: 009-supplier-management (US2: T027)
 * @module modules/suppliers/api/supplier-contacts.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierContactService } from '../services/supplier-contact.service';
import {
  CreateSupplierContactRequestSchema,
  UpdateSupplierContactRequestSchema,
} from '../schemas/supplier-contact.schema';

const getContactService = () => new SupplierContactService();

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
 * Create a new supplier contact
 */
export const createSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierContactRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.contact.manage', {
      isMutation: true,
    });
    await assertSupplierCompany(data.supplierId, ctx.companyId);
    return await getContactService().createContact(data);
  });

/**
 * Update a supplier contact
 */
export const updateSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierContactRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.contact.manage', {
      isMutation: true,
    });
    const existing = await prisma.supplierContact.findFirst({
      where: {
        id: parseBigIntId(data.id, 'contactId'),
        supplier: { companyId: ctx.companyId },
      },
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
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'suppliers.contact.manage',
    ]);
    const safeId = parseBigIntId(supplierId, 'supplierId').toString();
    await assertSupplierCompany(safeId, ctx.companyId);
    return await getContactService().listContacts(safeId);
  });

/**
 * Delete a supplier contact
 */
export const deleteSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.contact.manage', {
      isMutation: true,
    });
    const safeId = parseBigIntId(id, 'contactId');
    const existing = await prisma.supplierContact.findFirst({
      where: { id: safeId, supplier: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!existing) {
      throw new Error('FORBIDDEN: Supplier contact not found in your company');
    }
    await getContactService().deleteContact(safeId.toString());
    return { success: true };
  });

