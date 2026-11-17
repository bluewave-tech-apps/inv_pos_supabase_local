/**
 * API & Service Contracts: Customers Core, Search, POS Lookup, Approval, Merge, Notes, Documents, Import/Export & Settings
 * Feature: 018-customer-management
 * Endpoints:
 *   GET    /api/customers
 *   POST   /api/customers
 *   GET    /api/customers/search          (lightweight POS lookup)
 *   GET    /api/customers/:id
 *   PATCH  /api/customers/:id
 *   PATCH  /api/customers/:id/status
 *   POST   /api/customers/:id/approve
 *   POST   /api/customers/:id/reject
 *   POST   /api/customers/:id/merge
 *   GET    /api/customers/:id/history
 *   GET    /api/customers/:id/notes
 *   POST   /api/customers/:id/notes
 *   GET    /api/customers/:id/documents
 *   POST   /api/customers/:id/documents
 *   POST   /api/customers/import
 *   GET    /api/customers/export
 *   GET    /api/customers/settings
 *   PATCH  /api/customers/settings
 */

import { z } from 'zod';

export const CustomerTypeSchema = z.enum(['INDIVIDUAL', 'BUSINESS']);
export const CustomerStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'BLOCKED', 'MERGED']);
export const CustomerApprovalStatusSchema = z.enum(['NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED']);
export const CustomerSourceSchema = z.enum(['MANUAL', 'POS', 'ONLINE', 'PHONE', 'IMPORT', 'API']);
export const DuplicatePolicySchema = z.enum(['DISABLED', 'WARNING', 'BLOCK']);

export const IndividualDetailsInputSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  dateOfBirth: z.string().date().optional().nullable(),
  nationalId: z.string().trim().max(60).optional().nullable(),
});

export const BusinessDetailsInputSchema = z.object({
  legalName: z.string().trim().min(1).max(200),
  tradeName: z.string().trim().max(200).optional().nullable(),
  commercialRegistrationNumber: z.string().trim().max(100).optional().nullable(),
  businessType: z.string().trim().max(80).optional().nullable(),
  website: z.string().trim().url().max(255).optional().nullable().or(z.literal('')),
});

export const CreateCustomerInputSchema = z.object({
  customerType: CustomerTypeSchema,
  displayName: z.string().trim().min(1).max(150),
  customerCode: z.string().trim().max(50).optional().nullable(),
  customerGroupId: z.string().optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(150).optional().nullable().or(z.literal('')),
  taxNumber: z.string().trim().max(50).optional().nullable(),
  source: CustomerSourceSchema.default('MANUAL'),
  notes: z.string().max(2000).optional().nullable(),
  tagIds: z.array(z.string()).optional(),
  individualDetails: IndividualDetailsInputSchema.optional().nullable(),
  businessDetails: BusinessDetailsInputSchema.optional().nullable(),
  duplicateOverride: z
    .object({
      confirmed: z.boolean(),
      reason: z.string().trim().min(3).max(500),
    })
    .optional()
    .nullable(),
});

export const UpdateCustomerInputSchema = CreateCustomerInputSchema.partial().omit({
  customerType: true,
  customerCode: true,
});

export const CustomerListQuerySchema = z.object({
  search: z.string().trim().optional(),
  customerType: CustomerTypeSchema.optional(),
  status: CustomerStatusSchema.optional(),
  approvalStatus: CustomerApprovalStatusSchema.optional(),
  customerGroupId: z.string().optional(),
  tagId: z.string().optional(),
  isCreditHold: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
});

export const PosCustomerSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const PosCustomerSummarySchema = z.object({
  id: z.string(),
  customerCode: z.string(),
  displayName: z.string(),
  customerType: CustomerTypeSchema,
  phone: z.string().nullable(),
  email: z.string().nullable(),
  customerGroupId: z.string().nullable(),
  customerGroupName: z.string().nullable(),
  discountPercent: z.string(),
  status: CustomerStatusSchema,
  approvalStatus: CustomerApprovalStatusSchema,
  isWalkin: z.boolean(),
  allowCreditSales: z.boolean(),
  isCreditHold: z.boolean(),
  availableCredit: z.string(),
  availableStoreCredit: z.string(),
});

export const ChangeCustomerStatusInputSchema = z.object({
  action: z.enum(['ACTIVATE', 'DEACTIVATE', 'BLOCK', 'UNBLOCK', 'ARCHIVE']),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const CustomerApprovalDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const MergeCustomersInputSchema = z.object({
  sourceCustomerId: z.string().min(1),
  masterCustomerId: z.string().min(1),
  reason: z.string().trim().min(5).max(500),
});

export const CustomerSettingsInputSchema = z.object({
  approvalRequired: z.boolean(),
  phoneRequired: z.boolean(),
  emailRequired: z.boolean(),
  groupRequired: z.boolean(),
  duplicatePhoneCheck: DuplicatePolicySchema,
  duplicateEmailCheck: DuplicatePolicySchema,
  duplicateTaxNumberCheck: DuplicatePolicySchema,
  allowDuplicateOverride: z.boolean(),
  autoCodeEnabled: z.boolean(),
  creditEnabled: z.boolean(),
  creditApprovalRequired: z.boolean(),
  addressRequiredForDelivery: z.boolean(),
  defaultGroupId: z.string().optional().nullable(),
});
