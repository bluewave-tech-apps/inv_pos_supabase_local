/**
 * TanStack Start Server Functions for Customer Addresses & Contacts
 * Feature: 018-customer-management (T048)
 */

import { createServerFn } from '@tanstack/react-start';
import {
  CustomerAddressInputSchema,
  CustomerContactInputSchema,
  SetDefaultAddressInputSchema,
} from '../schemas/customer.schema';
import { serializeJsonSafe } from '../utils/customer-api-response';

export const listCustomerAddressesFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string; includeArchived?: boolean }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerAddressService } = await import('../services/customer-address.service');
    const ctx = await requireAuthorizedCustomerContext('customers.addresses.view');
    const items = await customerAddressService.listAddresses(
      ctx.companyId,
      data.customerId,
      data.includeArchived
    );
    return serializeJsonSafe(items);
  });

export const addCustomerAddressFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: CustomerAddressInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerAddressService } = await import('../services/customer-address.service');
    const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
    const item = await customerAddressService.addAddress(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(item);
  });

export const updateCustomerAddressFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; addressId: string; payload: unknown }) => ({
    customerId: data.customerId,
    addressId: data.addressId,
    payload: CustomerAddressInputSchema.partial().parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerAddressService } = await import('../services/customer-address.service');
    const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
    const item = await customerAddressService.updateAddress(
      ctx.companyId,
      data.customerId,
      data.addressId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(item);
  });

export const archiveCustomerAddressFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; addressId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerAddressService } = await import('../services/customer-address.service');
    const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
    await customerAddressService.archiveAddress(
      ctx.companyId,
      data.customerId,
      data.addressId,
      ctx.employeeId
    );
    return { ok: true };
  });

export const setDefaultCustomerAddressFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; addressId: string; payload: unknown }) => ({
    customerId: data.customerId,
    addressId: data.addressId,
    payload: SetDefaultAddressInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerAddressService } = await import('../services/customer-address.service');
    const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
    const item = await customerAddressService.setDefaultAddress(
      ctx.companyId,
      data.customerId,
      data.addressId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(item);
  });

export const listCustomerContactsFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string; includeInactive?: boolean }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerContactService } = await import('../services/customer-contact.service');
    const ctx = await requireAuthorizedCustomerContext('customers.contacts.view');
    const items = await customerContactService.listContacts(
      ctx.companyId,
      data.customerId,
      data.includeInactive
    );
    return serializeJsonSafe(items);
  });

export const addCustomerContactFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: CustomerContactInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerContactService } = await import('../services/customer-contact.service');
    const ctx = await requireAuthorizedCustomerContext('customers.contacts.manage');
    const item = await customerContactService.addContact(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(item);
  });

export const updateCustomerContactFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; contactId: string; payload: unknown }) => ({
    customerId: data.customerId,
    contactId: data.contactId,
    payload: CustomerContactInputSchema.partial().parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerContactService } = await import('../services/customer-contact.service');
    const ctx = await requireAuthorizedCustomerContext('customers.contacts.manage');
    const item = await customerContactService.updateContact(
      ctx.companyId,
      data.customerId,
      data.contactId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(item);
  });
