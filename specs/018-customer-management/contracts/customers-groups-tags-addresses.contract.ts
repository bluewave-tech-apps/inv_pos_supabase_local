/**
 * API & Service Contracts: Customer Groups, Tags, Addresses, and Contacts
 * Feature: 018-customer-management
 * Endpoints:
 *   GET    /api/customer-groups
 *   POST   /api/customer-groups
 *   GET    /api/customer-groups/:id
 *   PATCH  /api/customer-groups/:id
 *   GET    /api/customer-groups/:id/customers
 *   GET    /api/customer-tags
 *   POST   /api/customer-tags
 *   PATCH  /api/customer-tags/:id
 *   POST   /api/customers/:id/tags
 *   DELETE /api/customers/:id/tags/:tagId
 *   GET    /api/customers/:id/addresses
 *   POST   /api/customers/:id/addresses
 *   PATCH  /api/customers/:id/addresses/:addressId
 *   DELETE /api/customers/:id/addresses/:addressId
 *   POST   /api/customers/:id/addresses/:addressId/set-default
 *   GET    /api/customers/:id/contacts
 *   POST   /api/customers/:id/contacts
 *   PATCH  /api/customers/:id/contacts/:contactId
 */

import { z } from 'zod';

export const CustomerGroupInputSchema = z.object({
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
  description: z.string().max(1000).optional().nullable(),
  defaultPriceListId: z.string().optional().nullable(),
  discountPercent: z.string().default('0.00'),
  allowCreditSales: z.boolean().default(false),
  defaultCreditLimit: z.string().default('0.0000'),
  priority: z.number().int().min(1).default(1),
  isActive: z.boolean().default(true),
});

export const CustomerTagInputSchema = z.object({
  tagCode: z.string().trim().min(2).max(50),
  name: z.string().trim().min(1).max(100),
  color: z.string().trim().max(20).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const CustomerAddressTypeCodeSchema = z.enum([
  'BILLING',
  'SHIPPING',
  'HOME',
  'WORK',
  'BRANCH',
  'OTHER',
]);

export const CustomerAddressInputSchema = z.object({
  addressTypeCode: CustomerAddressTypeCodeSchema,
  label: z.string().trim().max(80).optional().nullable(),
  countryId: z.number().int().positive(),
  regionId: z.string().optional().nullable(),
  cityName: z.string().trim().max(100).optional().nullable(),
  district: z.string().trim().max(100).optional().nullable(),
  street: z.string().trim().max(200).optional().nullable(),
  buildingNumber: z.string().trim().max(50).optional().nullable(),
  floorNumber: z.string().trim().max(30).optional().nullable(),
  apartmentNumber: z.string().trim().max(30).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  landmark: z.string().trim().max(150).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  recipientName: z.string().trim().max(120).optional().nullable(),
  recipientPhone: z.string().trim().max(30).optional().nullable(),
  deliveryInstructions: z.string().max(1000).optional().nullable(),
  isDefaultBilling: z.boolean().default(false),
  isDefaultShipping: z.boolean().default(false),
});

export const SetDefaultAddressInputSchema = z.object({
  defaultType: z.enum(['BILLING', 'SHIPPING', 'BOTH']),
});

export const CustomerContactInputSchema = z.object({
  contactName: z.string().trim().min(1).max(150),
  jobTitle: z.string().trim().max(100).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(150).optional().nullable().or(z.literal('')),
  isPrimary: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
