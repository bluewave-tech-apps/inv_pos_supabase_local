/**
 * Supplier Contact Zod Validation Schemas
 * Feature: 009-supplier-management (US2: T024)
 * @module modules/suppliers/schemas/supplier-contact.schema
 */

import { z } from 'zod';

export const CreateSupplierContactRequestSchema = z.object({
  supplierId: z.string().regex(/^\d+$/, 'Supplier ID must be numeric'),
  name: z.string().min(2, 'Contact name must be at least 2 characters').max(150),
  title: z.string().max(100).nullable().optional(),
  department: z.string().max(100).nullable().optional(),
  email: z.string().email('Invalid email address').max(150).nullable().optional().or(z.literal('')),
  phone: z.string().max(50).nullable().optional(),
  mobile: z.string().max(50).nullable().optional(),
  isPrimary: z.boolean().default(false),
  notes: z.string().max(1000).nullable().optional(),
});
export type CreateSupplierContactRequestInput = z.input<typeof CreateSupplierContactRequestSchema>;

export const UpdateSupplierContactRequestSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Contact ID must be numeric'),
  supplierId: z.string().regex(/^\d+$/, 'Supplier ID must be numeric').optional(),
  name: z.string().min(2, 'Contact name must be at least 2 characters').max(150).optional(),
  title: z.string().max(100).nullable().optional(),
  department: z.string().max(100).nullable().optional(),
  email: z.string().email('Invalid email address').max(150).nullable().optional().or(z.literal('')),
  phone: z.string().max(50).nullable().optional(),
  mobile: z.string().max(50).nullable().optional(),
  isPrimary: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
});
export type UpdateSupplierContactRequestInput = z.infer<typeof UpdateSupplierContactRequestSchema>;

