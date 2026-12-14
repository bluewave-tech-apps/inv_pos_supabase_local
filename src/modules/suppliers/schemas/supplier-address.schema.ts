/**
 * Supplier Address Zod Validation Schemas
 * Feature: 009-supplier-management (US2: T024)
 * @module modules/suppliers/schemas/supplier-address.schema
 */

import { z } from 'zod'
import type { AddressType } from '../types/supplier.types'

export const AddressTypeSchema = z.enum(['HEAD_OFFICE', 'BILLING', 'DELIVERY', 'RETURN'])
export type { AddressType }

export const CreateSupplierAddressRequestSchema = z.object({
  supplierId: z.string().regex(/^\d+$/, 'Supplier ID must be numeric'),
  type: AddressTypeSchema,
  addressLine1: z.string().min(3, 'Address line 1 must be at least 3 characters').max(255),
  addressLine2: z.string().max(255).nullable().optional(),
  city: z.string().min(2, 'City must be at least 2 characters').max(100),
  stateRegion: z.string().max(100).nullable().optional(),
  postalCode: z.string().max(30).nullable().optional(),
  countryId: z.number().int().positive('Valid sovereign country required'),
  isDefault: z.boolean().default(false),
})
export type CreateSupplierAddressRequestInput = z.input<typeof CreateSupplierAddressRequestSchema>

export const UpdateSupplierAddressRequestSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Address ID must be numeric'),
  supplierId: z.string().regex(/^\d+$/, 'Supplier ID must be numeric').optional(),
  type: AddressTypeSchema.optional(),
  addressLine1: z
    .string()
    .min(3, 'Address line 1 must be at least 3 characters')
    .max(255)
    .optional(),
  addressLine2: z.string().max(255).nullable().optional(),
  city: z.string().min(2, 'City must be at least 2 characters').max(100).optional(),
  stateRegion: z.string().max(100).nullable().optional(),
  postalCode: z.string().max(30).nullable().optional(),
  countryId: z.number().int().positive('Valid sovereign country required').optional(),
  isDefault: z.boolean().optional(),
})
export type UpdateSupplierAddressRequestInput = z.infer<typeof UpdateSupplierAddressRequestSchema>
