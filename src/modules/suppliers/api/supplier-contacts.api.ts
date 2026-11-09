/**
 * Supplier Contacts Server Functions & API
 * Feature: 009-supplier-management (US2: T027)
 * @module modules/suppliers/api/supplier-contacts.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { SupplierContactService } from '../services/supplier-contact.service';
import {
  CreateSupplierContactRequestSchema,
  UpdateSupplierContactRequestSchema,
} from '../schemas/supplier-contact.schema';

const getContactService = () => new SupplierContactService();

/**
 * Create a new supplier contact
 */
export const createSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierContactRequestSchema.parse(data))
  .handler(async ({ data }) => {
    return await getContactService().createContact(data);
  });

/**
 * Update a supplier contact
 */
export const updateSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierContactRequestSchema.parse(data))
  .handler(async ({ data }) => {
    return await getContactService().updateContact(data);
  });

/**
 * List contacts for a supplier
 */
export const listSupplierContactsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    return await getContactService().listContacts(supplierId);
  });

/**
 * Delete a supplier contact
 */
export const deleteSupplierContactServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    await getContactService().deleteContact(id);
    return { success: true };
  });

