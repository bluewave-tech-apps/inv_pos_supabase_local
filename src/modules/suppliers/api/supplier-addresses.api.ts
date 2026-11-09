/**
 * Supplier Addresses Server Functions & API
 * Feature: 009-supplier-management (US2: T027)
 * @module modules/suppliers/api/supplier-addresses.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { SupplierAddressService } from '../services/supplier-address.service';
import {
  CreateSupplierAddressRequestSchema,
  UpdateSupplierAddressRequestSchema,
} from '../schemas/supplier-address.schema';

const getAddressService = () => new SupplierAddressService();

/**
 * Create a new supplier address
 */
export const createSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierAddressRequestSchema.parse(data))
  .handler(async ({ data }) => {
    return await getAddressService().createAddress(data);
  });

/**
 * Update an existing address
 */
export const updateSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdateSupplierAddressRequestSchema.parse(data))
  .handler(async ({ data }) => {
    return await getAddressService().updateAddress(data);
  });

/**
 * List all addresses for a supplier
 */
export const listSupplierAddressesServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    return await getAddressService().listAddresses(supplierId);
  });

/**
 * Delete an address
 */
export const deleteSupplierAddressServerFn = createServerFn({ method: 'POST' })
  .validator((id: unknown) => z.string().min(1).parse(id))
  .handler(async ({ data: id }) => {
    await getAddressService().deleteAddress(id);
    return { success: true };
  });

