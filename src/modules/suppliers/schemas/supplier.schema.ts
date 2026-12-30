/**
 * Supplier Master & Category Zod Validation Schemas
 * Feature: 009-supplier-management
 * @module modules/suppliers/schemas/supplier.schema
 */

import { z } from 'zod'
import type {
  ComplianceStatus,
  PaymentMode,
  SupplierStatus,
  SupplierType,
} from '../types/supplier.types'

export const SupplierTypeSchema = z.enum(['COMPANY', 'INDIVIDUAL'])
export const SupplierStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'BLOCKED',
])
export const PaymentModeSchema = z.enum(['CASH', 'CREDIT', 'BOTH'])
export const ComplianceStatusSchema = z.enum([
  'PENDING',
  'COMPLIANT',
  'NON_COMPLIANT',
  'EXPIRED_DOCUMENTS',
])

export type { ComplianceStatus, PaymentMode, SupplierStatus, SupplierType }

export const CreateSupplierCategoryRequestSchema = z.object({
  companyId: z.string(),
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(150),
  description: z.string().max(1000).nullable().optional(),
  isActive: z.boolean().default(true),
})
export type CreateSupplierCategoryRequestInput = z.infer<typeof CreateSupplierCategoryRequestSchema>

export const UpdateSupplierCategoryRequestSchema = z.object({
  id: z.string(),
  name: z.string().min(2).max(150).optional(),
  description: z.string().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
})
export type UpdateSupplierCategoryRequestInput = z.infer<typeof UpdateSupplierCategoryRequestSchema>

export const CreateSupplierRequestSchema = z.object({
  companyId: z.string().regex(/^\d+$/, 'Company ID must be numeric').optional(),
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(255),
  legalName: z.string().max(255).nullable().optional(),
  supplierType: SupplierTypeSchema.default('COMPANY'),
  categoryId: z
    .string()
    .regex(/^\d+$/, 'Invalid category ID')
    .nullable()
    .optional()
    .or(z.literal('')),
  taxNumber: z.string().max(100).nullable().optional(),
  commercialRegister: z.string().max(100).nullable().optional(),
  currencyId: z
    .string()
    .regex(/^\d+$/, 'Invalid currency ID')
    .nullable()
    .optional()
    .or(z.literal('')),
  paymentMode: PaymentModeSchema.default('CREDIT'),
  paymentTerms: z.string().max(100).nullable().optional(),
  creditLimit: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be non-negative numeric string')
    .default('0.0000'),
  creditPeriodDays: z.number().int().min(0).default(30),
  website: z.string().url().max(255).nullable().optional().or(z.literal('')),
  email: z.string().email().max(150).nullable().optional().or(z.literal('')),
  phone: z.string().max(50).nullable().optional(),
  isActive: z.boolean().default(true).optional(),
  notes: z.string().max(2000).nullable().optional(),
})
export type CreateSupplierRequestInput = z.input<typeof CreateSupplierRequestSchema>

export const UpdateSupplierRequestSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid supplier ID'),
  companyId: z.string().regex(/^\d+$/, 'Invalid company ID').optional(),
  code: z.string().min(2).max(50).optional(),
  name: z.string().min(2).max(255).optional(),
  legalName: z.string().max(255).nullable().optional(),
  supplierType: SupplierTypeSchema.optional(),
  categoryId: z
    .string()
    .regex(/^\d+$/, 'Invalid category ID')
    .nullable()
    .optional()
    .or(z.literal('')),
  taxNumber: z.string().max(100).nullable().optional(),
  commercialRegister: z.string().max(100).nullable().optional(),
  currencyId: z
    .string()
    .regex(/^\d+$/, 'Invalid currency ID')
    .nullable()
    .optional()
    .or(z.literal('')),
  paymentMode: PaymentModeSchema.optional(),
  paymentTerms: z.string().max(100).nullable().optional(),
  creditLimit: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be non-negative numeric string')
    .optional(),
  creditPeriodDays: z.number().int().min(0).optional(),
  website: z.string().url().max(255).nullable().optional().or(z.literal('')),
  email: z.string().email().max(150).nullable().optional().or(z.literal('')),
  phone: z.string().max(50).nullable().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().max(2000).nullable().optional(),
})
export type UpdateSupplierRequestInput = z.infer<typeof UpdateSupplierRequestSchema>

export const TransitionSupplierStatusRequestSchema = z.object({
  supplierId: z.string(),
  toStatus: SupplierStatusSchema,
  reason: z
    .string()
    .min(5, 'A detailed reason (at least 5 characters) is mandatory for status transitions')
    .max(1000),
})
export type TransitionSupplierStatusRequestInput = z.infer<
  typeof TransitionSupplierStatusRequestSchema
>

export const SupplierFilterSchema = z.object({
  companyId: z.string().optional(),
  search: z.string().optional(),
  status: SupplierStatusSchema.optional(),
  categoryId: z.string().optional(),
  supplierType: SupplierTypeSchema.optional(),
  paymentMode: PaymentModeSchema.optional(),
  complianceStatus: ComplianceStatusSchema.optional(),
  currencyId: z.string().optional(),
  isActive: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'code', 'createdAt', 'rating', 'evaluationScore']).default('name'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
})
export type SupplierFilterInput = z.infer<typeof SupplierFilterSchema>
