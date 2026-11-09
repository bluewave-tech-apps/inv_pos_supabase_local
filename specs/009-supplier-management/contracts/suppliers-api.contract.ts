/**
 * Suppliers Master API Interface & DTO Contracts
 * Core supplier registration, lifecycle transitions, search, and directory management.
 * 
 * Branch: 009-supplier-management
 */

import { z } from 'zod';

export const SupplierTypeSchema = z.enum(['COMPANY', 'INDIVIDUAL']);
export type SupplierType = z.infer<typeof SupplierTypeSchema>;

export const SupplierStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'BLOCKED',
]);
export type SupplierStatus = z.infer<typeof SupplierStatusSchema>;

export const PaymentModeSchema = z.enum(['CASH', 'CREDIT', 'BOTH']);
export type PaymentMode = z.infer<typeof PaymentModeSchema>;

export const ComplianceStatusSchema = z.enum([
  'PENDING',
  'COMPLIANT',
  'NON_COMPLIANT',
  'EXPIRED_DOCUMENTS',
]);
export type ComplianceStatus = z.infer<typeof ComplianceStatusSchema>;

export const CreateSupplierRequestSchema = z.object({
  companyId: z.string(),
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(255),
  legalName: z.string().max(255).nullable().optional(),
  supplierType: SupplierTypeSchema.default('COMPANY'),
  categoryId: z.string().nullable().optional(),
  taxNumber: z.string().max(100).nullable().optional(),
  commercialRegister: z.string().max(100).nullable().optional(),
  currencyId: z.string().nullable().optional(),
  paymentMode: PaymentModeSchema.default('CREDIT'),
  paymentTerms: z.string().max(100).nullable().optional(),
  creditLimit: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be non-negative numeric string').default('0.0000'),
  creditPeriodDays: z.number().int().min(0).default(30),
  website: z.string().url().max(255).nullable().optional(),
  email: z.string().email().max(150).nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});
export type CreateSupplierRequest = z.input<typeof CreateSupplierRequestSchema>;

export const UpdateSupplierRequestSchema = CreateSupplierRequestSchema.partial().extend({
  id: z.string(),
});
export type UpdateSupplierRequest = z.infer<typeof UpdateSupplierRequestSchema>;

export const TransitionSupplierStatusRequestSchema = z.object({
  supplierId: z.string(),
  toStatus: SupplierStatusSchema,
  reason: z.string().min(5, 'A detailed reason is mandatory for all status transitions').max(1000),
});
export type TransitionSupplierStatusRequest = z.infer<typeof TransitionSupplierStatusRequestSchema>;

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
});
export type SupplierFilter = z.infer<typeof SupplierFilterSchema>;

export interface SupplierListItemDTO {
  id: string;
  code: string;
  name: string;
  legalName: string | null;
  supplierType: SupplierType;
  categoryName: string | null;
  taxNumber: string | null;
  status: SupplierStatus;
  complianceStatus: ComplianceStatus;
  paymentMode: PaymentMode;
  creditLimit: string;
  creditPeriodDays: number;
  evaluationScore: number | null;
  evaluationGrade: string | null;
  primaryContactName: string | null;
  primaryContactPhone: string | null;
  primaryContactEmail: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SupplierDetailDTO extends SupplierListItemDTO {
  companyId: string;
  categoryId: string | null;
  commercialRegister: string | null;
  currencyId: string | null;
  currencyCode: string | null;
  paymentTerms: string | null;
  website: string | null;
  notes: string | null;
  contactsCount: number;
  addressesCount: number;
  bankAccountsCount: number;
  productsCount: number;
  documentsCount: number;
  activePriceAgreementsCount: number;
  pendingApprovalsCount: number;
}

