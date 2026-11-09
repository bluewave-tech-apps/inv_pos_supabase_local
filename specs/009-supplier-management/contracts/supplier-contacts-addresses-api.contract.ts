/**
 * Supplier Contacts & Addresses API Interface & DTO Contracts
 * Commercial contact personnel and categorized business addresses directory.
 * 
 * Branch: 009-supplier-management
 */

import { z } from 'zod';

// --- CONTACTS ---

export const CreateSupplierContactRequestSchema = z.object({
  supplierId: z.string(),
  name: z.string().min(2).max(150),
  title: z.string().max(100).nullable().optional(),
  department: z.string().max(100).nullable().optional(),
  email: z.string().email().max(150).nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
  mobile: z.string().max(50).nullable().optional(),
  isPrimary: z.boolean().default(false),
  notes: z.string().max(1000).nullable().optional(),
});
export type CreateSupplierContactRequest = z.input<typeof CreateSupplierContactRequestSchema>;

export const UpdateSupplierContactRequestSchema = CreateSupplierContactRequestSchema.partial().extend({
  id: z.string(),
});
export type UpdateSupplierContactRequest = z.infer<typeof UpdateSupplierContactRequestSchema>;

export interface SupplierContactDTO {
  id: string;
  supplierId: string;
  name: string;
  title: string | null;
  department: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  isPrimary: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
}

// --- ADDRESSES ---

export const AddressTypeSchema = z.enum(['HEAD_OFFICE', 'BILLING', 'DELIVERY', 'RETURN']);
export type AddressType = z.infer<typeof AddressTypeSchema>;

export const CreateSupplierAddressRequestSchema = z.object({
  supplierId: z.string(),
  type: AddressTypeSchema,
  addressLine1: z.string().min(3).max(255),
  addressLine2: z.string().max(255).nullable().optional(),
  city: z.string().min(2).max(100),
  stateRegion: z.string().max(100).nullable().optional(),
  postalCode: z.string().max(30).nullable().optional(),
  countryId: z.number().int().positive(),
  isDefault: z.boolean().default(false),
});
export type CreateSupplierAddressRequest = z.input<typeof CreateSupplierAddressRequestSchema>;

export const UpdateSupplierAddressRequestSchema = CreateSupplierAddressRequestSchema.partial().extend({
  id: z.string(),
});
export type UpdateSupplierAddressRequest = z.infer<typeof UpdateSupplierAddressRequestSchema>;

export interface SupplierAddressDTO {
  id: string;
  supplierId: string;
  type: AddressType;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  stateRegion: string | null;
  postalCode: string | null;
  countryId: number;
  countryName?: string;
  isDefault: boolean;
  createdAt: string;
}

